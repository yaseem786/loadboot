-- bl_disp_0647 — the conduct guard (bl_disp_0572) now reads PHOTOS, PDFs and VOICE NOTES in the dispatcher thread.
-- Until now it only read the text of a message, so since bl_thread_0646 (attachments, 10 Dec 2026) a dispatcher could
-- send a photo of a handwritten WhatsApp number, or a voice note saying it, and nothing checked it.
--
-- How it works (thread only — the in-app channel we control end to end):
--   1. A message from a GUARDED dispatcher (app_private.contact_guard_applies: dispatchers, never staff or carriers)
--      that carries an attachment is inserted HELD (guard_hold = 'pending'): the carrier does not see it and gets no
--      notification yet. The sender sees it marked "checking".
--   2. An AFTER INSERT trigger kicks the edge function `thread-guard-scan` (pg_net, secret header). It reads each file:
--      photos and PDFs through Gemini (all visible text + a verdict against the conduct rule), voice notes through
--      Telnyx speech-to-text, then the transcript through the same Gemini rule check.
--   3. public.svc_thread_guard_done runs the extracted text through the SAME contact_guard_reason as typed text, and
--      also takes the AI verdict. A hit -> guard_hold = 'removed': the carrier never sees it, the hit is logged in
--      contact_guard_hits (action 'blocked', channel 'thread'), staff get the usual conduct alert and the dispatcher is
--      told why. Clean -> guard_hold = null and the carrier is notified then (the notification the send skipped).
--   4. FAIL-OPEN, on purpose: if the file cannot be read (AI down, no key, timeout) the message is RELEASED and a row
--      with action 'unscanned' is filed for staff review. A sweep (cron, every 2 min) releases anything still held
--      after 3 minutes the same way. Owner can flip this later; a dead AI must not stop dispatchers sending BOLs.
-- Business paperwork (rate cons, BOLs, broker / shipper numbers on documents) is explicitly allowed by the AI prompt;
-- the typed-text rules never flagged a bare phone number either.
-- No new anon surface: svc_* are service_role only, everything else is app_private.

alter table app_private.dispatcher_messages add column if not exists guard_hold text;
alter table app_private.dispatcher_messages add column if not exists guard_text text;
alter table app_private.dispatcher_messages drop constraint if exists dispatcher_messages_guard_hold_chk;
alter table app_private.dispatcher_messages add constraint dispatcher_messages_guard_hold_chk
  check (guard_hold is null or guard_hold in ('pending', 'removed'));
create index if not exists dispatcher_messages_guard_pending on app_private.dispatcher_messages (created_at) where guard_hold = 'pending';

-- ---------------------------------------------------------------- config (url + shared secret, like wa_auto_config)
create table if not exists app_private.thread_guard_config (
  id int primary key default 1 check (id = 1), fn_url text not null, secret text not null, enabled boolean not null default true);
insert into app_private.thread_guard_config (id, fn_url, secret)
select 1, fn_base || '/functions/v1/thread-guard-scan', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
from app_private.dmail_config where id = 1
on conflict (id) do nothing;
revoke all on app_private.thread_guard_config from public, anon, authenticated;

-- ---------------------------------------------------------------- 1. hold on insert
create or replace function app_private.trg_thread_guard_hold()
returns trigger language plpgsql security definer
set search_path = app_private, public, pg_temp as $$
begin
  if new.sender_role = 'dispatcher' and new.attachments is not null
     and jsonb_typeof(new.attachments) = 'array' and jsonb_array_length(new.attachments) > 0
     and app_private.contact_guard_applies(new.sender_user)
     and coalesce((select enabled from app_private.thread_guard_config where id = 1), false) then
    new.guard_hold := 'pending';
  end if;
  return new;
end $$;
drop trigger if exists a2_thread_guard_hold on app_private.dispatcher_messages;
create trigger a2_thread_guard_hold before insert on app_private.dispatcher_messages
  for each row execute function app_private.trg_thread_guard_hold();

-- ---------------------------------------------------------------- 2. kick the scanner
create or replace function app_private.thread_guard_kick(p_id uuid)
returns void language plpgsql security definer
set search_path = app_private, public, pg_temp as $$
declare c record;
begin
  select * into c from app_private.thread_guard_config where id = 1;
  if not found or not c.enabled then return; end if;
  perform net.http_post(url := c.fn_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-guard-secret', c.secret),
    body := jsonb_build_object('id', p_id), timeout_milliseconds := 60000);
exception when others then null;   -- the sweep releases it if the kick never lands
end $$;

