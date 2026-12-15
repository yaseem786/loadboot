-- bl_health_0714 · Identity watch: a bank OR factoring change holds booking ONLY when it is the carrier's one pay method
--
-- Owner decision 15 Dec 2026 (after bl_health_0713): "Naya bank account -> booking bhi hold. ya factoring change karny pe
-- hold ho jay. agr en dono mn se koi ak cheez change ki to dosri alternative k tor pe show ho broker ko ... lekin agr ta he
-- ak bank ya factoring phr hold ho jay."
--
-- Rule (recomputed on every save of the payment profile, app_private.health_paywatch):
--   * bank change pending   = own account/routing differ from bank_live (bl_pay_0672 keeps brokers on bank_live).
--   * factoring change pending = a verified factor's remit-to edit waiting for staff (bl_pay_0671, remit_verified=false),
--     a release requested on a verified NOA (bl_pay_0672), or a NEW NOA pending after an earlier verified one (switch of
--     factor). A carrier's very first factoring setup is not a "change" (same as the first bank).
--   * bank intact = a live own bank with no change pending. factor intact = verified NOA + verified remit-to, no change
--     pending.
--   * a pending change HOLDS new bookings only when the OTHER method is not intact (the carrier has one method, or both are
--     changing). With the other method intact: no hold, the event is a staff review row ("other pay method still verified").
--     The flag follows the other method live: the other one starts changing -> this one starts holding too; it is verified
--     again -> the hold lifts.
--   * what the broker is shown does NOT change here: the changed method's LAST VERIFIED details stay (bl_pay_0671/0672) and
--     the factor applies exactly as today (UCC 9-406). Swapping a direct broker over to the factor (or a factored broker
--     over to the own bank) is a separate owner decision - see claude/HEALTH-ENGINE-PROGRESS.md.
--
-- New event kind factoring_change. Replaces app_private.trg_identity_watch_bank (same trigger name, more columns) and
-- app_private.health_identity_open (the hold half moves to app_private.health_identity_hold so a flag flip can use it).
-- Needs bl_health_0713. app_private only + the queue patch: anon SECURITY DEFINER list unchanged.

-- ---------------------------------------------------------------- 0 · patch helper (session only)
create or replace function pg_temp.lb_patch(p_fn regprocedure, p_anchor text, p_new text, p_marker text, p_tag text)
returns void language plpgsql as $h$
declare d text; k int;
begin
  d := pg_get_functiondef(p_fn);
  if position(p_marker in d) > 0 then raise notice 'bl_health_0714: % already applied', p_tag; return; end if;
  k := (length(d) - length(replace(d, p_anchor, ''))) / length(p_anchor);
  if k <> 1 then raise exception 'bl_health_0714: % anchor found % times in %', p_tag, k, p_fn; end if;
  execute replace(d, p_anchor, p_new);
end $h$;

-- ---------------------------------------------------------------- 1 · settings + kind
update app_private.health_policy_version
   set settings = jsonb_set(settings, '{identity_watch}', coalesce(settings->'identity_watch', '{}'::jsonb)
                    || '{"factoring_change": "hold", "pay_change_holds_only_if_single_method": true}'::jsonb)
 where version = 1 and not coalesce(settings->'identity_watch' ? 'factoring_change', false);

alter table app_private.identity_watch_events drop constraint if exists identity_watch_events_kind_check;
alter table app_private.identity_watch_events add constraint identity_watch_events_kind_check
  check (kind in ('fmcsa_contact_change','bank_change','factoring_change','shared_bank','shared_contact'));

create or replace function app_private.idw_detail(p_kind text, p_field text) returns text language sql immutable as $$
  select case p_kind
    when 'fmcsa_contact_change' then 'The ' || case p_field when 'email' then 'email' when 'phone' then 'phone number'
                                                          else 'address' end
         || ' on your FMCSA record changed. We confirm the change was made by you'
    when 'bank_change' then 'A new bank account was added for your payments. We confirm it was added by you'
    when 'factoring_change' then 'Your factoring payment details changed. We confirm the change was made by you'
    when 'shared_bank' then 'The bank account on your profile is also used by another carrier account. We confirm it is yours'
    else 'The phone or email on your FMCSA record is also used by another carrier account. We confirm it is yours' end
