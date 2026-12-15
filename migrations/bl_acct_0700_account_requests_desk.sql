-- bl_acct_0700 — Account requests desk: pause and close, end to end (14 Dec 2026)
--
-- Before this file a carrier's "Request pause" / "Request closure" (cc_request_account_action) only saved a row in
-- app_private.account_requests and dropped a staff notification pointing at /carriers. Nothing in Command Center listed
-- those rows, "done" (cc_resolve_account_request) never switched anything, no function ever set an account to closed,
-- so the 30-day reopen code (cc_reopen_account, account_close_sweep) could never run. A close request did not stop a
-- single reminder or dispatcher. And a completed deletion left the organization 'active' (one was still broker-visible).
--
-- This file:
--   1. account_requests: snapshot (what the account looked like when the carrier asked), prior (state before staff
--      acted, so a reopen restores it), withdrawn_at.
--   2. comm_holds: kind 'close' + account_request_id. The exit hold (bl_acct_0550) is moved into one core,
--      app_private.exit_hold_core, used by deletion (unchanged behaviour) and by close.
--   3. cc_request_account_action: same contract, snapshot saved, premium email (email_kit), link to the new desk.
--   4. cc_withdraw_account_request (carrier): "I changed my mind" from the portal.
--   5. cc_account_close_state (carrier): + open_requests, so the portal shows what is pending.
--   6. cc_account_requests_desk / cc_account_request_act (staff): the desk and its real actions —
--      pause (with an email worded for the carrier's own request), resume, close (30-day reopen window + exit hold),
--      decline, withdraw.
--   7. cc_resolve_account_request: refuses 'done' on a close request (that was the silent no-op).
--   8. cc_reopen_account: restores the account's previous visibility (it used to set broker_visible = true even for a
--      carrier that was never approved) and lifts the close hold.
--   9. account_close_sweep: link to the desk.
--  10. cc_account_deletion_process: a completed deletion closes the organizations and hides them from brokers.
--  11. Email catalog rows.
-- Existing data is NOT touched here except the staff notification links; hiding the already-erased organizations is
-- bl_acct_0700b (separate, owner runs it).

begin;

-- 1 ---------------------------------------------------------------------------------------------------------------
alter table app_private.account_requests
  add column if not exists snapshot jsonb,
  add column if not exists prior jsonb,
  add column if not exists withdrawn_at timestamptz;

-- 2 ---------------------------------------------------------------------------------------------------------------
alter table app_private.comm_holds
  add column if not exists account_request_id uuid references app_private.account_requests(id) on delete set null;
alter table app_private.comm_holds drop constraint if exists comm_holds_kind_check;
alter table app_private.comm_holds add constraint comm_holds_kind_check check (kind in ('deletion', 'close'));
create index if not exists comm_holds_account_request_idx on app_private.comm_holds(account_request_id) where account_request_id is not null;

-- The exit hold, for one person and the accounts they speak for. Body moved verbatim from on_account_deletion_requested
-- (bl_acct_0550); only the request reference, the hold kind and the staff link are parameters.
create or replace function app_private.exit_hold_core(p_kind text, p_del bigint, p_acc uuid, p_user uuid, p_email text,
  p_orgs uuid[], p_label text, p_link text)
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare v_orgs uuid[] := coalesce(p_orgs, '{}'); v_emails text[]; v_phones text[]; o uuid; a record;
  v_nl int; v_nb int; v_nmov int; v_nrp int := 0; v_na int := 0; v_tl int := 0; v_tb int := 0; v_tm int := 0;
  v_org_name text; v_first text; v_mail text; v_html text; v_txt text; v_list jsonb; v_lines text := '';
