-- bl_mail_0642 — the three silent failures found in the 10 Dec 2026 audit get a net.
--
--  (1) app_private.delivery_reap_stale_claims(): cc_delivery_worker_claim only ever takes 'queued' rows, and nothing
--      gave a 'claimed' row back when the worker died between claim and mark. On prod 659 emails had sat in 'claimed'
--      since 16 Oct (657 outreach steps, 1 factoring.decision, 1 dispatcher.load.posted); cron_email_health only looks
--      back 6 hours, so nobody saw them. An email row claimed 15+ minutes ago is now
--        • put back to 'queued' when it is still current (due within the last 24 h) and has attempts left (< 5), or
--        • closed as 'dead_letter' - NOT sent - when it is older than that or out of attempts. A sequence step that is
--          weeks late must not go out, and the first run closes the old backlog this way.
--      A CC Mailbox reply ('mailreply:' key) mirrors the outcome onto its mail_messages row (bl_mail_0639).
--      Email only: a stale SMS claim is left alone (a duplicate text costs money and cannot be explained away).
--      Known limit: if the worker died AFTER the provider accepted the email but BEFORE the mark, the requeue sends it
--      a second time. At most the one in-flight row per crashed run; closing that needs an Idempotency-Key header in
--      delivery-worker (edge function change, not in this file).
--  (2) app_private.chat_ai_health_check(): live-chat brain jobs that were refused ('capped': credit reserve, daily
--      cap, source cap) or failed, and Gemini fallback errors, in the last 60 minutes -> one staff notification + one
--      incident task per distinct cause per 12 h. On prod every chat job had been 'capped' since 14 Nov with no alert.
--  (3) app_private.cron_mail_watch(), cron job 'lb-mail-watch' every 5 minutes on BOTH databases: runs (1), then
--      mailbox_health_check() (bl_mail_0639; until now hourly inside cron_email_health, and never on staging), then (2).
--
-- No public function is created or changed; the anon SECURITY DEFINER surface is untouched.
-- ROLLBACK: select cron.unschedule('lb-mail-watch'); drop function app_private.cron_mail_watch(),
--   app_private.chat_ai_health_check(), app_private.delivery_reap_stale_claims(integer). Rows already closed as
--   'dead_letter' stay closed (their provider_events row with raw_type 'stale_claim' says why).

create or replace function app_private.delivery_reap_stale_claims(p_limit integer default 500)
returns jsonb language plpgsql set search_path to 'pg_catalog', 'app_private' as $fn$
declare r record; v_new text; v_reason text; v_requeued int := 0; v_closed int := 0;
begin
  for r in
    select d.id, d.idempotency_key, d.provider, d.attempts, d.claimed_at,
           (coalesce(d.scheduled_at, d.created_at) > now() - interval '24 hours' and d.attempts < 5) as retry
      from app_private.message_deliveries d
     where d.status = 'claimed' and d.channel = 'email' and d.claimed_at < now() - interval '15 minutes'
     order by d.claimed_at
     limit greatest(coalesce(p_limit, 500), 1)
     for update skip locked
  loop
    if r.retry then
      v_new := 'queued';
      v_reason := 'Retrying: the send worker stopped before finishing this email (claimed '
                  || to_char(r.claimed_at, 'DD Mon HH24:MI "UTC"') || ')';
      v_requeued := v_requeued + 1;
    else
      v_new := 'dead_letter';
      v_reason := 'Not sent: the send worker stopped before finishing this email (claimed '
                  || to_char(r.claimed_at, 'DD Mon HH24:MI "UTC"') || ') and it is now too old to send';
      v_closed := v_closed + 1;
    end if;

    update app_private.message_deliveries
       set status = v_new, claimed_at = case when v_new = 'queued' then null else claimed_at end,
           failure_reason = v_reason, updated_at = now()
     where id = r.id;

    if r.idempotency_key like 'mailreply:%' then
      perform app_private.mail_delivery_outcome(r.idempotency_key, v_new, v_reason);
    end if;

    begin
      insert into app_private.provider_events (delivery_id, provider, raw_type, normalized_status, dedupe_key, payload)
      values (r.id, r.provider, 'stale_claim', v_new, 'stale_claim:' || r.id || ':' || r.attempts,
              jsonb_build_object('reason', v_reason, 'by', 'bl_mail_0642'));
    exception when others then null;   -- the audit row is a courtesy; the status change is what matters
    end;
  end loop;

  if v_requeued > 0 then
    perform app_private.delivery_worker_kick();
  end if;
  return jsonb_build_object('ok', true, 'requeued', v_requeued, 'closed', v_closed);
end $fn$;
revoke all on function app_private.delivery_reap_stale_claims(integer) from public, anon, authenticated;

create or replace function app_private.chat_ai_health_check()
returns jsonb language plpgsql set search_path to 'pg_catalog', 'app_private' as $fn$
declare
  v_capped int := 0; v_failed int := 0; v_fallback int := 0; v_err text; v_cause text; v_lines text := ''; v_sig text;