$$;
revoke all on function app_private.idw_detail(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- 2 · the hold half, reusable
create or replace function app_private.health_identity_hold(p_org uuid, p_ev uuid) returns uuid
language plpgsql security definer set search_path = app_private, public as $f$
declare e record; v_act uuid; v_detail text;
begin
  select * into e from app_private.identity_watch_events where id = p_ev;
  v_detail := app_private.idw_detail(e.kind, e.field);
  select id into v_act from app_private.health_actions
   where org_id = p_org and level = 'verification_hold' and status = 'active' order by created_at limit 1;
  if v_act is null then
    insert into app_private.health_actions(org_id, level, status, scope, facts, policy_version, automated, effective_at)
    values (p_org, 'verification_hold', 'active', '{}'::jsonb,
            jsonb_build_object('detail', v_detail, 'reason', v_detail, 'source', 'identity_watch', 'events', jsonb_build_array(p_ev)),
            (app_private.health_policy_current()->>'version')::int, true, now())
    returning id into v_act;
  else
    update app_private.health_actions
       set facts = facts || jsonb_build_object('detail', v_detail,
                     'events', coalesce(facts->'events', '[]'::jsonb) || jsonb_build_array(p_ev))
     where id = v_act;
  end if;
  update app_private.identity_watch_events set action_id = v_act, holds = true where id = p_ev;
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
    'hidw:' || p_ev);
  return v_act;
end $f$;
revoke all on function app_private.health_identity_hold(uuid, uuid) from public, anon, authenticated;

create or replace function app_private.health_identity_open(p_org uuid, p_kind text, p_field text, p_old text, p_new text,
  p_other uuid default null, p_hold boolean default true) returns uuid
language plpgsql security definer set search_path = app_private, public as $f$
declare v_ev uuid; v_act uuid;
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
  values (p_org, p_kind, p_field, p_old, p_new, p_other, false) returning id into v_ev;
  if coalesce(p_hold, true) then v_act := app_private.health_identity_hold(p_org, v_ev); end if;
  perform app_private.log_audit('health.identity_event', 'org', p_org::text, p_org,
    p_kind || coalesce(' ' || p_field, '') || case when coalesce(p_hold, true) then ' -> verification hold' else ' (review)' end,
    jsonb_build_object('event', v_ev, 'action', v_act, 'other_org', p_other), null);
  return v_ev;