begin
  if p_kind not in ('deletion', 'close') then raise exception 'unknown hold kind %', p_kind; end if;

  select coalesce(array_agg(distinct e) filter (where e is not null and e <> ''), '{}') into v_emails from (
    select lower(btrim(p_email)) e
    union select lower(btrim(u.email)) from auth.users u where u.id = p_user
    union select lower(btrim(u.email)) from public.organization_memberships m join auth.users u on u.id = m.user_id
     where m.org_id = any(v_orgs) and m.status = 'active') s;
  select coalesce(array_agg(distinct ph) filter (where ph is not null), '{}') into v_phones from (
    select app_private.dial_e164(coalesce(p.phone, '')) ph from public.profiles p
     where p.id = p_user or p.id in (select m.user_id from public.organization_memberships m where m.org_id = any(v_orgs) and m.status = 'active')
    union select app_private.dial_e164(coalesce(u.raw_user_meta_data->>'phone', '')) from auth.users u
     where u.id = p_user or u.id in (select m.user_id from public.organization_memberships m where m.org_id = any(v_orgs) and m.status = 'active')) s;

  -- the hold goes in FIRST, so every trigger below (assignment → WhatsApp, etc.) already sees it
  if cardinality(v_orgs) = 0 then
    insert into app_private.comm_holds (kind, request_id, account_request_id, user_id, org_id, emails, phones, note)
    values (p_kind, p_del, p_acc, p_user, null, v_emails, v_phones, p_label);
  else
    insert into app_private.comm_holds (kind, request_id, account_request_id, user_id, org_id, emails, phones, note)
    select p_kind, p_del, p_acc, p_user, x, v_emails, v_phones, p_label from unnest(v_orgs) x;
  end if;

  -- Riley: nothing not yet dialled goes out to this account or its numbers
  update app_private.riley_call_plans
     set status = 'cancelled', error = 'Account closing — no calls.', closed_at = now(), updated_at = now()
   where status in ('planning','ready','scheduled') and (org_id = any(v_orgs) or to_number = any(v_phones));
  get diagnostics v_nrp = row_count;
  update app_private.riley_call_plans set followup_status = 'dismissed', updated_at = now()
   where followup_status in ('pending','thinking','proposed') and (org_id = any(v_orgs) or to_number = any(v_phones));

  -- anything already waiting in a queue (the guards only see new rows / status changes)
  update app_private.message_deliveries d
     set status = 'suppressed', failure_reason = 'carrier exit hold', meta = coalesce(d.meta, '{}'::jsonb) || jsonb_build_object('exit_hold', true), updated_at = now()
   where d.status in ('queued','scheduled')
     and coalesce(nullif(d.meta->>'preference_group', ''), (select c.preference_group from app_private.email_catalog c where c.key = d.template_key), '')
         not in ('account_critical','billing','staff_internal')
     and (d.recipient_user = p_user
       or d.recipient_user in (select m.user_id from public.organization_memberships m where m.org_id = any(v_orgs) and m.status = 'active')
       or lower(btrim(coalesce(d.recipient_email, ''))) = any(v_emails)
       or app_private.dial_e164(coalesce(d.recipient_phone, '')) = any(v_phones));
  update app_private.doc_sms_queue set status = 'skipped', reason = 'Account closing — no texts.', updated_at = now()
   where status in ('collecting','pending','ready') and (org_id = any(v_orgs) or user_id = p_user or to_number = any(v_phones));
  update app_private.wa_auto_outbox set status = 'skipped', note = 'Account closing — no messages.', updated_at = now()
   where status in ('pending','held') and carrier_org_id = any(v_orgs);
  update app_private.push_outbox set sent_at = now(), result = jsonb_build_object('skipped', 'carrier exit hold')
   where sent_at is null and (user_id = p_user or user_id in (select m.user_id from public.organization_memberships m where m.org_id = any(v_orgs) and m.status = 'active'));

  foreach o in array v_orgs loop
    select name into v_org_name from public.organizations where id = o;
    v_list := '[]'::jsonb;
    for a in select * from app_private.dispatcher_assignments where carrier_org_id = o and status in ('active','paused') loop
      update public.loads set status = 'withdrawn', expires_at = least(coalesce(expires_at, now()), now()),
             details = coalesce(details, '{}'::jsonb) || jsonb_build_object('withdrawn', jsonb_build_object('at', now(), 'by', null, 'by_role', 'LoadBoot', 'reason', 'Assignment ended by LoadBoot'))
       where source_type = 'dispatcher' and target_carrier_org = o and created_by = a.dispatcher_user_id and status = 'available';
      get diagnostics v_nl = row_count;

      with c as (
        update app_private.dispatcher_bookings
           set status = 'cancelled', cancel_reason = 'loadboot: carrier exit',
               decision_note = coalesce(nullif(decision_note, '') || ' · ', '') || 'Cancelled by LoadBoot: the assignment was ended.', updated_at = now()
         where carrier_org_id = o and dispatcher_user_id = a.dispatcher_user_id and status = 'pending_rc'
        returning id, load_id),
      l as (
        update public.loads l set status = 'cancelled',
               details = coalesce(l.details, '{}'::jsonb) || jsonb_build_object('cancelled', jsonb_build_object('at', now(), 'by_role', 'LoadBoot', 'reason', 'Assignment ended by LoadBoot'))
          from c where l.id = c.load_id and l.status = 'carrier_accepted'
        returning l.id)
      select count(*) into v_nb from c;
      select count(*) into v_nmov from app_private.dispatcher_bookings
       where carrier_org_id = o and dispatcher_user_id = a.dispatcher_user_id and status in ('rc_received','approved','dispatched','picked_up');

      update app_private.dispatcher_assignments
         set status = 'ended', ended_at = now(), end_reason = 'loadboot: carrier exit',
             contact_release_note = case when contact_released_at is not null then 'contact details withdrawn: assignment ended by LoadBoot' else contact_release_note end,
             contact_released_at = null, contact_released_by = null, updated_at = now()
       where id = a.id;

      insert into app_private.dispatcher_messages (assignment_id, carrier_org_id, sender_role, body)
      values (a.id, o, 'system', 'LoadBoot ended this assignment. Please do not contact this carrier again by any channel.');

      perform app_private.disp_notify(a.dispatcher_user_id, 'dispatcher', 'dispatcher.assignment.ended.carrier_exit',
        'Assignment ended by LoadBoot',
        'LoadBoot ended your assignment with ' || coalesce(v_org_name, 'this carrier') || '. Do not contact this carrier by any channel — if they reach out, forward it to LoadBoot. Details are in your e-mail.',
        '/app/agent/#dashboard', false);

      select coalesce(nullif(initcap(split_part(trim(dp.full_name), ' ', 1)), ''), 'there'), u.email into v_first, v_mail
        from auth.users u left join app_private.dispatcher_profiles dp on dp.user_id = u.id where u.id = a.dispatcher_user_id;
      if v_mail is not null then
        v_html := app_private.email_kit(jsonb_build_object(
          'eyebrow', jsonb_build_object('text', 'Assignment ended', 'tone', 'neutral'),
          'title', 'Your assignment with ' || coalesce(v_org_name, 'this carrier') || ' has ended',
          'intro_html', 'Hi ' || app_private.h_esc(v_first) || ' — LoadBoot has ended your dispatch assignment with <b>' || app_private.h_esc(coalesce(v_org_name, 'this carrier'))
                        || '</b>, effective today. This was LoadBoot''s decision and it is final. You do not need to do anything for this carrier.',
          'facts', jsonb_build_array(
            jsonb_build_object('k', 'Carrier', 'v', coalesce(v_org_name, '—')),
            jsonb_build_object('k', 'Assigned', 'v', to_char(coalesce(a.assigned_at, a.created_at), 'Mon FMDD, YYYY') || ' → ' || to_char(now(), 'Mon FMDD, YYYY')),
            jsonb_build_object('k', 'Assignment', 'v', 'Ended'),
            jsonb_build_object('k', 'Your posted loads', 'v', case when v_nl = 0 then 'None open' else v_nl || ' withdrawn from their board' end),
            jsonb_build_object('k', 'Bookings waiting on a rate con', 'v', case when v_nb = 0 then 'None' else v_nb || ' cancelled' end)),
          'card', jsonb_build_object('tone', 'warning', 'title', 'Do not contact this carrier', 'items', jsonb_build_array(
            'Do not call, text, WhatsApp or e-mail this carrier from any line — your own phone, a LoadBoot line, or anything else.',
            'This applies even if the carrier contacts you first. Do not reply; forward the message to LoadBoot by replying to this e-mail.',
            'Their documents, rate confirmations and contact details are no longer yours to use.')),
          'step', jsonb_build_object('label', 'Your next step', 'title', 'Keep working your other carriers',
            'text', 'This carrier no longer counts against you: the withdrawn posts and cancelled bookings are not held against your numbers or your trial. LoadBoot will assign you another carrier.'),
          'cta', jsonb_build_object('label', 'Open my workspace', 'url', 'https://loadboot.com/app/agent/'),
          'note', case when v_nmov > 0 then v_nmov || ' booking(s) already past the rate-con stage stay with LoadBoot dispatch — you will be told if anything is needed from you.' else '' end));
        v_txt := 'Hi ' || v_first || E',\n\nLoadBoot has ended your dispatch assignment with ' || coalesce(v_org_name, 'this carrier') || E', effective today.\n'
              || 'Posted loads withdrawn: ' || v_nl || '. Bookings waiting on a rate con cancelled: ' || v_nb || E'.\n\n'
              || E'Do not call, text, WhatsApp or e-mail this carrier from any line - even if they contact you first. Forward anything from them to LoadBoot by replying to this e-mail.\n\n'
              || E'This carrier no longer counts against you. LoadBoot will assign you another carrier.\n\nhttps://loadboot.com/app/agent/';
        begin
          perform app_private.sys_email(v_mail, 'dispatcher.assignment.ended.carrier_exit',
            'LoadBoot — your assignment with ' || coalesce(v_org_name, 'a carrier') || ' has ended', v_html, v_txt, 'exitend:' || a.id::text);
        exception when others then null; end;
      end if;

      perform app_private.disp_audit('dispatcher.assignment_ended', 'assignment', a.id::text, o, 'assignment ended by LoadBoot',
        jsonb_build_object('request_id', p_del, 'account_request_id', p_acc, 'hold_kind', p_kind,
          'posts_withdrawn', v_nl, 'bookings_cancelled', v_nb, 'moving_left', v_nmov));

      v_list := v_list || jsonb_build_object('assignment_id', a.id, 'dispatcher_user_id', a.dispatcher_user_id,
        'dispatcher', (select coalesce(dp.full_name, '') from app_private.dispatcher_profiles dp where dp.user_id = a.dispatcher_user_id),
        'ended_at', now(), 'posts_withdrawn', v_nl, 'bookings_cancelled', v_nb, 'moving_left', v_nmov, 'emailed_at', case when v_mail is not null then now() end);
      v_na := v_na + 1; v_tl := v_tl + v_nl; v_tb := v_tb + v_nb; v_tm := v_tm + v_nmov;
      v_lines := v_lines || E'\n• ' || coalesce(v_org_name, 'carrier') || ': dispatcher ' ||
                 coalesce((select dp.full_name from app_private.dispatcher_profiles dp where dp.user_id = a.dispatcher_user_id), '?') ||
                 ' released (' || v_nl || ' posts withdrawn, ' || v_nb || ' pending bookings cancelled' ||
                 case when v_nmov > 0 then ', ' || v_nmov || ' MOVING booking(s) left for a person' else '' end || ')';
    end loop;
    update app_private.comm_holds set actions = jsonb_build_object('at', now(), 'assignments', v_list, 'riley_cancelled', v_nrp)
     where org_id = o and ((p_del is not null and request_id = p_del) or (p_acc is not null and account_request_id = p_acc));
  end loop;
  if cardinality(v_orgs) = 0 then
    update app_private.comm_holds set actions = jsonb_build_object('at', now(), 'assignments', '[]'::jsonb, 'riley_cancelled', v_nrp)
     where org_id is null and ((p_del is not null and request_id = p_del) or (p_acc is not null and account_request_id = p_acc));
  end if;

  begin
    perform app_private.disp_notify(null, 'staff', 'account.exit_hold.applied',
      'Exit hold applied — ' || p_label,
      coalesce(p_email, 'A user') || ': nothing non-essential reaches this account any more (e-mail, texts, WhatsApp, push, Riley). '
      || cardinality(v_orgs) || ' account(s) held · ' || v_na || ' dispatcher assignment(s) ended · ' || v_tl || ' posts withdrawn · '
      || v_tb || ' pending bookings cancelled · ' || v_nrp || ' Riley plan(s) cancelled.'
      || case when v_tm > 0 then E'\nMOVING FREIGHT: ' || v_tm || ' booking(s) past the rate-con stage were left alone — handle by hand.' else '' end
      || v_lines,
      p_link, true);
  exception when others then null; end;

  return jsonb_build_object('ok', true, 'orgs', cardinality(v_orgs), 'assignments_ended', v_na, 'posts_withdrawn', v_tl,
    'bookings_cancelled', v_tb, 'moving_left', v_tm, 'riley_cancelled', v_nrp);
