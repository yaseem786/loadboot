-- bl_pay_0672 — the carrier's own bank change and a factor release reach brokers only after LoadBoot checks them
--
-- Two holes of the same kind as bl_pay_0671 (found 15 Dec 2026, owner: "inhe bhi band kar do"):
--   1. cc_set_my_payment_profile wrote a new own-bank account straight into the profile and pay_instructions showed it
--      to brokers at once (verified=false, but shown). A hijacked carrier account could re-route every direct payment.
--   2. carrier_factoring_set action 'release' switched factoring off at once (factoring_noa=false, status 'released'):
--      brokers moved from the verified factor to the carrier's own bank before anyone checked the release with the
--      factor. The web + native "release letter" is not even a file (a fixed text path), so the switch was one click.
--
-- How:
--   * org_payment_profiles.bank_live = the own bank brokers are shown. The FIRST bank ever entered goes live at once (as
--     before - there is nothing to divert from, and 19 prod carriers still have unverified banks that brokers pay today).
--     A later change of account or routing number waits: brokers keep bank_live until staff verify the new one
--     (cc_verify_payment_profile: verify = new one goes live; reject = the profile goes back to the live bank).
--     A save that keeps the same account + routing (name, address, phone) refreshes bank_live at once.
--   * A release on a VERIFIED NOA is only requested (release_requested_at); factoring stays on and brokers keep paying the
--     factor until staff confirm the release WITH THE FACTOR (call / email / portal, same record as bl_pay_0669) in
--     cc_factoring_verify. Refused = the request is cleared. A release of a pending / rejected NOA (brokers were never
--     told) still applies at once.
--
-- STAGING: applied 15 Dec 2026. Anon SECURITY DEFINER in public: 35 (unchanged). Rolled-back test on TRUCKING ENTERPRISE
--   INC (staging test carrier) with a temporary auth session: direct broker saw ..4567; carrier changed bank to ..4321 -> broker
--   still ..4567, carrier sees bank_change_pending; staff verify -> ..4321 verified; change to ..2223 rejected -> profile and
--   broker back on ..4321; same account + new name -> live at once. Release on the verified NOA -> request only, broker still
--   pays the factor; refuse -> unchanged; confirm without a method refused; confirm (factor_call) -> released, broker sees
--   the carrier's own ..4321 + in-app notice. History + notifications as expected.
-- PROD: applied 15 Dec 2026 (owner yes). 41 own banks backfilled as live; md5s equal staging; anon 36, same names.
--
-- Needs bl_pay_0669 + bl_pay_0671 first. Patched by anchor where bodies differ staging vs prod.

-- ---------------------------------------------------------------- schema
alter table app_private.org_payment_profiles
  add column if not exists bank_live jsonb,
  add column if not exists release_requested_at timestamptz,
  add column if not exists release_requested_by uuid;

create or replace function app_private.bank_snapshot(r app_private.org_payment_profiles)
returns jsonb language sql stable set search_path to 'app_private, public' as $$
  select jsonb_build_object('bank_name', r.bank_name, 'account_title', r.account_title,
    'account_number', r.account_number, 'routing_number', r.routing_number, 'account_type', r.account_type,
    'payment_method', r.payment_method, 'swift_bic', r.swift_bic, 'remittance_email', r.remittance_email,
    'verified', coalesce(r.verified,false), 'live_at', now())
$$;
revoke execute on function app_private.bank_snapshot(app_private.org_payment_profiles) from public, anon, authenticated;

-- backfill: what brokers are shown today is live
update app_private.org_payment_profiles op set bank_live = app_private.bank_snapshot(op)
 where bank_live is null and coalesce(account_number,'') <> '';

-- ---------------------------------------------------------------- anchor patches
create or replace function pg_temp.patch(p_fn regprocedure, p_old text, p_new text, p_count int default 1) returns void
language plpgsql as $$
declare d text; n int;
begin
  d := pg_get_functiondef(p_fn);
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> p_count then raise exception '0672: % expected % x "%", found %', p_fn, p_count, left(p_old, 80), n; end if;
  execute replace(d, p_old, p_new);
end $$;

