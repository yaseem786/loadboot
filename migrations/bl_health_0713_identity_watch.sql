-- bl_health_0713 · Carrier Account Health engine, Phase 7: identity watch -> verification hold
--
-- The policy (row hold_verification, already published on carrier-health-policy.html) says: "Your FMCSA contact details or
-- bank details changed, or the same phone, email or bank appears on another MC. We confirm it is really you, then it lifts."
-- Until now nothing opened that hold. This file adds the three detectors and the staff decision:
--
--   1. FMCSA contact change. The daily census refresh (fmcsa_snapshot_collect, data.transportation.gov az4n-8mr2) now also
--      keeps phone, cell phone, email, mailing address and company officer, and refreshes every 7 days instead of 30.
--      app_private.carrier_identity_baseline keeps the last contact LoadBoot saw from THAT source. The first snapshot only
--      sets the baseline (no event); a later email / phone / physical-address change opens an event + verification hold.
--      Snapshots written by other code (SAFER / QCMobile at sign-up) are ignored, so a format difference between two
--      sources can never look like a change.
--   2. Bank change. bl_pay_0672 already keeps brokers on the live bank until staff verify a new account. Now the same
--      pending change also opens a verification hold on NEW BOOKINGS (account-takeover case: a hijacked login re-routes pay
--      and books loads). When staff verify or reject the bank (cc_verify_payment_profile), the event resolves by itself.
--   3. Shared identifier. A new own-bank account (routing + account) already used by another carrier org -> event + hold.
--      The same FMCSA phone or email on another carrier org -> event for staff REVIEW only, no hold: dispatch services and
--      family fleets share a phone/email legitimately (setting identity_watch.shared_contact = 'review'; 'hold' turns it on).
--
-- A verification hold is a hold, not a penalty: 0 points, the gate (bl_health_0712) already blocks new bookings while an
-- active verification_hold exists. Loads already booked continue. It is automatic (security), not a ladder step, so no
-- human approval is needed to START it; a person lifts it: cc_health_identity_decide (verified -> lifts once no other
-- hold-type event is open; fraud -> hold stays, staff issue the Critical "Fraud & identity" item from Carrier 360).
-- Existing data at apply time is NOT held: a review-only scan files today's shared banks for staff to look at.
--
-- Carrier page: cc_my_account_health gains 'fmcsa' = the public FMCSA record LoadBoot reads (Phase 7 "public FMCSA data
-- panel"), with the contact on file and the note that a change starts a short identity check.
-- Emails (CLAUDE.md §6): health.verification_hold (SMS on), health.verification_cleared - both account_critical.
-- New public function: cc_health_identity_decide - revoked from public, anon; authenticated only. Anon list unchanged.
--
-- Anchor patches (fmcsa_snapshot_collect, fmcsa_snapshot_queue differ staging vs prod; anchors checked in BOTH on
-- 15 Dec 2026; cc_health_queue / cc_my_account_health come from 0704/0711 first). Each skips itself when already applied.

-- ---------------------------------------------------------------- 0 · patch helper (session only)
create or replace function pg_temp.lb_patch(p_fn regprocedure, p_anchor text, p_new text, p_marker text, p_tag text)
returns void language plpgsql as $h$
declare d text; k int;
begin
  d := pg_get_functiondef(p_fn);
  if position(p_marker in d) > 0 then raise notice 'bl_health_0713: % already applied', p_tag; return; end if;
  k := (length(d) - length(replace(d, p_anchor, ''))) / length(p_anchor);
  if k <> 1 then raise exception 'bl_health_0713: % anchor found % times in %', p_tag, k, p_fn; end if;
  execute replace(d, p_anchor, p_new);
end $h$;

-- ---------------------------------------------------------------- 1 · settings (policy v1 is still a draft until release)
update app_private.health_policy_version
   set settings = settings || jsonb_build_object('identity_watch', jsonb_build_object(
         'contact_change', 'hold', 'bank_change', 'hold', 'shared_bank', 'hold', 'shared_contact', 'review',
         'refresh_days', 7, 'review_business_days', 1))
 where version = 1 and not (settings ? 'identity_watch');

-- ---------------------------------------------------------------- 2 · tables
create table if not exists app_private.carrier_identity_baseline (
  org_id     uuid primary key references public.organizations(id) on delete cascade,
  email      text,
  phone      text,
  address    text,
  source     text not null default 'socrata-backfill',
  seen_at    timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists app_private.identity_watch_events (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  kind            text not null check (kind in ('fmcsa_contact_change','bank_change','shared_bank','shared_contact')),
  field           text,                      -- email | phone | address | bank
  old_value       text,                      -- FMCSA values are public record; bank only as ..last4
  new_value       text,
  other_org_id    uuid references public.organizations(id) on delete set null,
  holds           boolean not null default true,
  action_id       uuid references app_private.health_actions(id) on delete set null,
  status          text not null default 'open' check (status in ('open','verified','fraud','resolved')),
  detected_at     timestamptz not null default now(),
  decided_by      uuid,
  decided_at      timestamptz,
  decision_method text,
  decision_note   text
);
create index if not exists identity_watch_events_org_idx on app_private.identity_watch_events(org_id, status);
create unique index if not exists identity_watch_events_open_uq
  on app_private.identity_watch_events(org_id, kind, coalesce(field, ''), coalesce(other_org_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status = 'open';

alter table app_private.carrier_identity_baseline enable row level security;
alter table app_private.identity_watch_events enable row level security;
revoke all on app_private.carrier_identity_baseline, app_private.identity_watch_events from public, anon, authenticated;

-- ---------------------------------------------------------------- 3 · helpers
create or replace function app_private.idw_phone(p text) returns text language sql immutable as $$
  select nullif(right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10), '')
$$;
create or replace function app_private.idw_email(p text) returns text language sql immutable as $$
  select nullif(lower(trim(coalesce(p, ''))), '')
$$;
create or replace function app_private.idw_addr(p text) returns text language sql immutable as $$
  select nullif(trim(regexp_replace(upper(coalesce(p, '')), '[^A-Z0-9]+', ' ', 'g')), '')
$$;
create or replace function app_private.idw_digits(p text) returns text language sql immutable as $$
  select nullif(regexp_replace(coalesce(p, ''), '\D', '', 'g'), '')
$$;
revoke all on function app_private.idw_phone(text), app_private.idw_email(text), app_private.idw_addr(text),
  app_private.idw_digits(text) from public, anon, authenticated;

-- carrier, real (not demo / store-review)
create or replace function app_private.idw_watched(p_org uuid) returns boolean
language sql stable security definer set search_path = app_private, public as $$
  select exists (select 1 from public.organizations o where o.id = p_org and o.kind = 'carrier' and not coalesce(o.is_demo, false))
     and not app_private.is_demo_org(p_org)
$$;
revoke all on function app_private.idw_watched(uuid) from public, anon, authenticated;

-- the carrier-facing sentence for one event (never says "fraud")
create or replace function app_private.idw_detail(p_kind text, p_field text) returns text language sql immutable as $$
  select case p_kind
    when 'fmcsa_contact_change' then 'The ' || case p_field when 'email' then 'email' when 'phone' then 'phone number'
                                                          else 'address' end
         || ' on your FMCSA record changed. We confirm the change was made by you'
    when 'bank_change' then 'A new bank account was added for your payments. We confirm it was added by you'
    when 'shared_bank' then 'The bank account on your profile is also used by another carrier account. We confirm it is yours'
    else 'The phone or email on your FMCSA record is also used by another carrier account. We confirm it is yours' end
$$;
revoke all on function app_private.idw_detail(text, text) from public, anon, authenticated;

-- open one event (deduped) and, when it holds, the org's ONE verification hold. Returns the event id.
create or replace function app_private.health_identity_open(p_org uuid, p_kind text, p_field text, p_old text, p_new text,
  p_other uuid default null, p_hold boolean default true) returns uuid
language plpgsql security definer set search_path = app_private, public as $f$
declare v_ev uuid; v_act uuid; v_new_act boolean := false; v_detail text := app_private.idw_detail(p_kind, p_field);
begin
  select id into v_ev from app_private.identity_watch_events
   where org_id = p_org and kind = p_kind and coalesce(field, '') = coalesce(p_field, '')
     and coalesce(other_org_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(p_other, '00000000-0000-0000-0000-000000000000'::uuid)
     and status = 'open';
  if v_ev is not null then
    update app_private.identity_watch_events set new_value = coalesce(p_new, new_value) where id = v_ev;
    return v_ev;
  end if;
  insert into app_private.identity_watch_events(org_id, kind, field, old_value, new_value, other_org_id, holds)
  values (p_org, p_kind, p_field, p_old, p_new, p_other, coalesce(p_hold, true)) returning id into v_ev;

  if coalesce(p_hold, true) then
    select id into v_act from app_private.health_actions
     where org_id = p_org and level = 'verification_hold' and status = 'active' order by created_at limit 1;
    if v_act is null then
      insert into app_private.health_actions(org_id, level, status, scope, facts, policy_version, automated, effective_at)
      values (p_org, 'verification_hold', 'active', '{}'::jsonb,
              jsonb_build_object('detail', v_detail, 'reason', v_detail, 'source', 'identity_watch', 'events', jsonb_build_array(v_ev)),
              (app_private.health_policy_current()->>'version')::int, true, now())
      returning id into v_act;
      v_new_act := true;
    else
      update app_private.health_actions
         set facts = facts || jsonb_build_object('detail', v_detail,
                       'events', coalesce(facts->'events', '[]'::jsonb) || jsonb_build_array(v_ev))
       where id = v_act;
    end if;
    update app_private.identity_watch_events set action_id = v_act where id = v_ev;
    begin perform app_private.health_refresh(p_org); exception when others then null; end;
    perform app_private.health_notify(p_org, 'health.verification_hold', 'We are confirming a change on your account',
      jsonb_build_object('eyebrow', jsonb_build_object('text', 'Verification hold', 'tone', 'warning'),
        'title', 'We are confirming a change on your account',
        'intro', 'This is a safety check, not a penalty: no points come off your Account Health Rating. New bookings pause until a person confirms the change. Loads already booked continue and are paid.',
        'facts', jsonb_build_array(jsonb_build_object('k', 'What changed', 'v', v_detail || '.'),
                                   jsonb_build_object('k', 'We aim to finish', 'v', 'within 1 business day')),
        'step', jsonb_build_object('title', 'Your next step', 'text', 'Answer our call or email. We contact you on the details we had on file before the change. If you did not make this change, reply at once.'),
        'cta', jsonb_build_object('label', 'Open Account Health', 'url', 'https://loadboot.com/app/carrier/#health')),
      'Verification hold: we are confirming a change', v_detail || '. New bookings pause until it is confirmed.', 'urgent',
      'hidw:' || v_ev);
  end if;
  perform app_private.log_audit('health.identity_event', 'org', p_org::text, p_org,
    p_kind || coalesce(' ' || p_field, '') || case when coalesce(p_hold, true) then ' -> verification hold' else ' (review)' end,
    jsonb_build_object('event', v_ev, 'action', v_act, 'other_org', p_other), null);
  return v_ev;
end $f$;
revoke all on function app_private.health_identity_open(uuid, text, text, text, text, uuid, boolean) from public, anon, authenticated;

-- lift the verification hold once no hold-type event is open. Returns true when it lifted.
create or replace function app_private.health_identity_release(p_org uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = app_private, public as $f$
declare a record; v_any boolean := false;
begin
  if exists (select 1 from app_private.identity_watch_events where org_id = p_org and status in ('open','fraud') and holds) then
    return false;
  end if;
  for a in select * from app_private.health_actions where org_id = p_org and level = 'verification_hold'
              and status = 'active' and coalesce(facts->>'source', '') = 'identity_watch' for update loop
    update app_private.health_actions set status = 'lifted', lifted_at = now(), lift_reason = p_reason where id = a.id;
    v_any := true;
  end loop;
  if v_any then
    begin perform app_private.health_refresh(p_org); exception when others then null; end;
    perform app_private.health_notify(p_org, 'health.verification_cleared', 'Verification complete: you can book again',
      jsonb_build_object('eyebrow', jsonb_build_object('text', 'Verified', 'tone', 'success'),
        'title', 'Thank you, the change is confirmed',
        'intro', 'The verification hold is lifted. You can book new loads again. Nothing was added to your Account Health.',
        'facts', jsonb_build_array(jsonb_build_object('k', 'Result', 'v', p_reason)),
        'cta', jsonb_build_object('label', 'Open Account Health', 'url', 'https://loadboot.com/app/carrier/#health')),
      'Verification complete', 'The hold is lifted. You can book new loads again.', 'success',
      'hidwc:' || p_org || ':' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISS'));
    perform app_private.log_audit('health.identity_release', 'org', p_org::text, p_org, p_reason, null, null);
  end if;
  return v_any;
end $f$;
revoke all on function app_private.health_identity_release(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- 4 · detector 1+3a: FMCSA contact (census snapshot)
create or replace function app_private.trg_identity_watch_fmcsa() returns trigger
language plpgsql security definer set search_path = app_private, public as $f$
declare s jsonb := coalesce(app_private.health_policy_current()->'settings'->'identity_watch', '{}'::jsonb);
  b record; v_email text; v_phone text; v_addr text; o record; v_hold_ch boolean; v_hold_sh boolean;
begin
  if new.fmcsa_snapshot is null or coalesce(new.fmcsa_snapshot->>'source', '') <> 'socrata-backfill'
     or coalesce((new.fmcsa_snapshot->>'notFound')::boolean, false) then return null; end if;
  if not app_private.idw_watched(new.carrier_id) then return null; end if;
  v_email := app_private.idw_email(new.fmcsa_snapshot->>'email');
  v_phone := app_private.idw_phone(new.fmcsa_snapshot->>'phone');
  v_addr  := app_private.idw_addr(new.fmcsa_snapshot->>'physicalAddress');
  if v_email is null and v_phone is null then return null; end if;   -- snapshot from before the contact fields: no baseline yet
  v_hold_ch := coalesce(s->>'contact_change', 'hold') = 'hold';
  v_hold_sh := coalesce(s->>'shared_contact', 'review') = 'hold';
  begin
    select * into b from app_private.carrier_identity_baseline where org_id = new.carrier_id for update;
    if not found then
      insert into app_private.carrier_identity_baseline(org_id, email, phone, address) values (new.carrier_id, v_email, v_phone, v_addr);
    else
      if v_email is not null and b.email is not null and v_email <> b.email then
        perform app_private.health_identity_open(new.carrier_id, 'fmcsa_contact_change', 'email', b.email, v_email, null, v_hold_ch); end if;
      if v_phone is not null and b.phone is not null and v_phone <> b.phone then
        perform app_private.health_identity_open(new.carrier_id, 'fmcsa_contact_change', 'phone', b.phone, v_phone, null, v_hold_ch); end if;
      if v_addr is not null and b.address is not null and v_addr <> b.address then
        perform app_private.health_identity_open(new.carrier_id, 'fmcsa_contact_change', 'address', b.address, v_addr, null, v_hold_ch); end if;
      update app_private.carrier_identity_baseline
         set email = coalesce(v_email, email), phone = coalesce(v_phone, phone), address = coalesce(v_addr, address), updated_at = now()
       where org_id = new.carrier_id;
    end if;
    -- shared phone / email with another real carrier
    for o in select x.org_id, case when x.email = v_email then 'email' else 'phone' end f
               from app_private.carrier_identity_baseline x
              where x.org_id <> new.carrier_id and app_private.idw_watched(x.org_id)
                and ((v_email is not null and x.email = v_email) or (v_phone is not null and x.phone = v_phone)) loop
      perform app_private.health_identity_open(new.carrier_id, 'shared_contact', o.f, null,
        case o.f when 'email' then v_email else v_phone end, o.org_id, v_hold_sh);
    end loop;
  exception when others then
    perform app_private.log_audit('health.identity_watch_error', 'org', new.carrier_id::text, new.carrier_id, 'fmcsa: ' || sqlerrm, null, null);
  end;
  return null;
end $f$;
revoke all on function app_private.trg_identity_watch_fmcsa() from public, anon, authenticated;
drop trigger if exists trg_identity_watch_fmcsa on app_private.carrier_safety;
create trigger trg_identity_watch_fmcsa after insert or update of fmcsa_snapshot on app_private.carrier_safety
  for each row execute function app_private.trg_identity_watch_fmcsa();

-- ---------------------------------------------------------------- 5 · detector 2+3b: bank change / shared bank
create or replace function app_private.trg_identity_watch_bank() returns trigger
language plpgsql security definer set search_path = app_private, public as $f$
declare s jsonb := coalesce(app_private.health_policy_current()->'settings'->'identity_watch', '{}'::jsonb);
  v_acct text := app_private.idw_digits(new.account_number); v_rout text := app_private.idw_digits(new.routing_number);
  v_pending boolean; v_changed boolean; o record; v_n int;
begin
  if not app_private.idw_watched(new.org_id) then return null; end if;
  v_changed := tg_op = 'INSERT' or old.account_number is distinct from new.account_number or old.routing_number is distinct from new.routing_number;
  v_pending := new.bank_live is not null and v_acct is not null
    and (new.bank_live->>'account_number' is distinct from new.account_number or new.bank_live->>'routing_number' is distinct from new.routing_number);
  begin
    if v_pending and v_changed then
      perform app_private.health_identity_open(new.org_id, 'bank_change', 'bank', '..' || right(coalesce(new.bank_live->>'account_number', ''), 4),
        '..' || right(v_acct, 4), null, coalesce(s->>'bank_change', 'hold') = 'hold');
    elsif not v_pending then
      update app_private.identity_watch_events
         set status = 'resolved', decided_at = now(), decision_method = 'payment_profile_review',
             decision_note = case when tg_op = 'UPDATE' and old.bank_live is distinct from new.bank_live
                                  then 'New bank verified by LoadBoot (payment profile review)'
                                  else 'Bank change not accepted; the previous verified account stays (payment profile review)' end
       where org_id = new.org_id and kind = 'bank_change' and status = 'open';
      get diagnostics v_n = row_count;
      if v_n > 0 then perform app_private.health_identity_release(new.org_id, 'Your bank change was reviewed by LoadBoot.'); end if;
    end if;
    if v_changed and v_acct is not null and v_rout is not null then
      for o in select distinct p.org_id from app_private.org_payment_profiles p
                where p.org_id <> new.org_id and app_private.idw_watched(p.org_id)
                  and ((app_private.idw_digits(p.account_number) = v_acct and app_private.idw_digits(p.routing_number) = v_rout)
                    or (app_private.idw_digits(p.bank_live->>'account_number') = v_acct and app_private.idw_digits(p.bank_live->>'routing_number') = v_rout)) loop
        perform app_private.health_identity_open(new.org_id, 'shared_bank', 'bank', null, '..' || right(v_acct, 4), o.org_id,
          coalesce(s->>'shared_bank', 'hold') = 'hold');
      end loop;
    end if;
  exception when others then
    perform app_private.log_audit('health.identity_watch_error', 'org', new.org_id::text, new.org_id, 'bank: ' || sqlerrm, null, null);
  end;
  return null;
end $f$;
revoke all on function app_private.trg_identity_watch_bank() from public, anon, authenticated;
drop trigger if exists trg_identity_watch_bank on app_private.org_payment_profiles;
create trigger trg_identity_watch_bank after insert or update of account_number, routing_number, bank_live on app_private.org_payment_profiles
  for each row execute function app_private.trg_identity_watch_bank();

-- ---------------------------------------------------------------- 6 · staff decision
create or replace function public.cc_health_identity_decide(p_event uuid, p_decision text, p_method text, p_note text) returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
declare e record; v_lifted boolean := false;
begin
  if not public.has_global_permission('carriers.approve') then raise exception 'not authorized' using errcode = '42501'; end if;
  if p_decision not in ('verified', 'fraud') then raise exception 'decision must be verified or fraud' using errcode = '22023'; end if;
  if p_method not in ('called_old_number', 'emailed_old_address', 'documents', 'video_call', 'other') then
    raise exception 'Say how you checked: called the old number, emailed the old address, documents, video call or other' using errcode = '22023'; end if;
  if length(trim(coalesce(p_note, ''))) < 15 then raise exception 'Write what you checked (at least 15 characters)' using errcode = '22023'; end if;
  select * into e from app_private.identity_watch_events where id = p_event and status = 'open' for update;
  if not found then raise exception 'Open identity check not found' using errcode = '22023'; end if;
  update app_private.identity_watch_events
     set status = p_decision, decided_by = auth.uid(), decided_at = now(), decision_method = p_method, decision_note = trim(p_note)
   where id = e.id;
  if p_decision = 'verified' then
    v_lifted := app_private.health_identity_release(e.org_id, 'A LoadBoot team member confirmed the change with you.');
  end if;
  perform app_private.log_audit('health.identity_decide', 'org', e.org_id::text, e.org_id,
    e.kind || ' ' || p_decision || ' (' || p_method || '): ' || trim(p_note), jsonb_build_object('event', e.id, 'lifted', v_lifted), null);
  return jsonb_build_object('ok', true, 'id', e.id, 'status', p_decision, 'hold_lifted', v_lifted,
    'still_open', (select count(*) from app_private.identity_watch_events where org_id = e.org_id and status = 'open'),
    'next', case when p_decision = 'fraud' then 'The verification hold stays. Issue the Critical "Fraud & identity" item from Carrier 360 -> Issue item.' end);
end $f$;
revoke all on function public.cc_health_identity_decide(uuid, text, text, text) from public, anon;
grant execute on function public.cc_health_identity_decide(uuid, text, text, text) to authenticated;

-- ---------------------------------------------------------------- 7 · work queue: one row per open identity check
select pg_temp.lb_patch('public.cc_health_queue(uuid)'::regprocedure,
  E'    union all\n    select ''hold'', h.org_id',
  E'    union all\n    -- bl_health_0713 identity checks (target 1 business day)\n'
  || E'    select case when iw.holds then ''identity'' else ''identity_review'' end, iw.org_id, iw.id,\n'
  || E'           case iw.kind when ''fmcsa_contact_change'' then ''FMCSA '' || iw.field || '' changed''\n'
  || E'                        when ''bank_change'' then ''New bank account (pending)''\n'
  || E'                        when ''shared_bank'' then ''Bank shared with '' || coalesce((select name from public.organizations where id = iw.other_org_id), ''another carrier'')\n'
  || E'                        else ''FMCSA '' || iw.field || '' shared with '' || coalesce((select name from public.organizations where id = iw.other_org_id), ''another carrier'') end\n'
  || E'           || case when iw.holds then '' - bookings held'' else '' - review only'' end,\n'
  || E'           concat_ws('' -> '', iw.old_value, iw.new_value), app_private.health_add_business_days(iw.detected_at, 1), null::uuid,\n'
  || E'           ''Confirm on the details from BEFORE the change (old FMCSA phone/email), never on the new ones.''\n'
  || E'      from app_private.identity_watch_events iw where iw.status = ''open''\n'
  || E'    union all\n    select ''hold'', h.org_id',
  'bl_health_0713 identity checks', 'queue identity rows');
select pg_temp.lb_patch('public.cc_health_queue(uuid)'::regprocedure,
  'cross join lateral jsonb_array_elements(h.holds) e',
  'cross join lateral jsonb_array_elements(h.holds) e where e.value->>''kind'' <> ''verification'' /* bl_health_0713 */',
  'e.value->>''kind'' <> ''verification''', 'queue hold rows');

-- ---------------------------------------------------------------- 8 · carrier page: public FMCSA record panel
create or replace function app_private.health_fmcsa_panel(p_org uuid) returns jsonb
language sql stable security definer set search_path = app_private, public as $$
  select case when cs.carrier_id is null then null else jsonb_build_object(
    'legal_name', coalesce(cs.fmcsa_snapshot->>'legalName', cs.fmcsa_snapshot->>'legal_name'),
    'dba_name', cs.fmcsa_snapshot->>'dbaName',
    'dot', coalesce(cs.dot_number, cs.fmcsa_snapshot->>'dotNumber'), 'mc', coalesce(cs.mc_number, cs.fmcsa_snapshot->>'mcNumber'),
    'authority', cs.authority_status, 'registration', cs.fmcsa_snapshot->>'registrationStatus',
    'safety_rating', coalesce(cs.safety_rating, cs.fmcsa_snapshot->>'safetyRating'),
    'out_of_service', coalesce(cs.out_of_service, false), 'registered_since', cs.registered_since,
    'power_units', cs.power_units, 'drivers', coalesce(cs.driver_count, nullif(cs.fmcsa_snapshot->>'drivers', '')::int),
    'phone', cs.fmcsa_snapshot->>'phone', 'email', cs.fmcsa_snapshot->>'email',
    'address', cs.fmcsa_snapshot->>'physicalAddress', 'mcs150_date', cs.fmcsa_snapshot->>'mcs150Date',
    'checked_at', coalesce((cs.fmcsa_snapshot->>'fetched_at')::timestamptz, cs.last_checked),
    'source', 'FMCSA public record (data.transportation.gov)',
    'note', 'This is what FMCSA shows about your company. If something is wrong, update it with FMCSA (MCS-150). When your FMCSA phone, email or address changes, LoadBoot confirms the change with you before new bookings, to protect your account from identity theft.')
  end
  from (select 1) one left join app_private.carrier_safety cs on cs.carrier_id = p_org
$$;
revoke all on function app_private.health_fmcsa_panel(uuid) from public, anon, authenticated;

select pg_temp.lb_patch('public.cc_my_account_health(uuid)'::regprocedure,
  E'''policy'', v_policy,',
  E'''policy'', v_policy, ''fmcsa'', app_private.health_fmcsa_panel(v_org) /* bl_health_0713 */,',
  'health_fmcsa_panel', 'carrier fmcsa panel');

-- a hold (verification or compliance) must never sit under "No risk to your booking"
do $p$ declare d text := pg_get_functiondef('public.cc_my_account_health(uuid)'::regprocedure); k1 int; k2 int;
  a1 text := E'  v_band_text := case h->>''band''\n';
  a2 text := E'''Booking is on hold or about to be. Respond within the deadline shown.'' end;';
begin
  if position('bl_health_0713 hold text' in d) > 0 then raise notice 'bl_health_0713: band text already applied'; return; end if;
  k1 := (length(d) - length(replace(d, a1, ''))) / length(a1); k2 := (length(d) - length(replace(d, a2, ''))) / length(a2);
  if k1 <> 1 or k2 <> 1 then raise exception 'bl_health_0713: band text anchors found %/% times', k1, k2; end if;
  d := replace(d, a1, E'  v_band_text := case when jsonb_array_length(coalesce(h->''holds'', ''[]''::jsonb)) > 0 /* bl_health_0713 hold text */\n'
                   || E'    then ''New bookings are on hold until the item below is cleared. A hold costs no points.'' else case h->>''band''\n');
  d := replace(d, a2, E'''Booking is on hold or about to be. Respond within the deadline shown.'' end end;');
  execute d;
end $p$;
-- the headline under a verification hold: nothing to "fix", a person confirms the change
select pg_temp.lb_patch('public.cc_my_account_health(uuid)'::regprocedure,
  E'|| ''. It lifts as soon as this is fixed.''',
  E'|| case when h->''holds''->0->>''kind'' = ''verification'' then ''. It lifts once we confirm the change with you.'' /* bl_health_0713 verif headline */ else ''. It lifts as soon as this is fixed.'' end',
  'bl_health_0713 verif headline', 'verification headline');

-- ---------------------------------------------------------------- 9 · census refresh keeps the contact, every 7 days
select pg_temp.lb_patch('app_private.fmcsa_snapshot_collect()'::regprocedure,
  E'''registrationStatus'', case when',
  E'''phone'', nullif(c->>''phone'',''''), ''cellPhone'', nullif(c->>''cell_phone'',''''), ''email'', nullif(lower(c->>''email_address''),''''),\n'
  || E'      ''mailingAddress'', nullif(concat_ws('', '', nullif(c->>''carrier_mailing_street'',''''), nullif(concat_ws('', '', nullif(c->>''carrier_mailing_city'',''''), nullif(c->>''carrier_mailing_state'','''')),''''), nullif(c->>''carrier_mailing_zip'','''')),''''),\n'
  || E'      ''companyOfficer'', nullif(c->>''company_officer_1'',''''), /* bl_health_0713 contact */\n'
  || E'      ''registrationStatus'', case when',
  'bl_health_0713 contact', 'collect contact fields');
select pg_temp.lb_patch('app_private.fmcsa_snapshot_queue(integer)'::regprocedure,
  E'< now() - interval ''30 days'')',
  E'< now() - interval ''7 days'') /* bl_health_0713 identity watch */',
  'bl_health_0713 identity watch', 'queue every 7 days');

-- ---------------------------------------------------------------- 10 · email catalog (CLAUDE.md §6)
insert into app_private.email_catalog as c
  (key, name, purpose, class, audience_role, trigger_type, trigger_source, cadence, cap_note, stop_condition,
   preference_group, unsub_allowed, status, cc_deep_link, owner_note, sms_enabled, sms_text)
values
  ('health.verification_hold', 'Account Health: verification hold', 'FMCSA contact, bank account or a shared bank changed/appeared: new bookings pause until a person confirms it is the carrier. No points.',
   'T', 'carrier', 'event', 'app_private.health_identity_open (identity watch triggers)', 'per check', 'one per check', 'n/a - transactional', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0713).', true, 'LoadBoot: we are confirming a change on your carrier account. New bookings pause until then. Details: https://loadboot.com/app/carrier/#health'),
  ('health.verification_cleared', 'Account Health: verification complete', 'The identity check was confirmed by a person; the verification hold is lifted.',
   'T', 'carrier', 'event', 'app_private.health_identity_release (cc_health_identity_decide, bank review)', 'per check', 'one per check', 'n/a - transactional', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0713).', false, null)
on conflict (key) do update set
  name = excluded.name, purpose = excluded.purpose, class = excluded.class, audience_role = excluded.audience_role,
  trigger_type = excluded.trigger_type, trigger_source = excluded.trigger_source, cadence = excluded.cadence,
  cap_note = excluded.cap_note, stop_condition = excluded.stop_condition, preference_group = excluded.preference_group,
  unsub_allowed = excluded.unsub_allowed, status = excluded.status, cc_deep_link = excluded.cc_deep_link,
  owner_note = excluded.owner_note, sms_enabled = excluded.sms_enabled, sms_text = excluded.sms_text, updated_at = now();

-- ---------------------------------------------------------------- 11 · today's data: review only, never a hold
do $$ declare r record; begin
  for r in select a.org_id, b.org_id other, right(app_private.idw_digits(a.account_number), 4) l4
             from app_private.org_payment_profiles a join app_private.org_payment_profiles b
               on b.org_id <> a.org_id
              and app_private.idw_digits(b.account_number) = app_private.idw_digits(a.account_number)
              and app_private.idw_digits(b.routing_number) = app_private.idw_digits(a.routing_number)
            where app_private.idw_digits(a.account_number) is not null
              and app_private.idw_watched(a.org_id) and app_private.idw_watched(b.org_id) loop
    perform app_private.health_identity_open(r.org_id, 'shared_bank', 'bank', null, '..' || r.l4, r.other, false);
  end loop;
end $$;