end $$;
revoke all on function app_private.exit_hold_core(text, bigint, uuid, uuid, text, uuid[], text, text) from public, anon, authenticated;

-- Deletion keeps its exact behaviour; the body now lives in the core.
create or replace function app_private.on_account_deletion_requested(p_request_id bigint)
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare r app_private.account_deletion_requests; v_orgs uuid[]; v jsonb;
begin
  select * into r from app_private.account_deletion_requests where id = p_request_id;
  if not found then return jsonb_build_object('error', 'request not found'); end if;
  if r.status <> 'requested' then return jsonb_build_object('error', 'request is ' || r.status); end if;
  if exists (select 1 from app_private.comm_holds where request_id = p_request_id) then
    return jsonb_build_object('ok', true, 'already_applied', true, 'summary', app_private.comm_hold_summary(p_request_id));
  end if;

  -- orgs this person speaks for: owned, or nobody else active (non-driver) on the account
  select coalesce(array_agg(distinct x.org_id), '{}') into v_orgs from (
    select o2.id org_id from public.organizations o2 where o2.owner_user_id = r.user_id
    union
    select m.org_id from public.organization_memberships m
     where m.user_id = r.user_id and m.status = 'active'
       and (m.member_role = 'owner' or not exists (select 1 from public.organization_memberships m2
             where m2.org_id = m.org_id and m2.status = 'active' and m2.user_id <> r.user_id and coalesce(m2.member_role, '') <> 'driver'))) x;

  v := app_private.exit_hold_core('deletion', p_request_id, null, r.user_id, r.email, v_orgs,
         'deletion request #' || p_request_id, '/app/command-center/#/deletions');
  return v || jsonb_build_object('summary', app_private.comm_hold_summary(p_request_id));
end $$;
revoke all on function app_private.on_account_deletion_requested(bigint) from public, anon, authenticated;

create or replace function app_private.comm_hold_summary_acc(p_acc uuid)
returns jsonb language sql stable security definer set search_path = app_private, public as $$
  select case when count(*) = 0 then jsonb_build_object('applied', false)
         else jsonb_build_object('applied', true, 'started_at', min(h.started_at),
           'lifted_at', max(h.lifted_at) filter (where h.lifted_at is not null),
           'live', bool_or(h.lifted_at is null), 'lifted_note', max(h.lifted_note),
           'holds', jsonb_agg(jsonb_build_object('org_id', h.org_id, 'org', (select o.name from public.organizations o where o.id = h.org_id),
                     'started_at', h.started_at, 'lifted_at', h.lifted_at, 'emails', cardinality(h.emails), 'phones', cardinality(h.phones),
                     'actions', h.actions) order by h.id)) end
    from app_private.comm_holds h where h.account_request_id = p_acc;
$$;
revoke all on function app_private.comm_hold_summary_acc(uuid) from public, anon, authenticated;

create or replace function app_private.comm_hold_lift_close(p_acc uuid, p_note text)
returns int language plpgsql security definer set search_path = app_private, public as $$
declare n int; v_name text;
begin
  if p_acc is null then return 0; end if;
  update app_private.comm_holds set lifted_at = now(), lifted_note = p_note where account_request_id = p_acc and lifted_at is null;
  get diagnostics n = row_count;
  if n > 0 then
    select o.name into v_name from app_private.account_requests r join public.organizations o on o.id = r.org_id where r.id = p_acc;
    begin
      perform app_private.disp_notify(null, 'staff', 'account.exit_hold.lifted',
        'Exit hold lifted — ' || coalesce(v_name, 'a carrier'),
        coalesce(v_name, 'The carrier') || ': ' || p_note || '. Messages to this account flow again. Dispatcher assignments were NOT restored — reassign manually if wanted.',
        '/app/command-center/#/account-requests', true);
    exception when others then null; end;
  end if;
  return n;
