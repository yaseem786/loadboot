-- bl_pay_0671 — a changed factor remit-to reaches brokers only after LoadBoot verifies it
--
-- Hole found 15 Dec 2026 (reading prod): carrier_factoring_remit_update writes the new factor bank straight into
-- factor_details and only marks remit_verified=false; pay_instructions and the broker notice read factor_details live.
-- So once a carrier's NOA was verified, anyone in that carrier account could change the factor's account number and every
-- broker's pay panel showed the new account at once - the classic payment-diversion fraud.
--
-- Owner decision (15 Dec 2026): brokers keep seeing the LAST VERIFIED remit-to until staff verify the new one with the
-- factor; a rejected change is rolled back to the verified one.
--
-- How:
--   * org_payment_profiles.factor_verified_remit = the remit-to as it was when staff last verified it. Brokers only ever
--     see this (pay panel + broker notice). factor_details stays the carrier's working copy.
--   * cc_factoring_verify (NOA verify) takes the snapshot; carrier_factoring_set (a new NOA) clears it.
--   * carrier_factoring_remit_update records the change in the NOA history and tells staff the old account stays live.
--   * new cc_factoring_remit_verify(org, ok, note, method): ok -> snapshot = new remit + broker notice with the new
--     remit-to; not ok -> the working copy goes back to the verified one. Same who / when / HOW record as bl_pay_0669.
--
-- STAGING: applied 15 Dec 2026 (one shot). Anon SECURITY DEFINER in public: 35 (unchanged); cc_factoring_remit_verify is
--   not anon-executable. Rolled-back test on TRUCKING ENTERPRISE INC (staging test carrier, trip af8118e5): broker saw ..2315;
--   carrier changed the factor bank to ..6789 -> broker still ..2315; carrier cannot verify; verify needs a method; verify ->
--   broker ..6789 + 1 broker notified + history row; nothing-waiting re-verify refused; second change to ..1111 rejected (needs
--   a note) -> working copy back to ..6789, broker ..6789; profile with no snapshot -> carrier's own bank. All as expected.
-- PROD: applied 15 Dec 2026 (owner yes). 9 verified NOAs got a snapshot; md5s equal staging; anon 36, same names.
--
-- Needs bl_pay_0669 first. pay_instructions / factoring_notify_brokers / cc_factoring_verify / carrier_factoring_set /
-- cc_carrier_payment_profile are patched by anchor (bodies differ staging vs prod).

-- ---------------------------------------------------------------- schema
alter table app_private.org_payment_profiles add column if not exists factor_verified_remit jsonb;

alter table app_private.factoring_noa_reviews drop constraint if exists factoring_noa_reviews_action_check;
alter table app_private.factoring_noa_reviews add constraint factoring_noa_reviews_action_check check (action in
  ('submitted','verified','rejected','release_submitted','release_confirmed','release_refused','mode_changed',
   'remit_submitted','remit_verified','remit_rejected'));

-- backfill: a verified NOA whose remit-to has not been edited since -> that remit-to is the verified one.
-- A verified profile with an unverified edit (remit_verified=false) gets NO snapshot: factor_applies() is then false and
-- brokers see the carrier's own bank until staff verify (0 such rows on prod and staging on 15 Dec 2026).
update app_private.org_payment_profiles
   set factor_verified_remit = coalesce(factor_details,'{}'::jsonb) || '{"remit_verified": true}'::jsonb
 where noa_status = 'verified' and coalesce(factoring_noa,false)
   and factor_verified_remit is null
   and coalesce(factor_details->>'remit_verified','') <> 'false';

-- ---------------------------------------------------------------- the factor applies only with a verified remit-to
create or replace function app_private.factor_applies(p_org uuid, p_broker uuid)
returns boolean language sql stable security definer set search_path to 'app_private, public' as $$
  select coalesce((
    select coalesce(op.factoring_noa,false) and op.noa_status = 'verified' and op.factor_verified_remit is not null
       and case when op.factoring_mode = 'mixed'
                then p_broker is not null and coalesce(op.factored_brokers,'[]'::jsonb) ? p_broker::text
                else not (p_broker is not null and coalesce(op.direct_brokers,'[]'::jsonb) ? p_broker::text) end
      from app_private.org_payment_profiles op where op.org_id = p_org), false)