-- pay panel: the carrier's own bank = bank_live, never an unchecked change
select pg_temp.patch('public.pay_instructions(text,uuid)',
  $a$    select * into prof from app_private.org_payment_profiles where org_id = v_payee;$a$,
  $a$    select * into prof from app_private.org_payment_profiles where org_id = v_payee;
    -- bl_pay_0672: brokers see the LIVE own bank (first one entered, or the last one staff verified) - a change waits
    if prof.org_id is not null and prof.bank_live is not null then
      prof.bank_name := prof.bank_live->>'bank_name'; prof.account_title := prof.bank_live->>'account_title';
      prof.account_number := prof.bank_live->>'account_number'; prof.routing_number := prof.bank_live->>'routing_number';
      prof.account_type := prof.bank_live->>'account_type'; prof.payment_method := prof.bank_live->>'payment_method';
      prof.swift_bic := prof.bank_live->>'swift_bic'; prof.remittance_email := prof.bank_live->>'remittance_email';
      prof.verified := coalesce((prof.bank_live->>'verified')::boolean, false);
    elsif prof.org_id is not null then
      prof.account_number := '';  -- no live bank yet: nothing to show
    end if;$a$);
select pg_temp.patch('public.pay_instructions(text,uuid)',
  $a$has filed a factor RELEASE letter — payments now go$a$,
  $a$has a factor RELEASE that LoadBoot confirmed with the factor — payments now go$a$);

-- carrier saves own bank: first bank goes live; a changed account / routing waits for staff
select pg_temp.patch('public.cc_set_my_payment_profile(jsonb)',
  $a$declare v_org uuid; v_fee text; v_consent boolean;$a$,
  $a$declare v_org uuid; v_fee text; v_consent boolean; v_prof app_private.org_payment_profiles; v_hold text;$a$);