end $$;
revoke all on function app_private.comm_hold_lift_close(uuid, text) from public, anon, authenticated;

-- Facts about a carrier account at a point in time (stored with a request; shown on the desk).
create or replace function app_private.account_request_facts(p_org uuid)
returns jsonb language sql stable security definer set search_path = app_private, public as $$
  select app_private.close_blockers(p_org) || jsonb_build_object(
    'org_status', o.status, 'broker_visible', o.broker_visible,
    'dispatcher_assignments', (select count(*) from app_private.dispatcher_assignments a where a.carrier_org_id = p_org and a.status in ('active','paused')),
    'trips_total', (select count(*) from app_private.trips t where t.carrier_id = p_org),
    'settlements_total', (select count(*) from public.settlements s where s.carrier_id = p_org),
    'onboarding_stage', (select b.stage from app_private.carrier_onboarding b where b.carrier_id = p_org),
    'at', now())
  from public.organizations o where o.id = p_org;
$$;
revoke all on function app_private.account_request_facts(uuid) from public, anon, authenticated;

-- 3 ---------------------------------------------------------------------------------------------------------------
create or replace function public.cc_request_account_action(p_action text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare v_org uuid; v_name text; v_email text; v_first text; v_id uuid; v_label text; v_open uuid;
        v_b jsonb; v_blocked boolean; v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
        v_html text; v_txt text; v_card jsonb;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'not a carrier account' using errcode='42501'; end if;
  if p_action is null or p_action not in ('pause','close') then
    raise exception 'action must be pause or close' using errcode='22023';
  end if;

  select id into v_open from app_private.account_requests
   where org_id = v_org and action = p_action and status = 'open'
   order by created_at desc limit 1;
  if v_open is not null then
    return jsonb_build_object('ok', true, 'already_open', true, 'id', v_open);
  end if;

  select name into v_name from public.organizations where id = v_org;
  select email, nullif(split_part(btrim(coalesce(contact_name, '')), ' ', 1), '') into v_email, v_first from public.profiles where id = auth.uid();
  v_label := case p_action when 'pause' then 'Pause new load offers' else 'Close account' end;

  v_b := app_private.close_blockers(v_org);
  v_blocked := p_action = 'close'
    and ((v_b->>'open_trips')::int > 0 or (v_b->>'unpaid_settlements')::int > 0);

  -- bl_audit_0369: no silent auto-close. A close is always an open request that a person handles with the carrier.
  insert into app_private.account_requests(org_id, requested_by, action, reason, snapshot)
  values (v_org, auth.uid(), p_action, v_reason, app_private.account_request_facts(v_org))
  returning id into v_id;

  insert into app_private.notifications(recipient_role, channel, template_key, payload, status, sent_at)
  values ('staff','in_app','account.request',
    jsonb_build_object('title', v_label || ' requested — ' || coalesce(v_name,'a carrier'),
      'body', coalesce(v_reason, 'No reason given.')
              || case when v_blocked then '  BLOCKED: ' || (v_b->>'open_trips') || ' live trip(s), ' || (v_b->>'unpaid_settlements') || ' unpaid settlement(s).' else '' end,
      'tone', case when p_action = 'close' then 'urgent' else 'warning' end,
      'url', '/account-requests', 'request_id', v_id), 'sent', now());

  v_card := case
    when v_blocked then jsonb_build_object('tone', 'warning', 'title', 'Why we cannot close it straight away', 'items', jsonb_build_array(
      'You have ' || (v_b->>'open_trips') || ' load(s) still running.',
      'You have ' || (v_b->>'unpaid_settlements') || ' settlement(s) we still owe you.',
      'We will not switch your account off while a load is under way or while we owe you money. A person will settle both with you first.'))
    when p_action = 'pause' then jsonb_build_object('tone', 'info', 'title', 'What a pause means', 'items', jsonb_build_array(
      'You keep your account, documents and history.',
      'We stop sending you new load offers until you tell us to start again.',
      'A person confirms the pause with you. Nothing has changed yet.'))
    else jsonb_build_object('tone', 'info', 'title', 'What happens next', 'items', jsonb_build_array(
      'A person from our team will confirm with you before anything is switched off.',
      'Nothing has changed yet. Your account, documents and history are all still there.',
      'Once it is closed you have 30 days to reopen it yourself, with everything where you left it.'))
  end;
  v_html := app_private.email_kit(jsonb_build_object(
    'eyebrow', jsonb_build_object('text', 'Request received', 'tone', case when v_blocked then 'warning' else 'info' end),
    'title', case p_action when 'pause' then 'We have your pause request' else 'We have your request to close your account' end,
    'intro_html', 'Hi ' || app_private.h_esc(coalesce(v_first, 'there')) || ' — we received your request for <b>'
                  || app_private.h_esc(coalesce(v_name, 'your account')) || '</b>: ' || lower(v_label) || '.',
    'facts', jsonb_build_array(
      jsonb_build_object('k', 'Request', 'v', v_label),
      jsonb_build_object('k', 'Received', 'v', to_char(now() at time zone 'America/Chicago', 'Mon FMDD, YYYY HH12:MI AM') || ' CT'),
      jsonb_build_object('k', 'Your reason', 'v', coalesce(v_reason, 'Not given'))),
    'card', v_card,
    'step', jsonb_build_object('label', 'Changed your mind?', 'title', 'Cancel the request yourself',
      'text', 'Open the Account page in your carrier portal and press Cancel request, or reply to this email and we will drop it.'),
    'cta', jsonb_build_object('label', 'Open my account', 'url', 'https://loadboot.com/app/carrier/#account')));
  v_txt := 'Hi ' || coalesce(v_first, 'there') || E',\n\nWe received your request for ' || coalesce(v_name, 'your account') || ': ' || lower(v_label) || E'.\n\n'
        || case when v_blocked then 'We cannot close it straight away: you have ' || (v_b->>'open_trips') || ' load(s) still running and '
                  || (v_b->>'unpaid_settlements') || E' settlement(s) still unpaid. A person will settle both with you first.\n\n'
                else E'A person from our team picks this up and confirms with you. Nothing has changed yet.\n\n' end
        || E'Changed your mind? Open the Account page in your carrier portal and press Cancel request, or reply to this email.\n\nhttps://loadboot.com/app/carrier/#account';
  begin
    perform app_private.sys_email(v_email, 'account.request',
      case p_action when 'pause' then 'We have your pause request' else 'About closing your account' end,
      v_html, v_txt, 'accreq:' || v_id::text);
  exception when others then null; end;

  perform app_private.log_audit('account.request','carrier', v_org::text, v_org,
    v_label || ' requested', jsonb_build_object('action',p_action,'reason',v_reason,'blockers',v_b,'request_id',v_id));
  return jsonb_build_object('ok', true, 'id', v_id, 'action', p_action,
    'closed', false, 'blocked', v_blocked, 'blockers', v_b);
end $$;
revoke all on function public.cc_request_account_action(text, text) from public, anon;
grant execute on function public.cc_request_account_action(text, text) to authenticated;

-- 4 ---------------------------------------------------------------------------------------------------------------
create or replace function public.cc_withdraw_account_request(p_action text)
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare v_org uuid; r app_private.account_requests; v_name text;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'not a carrier account' using errcode='42501'; end if;
  update app_private.account_requests
     set status = 'withdrawn', withdrawn_at = now(), handled_at = now(),
         staff_note = coalesce(nullif(staff_note, '') || ' · ', '') || 'Cancelled by the carrier from the portal'
   where id = (select id from app_private.account_requests
                where org_id = v_org and action = p_action and status = 'open' order by created_at desc limit 1)
  returning * into r;
  if r.id is null then return jsonb_build_object('ok', true, 'nothing_open', true); end if;
  select name into v_name from public.organizations where id = v_org;
  insert into app_private.notifications(recipient_role, channel, template_key, payload, status, sent_at)
  values ('staff','in_app','account.request',
    jsonb_build_object('title', 'Request cancelled by the carrier — ' || coalesce(v_name, 'a carrier'),
      'body', 'They cancelled their ' || case r.action when 'pause' then 'pause' else 'close-account' end || ' request themselves. Nothing to do.',
      'tone', 'info', 'url', '/account-requests', 'request_id', r.id), 'sent', now());
  perform app_private.log_audit('account.request_withdrawn','carrier', v_org::text, v_org,
    r.action || ' request cancelled by the carrier', jsonb_build_object('request_id', r.id));
  return jsonb_build_object('ok', true, 'id', r.id, 'status', 'withdrawn');
end $$;
revoke all on function public.cc_withdraw_account_request(text) from public, anon;
grant execute on function public.cc_withdraw_account_request(text) to authenticated;

-- 5 ---------------------------------------------------------------------------------------------------------------
create or replace function public.cc_account_close_state()
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare v_org uuid; v_status text; r app_private.account_requests;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'not a carrier account' using errcode='42501'; end if;
  select status into v_status from public.organizations where id = v_org;
  select * into r from app_private.account_requests
   where org_id = v_org and action = 'close' and status = 'closed'
   order by created_at desc limit 1;
  return jsonb_build_object(
    'status', v_status,
    'closed', v_status = 'closed',
    'closed_at', r.effective_at,
    'reversible_until', r.reversible_until,
    'days_left', case when r.reversible_until is null then null
                      else greatest(0, ceil(extract(epoch from (r.reversible_until - now())) / 86400)::int) end,
    'blockers', app_private.close_blockers(v_org),
    'open_requests', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'action', q.action, 'created_at', q.created_at) order by q.created_at)
                                 from app_private.account_requests q where q.org_id = v_org and q.status = 'open'), '[]'::jsonb));
