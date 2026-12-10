-- bl_mail_0639 — Mailbox enterprise plan, steps 3, 4, 5 and 7.
--
--  (3) app_private.mailbox_health_check(): a mailbox whose sync is in 'error', a live mailbox with no good sync
--      for 10+ minutes, and CC Mailbox replies ('mailreply:' deliveries) that bounced / dead-lettered / sat unsent.
--      Raises one staff notification + one incident task per distinct problem set (12 h). Called from
--      app_private.cron_email_health (hourly, prod only - staging has no such function, so that patch is skipped
--      there and the check is only callable by hand).
--  (4) public.cc_mail_send kicks delivery-worker at once instead of waiting for the next cron minute.
--  (5) public.cc_delivery_worker_mark mirrors the outcome of a 'mailreply:' delivery onto its mail_messages row:
--      bounced / complained / unsubscribed / dead_letter -> status 'failed' + send_error (CC Mailbox already shows it).
--  (7) app_private.mail_reconcile_imap raises the same 'mail.inbound' staff notification cc_mail_ingest raises
--      (fresh human mail only - a backfill stays silent); the duplicate cron job 'lb-email-worker' is removed
--      ('delivery-worker-minutely' is the same command); public.cc_dmail_delete accepts an 'error' mailbox as well
--      as a paused one.
--
-- Existing functions are patched by anchor (CLAUDE.md §3); every patch is skipped when already applied.
-- ROLLBACK: re-run the previous definitions (bl_ops_0195, bl_mail_0606, bl_mail_0614, bl_dmail_0501);
--   drop the three app_private helpers; re-create job 'lb-email-worker' with the command of 'delivery-worker-minutely'.

create or replace function app_private.delivery_worker_kick()
returns void language plpgsql set search_path to 'pg_catalog' as $fn$
declare c text;
begin
  -- Re-uses the cron job's own command, so the URL and key live in exactly one place.
  select j.command into c from cron.job j where j.jobname = 'delivery-worker-minutely' and j.active limit 1;
  if c is not null and c ~* '^\s*select\s+net\.http_post\(' then execute c; end if;
exception when others then null;   -- a kick is a courtesy; the cron minute still sends
end $fn$;
revoke all on function app_private.delivery_worker_kick() from public, anon, authenticated;

create or replace function app_private.mail_delivery_outcome(p_key text, p_status text, p_reason text)
returns void language plpgsql set search_path to 'pg_catalog', 'app_private' as $fn$
declare v_id uuid;
begin
  v_id := substring(p_key from '^mailreply:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})')::uuid;
  if v_id is null then return; end if;
  if p_status in ('bounced', 'complained', 'unsubscribed', 'dead_letter') then
    update app_private.mail_messages
       set status = 'failed',
           send_error = left(case p_status
             when 'bounced'      then 'Bounced - the address did not accept this email'
             when 'complained'   then 'The recipient marked this email as spam'
             when 'unsubscribed' then 'Not sent - this address has unsubscribed'
             else 'Could not be sent after 5 attempts' end
             || coalesce(' (' || nullif(btrim(p_reason), '') || ')', ''), 500)
     where id = v_id and direction = 'out' and status in ('sent', 'failed');
  elsif p_status = 'queued' then            -- a failed attempt the worker will retry
    update app_private.mail_messages
       set send_error = left('Retrying: ' || coalesce(nullif(btrim(p_reason), ''), 'send failed'), 500)
     where id = v_id and direction = 'out' and status = 'sent';
  elsif p_status in ('sent', 'delivered') then
    update app_private.mail_messages
       set status = 'sent', send_error = null
     where id = v_id and direction = 'out'
       and ((status = 'sent' and send_error like 'Retrying: %') or (status = 'failed' and p_status = 'delivered'));
  end if;
exception when others then null;            -- never let this break delivery bookkeeping
end $fn$;
revoke all on function app_private.mail_delivery_outcome(text, text, text) from public, anon, authenticated;

create or replace function app_private.mailbox_health_check()
returns jsonb language plpgsql set search_path to 'pg_catalog', 'app_private' as $fn$
declare
  v_err jsonb; v_stale jsonb; v_fail jsonb; v_lines text := ''; v_sig text; v_n int;
