-- bl_lc_0652 — live chat: alerts for EVERY visitor, reminders that stop the moment someone acts, an honest
-- waiting timer, auto-close for answered chats, and no invented name on visitor emails (11 Dec 2026).
--
-- What the 11 Dec review of all 246 prod chats found, and what this file does about each:
--
--  1. lc_sla_alert / lc_unanswered_alert only looked at visitor_role carrier/broker/shipper/partner. A dispatcher,
--     an agent or a visitor whose role was never worked out asked for a person and NO alert was ever raised
--     (4 of the 8 chats waiting on 11 Dec). Both also shared sla_alerted_at, so after the first alert the second
--     function could never fire: one email after 10 minutes, then silence for ever.
--     NOW: one ladder, every role. Reminder 1 after 10 min, 2 after 1 h, 3 after 4 h, 4 after 24 h, then it stops.
--     "Waiting since" is the handoff, or the visitor's first message after the last staff reply - a visitor who keeps
--     typing does not push the alert further away.
--  2. Owner rule: an alert that has been acted on must not come back or stay on screen. A staff reply or a close
--     resets the ladder and marks that chat's in-app alerts read (app_private.lc_alerts_resolve, two triggers).
--     Claiming a chat clears its in-app alerts too, but the ladder keeps counting until a real reply lands.
--  3. cc_lc_list only gave waiting_secs while staff_unread > 0, and opening a chat sets staff_unread to 0, so the
--     red timer vanished the moment anyone LOOKED at a chat. NOW the timer also runs while a human-mode chat has
--     never had a staff reply.
--  4. lc_housekeep (bl_lc_0644) closed unanswered human chats after 14 quiet days; answered ones stayed open for ever
--     (14 open since September). NOW any human-mode chat with no message for 14 days is closed. Nothing is sent.
--  5. lc_reply_notify, lc_lead_followup and lc_lead_nudge signed visitor emails as "Mike Carter", a person who does
--     not exist. NOW "The LoadBoot team" (a named assignee still signs with their own name in lc_reply_notify).
--
-- No new function in `public`; cc_lc_list is patched by anchor, so its ACL and the anon surface (36 / 35) do not move.
-- New app_private functions are revoked from public/anon/authenticated all the same.

alter table app_private.lc_conversations add column if not exists alert_count integer not null default 0;
comment on column app_private.lc_conversations.alert_count is
  'bl_lc_0652: how many unanswered reminders were sent for the current wait (0-4). Reset by a staff reply or a close.';

-- ── 2. acted on = gone ────────────────────────────────────────────────────────────────────────────────────────────
create or replace function app_private.lc_alerts_resolve(p_conv uuid, p_reset boolean default true)
 returns void
 language plpgsql
 security definer
 set search_path to 'app_private, public'
as $function$
begin
  update app_private.notifications
     set read_at = now()
   where read_at is null and channel = 'in_app'
     and template_key in ('livechat.sla', 'livechat.unanswered')
     and payload->>'conv' = p_conv::text;
  if p_reset then
    update app_private.lc_conversations
       set alert_count = 0, sla_alerted_at = null
     where id = p_conv and (alert_count <> 0 or sla_alerted_at is not null);
  end if;
end $function$;
revoke all on function app_private.lc_alerts_resolve(uuid, boolean) from public, anon, authenticated;

create or replace function app_private.trg_lc_alerts_on_staff_msg()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'app_private, public'
as $function$
begin
  perform app_private.lc_alerts_resolve(new.conversation_id, true);
  return null;
end $function$;
revoke all on function app_private.trg_lc_alerts_on_staff_msg() from public, anon, authenticated;

drop trigger if exists lc_alerts_on_staff_msg on app_private.lc_messages;
create trigger lc_alerts_on_staff_msg after insert on app_private.lc_messages
  for each row when (new.sender = 'staff' and new.body not like '[[note]]%' and new.body not like '[[sys]]%')
  execute function app_private.trg_lc_alerts_on_staff_msg();

create or replace function app_private.trg_lc_alerts_on_conv_change()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'app_private, public'
as $function$
begin
  if new.status = 'closed' and old.status is distinct from 'closed' then
    perform app_private.lc_alerts_resolve(new.id, true);
  elsif new.assigned_to is not null and new.assigned_to is distinct from old.assigned_to then
    perform app_private.lc_alerts_resolve(new.id, false);   -- claimed: off the screen, the ladder keeps counting
  end if;
  return null;
end $function$;
revoke all on function app_private.trg_lc_alerts_on_conv_change() from public, anon, authenticated;

drop trigger if exists lc_alerts_on_conv_change on app_private.lc_conversations;
create trigger lc_alerts_on_conv_change after update of status, assigned_to on app_private.lc_conversations
  for each row execute function app_private.trg_lc_alerts_on_conv_change();