end $$;
revoke all on function public.cc_account_close_state() from public, anon;
grant execute on function public.cc_account_close_state() to authenticated;

-- 6 ---------------------------------------------------------------------------------------------------------------
create or replace function app_private.account_request_staff_can_view()
returns boolean language sql stable security definer set search_path = app_private, public as $$
  select public.has_global_permission('carriers.manage') or public.has_global_permission('carriers.approve')
      or public.has_global_permission('dispatch.manage') or public.has_global_permission('documents.review');
$$;
revoke all on function app_private.account_request_staff_can_view() from public, anon;
grant execute on function app_private.account_request_staff_can_view() to authenticated;

create or replace function public.cc_account_requests_desk(p_view text default 'open')
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare v_rows jsonb; v_sum jsonb; v_view text := coalesce(nullif(p_view, ''), 'open');
begin
  if not app_private.account_request_staff_can_view() then raise exception 'not authorized' using errcode='42501'; end if;
  if v_view not in ('open','closed','history','all') then raise exception 'unknown view' using errcode='22023'; end if;

  select coalesce(jsonb_agg(x order by (x->>'created_at') desc), '[]'::jsonb) into v_rows from (
    select jsonb_build_object(
      'id', r.id, 'action', r.action, 'status', r.status, 'reason', r.reason,
      'created_at', r.created_at, 'handled_at', r.handled_at, 'effective_at', r.effective_at,
      'reversible_until', r.reversible_until, 'reopened_at', r.reopened_at, 'withdrawn_at', r.withdrawn_at,
      'days_left', case when r.reversible_until is null then null
                        else greatest(0, ceil(extract(epoch from (r.reversible_until - now())) / 86400)::int) end,
      'age_hours', floor(extract(epoch from (now() - r.created_at)) / 3600)::int,
      'staff_note', r.staff_note,
      'handled_by', (select coalesce(nullif(hp.contact_name, ''), hp.email) from public.profiles hp where hp.id = r.handled_by),
      'snapshot', r.snapshot, 'prior', r.prior,
      'org_id', o.id, 'carrier', o.name, 'org_status', o.status, 'broker_visible', o.broker_visible,
      'dot_number', o.dot_number, 'mc_number', o.mc_number, 'org_created_at', o.created_at,
      'email', p.email, 'contact_name', p.contact_name, 'phone', p.phone,
      'email_confirmed_at', u.email_confirmed_at, 'last_sign_in_at', u.last_sign_in_at,
      'live', app_private.account_request_facts(o.id),
      'dispatchers', (select coalesce(jsonb_agg(coalesce(nullif(dp.full_name, ''), 'Dispatcher')), '[]'::jsonb)
                        from app_private.dispatcher_assignments a left join app_private.dispatcher_profiles dp on dp.user_id = a.dispatcher_user_id
                       where a.carrier_org_id = o.id and a.status in ('active','paused')),
      'same_name', (select coalesce(jsonb_agg(jsonb_build_object('org_id', o2.id, 'name', o2.name, 'status', o2.status,
                        'created_at', o2.created_at, 'email', p2.email, 'email_confirmed', u2.email_confirmed_at is not null,
                        'last_sign_in_at', u2.last_sign_in_at) order by o2.created_at), '[]'::jsonb)
                      from public.organizations o2 left join public.profiles p2 on p2.id = o2.owner_user_id left join auth.users u2 on u2.id = o2.owner_user_id
                     where o2.kind = 'carrier' and o2.id <> o.id
                       and (lower(btrim(o2.name)) = lower(btrim(o.name))
                         or (o.dot_number is not null and o2.dot_number = o.dot_number))),
      'other_requests', (select count(*) from app_private.account_requests r2 where r2.org_id = r.org_id and r2.id <> r.id),
      'exit_hold', app_private.comm_hold_summary_acc(r.id)
    ) x
    from app_private.account_requests r
    join public.organizations o on o.id = r.org_id
    left join public.profiles p on p.id = r.requested_by
    left join auth.users u on u.id = r.requested_by
    where v_view = 'all'
       or (v_view = 'open' and r.status = 'open')
       or (v_view = 'closed' and r.status = 'closed')
       or (v_view = 'history' and r.status in ('done','declined','withdrawn','reopened','final'))
    order by r.created_at desc
    limit 300) s;

  select jsonb_build_object(
    'open', count(*) filter (where status = 'open'),
    'open_close', count(*) filter (where status = 'open' and action = 'close'),
    'open_pause', count(*) filter (where status = 'open' and action = 'pause'),
    'blocked', count(*) filter (where status = 'open' and action = 'close'
                 and ((app_private.close_blockers(org_id)->>'open_trips')::int > 0 or (app_private.close_blockers(org_id)->>'unpaid_settlements')::int > 0)),
    'over_24h', count(*) filter (where status = 'open' and created_at < now() - interval '24 hours'),
    'closed_window', count(*) filter (where status = 'closed'),
    'handled_30d', count(*) filter (where status <> 'open' and coalesce(handled_at, created_at) > now() - interval '30 days'),
    'oldest_open_hours', floor(extract(epoch from (now() - min(created_at) filter (where status = 'open'))) / 3600)::int)
  into v_sum from app_private.account_requests;

  return jsonb_build_object('rows', v_rows, 'summary', v_sum);