$$;
revoke execute on function app_private.factor_applies(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- anchor patches
create or replace function pg_temp.patch(p_fn regprocedure, p_old text, p_new text, p_count int default 1) returns void
language plpgsql as $$
declare d text; n int;
begin
  d := pg_get_functiondef(p_fn);
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> p_count then raise exception '0671: % expected % x "%", found %', p_fn, p_count, left(p_old, 80), n; end if;
  execute replace(d, p_old, p_new);
end $$;

-- brokers see the VERIFIED remit-to, never the working copy
select pg_temp.patch('public.pay_instructions(text,uuid)', 'prof.factor_details->>', 'prof.factor_verified_remit->>', 8);
select pg_temp.patch('app_private.factoring_notify_brokers(uuid)', 'prof.factor_details->>', 'prof.factor_verified_remit->>', 5);

-- NOA verify takes the snapshot
select pg_temp.patch('public.cc_factoring_verify(uuid,boolean,text,text)',
  $a$       set noa_status = 'verified', factoring_noa = true, noa_doc = coalesce(noa_doc, v_doc->>'file_path'),$a$,
  $a$       set noa_status = 'verified', factoring_noa = true, noa_doc = coalesce(noa_doc, v_doc->>'file_path'),
           factor_verified_remit = coalesce(factor_details,'{}'::jsonb) || '{"remit_verified": true}'::jsonb,
           factor_details = coalesce(factor_details,'{}'::jsonb) || '{"remit_verified": true}'::jsonb,$a$);

-- a new NOA drops the old snapshot (brokers pay the carrier until the new one is verified)
select pg_temp.patch('public.carrier_factoring_set(jsonb)',
  $a$noa_status = 'pending', release_doc = null, noa_verified_by = null,$a$,
  $a$noa_status = 'pending', release_doc = null, factor_verified_remit = null, noa_verified_by = null,$a$);

-- staff screen sees what brokers see
select pg_temp.patch('public.cc_carrier_payment_profile(uuid)',
  $a$'noa_verify_method', r.noa_verify_method,$a$,
  $a$'noa_verify_method', r.noa_verify_method, 'factor_verified_remit', r.factor_verified_remit,$a$);

-- ---------------------------------------------------------------- carrier edits the factor remit-to
-- (same body on staging and prod on 15 Dec 2026, md5 fd629d1a - retyped with the history row + clearer staff note)
create or replace function public.carrier_factoring_remit_update(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'app_private', 'public' as $function$
declare v_org uuid; r app_private.org_payment_profiles; v_new jsonb; v_live boolean;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'carrier account required' using errcode='42501'; end if;
  select * into r from app_private.org_payment_profiles where org_id = v_org;
  if r.org_id is null or not coalesce(r.factoring_noa, false) then
    raise exception 'factoring is not active on this account — activate factoring first' using errcode='22023';
  end if;
  if coalesce(p->>'account_title','') = '' or coalesce(p->>'bank_name','') = '' then
    raise exception 'the factor''s payee name and bank are required' using errcode='22023';
  end if;
  if coalesce(p->>'account_number','') = '' or coalesce(p->>'routing_number','') = '' then
    raise exception 'the factor''s full account number and 9-digit routing number are required for ACH' using errcode='22023';
  end if;
  perform app_private.assert_bank_numbers(p->>'account_number', p->>'routing_number');
  v_new := jsonb_strip_nulls(jsonb_build_object(
    'account_title', nullif(trim(p->>'account_title'),''), 'bank_name', nullif(trim(p->>'bank_name'),''),
    'account_number', regexp_replace(p->>'account_number', '\D', '', 'g'), 'routing_number', regexp_replace(p->>'routing_number', '\D', '', 'g'),
    'remittance_email', nullif(lower(trim(p->>'remittance_email')),''), 'payment_method', coalesce(nullif(upper(trim(p->>'payment_method')),''), 'ACH'),
    'remit_source', 'carrier portal — ' || coalesce(nullif(trim(p->>'source'),''), 'entered by the carrier'),
    'remit_updated_at', now(), 'remit_updated_by', auth.uid(), 'remit_verified', false));
  update app_private.org_payment_profiles
     set factor_details = coalesce(factor_details, '{}'::jsonb) || v_new,
         remittance_email = coalesce(nullif(lower(trim(p->>'remittance_email')),''), remittance_email),
         updated_by = auth.uid(), updated_at = now()
   where org_id = v_org;
  -- brokers already pay a verified remit-to: it stays live until staff verify this one
  v_live := r.noa_status = 'verified' and r.factor_verified_remit is not null;
  insert into app_private.factoring_noa_reviews(org_id, action, factoring_company, remit_snapshot, actor)
  values (v_org, 'remit_submitted', r.factoring_company,
    jsonb_build_object('account_title', v_new->>'account_title', 'bank_name', v_new->>'bank_name',
      'account_last4', right(v_new->>'account_number',4), 'routing_last4', right(v_new->>'routing_number',4),
      'replaces_last4', case when v_live then right(r.factor_verified_remit->>'account_number',4) end),
    auth.uid());
  begin
    insert into app_private.notifications(recipient_role, channel, template_key, payload)
    values ('staff','in_app','factoring.remit_updated', jsonb_build_object(
      'title', case when v_live then '🏦 Factor bank CHANGED — verify before brokers see it' else '🏦 Factor remit-to details added — verify' end,
      'body',(select name from public.organizations where id=v_org) || ' entered ' || coalesce(r.factoring_company,'their factor') || '''s bank details ('
             || (p->>'bank_name') || ' ····' || right(regexp_replace(p->>'account_number','\D','','g'),4) || '). '
             || case when v_live then 'Brokers keep paying the verified account ····' || right(r.factor_verified_remit->>'account_number',4)
                     || ' until you confirm the new one with the factor (number from the factor''s own website, not from the carrier).'
                     else 'Confirm them with the factor when you verify the NOA.' end,
      'org',v_org));
  exception when others then null; end;
  return jsonb_build_object('ok', true, 'remit_verified', false, 'account_last4', right(v_new->>'account_number',4),
    'brokers_keep_last4', case when v_live then right(r.factor_verified_remit->>'account_number',4) end);
end $function$;
revoke execute on function public.carrier_factoring_remit_update(jsonb) from public, anon;
grant execute on function public.carrier_factoring_remit_update(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------- staff: verify / reject a changed remit-to
create or replace function public.cc_factoring_remit_verify(p_org uuid, p_ok boolean, p_note text, p_method text)
returns jsonb language plpgsql security definer set search_path to 'app_private, public' as $function$
declare prof app_private.org_payment_profiles; v_note text; v_email text; v_status text; n int := 0; v_new4 text; v_old4 text;
begin
  if not (public.has_global_permission('finance.approve') or public.has_global_permission('carriers.approve')) then
    raise exception 'not authorized' using errcode='42501';
  end if;
  select * into prof from app_private.org_payment_profiles where org_id = p_org for update;
  if prof.org_id is null then raise exception 'no payment profile' using errcode='22023'; end if;
  if prof.noa_status is distinct from 'verified' or not coalesce(prof.factoring_noa,false) then
    raise exception 'this carrier''s NOA is "%": verify the NOA itself (it checks the remit-to too)', coalesce(prof.noa_status,'none') using errcode='22023';
  end if;
  if coalesce(prof.factor_details->>'remit_verified','') <> 'false' then
    raise exception 'no changed remit-to waiting for this carrier' using errcode='22023';
  end if;
  v_note := nullif(trim(coalesce(p_note,'')),'');
  v_new4 := right(coalesce(prof.factor_details->>'account_number',''),4);
  v_old4 := right(coalesce(prof.factor_verified_remit->>'account_number',''),4);

  if p_ok then
    if p_method is null or p_method not in ('factor_call','factor_email','factor_portal') then
      raise exception 'say how you verified: a call to the factor (number from the factor''s own website), an email from the factor, or the factor''s portal' using errcode='22023';
    end if;
    update app_private.org_payment_profiles
       set factor_verified_remit = factor_details || '{"remit_verified": true}'::jsonb,
           factor_details = factor_details || '{"remit_verified": true}'::jsonb,
           updated_at = now()
     where org_id = p_org;
    -- brokers with open loads get the notice again, now with the new remit-to (its dedupe key follows the account number)
    n := app_private.factoring_notify_brokers(p_org);
    v_status := 'remit_verified';
  else
    if v_note is null then raise exception 'write the reason — the carrier sees it' using errcode='22023'; end if;
    update app_private.org_payment_profiles
       set factor_details = coalesce(factor_verified_remit, factor_details || '{"remit_verified": true}'::jsonb), updated_at = now()
     where org_id = p_org;
    v_status := 'remit_rejected';
  end if;

  insert into app_private.factoring_noa_reviews(org_id, action, method, note, factoring_company, remit_snapshot, brokers_notified, actor)
  values (p_org, v_status, case when p_ok then p_method end, v_note, prof.factoring_company,
    jsonb_build_object('account_title', prof.factor_details->>'account_title', 'bank_name', prof.factor_details->>'bank_name',
      'account_last4', v_new4, 'routing_last4', right(coalesce(prof.factor_details->>'routing_number',''),4), 'replaces_last4', v_old4),
    case when p_ok then n end, auth.uid());
  perform app_private.log_audit('factoring.' || v_status, 'org', p_org::text, p_org, 'factor remit-to change ' || case when p_ok then 'verified' else 'rejected' end,
    jsonb_build_object('method', p_method, 'note', v_note, 'new_last4', v_new4, 'old_last4', v_old4, 'brokers_notified', n));

  select u.email into v_email from public.organizations o left join auth.users u on u.id = o.owner_user_id where o.id = p_org;
  begin
    insert into app_private.notifications(recipient_user, channel, template_key, payload, status, sent_at)
    select o.owner_user_id, 'in_app', 'factoring.decision', jsonb_build_object(
      'title', case when p_ok then '✅ New factor bank verified' else '✕ New factor bank not accepted' end,
      'body', case when p_ok then 'Brokers now pay ' || coalesce(prof.factoring_company,'your factor') || ' at the account ending ' || v_new4 || '.'
                   else coalesce(v_note,'') || ' Brokers keep paying the verified account ending ' || v_old4 || '.' end,
      'tone', case when p_ok then 'success' else 'warning' end), 'sent', now()
    from public.organizations o where o.id = p_org and o.owner_user_id is not null;
  exception when others then null; end;
  begin
    if v_email is not null then
      perform app_private.sys_email(v_email, 'factoring.decision',
        case when p_ok then 'LoadBoot: your factor''s new bank account is verified ✅' else 'LoadBoot: your factor''s new bank account was not accepted' end,
        app_private.email_kit(case when p_ok then jsonb_build_object(
            'eyebrow', jsonb_build_object('text','Factor bank verified','tone','success'),
            'title', 'Brokers now pay the new account',
            'intro', 'We confirmed the new remit-to with ' || coalesce(prof.factoring_company,'your factoring company') || '. Brokers who pay your factor now see it on every load.',
            'facts', jsonb_build_array(
              jsonb_build_object('k','Factor','v', coalesce(prof.factoring_company,'')),
              jsonb_build_object('k','New account','v', '····' || v_new4),
              jsonb_build_object('k','Replaces','v', '····' || v_old4),
              jsonb_build_object('k','Brokers notified','v', n::text)),
            'cta', jsonb_build_object('label','Open Finance → Factoring','url','https://loadboot.com/app/carrier/#finance'))
          else jsonb_build_object(
            'eyebrow', jsonb_build_object('text','Action needed','tone','warning'),
            'title', 'The new factor bank account was not accepted',
            'intro', 'We could not confirm the new remit-to with ' || coalesce(prof.factoring_company,'your factoring company')
                     || '. Brokers keep paying the verified account ending ' || v_old4 || ' — nothing changed for them.',
            'card', jsonb_build_object('title','What our team said','tone','warning','items', jsonb_build_array(v_note)),
            'cta', jsonb_build_object('label','Open Finance → Factoring','url','https://loadboot.com/app/carrier/#finance')) end),
        null, 'factremit:' || p_org::text || ':' || v_status || ':' || v_new4 || ':' || to_char(now(),'YYYYMMDDHH24MI'));
    end if;
  exception when others then null; end;
  return jsonb_build_object('ok', true, 'status', v_status, 'brokers_notified', n);
end; $function$;
revoke execute on function public.cc_factoring_remit_verify(uuid, boolean, text, text) from public, anon;
grant execute on function public.cc_factoring_remit_verify(uuid, boolean, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------- email catalog (CLAUDE.md §6)
update app_private.email_catalog
   set trigger_source = 'app_private.factoring_notify_brokers (called by public.cc_factoring_verify and public.cc_factoring_remit_verify)',
       purpose = 'NOA notice to each broker with an open load — sent only once LoadBoot has verified the NOA, and again (new remit-to) when a changed factor bank is verified (bl_pay_0669, bl_pay_0671)',
       updated_at = now()
 where key = 'factoring.broker_notice';
update app_private.email_catalog
   set trigger_source = 'public.cc_factoring_verify, public.cc_factoring_remit_verify',
       purpose = coalesce(purpose,'') || case when coalesce(purpose,'') like '%bl_pay_0671%' then '' else ' — also the decision on a changed factor bank (bl_pay_0671)' end,
       updated_at = now()
 where key = 'factoring.decision';