-- ── 1. the ladder ─────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function app_private.lc_sla_alert()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'app_private, public'
as $function$
declare r record; n int := 0; v_subj text; v_html text; v_mins int; v_wait text; v_step int; v_key text; v_tpl text;
        c_steps constant int[] := array[10, 60, 240, 1440];   -- minutes waited before reminder 1, 2, 3, 4
begin
  for r in
    select c.id, c.name, c.email, c.visitor_role, c.origin, c.page, c.alert_count, w.since
      from app_private.lc_conversations c
      cross join lateral (
        select max(m.created_at) as at from app_private.lc_messages m
         where m.conversation_id = c.id and m.sender = 'staff'
           and m.body not like '[[note]]%' and m.body not like '[[sys]]%') ls
      cross join lateral (
        select case
                 when ls.at is null or ls.at < coalesce(c.handoff_at, c.created_at) then coalesce(c.handoff_at, c.created_at)
                 else (select min(m.created_at) from app_private.lc_messages m
                        where m.conversation_id = c.id and m.sender = 'visitor' and m.created_at > ls.at)
               end as since) w
     where c.status = 'open' and (c.mode = 'human' or c.bot_paused)
       and c.alert_count < 4
       and w.since is not null
       and w.since > now() - interval '7 days'
       and w.since <= now() - make_interval(mins => c_steps[c.alert_count + 1])
     order by w.since limit 20
  loop
    v_step := r.alert_count + 1;
    v_mins := greatest(1, extract(epoch from (now() - r.since))::int / 60);
    v_wait := case when v_mins < 90 then v_mins || ' min' when v_mins < 2880 then round(v_mins / 60.0) || ' h' else round(v_mins / 1440.0) || ' days' end;
    v_tpl  := case when v_step = 1 then 'chat.sla' else 'chat.unanswered' end;
    v_subj := case when v_step = 1 then '⏱ ' || v_wait || ' unanswered — live chat with '
                   else '🙋 Reminder ' || v_step || ' of 4 · ' || v_wait || ' with no human reply — ' end
              || coalesce(nullif(btrim(r.name), ''), 'a visitor') || ' (' || coalesce(r.visitor_role, 'role not known') || ')';
    v_html := '<h2 style="margin:0 0 8px;font-size:20px;color:#b91c1c">'
      || replace(replace(replace(v_subj, '&', '&amp;'), '<', '&lt;'), '>', '&gt;') || '</h2>'
      || '<p style="color:#475569;line-height:1.6;margin:0 0 14px">They asked for a person and nobody has replied yet. '
      || case when v_step < 4 then 'You will be reminded again until someone answers or closes the chat.' else 'This is the last reminder for this chat.' end
      || '<br>Origin: ' || replace(replace(coalesce(r.origin, 'website'), '<', '&lt;'), '>', '&gt;')
      || coalesce('<br>Email: ' || replace(replace(r.email, '<', '&lt;'), '>', '&gt;'), '<br>No email on file — they can only be reached inside the chat.') || '</p>'
      || '<div style="background:#f6f9fd;border-left:3px solid #FC5305;padding:12px 14px;border-radius:8px;white-space:pre-wrap;color:#0b1220">'
      || coalesce((select string_agg(case m.sender when 'visitor' then '👤 ' when 'staff' then '🧑 ' else '⚡ ' end
                     || replace(replace(replace(left(regexp_replace(m.body, '\[\[[^\]]*\]\]', '', 'g'), 300), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), E'\n' order by m.id)
                     from (select * from app_private.lc_messages
                            where conversation_id = r.id and body not like '[[note]]%'
                            order by id desc limit 6) m), '')
      || '</div><p style="margin:16px 0 0"><a href="https://loadboot.com/app/command-center/#/live-chat?id=' || r.id::text
      || '" style="display:inline-block;padding:12px 22px;background:#FC5305;color:#fff;border-radius:10px;text-decoration:none;font-weight:700">Open this chat →</a></p>';
    v_key := 'lcsla:' || r.id::text || ':' || extract(epoch from r.since)::bigint || ':' || v_step;
    begin
      perform app_private.sys_email(app_private.lc_alert_email(), v_tpl, v_subj, v_html,
        v_subj || ' — https://loadboot.com/app/command-center/#/live-chat?id=' || r.id::text, v_key);
      insert into app_private.notifications (recipient_role, channel, template_key, payload, status, sent_at)
      values ('staff', 'in_app', case when v_step = 1 then 'livechat.sla' else 'livechat.unanswered' end,
        jsonb_build_object('title', v_subj, 'body', 'Nobody has replied. Open Live chat and answer.',
                           'tone', 'urgent', 'url', '/live-chat?id=' || r.id::text, 'conv', r.id::text, 'step', v_step), 'sent', now());
    exception when others then raise warning 'lc_sla_alert failed for %: %', r.id, sqlerrm; end;
    update app_private.lc_conversations set sla_alerted_at = now(), alert_count = v_step where id = r.id;
    n := n + 1;
  end loop;
  return jsonb_build_object('alerted', n);
end $function$;

-- The old second alert is now the same ladder (its cron keeps running; calling the ladder twice is harmless).
create or replace function app_private.lc_unanswered_alert(p_limit integer default 20)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'app_private, public'
as $function$
begin
  return app_private.lc_sla_alert();
end $function$;

-- ── 4. housekeeping: any human-mode chat quiet for 14 days ───────────────────────────────────────────────────────
create or replace function app_private.lc_housekeep()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'app_private, public'
as $function$
declare v_closed int; v_human int; v_jobs int;
begin
  update app_private.lc_conversations set status = 'closed', closed_at = now(), closed_by = 'auto'
    where status = 'open' and mode = 'bot' and last_msg_at < now() - interval '72 hours';
  get diagnostics v_closed = row_count;
  -- bl_lc_0644 + 0652: human-mode chats (answered or not) with no message at all for 14 days. Nothing is sent.
  update app_private.lc_conversations set status = 'closed', closed_at = now(), closed_by = 'auto', staff_unread = 0
    where status = 'open' and mode = 'human' and last_msg_at < now() - interval '14 days';
  get diagnostics v_human = row_count;
  delete from app_private.lc_misses where resolved and last_seen < now() - interval '30 days';
  delete from app_private.lc_brain_jobs where created_at < now() - interval '14 days';
  get diagnostics v_jobs = row_count;
  return jsonb_build_object('closed', v_closed, 'closed_human', v_human, 'brain_jobs_pruned', v_jobs);
end $function$;

-- ── 3 + 5. anchor patches (CLAUDE.md §3): one string each, the rest of each live function is untouched ───────────
do $$
declare p record; v_def text; v_new text; v_cnt int;
begin
  for p in
    select * from (values
      ('public.cc_lc_list', 'case when c.staff_unread > 0 then greatest(0,',
         'case when c.staff_unread > 0 or ((c.mode = ''human'' or c.bot_paused) and c.first_staff_reply_at is null) then greatest(0,', 'c.first_staff_reply_at is null) then greatest(0,'),
      ('app_private.lc_reply_notify',  'v_who := ''Mike Carter'';',              'v_who := ''The LoadBoot team'';',  null),
      ('app_private.lc_reply_notify',  'v_role_line := ''Dispatch · LoadBoot'';', 'v_role_line := ''Carrier desk'';', null),
      ('app_private.lc_lead_followup', '— Mike Carter · Dispatch · LoadBoot',     '— The LoadBoot team',              null),
      ('app_private.lc_lead_nudge',    '— Mike Carter · Dispatch · LoadBoot',     '— The LoadBoot team',              null)
    ) as t(fn, anchor, repl, done_mark)
  loop
    select pg_get_functiondef(pr.oid) into v_def
      from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
     where ns.nspname || '.' || pr.proname = p.fn;
    if v_def is null then raise exception 'bl_lc_0652: function % not found', p.fn; end if;
    v_cnt := (length(v_def) - length(replace(v_def, p.anchor, ''))) / length(p.anchor);
    if v_cnt = 0 and position(coalesce(p.done_mark, p.repl) in v_def) > 0 then
      raise notice 'bl_lc_0652: % already patched', p.fn; continue;
    end if;
    if v_cnt <> 1 then raise exception 'bl_lc_0652: anchor [%] found % times in %', p.anchor, v_cnt, p.fn; end if;
    v_new := replace(v_def, p.anchor, p.repl);
    execute v_new;
  end loop;
  -- nothing may still sign as the invented name
  if exists (select 1 from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
              where ns.nspname in ('public', 'app_private') and pr.prokind = 'f' and pr.proname like 'lc\_%'
                and pg_get_functiondef(pr.oid) like '%Mike Carter%') then
    raise exception 'bl_lc_0652: "Mike Carter" is still in a live chat function';
  end if;
end $$;

-- ── catalog (CLAUDE.md §6): the two staff alerts now describe the ladder ──────────────────────────────────────────
update app_private.email_catalog
   set cadence = 'reminder 1: after 10 min unanswered', cap_note = 'once per wait; stops on a staff reply or a close'
 where key = 'chat.sla';
update app_private.email_catalog
   set cadence = 'reminders 2-4: after 1 h, 4 h, 24 h unanswered', cap_note = 'three per wait at most; stops on a staff reply or a close'
 where key = 'chat.unanswered';

-- ── one-time tidy: old live chat alerts have no chat id, and every chat they were about is answered or closed ─────
update app_private.notifications
   set read_at = now()
 where read_at is null and channel = 'in_app'
   and template_key in ('livechat.sla', 'livechat.unanswered')
   and not (payload ? 'conv');