end $f$;
revoke all on function app_private.health_identity_open(uuid, text, text, text, text, uuid, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------- 3 · one recompute for both pay methods
create or replace function app_private.health_paywatch(p_org uuid) returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
declare s jsonb := coalesce(app_private.health_policy_current()->'settings'->'identity_watch', '{}'::jsonb);
  p record; v_bank_has boolean; v_bank_pend boolean; v_fac_pend boolean; v_bank_ok boolean; v_fac_ok boolean;
  v_single boolean := coalesce((s->>'pay_change_holds_only_if_single_method')::boolean, true);
  e record; v_want boolean; v_n int; v_fac_old text; v_fac_new text;
begin
  if not app_private.idw_watched(p_org) then return null; end if;
  select * into p from app_private.org_payment_profiles where org_id = p_org;
  if not found then return null; end if;

  v_bank_has  := p.bank_live is not null and coalesce(p.bank_live->>'account_number', '') <> '';
  v_bank_pend := v_bank_has and app_private.idw_digits(p.account_number) is not null
                 and (p.bank_live->>'account_number' is distinct from p.account_number or p.bank_live->>'routing_number' is distinct from p.routing_number);
  v_fac_pend  := (p.factor_verified_remit is not null and coalesce(p.factor_details->>'remit_verified', '') = 'false')
              or (p.release_requested_at is not null)
              or (coalesce(p.factoring_noa, false) and p.noa_status = 'pending'
                  and exists (select 1 from app_private.factoring_noa_reviews r where r.org_id = p_org and r.action in ('verified', 'release_confirmed')));
  v_bank_ok   := v_bank_has and not v_bank_pend;
  v_fac_ok    := coalesce(p.factoring_noa, false) and p.noa_status = 'verified' and p.factor_verified_remit is not null and not v_fac_pend;

  -- bank change
  if v_bank_pend then
    v_want := coalesce(s->>'bank_change', 'hold') = 'hold' and (not v_single or not v_fac_ok);
    perform app_private.health_identity_open(p_org, 'bank_change', 'bank', '..' || right(p.bank_live->>'account_number', 4),
      '..' || right(app_private.idw_digits(p.account_number), 4), null, v_want);
  else
    update app_private.identity_watch_events
       set status = 'resolved', decided_at = now(), decision_method = 'payment_profile_review',
           decision_note = case when p.bank_live->>'account_number' = p.account_number and coalesce((p.bank_live->>'verified')::boolean, false)
                                     and coalesce((p.bank_live->>'live_at')::timestamptz, 'epoch') >= detected_at
                                then 'New bank verified by LoadBoot (payment profile review)'
                                else 'Bank change closed; the verified account stays (payment profile review)' end
     where org_id = p_org and kind = 'bank_change' and status = 'open';
  end if;

  -- factoring change
  if v_fac_pend then
    v_want := coalesce(s->>'factoring_change', 'hold') = 'hold' and (not v_single or not v_bank_ok);
    v_fac_old := coalesce(p.factoring_company, 'factor') || coalesce(' ..' || right(p.factor_verified_remit->>'account_number', 4), '');
    v_fac_new := case when p.release_requested_at is not null then 'release requested'
                      when p.noa_status = 'pending' then 'new NOA: ' || coalesce(p.factoring_company, '?')
                      else 'remit-to ..' || right(coalesce(p.factor_details->>'account_number', p.factor_details->'remit'->>'account_number', ''), 4) end;
    perform app_private.health_identity_open(p_org, 'factoring_change', 'factoring', v_fac_old, v_fac_new, null, v_want);
  else
    update app_private.identity_watch_events
       set status = 'resolved', decided_at = now(), decision_method = 'payment_profile_review',
           decision_note = 'Factoring change reviewed by LoadBoot (NOA / remit-to / release decision)'
     where org_id = p_org and kind = 'factoring_change' and status = 'open';
  end if;

  -- the flag follows the OTHER method, live (both directions)
  for e in select * from app_private.identity_watch_events where org_id = p_org and status = 'open' and kind in ('bank_change', 'factoring_change') loop
    v_want := case e.kind
      when 'bank_change' then coalesce(s->>'bank_change', 'hold') = 'hold' and (not v_single or not v_fac_ok)
      else coalesce(s->>'factoring_change', 'hold') = 'hold' and (not v_single or not v_bank_ok) end;
    if v_want and not e.holds then
      perform app_private.health_identity_hold(p_org, e.id);
    elsif not v_want and e.holds then
      update app_private.identity_watch_events set holds = false where id = e.id;
    end if;
  end loop;

  perform app_private.health_identity_release(p_org, 'Your payment details were reviewed by LoadBoot.');
  return jsonb_build_object('bank_pending', v_bank_pend, 'factor_pending', v_fac_pend, 'bank_ok', v_bank_ok, 'factor_ok', v_fac_ok);
end $f$;
revoke all on function app_private.health_paywatch(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- 4 · the trigger: paywatch + shared bank (kept from 0713)
create or replace function app_private.trg_identity_watch_bank() returns trigger
language plpgsql security definer set search_path = app_private, public as $f$
declare s jsonb := coalesce(app_private.health_policy_current()->'settings'->'identity_watch', '{}'::jsonb);
  v_acct text := app_private.idw_digits(new.account_number); v_rout text := app_private.idw_digits(new.routing_number);
  v_changed boolean; o record;
begin
  if not app_private.idw_watched(new.org_id) then return null; end if;
  v_changed := tg_op = 'INSERT' or old.account_number is distinct from new.account_number or old.routing_number is distinct from new.routing_number;
  begin
    perform app_private.health_paywatch(new.org_id);
    if v_changed and v_acct is not null and v_rout is not null then
      for o in select distinct x.org_id from app_private.org_payment_profiles x
                where x.org_id <> new.org_id and app_private.idw_watched(x.org_id)
                  and ((app_private.idw_digits(x.account_number) = v_acct and app_private.idw_digits(x.routing_number) = v_rout)
                    or (app_private.idw_digits(x.bank_live->>'account_number') = v_acct and app_private.idw_digits(x.bank_live->>'routing_number') = v_rout)) loop
        perform app_private.health_identity_open(new.org_id, 'shared_bank', 'bank', null, '..' || right(v_acct, 4), o.org_id,
          coalesce(s->>'shared_bank', 'hold') = 'hold');
      end loop;
    end if;
  exception when others then
    perform app_private.log_audit('health.identity_watch_error', 'org', new.org_id::text, new.org_id, 'pay: ' || sqlerrm, null, null);
  end;
  return null;
end $f$;
revoke all on function app_private.trg_identity_watch_bank() from public, anon, authenticated;
drop trigger if exists trg_identity_watch_bank on app_private.org_payment_profiles;
create trigger trg_identity_watch_bank after insert or update of account_number, routing_number, bank_live,
  factoring_noa, noa_status, factor_details, factor_verified_remit, release_requested_at on app_private.org_payment_profiles
  for each row execute function app_private.trg_identity_watch_bank();

-- ---------------------------------------------------------------- 5 · work queue wording
select pg_temp.lb_patch('public.cc_health_queue(uuid)'::regprocedure,
  E'when ''bank_change'' then ''New bank account (pending)''',
  E'when ''bank_change'' then ''New bank account (pending)''\n'
  || E'                        when ''factoring_change'' then ''Factoring change (pending)'' /* bl_health_0714 */',
  'bl_health_0714', 'queue factoring title');
select pg_temp.lb_patch('public.cc_health_queue(uuid)'::regprocedure,
  E'|| case when iw.holds then '' - bookings held'' else '' - review only'' end',
  E'|| case when iw.holds then '' - bookings held''\n'
  || E'                     when iw.kind in (''bank_change'', ''factoring_change'') then '' - no hold (other pay method still verified)''\n'
  || E'                     else '' - review only'' end',
  'other pay method still verified', 'queue no-hold wording');