begin
  select coalesce(jsonb_agg(jsonb_build_object('address', a.address, 'error', a.last_error, 'fails', a.fail_count) order by a.address), '[]'::jsonb)
    into v_err from app_private.dmail_accounts a
   where a.parent_id is null and a.status = 'error';

  select coalesce(jsonb_agg(jsonb_build_object('address', a.address, 'last_ok_at', a.last_ok_at) order by a.address), '[]'::jsonb)
    into v_stale from app_private.dmail_accounts a
   where a.parent_id is null and a.status = 'active' and a.secret_id is not null
     and coalesce((select c.enabled from app_private.dmail_config c where c.id = 1), false)
     and (a.last_ok_at is null or a.last_ok_at < now() - interval '10 minutes');

  select coalesce(jsonb_agg(jsonb_build_object('to', d.recipient_email, 'status', d.status, 'reason', d.failure_reason,
           'key', d.idempotency_key) order by d.created_at), '[]'::jsonb)
    into v_fail from app_private.message_deliveries d
   where d.idempotency_key like 'mailreply:%' and d.created_at > now() - interval '24 hours'
     and (d.status in ('bounced', 'complained', 'dead_letter', 'failed')
          or (d.status in ('queued', 'claimed') and coalesce(d.scheduled_at, d.created_at) < now() - interval '10 minutes'));

  v_n := jsonb_array_length(v_err) + jsonb_array_length(v_stale) + jsonb_array_length(v_fail);
  if v_n = 0 then
    return jsonb_build_object('ok', true, 'problems', 0, 'alerted', false);
  end if;

  select v_lines || coalesce(string_agg('- ' || (x->>'address') || ': sync is failing (' || coalesce(x->>'error', 'no error text')
           || ', ' || coalesce(x->>'fails', '0') || ' in a row). Open Dispatcher email, check the password, press Test connection.', E'\n'), '')
    into v_lines from jsonb_array_elements(v_err) x;
  select v_lines || case when v_lines <> '' and jsonb_array_length(v_stale) > 0 then E'\n' else '' end
         || coalesce(string_agg('- ' || (x->>'address') || ': no successful sync since '
           || coalesce(to_char((x->>'last_ok_at')::timestamptz, 'DD Mon HH24:MI "UTC"'), 'ever')
           || '. The mailbox itself reports no error, so the dmail sync (cron job dmail-sync-minutely or the dmail edge function) is not running.', E'\n'), '')
    into v_lines from jsonb_array_elements(v_stale) x;
  select v_lines || case when v_lines <> '' and jsonb_array_length(v_fail) > 0 then E'\n' else '' end
         || coalesce(string_agg('- reply to ' || coalesce(x->>'to', '?') || ': '
           || case when x->>'status' in ('queued', 'claimed') then 'still unsent after 10+ minutes' else x->>'status' end
           || coalesce(' (' || nullif(x->>'reason', '') || ')', '') || '. Contact this person another way.', E'\n'), '')
    into v_lines from jsonb_array_elements(v_fail) x;

  -- One alert per distinct problem set per 12 hours: a NEW bounce or a second mailbox alerts again.
  v_sig := md5(coalesce((select string_agg(x->>'address', ',') from jsonb_array_elements(v_err) x), '') || '|'
            || coalesce((select string_agg(x->>'address', ',') from jsonb_array_elements(v_stale) x), '') || '|'
            || coalesce((select string_agg((x->>'key') || ':' || (x->>'status'), ',') from jsonb_array_elements(v_fail) x), ''));
  if exists (select 1 from app_private.notifications n
              where n.template_key = 'ops.mailbox_health' and n.payload->>'sig' = v_sig
                and n.created_at > now() - interval '12 hours') then
    return jsonb_build_object('ok', true, 'problems', v_n, 'alerted', false, 'suppressed', true,
      'error', v_err, 'stale', v_stale, 'replies', v_fail);
  end if;

  begin
    insert into app_private.notifications (recipient_role, channel, template_key, payload, status, sent_at)
    values ('staff', 'in_app', 'ops.mailbox_health',
      jsonb_build_object('title', '[!] Mailbox problem - ' || v_n || ' item' || case when v_n > 1 then 's' else '' end,
        'body', v_lines, 'tone', 'urgent', 'sig', v_sig,
        'url', case when jsonb_array_length(v_err) + jsonb_array_length(v_stale) > 0
                    then '/app/command-center/#/dispatcher-email' else '/app/command-center/#mailbox' end),
      'sent', now());
  exception when others then null; end;

  begin
    if not exists (select 1 from app_private.automation_tasks t
                    where t.source_rule = 'ops.mailbox_health' and t.status = 'open') then
      insert into app_private.automation_tasks
        (task_type, title, description, status, priority, assignee_role, related_type, related_id, due_at, source_rule)
      values ('incident', '[!] Mailbox problem', v_lines
          || E'\n\nWhile a mailbox is not syncing, mail sent to it is still safe at Namecheap but nobody in the Command Center sees it.',
        'open', 'high', 'staff', 'email', 'mailbox_health', now() + interval '1 hour', 'ops.mailbox_health');
    end if;
  exception when others then null; end;

  return jsonb_build_object('ok', true, 'problems', v_n, 'alerted', true,
    'error', v_err, 'stale', v_stale, 'replies', v_fail);
end $fn$;
revoke all on function app_private.mailbox_health_check() from public, anon, authenticated;

-- Anchor patcher: the anchor must occur exactly n times, or the migration stops.
create function pg_temp.bl0639_patch(d text, a text, b text, n int) returns text language plpgsql as $fn$
begin
  if (length(d) - length(replace(d, a, ''))) / length(a) <> n then
    raise exception 'bl_mail_0639: anchor not found % time(s): %', n, left(a, 80);
  end if;
  return replace(d, a, b);