create or replace function app_private.trg_thread_guard_kick()
returns trigger language plpgsql security definer
set search_path = app_private, public, pg_temp as $$
begin
  if new.guard_hold = 'pending' then perform app_private.thread_guard_kick(new.id); end if;
  return null;
end $$;
drop trigger if exists zz_thread_guard_kick on app_private.dispatcher_messages;
create trigger zz_thread_guard_kick after insert on app_private.dispatcher_messages
  for each row execute function app_private.trg_thread_guard_kick();

-- ---------------------------------------------------------------- 3. finish (shared by the scanner and the sweep)
create or replace function app_private.thread_guard_finish(p_id uuid, p_text text, p_ai_verdict text, p_ai_reason text,
                                                           p_ok boolean, p_note text)
returns jsonb language plpgsql security definer
set search_path = app_private, public, pg_temp as $$
declare m record; v_rc text; v_label text; v_owner uuid; v_from text; v_reason text;
begin
  select * into m from app_private.dispatcher_messages where id = p_id for update;
  if not found then return jsonb_build_object('error', 'not found'); end if;
  if m.guard_hold is distinct from 'pending' then return jsonb_build_object('ok', true, 'already', m.guard_hold); end if;
  v_label := app_private.thread_att_label(m.attachments);

  v_rc := app_private.contact_guard_reason(nullif(btrim(coalesce(p_text, '')), ''));
  if v_rc is null and p_ai_verdict in ('contact', 'personal') then
    v_reason := left(regexp_replace(coalesce(nullif(btrim(p_ai_reason), ''), 'contact details in an attachment'), '[|\r\n]', ' ', 'g'), 160);
    v_rc := p_ai_verdict || '|' || lower(v_label) || ': ' || v_reason;
  end if;

  if v_rc is not null then
    update app_private.dispatcher_messages set guard_hold = 'removed', guard_text = left(p_text, 4000) where id = p_id;
    perform app_private.contact_guard_log(m.sender_user, 'thread', m.assignment_id::text,
      '[' || v_label || '] ' || coalesce(nullif(btrim(m.body), '') || ' — ', '') || coalesce(left(p_text, 1500), ''), v_rc, 'blocked');
    perform app_private.disp_notify(m.sender_user, 'dispatcher', 'dispatcher.thread', v_label || ' not delivered',
      app_private.contact_guard_msg(v_rc), '/app/agent/#dashboard', true);
    return jsonb_build_object('ok', true, 'result', 'removed', 'rule', v_rc);
  end if;

  update app_private.dispatcher_messages set guard_hold = null, guard_text = left(p_text, 4000) where id = p_id;
  if not p_ok then
    insert into app_private.contact_guard_hits(user_id, channel, target, body, category, reason, action)
    values (m.sender_user, 'thread', m.assignment_id::text,
            '[' || v_label || '] ' || coalesce(nullif(btrim(m.body), ''), '(no text)'),
            'media', left('could not be checked: ' || coalesce(p_note, 'no answer'), 300), 'unscanned');
  end if;
  -- the carrier notification dispatcher_thread_send skipped while the message was held
  select owner_user_id into v_owner from public.organizations where id = m.carrier_org_id;
  if v_owner is not null then
    v_from := coalesce((select full_name from app_private.dispatcher_profiles where user_id = m.sender_user), 'your dispatcher');
    perform app_private.disp_notify(v_owner, 'carrier', 'dispatcher.thread', 'Message from ' || v_from,
      left(coalesce(nullif(btrim(m.body), ''), v_label), 300), '/app/carrier/', true);
  end if;
  return jsonb_build_object('ok', true, 'result', case when p_ok then 'clear' else 'released_unscanned' end);