end $$;
revoke all on function public.cc_account_requests_desk(text) from public, anon;
grant execute on function public.cc_account_requests_desk(text) to authenticated;

create or replace function public.cc_account_request_act(p_id uuid, p_act text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare r app_private.account_requests; o public.organizations; v_b jsonb; v_note text := nullif(btrim(coalesce(p_note, '')), '');
        v_email text; v_first text; v_html text; v_txt text; v_until timestamptz; v_hold jsonb; v_res jsonb;
begin
  if not app_private.account_request_staff_can_view() then raise exception 'not authorized' using errcode='42501'; end if;
  if p_act is null or p_act not in ('pause','resume','close','decline','withdraw') then
    raise exception 'unknown action' using errcode='22023';
  end if;
  select * into r from app_private.account_requests where id = p_id for update;
  if r.id is null then raise exception 'request not found' using errcode='22023'; end if;
  select * into o from public.organizations where id = r.org_id for update;
  select p.email, nullif(split_part(btrim(coalesce(p.contact_name, '')), ' ', 1), '') into v_email, v_first
    from public.profiles p where p.id = r.requested_by;
  v_email := coalesce(v_email, (select p.email from public.profiles p where p.id = o.owner_user_id));

  if p_act in ('pause','resume','close') and not public.has_global_permission('carriers.approve') then
    raise exception 'Only a person who can approve carriers can pause or close an account.' using errcode='42501';
  end if;

  -- decline / withdraw: an open request, recorded, nothing on the account changes
  if p_act in ('decline','withdraw') then
    if r.status <> 'open' then raise exception 'This request is already %.', r.status using errcode='22023'; end if;
    if p_act = 'decline' and v_note is null then raise exception 'Write why it is declined, so the carrier can be told.' using errcode='22023'; end if;
    update app_private.account_requests
       set status = case p_act when 'decline' then 'declined' else 'withdrawn' end,
           withdrawn_at = case when p_act = 'withdraw' then now() else withdrawn_at end,
           staff_note = coalesce(v_note, case when p_act = 'withdraw' then 'The carrier changed their mind' end),
           handled_by = auth.uid(), handled_at = now()
     where id = r.id;
    perform app_private.log_audit('account.request_resolved','carrier', r.org_id::text, r.org_id,
      r.action || ' -> ' || case p_act when 'decline' then 'declined' else 'withdrawn' end, jsonb_build_object('note', v_note, 'request_id', r.id));
    return jsonb_build_object('ok', true, 'id', r.id, 'status', case p_act when 'decline' then 'declined' else 'withdrawn' end);
  end if;

  -- pause: the carrier asked us to stop new offers
  if p_act = 'pause' then
    if r.action <> 'pause' or r.status <> 'open' then raise exception 'Only an open pause request can be applied.' using errcode='22023'; end if;
    if o.status = 'closed' then raise exception 'This account is closed.' using errcode='22023'; end if;
    update public.organizations set status = 'paused', updated_at = now() where id = o.id;
    update public.profiles pr set status = 'paused' from public.organization_memberships om
     where om.org_id = o.id and om.status = 'active' and pr.id = om.user_id and pr.role = 'carrier';
    update app_private.account_requests
       set status = 'done', effective_at = now(), handled_by = auth.uid(), handled_at = now(), staff_note = v_note,
           prior = jsonb_build_object('status', o.status, 'broker_visible', o.broker_visible)
     where id = r.id;
    -- same audit + event shape as cc_pause_carrier, so the portal and every listener see an ordinary pause
    perform app_private.log_audit('carrier.pause','carrier', o.id::text, null, 'pause (all): at the carrier''s request',
      jsonb_build_object('scope','all','reason','Paused at your request','request_id', r.id));
    perform app_private.emit_event('carrier.pause','carrier', o.id::text, jsonb_build_object('scope','all','reason','Paused at your request'));
    v_html := app_private.email_kit(jsonb_build_object(
      'eyebrow', jsonb_build_object('text', 'Paused as you asked', 'tone', 'info'),
      'title', 'Your account is paused',
      'intro_html', 'Hi ' || app_private.h_esc(coalesce(v_first, 'there')) || ' — as you asked, we have paused new load offers for <b>'
                    || app_private.h_esc(coalesce(o.name, 'your account')) || '</b>.',
      'card', jsonb_build_object('tone', 'info', 'title', 'While you are paused', 'items', jsonb_build_array(
        'We do not send you new load offers.',
        'Your account, documents, history and payment details all stay as they are.',
        'Anything already running or owed to you is handled as normal.')),
      'step', jsonb_build_object('label', 'Ready to come back?', 'title', 'Tell us and we switch offers back on',
        'text', 'Reply to this email or message us, and a person turns new offers back on for you.'),
      'cta', jsonb_build_object('label', 'Open my account', 'url', 'https://loadboot.com/app/carrier/#account')));
    v_txt := 'Hi ' || coalesce(v_first, 'there') || E',\n\nAs you asked, we have paused new load offers for ' || coalesce(o.name, 'your account')
          || E'. Your account, documents and history stay as they are.\n\nReady to come back? Reply to this email and a person turns offers back on.\n\nhttps://loadboot.com/app/carrier/#account';
    begin perform app_private.sys_email(v_email, 'account.pause_confirmed', 'Your LoadBoot account is paused, as you asked', v_html, v_txt, 'accpause:' || r.id::text);
    exception when others then null; end;
    begin perform app_private.notify_org(o.id, 'account.pause_confirmed', 'Account paused as you asked',
      'We stopped new load offers. Reply to our email when you want them back.', '/app/carrier/#account', 'info', 'accpause:' || r.id::text);
    exception when others then null; end;
    return jsonb_build_object('ok', true, 'id', r.id, 'status', 'done', 'org_status', 'paused');
  end if;

  -- resume: switch offers back on after a pause the carrier asked for
  if p_act = 'resume' then
    if r.action <> 'pause' or r.status <> 'done' or o.status <> 'paused' then
      raise exception 'Only a paused account from a pause request can be resumed here.' using errcode='22023';
    end if;
    v_res := public.cc_pause_carrier(o.id, 'resume', 'all', null);
    update app_private.account_requests
       set staff_note = coalesce(nullif(staff_note, '') || ' · ', '') || 'Resumed ' || to_char(now(), 'Mon FMDD, YYYY') || coalesce(': ' || v_note, '')
     where id = r.id;
    return jsonb_build_object('ok', true, 'id', r.id, 'status', 'done', 'org_status', 'active');
  end if;

  -- close: the real step. Never while a load is running or money is owed (bl_audit_0369).
  if r.action <> 'close' or r.status <> 'open' then raise exception 'Only an open close request can be actioned.' using errcode='22023'; end if;
  if o.status = 'closed' then raise exception 'This account is already closed.' using errcode='22023'; end if;
  v_b := app_private.close_blockers(o.id);
  if (v_b->>'open_trips')::int > 0 or (v_b->>'unpaid_settlements')::int > 0 then
    raise exception 'Not yet: % live trip(s) and % unpaid settlement(s). Settle both with the carrier first.',
      v_b->>'open_trips', v_b->>'unpaid_settlements' using errcode='LB021';
  end if;
  v_until := now() + interval '30 days';
  update app_private.account_requests
     set status = 'closed', effective_at = now(), reversible_until = v_until,
         handled_by = auth.uid(), handled_at = now(), staff_note = v_note,
         prior = jsonb_build_object('status', o.status, 'broker_visible', o.broker_visible)
   where id = r.id;
  -- a pause still waiting is answered by the close
  update app_private.account_requests set status = 'done', handled_by = auth.uid(), handled_at = now(),
         staff_note = 'Answered by the account closing'
   where org_id = o.id and action = 'pause' and status = 'open';
  -- the hold first, then the status change (its driver trigger already sees the hold)
  v_hold := app_private.exit_hold_core('close', null, r.id, r.requested_by, v_email, array[o.id],
              'account closed: ' || coalesce(o.name, 'carrier'), '/app/command-center/#/account-requests');
  update public.organizations set status = 'closed', broker_visible = false, updated_at = now() where id = o.id;

  v_html := app_private.email_kit(jsonb_build_object(
    'eyebrow', jsonb_build_object('text', 'Account closed', 'tone', 'neutral'),
    'title', 'Your LoadBoot account is closed',
    'intro_html', 'Hi ' || app_private.h_esc(coalesce(v_first, 'there')) || ' — as you asked, we have closed <b>'
                  || app_private.h_esc(coalesce(o.name, 'your account')) || '</b>. Thank you for the time you spent with us.',
    'facts', jsonb_build_array(
      jsonb_build_object('k', 'Closed on', 'v', to_char(now() at time zone 'America/Chicago', 'Mon FMDD, YYYY')),
      jsonb_build_object('k', 'You can reopen until', 'v', to_char(v_until at time zone 'America/Chicago', 'Mon FMDD, YYYY'))),
    'card', jsonb_build_object('tone', 'info', 'title', 'What closing means', 'items', jsonb_build_array(
      'You no longer get load offers, and brokers no longer see your company.',
      'Reminders and messages from us stop. Account and payment notices still reach you.',
      'Your documents and history are kept, so reopening puts everything back where it was.')),
    'step', jsonb_build_object('label', 'Changed your mind?', 'title', 'Reopen it yourself within 30 days',
      'text', 'Sign in to your carrier portal and press Reopen account on the Account page before the date above.'),
    'cta', jsonb_build_object('label', 'Reopen my account', 'url', 'https://loadboot.com/app/carrier/#account')));
  v_txt := 'Hi ' || coalesce(v_first, 'there') || E',\n\nAs you asked, we have closed ' || coalesce(o.name, 'your account') || E'.\n\n'
        || 'You can reopen it yourself until ' || to_char(v_until at time zone 'America/Chicago', 'Mon FMDD, YYYY')
        || E': sign in to your carrier portal and press Reopen account on the Account page. Your documents and history are kept until then.\n\nhttps://loadboot.com/app/carrier/#account';
  begin perform app_private.sys_email(v_email, 'account.closed', 'Your LoadBoot account is closed', v_html, v_txt, 'accclose:' || r.id::text);
  exception when others then null; end;

  perform app_private.log_audit('account.closed','carrier', o.id::text, o.id, 'account closed at the carrier''s request',
    jsonb_build_object('request_id', r.id, 'reversible_until', v_until, 'note', v_note, 'hold', v_hold));
  return jsonb_build_object('ok', true, 'id', r.id, 'status', 'closed', 'reversible_until', v_until, 'hold', v_hold);
end $$;
revoke all on function public.cc_account_request_act(uuid, text, text) from public, anon;
grant execute on function public.cc_account_request_act(uuid, text, text) to authenticated;

-- 7 ---------------------------------------------------------------------------------------------------------------
create or replace function public.cc_resolve_account_request(p_id uuid, p_status text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare r app_private.account_requests;
begin
  if not app_private.account_request_staff_can_view() then raise exception 'not authorized' using errcode='42501'; end if;
  if p_status not in ('done','declined','withdrawn') then
    raise exception 'status must be done, declined or withdrawn' using errcode='22023';
  end if;
  select * into r from app_private.account_requests where id = p_id;
  if r.id is null then raise exception 'request not found' using errcode='22023'; end if;
  -- bl_acct_0700: "done" used to mark a request handled without changing the account at all.
  if p_status = 'done' then
    raise exception 'Use the Account requests desk: Pause or Close changes the account; "done" alone changed nothing.' using errcode='22023';
  end if;
  return public.cc_account_request_act(p_id, case p_status when 'declined' then 'decline' else 'withdraw' end, p_note);
end $$;
revoke all on function public.cc_resolve_account_request(uuid, text, text) from public, anon;
grant execute on function public.cc_resolve_account_request(uuid, text, text) to authenticated;

-- 8 ---------------------------------------------------------------------------------------------------------------
create or replace function public.cc_reopen_account()
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare v_org uuid; r app_private.account_requests; v_email text; v_first text; v_name text; v_status text; v_vis boolean; v_html text;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'not a carrier account' using errcode='42501'; end if;
  select * into r from app_private.account_requests
   where org_id = v_org and action = 'close' and status = 'closed'
   order by created_at desc limit 1;
  if r.id is null then
    raise exception 'This account is not closed, so there is nothing to reopen.' using errcode='22023';
  end if;
  if r.reversible_until is not null and r.reversible_until < now() then
    raise exception 'The 30-day window to reopen this account ended on %. Contact hello@loadboot.com and a person will look at it.',
      to_char(r.reversible_until,'Mon DD, YYYY') using errcode='LB020';
  end if;

  -- bl_acct_0700: put the account back exactly as it was (it used to force broker_visible = true, which listed carriers
  -- that were never approved).
  v_status := coalesce(nullif(r.prior->>'status', 'closed'), 'active');
  v_vis := coalesce((r.prior->>'broker_visible')::boolean, false);
  update public.organizations set status = v_status, broker_visible = v_vis, updated_at = now() where id = v_org;
  update app_private.account_requests set status = 'reopened', reopened_at = now() where id = r.id;
  perform app_private.comm_hold_lift_close(r.id, 'the carrier reopened their account');

  select name into v_name from public.organizations where id = v_org;
  select email, nullif(split_part(btrim(coalesce(contact_name, '')), ' ', 1), '') into v_email, v_first from public.profiles where id = auth.uid();
  v_html := app_private.email_kit(jsonb_build_object(
    'eyebrow', jsonb_build_object('text', 'Welcome back', 'tone', 'success'),
    'title', 'Your account is open again',
    'intro_html', 'Hi ' || app_private.h_esc(coalesce(v_first, 'there')) || ' — <b>' || app_private.h_esc(coalesce(v_name, 'your account'))
                  || '</b> is open again. Everything is exactly where you left it: documents, history and preferences.',
    'cta', jsonb_build_object('label', 'Open my portal', 'url', 'https://loadboot.com/app/carrier/')));
  begin
    perform app_private.sys_email(v_email, 'account.reopened', 'Welcome back — your account is open again', v_html,
      'Your LoadBoot account is open again. Everything is where you left it. https://loadboot.com/app/carrier/',
      'accreopen:' || r.id::text || ':' || extract(epoch from now())::bigint::text);
  exception when others then null; end;

  insert into app_private.notifications(recipient_role, channel, template_key, payload, status, sent_at)
  values ('staff','in_app','account.reopened',
    jsonb_build_object('title','Account reopened — ' || coalesce(v_name,'a carrier'),
      'body','They came back within the 30-day window. Dispatcher assignments were not restored. Worth a call to find out what nearly lost them.',
      'tone','success','url','/account-requests','request_id', r.id), 'sent', now());

  perform app_private.log_audit('account.reopened','carrier', v_org::text, v_org, 'carrier reopened their own account', jsonb_build_object('request_id', r.id));
  return jsonb_build_object('ok', true, 'status', v_status);
end $$;
revoke all on function public.cc_reopen_account() from public, anon;
grant execute on function public.cc_reopen_account() to authenticated;

-- 9 ---------------------------------------------------------------------------------------------------------------
create or replace function app_private.account_close_sweep()
returns int language plpgsql security definer set search_path = app_private, public as $$
declare n int := 0;
begin
  with done as (
    update app_private.account_requests
       set status = 'final'
     where action = 'close' and status = 'closed'
       and reversible_until is not null and reversible_until < now()
    returning org_id)
  select count(*) into n from done;
  if n > 0 then
    insert into app_private.notifications(recipient_role, channel, template_key, payload, status, sent_at)
    values ('staff','in_app','account.close_final',
      jsonb_build_object('title', n || ' closed account(s) passed the 30-day window',
        'body','The reopen window has expired. The account stays closed and its data is still held — erase it only through a deletion request.',
        'tone','warning','url','/account-requests'), 'sent', now());
  end if;
  return n;
end $$;
revoke all on function app_private.account_close_sweep() from public, anon, authenticated;

-- 10 --------------------------------------------------------------------------------------------------------------
do $do$
declare d text; a text := '-- 7) close the login.'; n int;
begin
  d := pg_get_functiondef('public.cc_account_deletion_process(bigint,text,text)'::regprocedure);
  n := (length(d) - length(replace(d, a, ''))) / length(a);
  if n <> 1 then raise exception 'bl_acct_0700: deletion anchor found % times', n; end if;
  d := replace(d, a,
    '-- bl_acct_0700: an erased account must not stay listed to brokers or matchable.' || E'\n'
    || '  update public.organizations set status = ''closed'', broker_visible = false, updated_at = now()' || E'\n'
    || '   where owner_user_id = r.user_id and kind <> ''internal'' and status is distinct from ''closed'';' || E'\n'
    || '  get diagnostics n = row_count; v_done := v_done || jsonb_build_object(''orgs_closed'', n);' || E'\n'
    || '  ' || a);
  execute d;
end $do$;

-- staff notifications already raised for pause/close requests point at the desk now
update app_private.notifications set payload = payload || jsonb_build_object('url', '/account-requests')
 where template_key in ('account.request','account.reopened','account.close_final') and payload->>'url' = '/carriers';

-- 11 --------------------------------------------------------------------------------------------------------------
insert into app_private.email_catalog (key, name, purpose, class, audience_role, trigger_type, trigger_source, cadence,
  preference_group, unsub_allowed, cc_deep_link, status, send_mode)
values ('account.pause_confirmed', 'Pause confirmed (carrier asked)', 'Confirms a pause the carrier asked for: new offers stopped, how to come back',
  'T', 'carrier', 'manual', 'public.cc_account_request_act', 'per request', 'account_critical', false, '#/account-requests', 'live', 'live')
on conflict (key) do nothing;
update app_private.email_catalog set cc_deep_link = '#/account-requests', updated_at = now()
 where key in ('account.request','account.closed','account.reopened','account.pause_confirmed');
update app_private.email_catalog set trigger_source = 'public.cc_account_request_act', updated_at = now() where key = 'account.closed';

commit;

-- Verify (expect: anon SECDEF names unchanged vs docs/audit-2026-09/anon-secdef-baseline.md; new functions not anon):
-- select has_function_privilege('anon','public.cc_account_requests_desk(text)','execute'),
--        has_function_privilege('anon','public.cc_account_request_act(uuid,text,text)','execute'),
--        has_function_privilege('anon','public.cc_withdraw_account_request(text)','execute');   -- all false