end $fn$;

do $$
declare d text;
begin
  -- (3) cron_email_health: run the mailbox check first, report it in every return. Prod only.
  if to_regprocedure('app_private.cron_email_health()') is not null then
    d := pg_get_functiondef('app_private.cron_email_health()'::regprocedure);
    if position('bl_mail_0639' in d) = 0 then
      d := pg_temp.bl0639_patch(d, $a$v_action text; v_kind text;$a$, $b$v_action text; v_kind text; v_mbox jsonb;$b$, 1);
      d := pg_temp.bl0639_patch(d, $a$  -- Rows the worker should already have taken.$a$,
        $b$  -- bl_mail_0639: mailboxes (sync errors, stale sync, failed CC Mailbox replies) have their own alert.
  begin v_mbox := app_private.mailbox_health_check();
  exception when others then v_mbox := jsonb_build_object('ok', false, 'error', sqlerrm); end;

  -- Rows the worker should already have taken.$b$, 1);
      d := pg_temp.bl0639_patch(d, $a$'claimed', v_claimed,$a$, $b$'claimed', v_claimed, 'mailbox', v_mbox,$b$, 3);
      d := pg_temp.bl0639_patch(d, $a$check that cron jobs '$a$, $b$check that cron job '$b$, 1);
      d := pg_temp.bl0639_patch(d, $a$'''lb-email-worker'' and ''delivery-worker-minutely'' are active, then call the '$a$,
        $b$'''delivery-worker-minutely'' is active, then call the '$b$, 1);
      execute d;
    end if;
  end if;

  -- (4) cc_mail_send: kick the worker.
  d := pg_get_functiondef('public.cc_mail_send(uuid)'::regprocedure);
  if position('bl_mail_0639' in d) = 0 then
    execute pg_temp.bl0639_patch(d, $a$  perform app_private.log_audit($a$,
      $b$  -- bl_mail_0639: send now, not at the next cron minute (the request leaves after this commits).
  perform app_private.delivery_worker_kick();

  perform app_private.log_audit($b$, 1);
  end if;

  -- (5) cc_delivery_worker_mark: mirror the outcome onto the CC Mailbox message.
  d := pg_get_functiondef('public.cc_delivery_worker_mark(uuid,text,text,text,text)'::regprocedure);
  if position('bl_mail_0639' in d) = 0 then
    execute pg_temp.bl0639_patch(d, $a$  insert into app_private.provider_events($a$,
      $b$  -- bl_mail_0639: a CC Mailbox reply shows its real outcome (failed + send_error) instead of staying 'sent'.
  if v.idempotency_key like 'mailreply:%' then
    perform app_private.mail_delivery_outcome(v.idempotency_key, v_new, p_reason);
  end if;
  insert into app_private.provider_events($b$, 1);
  end if;

  -- (7a) mail_reconcile_imap: notify staff like cc_mail_ingest does.
  d := pg_get_functiondef('app_private.mail_reconcile_imap(timestamptz,integer)'::regprocedure);
  if position('bl_mail_0639' in d) = 0 then
    execute pg_temp.bl0639_patch(d, $a$    recovered := recovered + 1;$a$,
      $b$    recovered := recovered + 1;
    -- bl_mail_0639: same staff notification as cc_mail_ingest; fresh human mail only, so a backfill stays silent.
    if item.direction = 'in' and item.message_at > now() - interval '60 minutes' then
      begin
        if app_private.mail_classify(item.peer_email, mail_subject, item.body_text) = 'human' then
          insert into app_private.notifications(recipient_role, recipient_user, channel, template_key, payload, status, sent_at)
          values ('staff', null, 'in_app', 'mail.inbound',
            jsonb_build_object('title', '📧 ' || coalesce(nullif(item.peer_name, ''), item.peer_email),
              'body', mail_subject || ' — reply from the CC Mailbox.', 'tone', 'action',
              'url', '/app/command-center/#mailbox'), 'sent', now());
        end if;
      exception when others then null; end;
    end if;$b$, 1);
  end if;

  -- (7c) cc_dmail_delete: a mailbox with a connection problem can be deleted without pausing it first.
  d := pg_get_functiondef('public.cc_dmail_delete(uuid,text)'::regprocedure);
  if position($m$not in ('paused', 'error')$m$ in d) = 0 then
    execute pg_temp.bl0639_patch(d, $a$if a.status <> 'paused' then$a$, $b$if a.status not in ('paused', 'error') then$b$, 1);
  end if;

  -- (7b) one delivery-worker cron job, not two identical ones.
  if exists (select 1 from cron.job where jobname = 'lb-email-worker')
     and exists (select 1 from cron.job where jobname = 'delivery-worker-minutely' and active) then
    perform cron.unschedule('lb-email-worker');
  end if;
end $$;

drop function pg_temp.bl0639_patch(text, text, text, int);