end $$;
revoke all on function app_private.thread_guard_finish(uuid, text, text, text, boolean, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- 4. the edge function's two calls (service_role only)
create or replace function public.svc_thread_guard_claim(p_secret text, p_id uuid)
returns jsonb language plpgsql security definer
set search_path = app_private, public, pg_temp as $$
declare m record;
begin
  if p_secret is null or p_secret is distinct from (select secret from app_private.thread_guard_config where id = 1) then
    return jsonb_build_object('error', 'forbidden');
  end if;
  select id, body, attachments, guard_hold into m from app_private.dispatcher_messages where id = p_id;
  if not found then return jsonb_build_object('error', 'not found'); end if;
  if m.guard_hold is distinct from 'pending' then return jsonb_build_object('ok', true, 'skip', true); end if;
  return jsonb_build_object('ok', true, 'id', m.id, 'body', m.body, 'attachments', m.attachments);
end $$;
revoke all on function public.svc_thread_guard_claim(text, uuid) from public, anon, authenticated;
grant execute on function public.svc_thread_guard_claim(text, uuid) to service_role;

create or replace function public.svc_thread_guard_done(p_secret text, p_id uuid, p_text text, p_ai_verdict text,
                                                        p_ai_reason text, p_ok boolean, p_note text)
returns jsonb language plpgsql security definer
set search_path = app_private, public, pg_temp as $$
begin
  if p_secret is null or p_secret is distinct from (select secret from app_private.thread_guard_config where id = 1) then
    return jsonb_build_object('error', 'forbidden');
  end if;
  return app_private.thread_guard_finish(p_id, p_text, p_ai_verdict, p_ai_reason, p_ok, p_note);
end $$;
revoke all on function public.svc_thread_guard_done(text, uuid, text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.svc_thread_guard_done(text, uuid, text, text, text, boolean, text) to service_role;

-- ---------------------------------------------------------------- 5. sweep: nothing stays held past 3 minutes
create or replace function app_private.thread_guard_sweep()
returns int language plpgsql security definer
set search_path = app_private, public, pg_temp as $$
declare r record; n int := 0;
begin
  for r in select id from app_private.dispatcher_messages
            where guard_hold = 'pending' and created_at < now() - interval '3 minutes' order by created_at limit 50 loop
    perform app_private.thread_guard_finish(r.id, null, null, null, false, 'scanner did not answer within 3 minutes');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function app_private.thread_guard_sweep() from public, anon, authenticated;
do $$ begin
  perform cron.unschedule('lb-thread-guard-sweep') where exists (select 1 from cron.job where jobname = 'lb-thread-guard-sweep');
  perform cron.schedule('lb-thread-guard-sweep', '*/2 * * * *', $c$select app_private.thread_guard_sweep();$c$);
end $$;

-- ---------------------------------------------------------------- 6. send: no carrier notification while held
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.dispatcher_thread_send(uuid, text, uuid, text, jsonb)'::regprocedure);
  if position('guard_hold' in v_def) > 0 then return; end if;   -- already patched
  v_new := replace(v_def, 'if v_role <> ''carrier'' and v_owner is not null then',
    'if v_role <> ''carrier'' and v_owner is not null and not exists (select 1 from app_private.dispatcher_messages hm where hm.id = v_id and hm.guard_hold is not null) then');
  if v_new = v_def then raise exception 'bl_disp_0647: dispatcher_thread_send anchor not found'; end if;
  execute v_new;
end $$;
revoke all on function public.dispatcher_thread_send(uuid, text, uuid, text, jsonb) from public, anon;
grant execute on function public.dispatcher_thread_send(uuid, text, uuid, text, jsonb) to authenticated;

-- ---------------------------------------------------------------- 7. list: a held / removed message is the sender's and staff's only
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.dispatcher_thread_list(uuid, integer)'::regprocedure);
  if position('guard_hold' in v_def) > 0 then return; end if;
  v_new := replace(v_def, '''dept'', m.sender_dept,', '''dept'', m.sender_dept, ''guard'', m.guard_hold,');
  v_new := replace(v_new, E'from (select * from app_private.dispatcher_messages dm\n               where dm.assignment_id = p_assignment',
    E'from (select * from app_private.dispatcher_messages dm\n               where (dm.guard_hold is null or dm.sender_user = auth.uid() or v_role = ''staff'') and (dm.assignment_id = p_assignment');
  v_new := replace(v_new, 'order by dm.created_at desc limit p_limit) m', ') order by dm.created_at desc limit p_limit) m');
  if v_new = v_def or position('''guard'', m.guard_hold' in v_new) = 0 or position('v_role = ''staff'') and (dm.assignment_id' in v_new) = 0 then
    raise exception 'bl_disp_0647: dispatcher_thread_list anchors not found';
  end if;
  execute v_new;
end $$;
revoke all on function public.dispatcher_thread_list(uuid, integer) from public, anon;
grant execute on function public.dispatcher_thread_list(uuid, integer) to authenticated;

-- ---------------------------------------------------------------- 8. carrier unread counts skip held messages
do $$
declare f text; v_def text; v_new text;
begin
  foreach f in array array['public.carrier_my_dispatcher', 'public.carrier_dispatcher_desk'] loop
    select pg_get_functiondef(p.oid) into v_def from pg_proc p where p.oid = (
      select min(p2.oid) from pg_proc p2 join pg_namespace n on n.oid = p2.pronamespace
       where n.nspname || '.' || p2.proname = f);
    if v_def is null or position('guard_hold' in v_def) > 0 then continue; end if;
    v_new := regexp_replace(v_def, '(m\.sender_role <> ''carrier'')', '\1 and m.guard_hold is null', 'g');
    if v_new <> v_def then execute v_new; end if;
  end loop;
end $$;