begin
  select count(*) filter (where j.status = 'capped'), count(*) filter (where j.status = 'failed'),
         (array_agg(left(j.error, 220) order by j.created_at desc) filter (where j.status in ('capped', 'failed')))[1]
    into v_capped, v_failed, v_err
    from app_private.brain_jobs j
   where j.route = 'chat' and j.created_at > now() - interval '60 minutes';

  select count(*) into v_fallback from app_private.lc_brain_jobs b
   where b.created_at > now() - interval '60 minutes' and b.source like 'fallback:%';

  if v_capped + v_failed = 0 and v_fallback < 3 then
    return jsonb_build_object('ok', true, 'problems', 0, 'alerted', false);
  end if;

  -- The cause, not the count, decides whether this is a new alert: 'credit reserve reached: estimated ... 4.95'
  -- becomes 'credit reserve reached', so a moving number does not re-alert every run.
  v_cause := case when v_capped + v_failed > 0 then coalesce(nullif(btrim(split_part(coalesce(v_err, ''), ':', 1)), ''), 'unknown')
                  else 'fallback' end;

  if v_capped > 0 then
    v_lines := '- ' || v_capped || ' visitor question' || case when v_capped > 1 then 's were' else ' was' end
      || ' refused by the AI in the last hour (' || coalesce(v_err, 'no reason recorded') || '). '
      || 'Visitors are getting the basic fallback answer instead. Open AI Brain, Overview: check the Claude credit and the daily caps.';
  end if;
  if v_failed > 0 then
    v_lines := v_lines || case when v_lines <> '' then E'\n' else '' end
      || '- ' || v_failed || ' AI chat answer' || case when v_failed > 1 then 's' else '' end || ' failed in the last hour'
      || case when v_capped = 0 then ' (' || coalesce(v_err, 'no error text') || ')' else '' end || '.';
  end if;
  if v_fallback >= 3 then
    v_lines := v_lines || case when v_lines <> '' then E'\n' else '' end
      || '- The fallback AI (Gemini) also failed ' || v_fallback || ' times in the last hour, so those visitors got a canned reply.';
  end if;

  v_sig := md5(v_cause || '|' || (v_fallback >= 3)::text);
  if exists (select 1 from app_private.notifications n
              where n.template_key = 'ops.chat_ai_health' and n.payload->>'sig' = v_sig
                and n.created_at > now() - interval '12 hours') then
    return jsonb_build_object('ok', true, 'problems', v_capped + v_failed + v_fallback, 'alerted', false, 'suppressed', true,
      'capped', v_capped, 'failed', v_failed, 'fallback_errors', v_fallback);
  end if;

  begin
    insert into app_private.notifications (recipient_role, channel, template_key, payload, status, sent_at)
    values ('staff', 'in_app', 'ops.chat_ai_health',
      jsonb_build_object('title', '[!] Live chat AI is not answering', 'body', v_lines, 'tone', 'urgent', 'sig', v_sig,
        'url', '/app/command-center/#/ai-brain'),
      'sent', now());
  exception when others then null; end;

  begin
    if not exists (select 1 from app_private.automation_tasks t
                    where t.source_rule = 'ops.chat_ai_health' and t.status = 'open') then
      insert into app_private.automation_tasks
        (task_type, title, description, status, priority, assignee_role, related_type, related_id, due_at, source_rule)
      values ('incident', '[!] Live chat AI is not answering', v_lines, 'open', 'high', 'staff', 'livechat', 'chat_ai_health',
              now() + interval '1 hour', 'ops.chat_ai_health');
    end if;
  exception when others then null; end;

  return jsonb_build_object('ok', true, 'problems', v_capped + v_failed + v_fallback, 'alerted', true,
    'capped', v_capped, 'failed', v_failed, 'fallback_errors', v_fallback);
end $fn$;
revoke all on function app_private.chat_ai_health_check() from public, anon, authenticated;

-- One job, three independent checks: a failure in one never stops the next.
create or replace function app_private.cron_mail_watch()
returns jsonb language plpgsql set search_path to 'pg_catalog', 'app_private' as $fn$
declare v_reap jsonb; v_mbox jsonb; v_chat jsonb;
begin
  begin v_reap := app_private.delivery_reap_stale_claims(500);
  exception when others then v_reap := jsonb_build_object('ok', false, 'error', sqlerrm); end;
  begin v_mbox := app_private.mailbox_health_check();
  exception when others then v_mbox := jsonb_build_object('ok', false, 'error', sqlerrm); end;
  begin v_chat := app_private.chat_ai_health_check();
  exception when others then v_chat := jsonb_build_object('ok', false, 'error', sqlerrm); end;
  return jsonb_build_object('stale_claims', v_reap, 'mailbox', v_mbox, 'chat_ai', v_chat);
end $fn$;
revoke all on function app_private.cron_mail_watch() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'lb-mail-watch') then
    perform cron.unschedule('lb-mail-watch');
  end if;
  perform cron.schedule('lb-mail-watch', '*/5 * * * *', 'select app_private.cron_mail_watch()');
end $$;