select pg_temp.patch('public.cc_set_my_payment_profile(jsonb)',
  $a$  perform app_private.log_audit('payments.profile_set'$a$,
  $a$  -- bl_pay_0672: brokers keep the LIVE bank; a different account / routing waits for cc_verify_payment_profile
  select * into v_prof from app_private.org_payment_profiles where org_id = v_org;
  if v_prof.bank_live is null or coalesce(v_prof.bank_live->>'account_number','') = '' then
    update app_private.org_payment_profiles op set bank_live = app_private.bank_snapshot(op) where op.org_id = v_org;
  elsif v_prof.bank_live->>'account_number' = v_prof.account_number and v_prof.bank_live->>'routing_number' = v_prof.routing_number then
    update app_private.org_payment_profiles op
       set bank_live = app_private.bank_snapshot(op) || jsonb_build_object('verified', coalesce((v_prof.bank_live->>'verified')::boolean, false))
     where op.org_id = v_org;
  else
    v_hold := right(v_prof.bank_live->>'account_number', 4);
    begin
      insert into app_private.notifications(recipient_role, channel, template_key, payload)
      values ('staff','in_app','bank.changed', jsonb_build_object('title','🏦 Carrier bank CHANGED — verify before brokers see it',
        'body', coalesce((select name from public.organizations where id = v_org),'A carrier') || ' changed its payout bank to '
                || coalesce(v_prof.bank_name,'') || ' ····' || right(coalesce(v_prof.account_number,''),4)
                || '. Brokers keep paying ····' || v_hold || ' until you verify the new account (call the carrier on the number you already have, check the bank letter).',
        'org', v_org));
    exception when others then null; end;
  end if;
  perform app_private.log_audit('payments.profile_set'$a$);
select pg_temp.patch('public.cc_set_my_payment_profile(jsonb)',
  $a$return jsonb_build_object('ok',true,'verified',false,'note','a person verifies bank details before any payout references them');$a$,
  $a$return jsonb_build_object('ok',true,'verified',false,'note','a person verifies bank details before any payout references them',
    'brokers_keep_last4', v_hold);$a$);

-- factor release: request only, when brokers were told to pay the factor
select pg_temp.patch('public.carrier_factoring_set(jsonb)',
  $a$    update app_private.org_payment_profiles
       set factoring_noa = false, noa_status = 'released', release_doc = p->>'release_doc', updated_at = now(), updated_by = auth.uid()
     where org_id = v_org;
    if not found then raise exception 'no payment profile on file' using errcode='22023'; end if;$a$,
  $a$    if prof.org_id is null then raise exception 'no payment profile on file' using errcode='22023'; end if;
    if coalesce(prof.factoring_noa,false) and prof.noa_status = 'verified' then
      -- bl_pay_0672: brokers were told to pay the factor - they keep doing so until LoadBoot confirms the release with the factor
      update app_private.org_payment_profiles
         set release_doc = p->>'release_doc', release_requested_at = now(), release_requested_by = auth.uid(), updated_at = now(), updated_by = auth.uid()
       where org_id = v_org;
      insert into app_private.factoring_noa_reviews(org_id, action, noa_doc, factoring_company, actor)
      values (v_org, 'release_submitted', p->>'release_doc', prof.factoring_company, auth.uid());
      begin
        insert into app_private.notifications(recipient_role, channel, template_key, payload)
        values ('staff','in_app','factoring.released', jsonb_build_object('title','🏦 Factor RELEASE to confirm',
          'body',(select name from public.organizations where id=v_org) || ' asked to stop factoring with ' || coalesce(prof.factoring_company,'their factor')
                 || '. Confirm the release WITH THE FACTOR (number from the factor''s own website). Brokers keep paying the factor until you do.','org',v_org));
      exception when others then null; end;
      return jsonb_build_object('ok',true,'noa_status','verified','release_requested',true);
    end if;
    update app_private.org_payment_profiles
       set factoring_noa = false, noa_status = 'released', release_doc = p->>'release_doc', release_requested_at = null, updated_at = now(), updated_by = auth.uid()
     where org_id = v_org;$a$);

-- staff confirm / refuse a requested release (before the legacy 'released' branch)
select pg_temp.patch('public.cc_factoring_verify(uuid,boolean,text,text)',
  $a$  if prof.noa_status = 'released' then$a$,
  $a$  if prof.release_requested_at is not null then
    if p_ok then
      if p_method is null or p_method not in ('factor_call','factor_email','factor_portal') then
        raise exception 'say how you confirmed the release with the factor: a call (number from the factor''s own website), an email from the factor, or the factor''s portal' using errcode='22023';
      end if;
      -- brokers who paid the factor until now: tell them in-app that this carrier is paid direct again
      begin
        insert into app_private.notifications(recipient_user, channel, template_key, payload, status, sent_at)
        select distinct o.owner_user_id, 'in_app', 'factoring.mode_change', jsonb_build_object(
          'title', '🏛 ' || coalesce((select name from public.organizations where id = p_org),'Carrier') || ' is paid DIRECT again',
          'body', coalesce(prof.factoring_company,'The factoring company') || ' released this carrier and LoadBoot confirmed it with the factor. Pay the carrier''s own bank shown on each load''s pay panel.',
          'tone', 'warning'), 'sent', now()
          from app_private.trips t join public.loads l on l.id = t.load_id join public.organizations o on o.id = l.broker_org
         where t.carrier_id = p_org and t.status <> 'cancelled' and o.owner_user_id is not null
           and app_private.factor_applies(p_org, l.broker_org);
      exception when others then null; end;
      update app_private.org_payment_profiles
         set factoring_noa = false, noa_status = 'released', release_requested_at = null, factor_verified_remit = null, updated_at = now()
       where org_id = p_org;
    else
      if v_note is null then raise exception 'write the reason — the carrier sees it' using errcode='22023'; end if;
      update app_private.org_payment_profiles set release_requested_at = null, release_requested_by = null, release_doc = null, updated_at = now()
       where org_id = p_org;
    end if;
    insert into app_private.factoring_noa_reviews(org_id, action, method, note, noa_doc, factoring_company, actor)
    values (p_org, case when p_ok then 'release_confirmed' else 'release_refused' end, case when p_ok then p_method end, v_note, prof.release_doc, prof.factoring_company, auth.uid());
    perform app_private.log_audit('factoring.release_' || case when p_ok then 'confirmed' else 'refused' end, 'org', p_org::text, p_org, 'factor release reviewed',
      jsonb_build_object('method', p_method, 'note', v_note));
    begin
      insert into app_private.notifications(recipient_user, channel, template_key, payload, status, sent_at)
      select o.owner_user_id, 'in_app', 'factoring.decision', jsonb_build_object(
        'title', case when p_ok then '✅ Factor release confirmed' else '✕ Factor release not confirmed' end,
        'body', case when p_ok then 'Brokers now pay your own bank again.' else coalesce(v_note,'') || ' Brokers keep paying ' || coalesce(prof.factoring_company,'your factor') || '.' end,
        'tone', case when p_ok then 'success' else 'warning' end), 'sent', now()
      from public.organizations o where o.id = p_org and o.owner_user_id is not null;
    exception when others then null; end;
    return jsonb_build_object('ok', true, 'noa_status', case when p_ok then 'released' else 'verified' end);
  end if;

  if prof.noa_status = 'released' then$a$);

-- staff + carrier reads
select pg_temp.patch('public.cc_carrier_payment_profile(uuid)',
  $a$'factor_verified_remit', r.factor_verified_remit,$a$,
  $a$'factor_verified_remit', r.factor_verified_remit, 'bank_live', r.bank_live, 'release_requested_at', r.release_requested_at,$a$);
select pg_temp.patch('public.cc_my_payment_profile()',
  $a$'has_own_bank', coalesce(r.account_number,'') <> '',$a$,
  $a$'has_own_bank', coalesce(r.account_number,'') <> '',
    'bank_change_pending', r.bank_live is not null and coalesce(r.account_number,'') <> ''
       and (r.bank_live->>'account_number' is distinct from r.account_number or r.bank_live->>'routing_number' is distinct from r.routing_number),
    'bank_live_last4', right(r.bank_live->>'account_number',4), 'release_requested_at', r.release_requested_at,$a$);

-- ---------------------------------------------------------------- staff: verify / reject the own bank
-- (same body on staging and prod on 15 Dec 2026, md5 d65ba5a2 - retyped)
create or replace function public.cc_verify_payment_profile(p_org uuid, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path to 'app_private', 'public' as $function$
declare v_prof app_private.org_payment_profiles; v_changed boolean; v_live4 text; v_new4 text;
begin
  perform app_private.assert_payment_session();
  if not public.has_global_permission('finance.approve') then raise exception 'not authorized' using errcode='42501'; end if;
  if coalesce(p_ok,false) = false and coalesce(trim(p_note),'') = '' then
    raise exception 'a written reason is required when rejecting/revoking bank details' using errcode='22023';
  end if;
  select * into v_prof from app_private.org_payment_profiles where org_id = p_org for update;
  if v_prof.org_id is null then raise exception 'no payment profile for that org' using errcode='22023'; end if;
  v_changed := v_prof.bank_live is not null and coalesce(v_prof.account_number,'') <> ''
    and (v_prof.bank_live->>'account_number' is distinct from v_prof.account_number or v_prof.bank_live->>'routing_number' is distinct from v_prof.routing_number);
  v_live4 := right(coalesce(v_prof.bank_live->>'account_number',''),4);
  v_new4 := right(coalesce(v_prof.account_number,''),4);
  if coalesce(p_ok,false) then
    -- verified: this account is what brokers see from now on
    update app_private.org_payment_profiles op
       set verified = true, verified_by = auth.uid(), verified_at = now(),
           bank_live = case when coalesce(op.account_number,'') <> '' then app_private.bank_snapshot(op) || '{"verified": true}'::jsonb else op.bank_live end
     where op.org_id = p_org;
  elsif v_changed then
    -- a changed account was not accepted: the profile goes back to the live one, which brokers never stopped seeing
    update app_private.org_payment_profiles
       set bank_name = bank_live->>'bank_name', account_title = bank_live->>'account_title',
           account_number = bank_live->>'account_number', routing_number = bank_live->>'routing_number',
           account_type = coalesce(bank_live->>'account_type', account_type), payment_method = bank_live->>'payment_method',
           swift_bic = bank_live->>'swift_bic', remittance_email = bank_live->>'remittance_email',
           verified = coalesce((bank_live->>'verified')::boolean, false),
           verified_by = case when coalesce((bank_live->>'verified')::boolean, false) then verified_by end,
           verified_at = case when coalesce((bank_live->>'verified')::boolean, false) then verified_at end
     where org_id = p_org;
  else
    update app_private.org_payment_profiles
       set verified = false, verified_by = null, verified_at = null,
           bank_live = case when bank_live is not null then bank_live || '{"verified": false}'::jsonb end
     where org_id = p_org;
  end if;
  begin
    insert into app_private.notifications(recipient_user, channel, template_key, payload)
    select m.user_id, 'in_app', 'bank.' || case when coalesce(p_ok,false) then 'verified' else 'rejected' end,
           jsonb_build_object('title', case when coalesce(p_ok,false) then 'Bank details verified ✓'
                                            when v_changed then 'New bank account not accepted' else 'Bank details need attention' end,
                              'body', coalesce(p_note, 'Your payout bank details were verified by LoadBoot.')
                                      || case when not coalesce(p_ok,false) and v_changed then ' Brokers keep paying the account ending ' || v_live4 || '.'
                                              when coalesce(p_ok,false) and v_changed then ' Brokers now pay the account ending ' || v_new4 || '.' else '' end,
                              'url', '/app/carrier/#account')
    from public.organization_memberships m where m.org_id = p_org and m.status='active' limit 3;
  exception when others then null; end;
  perform app_private.log_audit('payments.profile_verify','org',p_org::text,null,
    case when coalesce(p_ok,false) then 'bank profile VERIFIED' || case when v_changed then ' (new account ····' || v_new4 || ' replaces ····' || v_live4 || ')' else '' end
         when v_changed then 'bank CHANGE rejected, back to ····' || v_live4 || ': ' || coalesce(p_note,'')
         else 'bank verification REJECTED/revoked: ' || coalesce(p_note,'') end, null);
  return jsonb_build_object('ok',true,'org',p_org,'verified',coalesce(p_ok,false),'change_was_pending',v_changed);
end; $function$;
revoke execute on function public.cc_verify_payment_profile(uuid, boolean, text) from public, anon;
grant execute on function public.cc_verify_payment_profile(uuid, boolean, text) to authenticated, service_role;
