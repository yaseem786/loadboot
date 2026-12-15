-- bl_pay_0669 — NOA required, brokers told only after LoadBoot verifies, staff verification record, "some factor, some direct"
--
-- Owner decisions (14-15 Dec 2026, after the NOA preview):
--   * Choosing factoring (all loads) or "some brokers factor, some direct" needs the NOA letter: onboarding cannot be
--     submitted and Finance cannot file factoring without it. Factoring details + NOA go to review together.
--   * Brokers are told NOTHING while the NOA is pending: no activate email, no booking email, and the pay panel shows the
--     carrier's own bank. The broker notices go out the moment staff verify.
--   * Staff verification records who / when / HOW (call to the factor, email from the factor, factor portal) + note, in a
--     history table. No NOA letter on file = no verify.
--   * Carrier flexibility: factoring_mode 'all' (factor unless the broker is in direct_brokers - the old behaviour) or
--     'mixed' (direct unless the broker is in factored_brokers; a new broker is asked on its first load).
--
-- Also fixes a bug found while reading: cc_set_my_payment_profile overwrote factoring_company/factoring_noa with NULL/false
-- on every bank save, so a carrier who filled in factoring AND their own bank in onboarding lost the factoring switch
-- (9 such profiles on prod on 15 Dec 2026; their data is NOT touched here - owner decides separately).
--
-- Functions whose staging and prod bodies may differ are patched by anchor (pg_temp.patch), not retyped.
--
-- STAGING: applied 15 Dec 2026 in three parts (the one-shot apply stalled twice on a confirmation the owner never saw):
--   bl_pay_0669a_noa_schema_helpers = schema + helpers, bl_pay_0669b_noa_functions = carrier/staff functions,
--   bl_pay_0669c_noa_anchor_patches = anchor patches + email catalog. Same SQL as this file.
--   Rolled-back test on the QA training carrier: 19/19 checks as expected (NOA required, pending = carrier bank + 0 broker
--   notices, 3-arg verify refused, verify needs a method, verify -> 1 broker in-app + 1 email + carrier email, history row,
--   per-broker direct after verify notifies, re-activate while verified refused, onboarding submit refused without NOA).
--   Anon SECURITY DEFINER in public: 35 (unchanged).
-- PROD: applied 15 Dec 2026 in the same three parts (owner yes). All anchors matched once; function md5s equal staging; anon 36, same names.

-- ---------------------------------------------------------------- schema
alter table app_private.org_payment_profiles
  add column if not exists factoring_mode text not null default 'all',
  add column if not exists factored_brokers jsonb not null default '[]'::jsonb,
  add column if not exists noa_verified_by uuid,
  add column if not exists noa_verified_at timestamptz,
  add column if not exists noa_verify_method text;

do $$ begin
  alter table app_private.org_payment_profiles add constraint org_payment_profiles_factoring_mode_check
    check (factoring_mode in ('all','mixed'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table app_private.org_payment_profiles add constraint org_payment_profiles_noa_verify_method_check
    check (noa_verify_method is null or noa_verify_method in ('factor_call','factor_email','factor_portal'));
exception when duplicate_object then null; end $$;

create table if not exists app_private.factoring_noa_reviews (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,  -- no FK: the review history is an audit trail and must not block or follow an org erasure
  action text not null check (action in ('submitted','verified','rejected','release_submitted','release_confirmed','release_refused','mode_changed')),
  method text check (method is null or method in ('factor_call','factor_email','factor_portal')),
  note text,
  noa_doc text,
  factoring_company text,
  remit_snapshot jsonb,
  brokers_notified int,
  actor uuid,
  created_at timestamptz not null default now()
);
create index if not exists factoring_noa_reviews_org_idx on app_private.factoring_noa_reviews(org_id, created_at desc);
alter table app_private.factoring_noa_reviews enable row level security;
revoke all on app_private.factoring_noa_reviews from public, anon, authenticated;

-- ---------------------------------------------------------------- helpers
-- the carrier's newest live NOA letter (documents.carrier_id is the uploader's user id)
create or replace function app_private.org_noa_document(p_org uuid)
returns jsonb language sql stable security definer set search_path to 'app_private, public' as $$
  select jsonb_build_object('id', d.id, 'file_path', d.file_path, 'file_name', d.file_name, 'status', d.status, 'uploaded_at', d.created_at)
    from public.documents d
   where d.type = 'noa' and d.status in ('pending','approved')
     and (d.carrier_id = p_org
          or d.carrier_id in (select om.user_id from public.organization_memberships om where om.org_id = p_org and om.status = 'active')
          or d.carrier_id = (select o.owner_user_id from public.organizations o where o.id = p_org))
   order by d.created_at desc limit 1
$$;

-- does THIS broker pay the factor for THIS carrier? Only ever true once LoadBoot has verified the NOA.
create or replace function app_private.factor_applies(p_org uuid, p_broker uuid)
returns boolean language sql stable security definer set search_path to 'app_private, public' as $$
  select coalesce((
    select coalesce(op.factoring_noa,false) and op.noa_status = 'verified'
       and case when op.factoring_mode = 'mixed'
                then p_broker is not null and coalesce(op.factored_brokers,'[]'::jsonb) ? p_broker::text
                else not (p_broker is not null and coalesce(op.direct_brokers,'[]'::jsonb) ? p_broker::text) end
      from app_private.org_payment_profiles op where op.org_id = p_org), false)
$$;

-- after verification: one notice to every broker with an open / unpaid load that now pays the factor
create or replace function app_private.factoring_notify_brokers(p_org uuid)
returns int language plpgsql security definer set search_path to 'app_private, public' as $$
declare prof app_private.org_payment_profiles; b record; v_carrier text; v_key text; v_remit text; n int := 0;
begin
  select * into prof from app_private.org_payment_profiles where org_id = p_org;
  if prof.org_id is null or prof.noa_status is distinct from 'verified' or not coalesce(prof.factoring_noa,false) then return 0; end if;
  select name into v_carrier from public.organizations where id = p_org;
  v_key := left(md5(coalesce(prof.factoring_company,'') || '|' || coalesce(prof.factor_details->>'account_number','')), 10);
  v_remit := concat_ws(' · ', coalesce(prof.factor_details->>'account_title', prof.factoring_company), prof.factor_details->>'bank_name')
             || case when coalesce(prof.factor_details->>'account_number','') <> '' then ' ····' || right(prof.factor_details->>'account_number',4) else '' end;
  for b in
    select l.broker_org, o.owner_user_id, u.email as owner_email, count(*) as open_loads
      from app_private.trips t join public.loads l on l.id = t.load_id
      join public.organizations o on o.id = l.broker_org
      left join auth.users u on u.id = o.owner_user_id
     where t.carrier_id = p_org and t.status <> 'cancelled'
       and (t.status <> 'delivered'
            or exists (select 1 from app_private.pay_transfers pt where pt.kind='freight' and pt.ref_id=t.id and pt.status <> 'received')
            or not exists (select 1 from app_private.pay_transfers pt2 where pt2.kind='freight' and pt2.ref_id=t.id))
     group by l.broker_org, o.owner_user_id, u.email
  loop
    continue when not app_private.factor_applies(p_org, b.broker_org);
    n := n + 1;
    begin
      if b.owner_user_id is not null then
        insert into app_private.notifications(recipient_user, channel, template_key, payload, status, sent_at)
        values (b.owner_user_id, 'in_app', 'factoring.broker_notice', jsonb_build_object(
          'title', '🏦 Pay ' || coalesce(prof.factoring_company,'the factor') || ' for ' || coalesce(v_carrier,'this carrier'),
          'body', 'LoadBoot verified this carrier''s Notice of Assignment. Freight payments now go to ' || coalesce(prof.factoring_company,'the factoring company')
                  || ' — the pay panel on each load shows the remit-to. Paying the carrier directly after an NOA can mean paying twice (UCC §9-406).',
          'tone', 'warning'), 'sent', now());
      end if;
    exception when others then null; end;
    begin
      if b.owner_email is not null then
        perform app_private.sys_email(b.owner_email, 'factoring.broker_notice',
          'LoadBoot: pay ' || coalesce(prof.factoring_company,'the factor') || ' for ' || coalesce(v_carrier,'this carrier') || ' — NOA verified',
          app_private.email_kit(jsonb_build_object(
            'eyebrow', jsonb_build_object('text','Payment change · NOA verified','tone','warning'),
            'title', 'Pay ' || coalesce(prof.factoring_company,'the factor') || ' for ' || coalesce(v_carrier,'this carrier'),
            'intro', coalesce(v_carrier,'This carrier') || ' factors its invoices with ' || coalesce(prof.factoring_company,'a factoring company')
                     || '. LoadBoot has checked the Notice of Assignment with the factoring company. From now on, freight payments for this carrier go to the factor, not the carrier.',
            'facts', jsonb_build_array(
              jsonb_build_object('k','Carrier','v', coalesce(v_carrier,'')),
              jsonb_build_object('k','Pay to','v', coalesce(prof.factoring_company,'')),
              jsonb_build_object('k','Remit-to','v', coalesce(v_remit,'')),
              jsonb_build_object('k','Verified by LoadBoot','v', to_char(coalesce(prof.noa_verified_at, now()) at time zone 'America/Chicago','Mon DD, YYYY')),
              jsonb_build_object('k','Loads affected','v', b.open_loads || ' open load' || case when b.open_loads = 1 then '' else 's' end || ' + every new load')),
            'card', jsonb_build_object('title','Paying the carrier directly after an NOA can mean paying twice (UCC §9-406)','tone','danger',
              'items', jsonb_build_array('Pay the factoring company using the remit-to on each load''s pay panel','Do not send freight or claim payments to the carrier''s own bank')),
            'cta', jsonb_build_object('label','Open the pay panel','url','https://loadboot.com/app/broker/#payments'),
            'note', 'You get this once per carrier and factor. The NOA letter is on file with LoadBoot.')),
          null, 'factnoa:' || p_org::text || ':' || b.broker_org::text || ':' || v_key);
      end if;
    exception when others then null; end;
  end loop;
  return n;
end $$;

revoke execute on function app_private.org_noa_document(uuid) from public, anon, authenticated;
revoke execute on function app_private.factor_applies(uuid, uuid) from public, anon, authenticated;
revoke execute on function app_private.factoring_notify_brokers(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- carrier: file / change factoring
create or replace function public.carrier_factoring_set(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'app_private, public' as $function$
declare v_org uuid; v_action text; v_company text; v_mode text; v_doc jsonb; prof app_private.org_payment_profiles; v_known jsonb;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'carrier account required' using errcode='42501'; end if;
  v_action := coalesce(p->>'action','activate');
  select * into prof from app_private.org_payment_profiles where org_id = v_org;

  if v_action = 'release' then
    if coalesce(p->>'release_doc','') = '' then
      raise exception 'upload the factoring company''s signed RELEASE LETTER first — without it brokers must keep paying the factor' using errcode='22023';
    end if;
    update app_private.org_payment_profiles
       set factoring_noa = false, noa_status = 'released', release_doc = p->>'release_doc', updated_at = now(), updated_by = auth.uid()
     where org_id = v_org;
    if not found then raise exception 'no payment profile on file' using errcode='22023'; end if;
    insert into app_private.factoring_noa_reviews(org_id, action, noa_doc, factoring_company, actor)
    values (v_org, 'release_submitted', p->>'release_doc', prof.factoring_company, auth.uid());
    begin
      insert into app_private.notifications(recipient_role, channel, template_key, payload)
      values ('staff','in_app','factoring.released', jsonb_build_object('title','🏦 Factoring RELEASE submitted',
        'body',(select name from public.organizations where id=v_org) || ' uploaded a factor release letter — verify it, then direct payments switch back to their bank.','org',v_org));
    exception when others then null; end;
    return jsonb_build_object('ok',true,'noa_status','released');
  end if;

  if v_action = 'mode' then
    -- switch "factor all" <-> "some factor, some direct" without changing how any broker already worked with is paid
    v_mode := p->>'mode';
    if v_mode is null or v_mode not in ('all','mixed') then raise exception 'mode must be all or mixed' using errcode='22023'; end if;
    if prof.org_id is null or not coalesce(prof.factoring_noa,false) then
      raise exception 'activate factoring first' using errcode='22023';
    end if;
    if v_mode = prof.factoring_mode then return jsonb_build_object('ok',true,'mode',v_mode); end if;
    if v_mode = 'mixed' and coalesce(prof.account_number,'') = '' then
      raise exception 'Add your own bank account first — brokers you set to "direct" pay there.' using errcode='22023';
    end if;
    select coalesce(jsonb_agg(distinct l.broker_org::text), '[]'::jsonb) into v_known
      from app_private.trips t join public.loads l on l.id = t.load_id
     where t.carrier_id = v_org and l.broker_org is not null;
    if v_mode = 'mixed' then
      update app_private.org_payment_profiles set factoring_mode = 'mixed',
        factored_brokers = coalesce((select jsonb_agg(x) from jsonb_array_elements_text(v_known) x
                                      where not (coalesce(prof.direct_brokers,'[]'::jsonb) ? x)), '[]'::jsonb),
        updated_at = now(), updated_by = auth.uid()
       where org_id = v_org;
    else
      update app_private.org_payment_profiles set factoring_mode = 'all',
        direct_brokers = coalesce((select jsonb_agg(distinct x) from (
            select x from jsonb_array_elements_text(v_known) x where not (coalesce(prof.factored_brokers,'[]'::jsonb) ? x)
            union select x from jsonb_array_elements_text(coalesce(prof.direct_brokers,'[]'::jsonb)) x
              where not (coalesce(prof.factored_brokers,'[]'::jsonb) ? x)) s), '[]'::jsonb),
        updated_at = now(), updated_by = auth.uid()
       where org_id = v_org;
    end if;
    insert into app_private.factoring_noa_reviews(org_id, action, note, factoring_company, actor)
    values (v_org, 'mode_changed', 'mode ' || prof.factoring_mode || ' → ' || v_mode, prof.factoring_company, auth.uid());
    return jsonb_build_object('ok',true,'mode',v_mode);
  end if;

  -- activate (file factoring for review)
  v_mode := coalesce(nullif(p->>'mode',''),'all');
  if v_mode not in ('all','mixed') then raise exception 'mode must be all or mixed' using errcode='22023'; end if;
  if prof.org_id is not null and coalesce(prof.factoring_noa,false) and prof.noa_status = 'verified' then
    raise exception 'Your factoring with % is verified. To move to another factor, first upload the release letter from your current factor (Finance → Factoring → Release). To correct the remit-to, use "Edit remit-to".',
      coalesce(prof.factoring_company,'your factor') using errcode='22023';
  end if;
  v_company := nullif(trim(coalesce(p->>'factoring_company','')),'');
  if v_company is null then raise exception 'factoring company name is required' using errcode='22023'; end if;
  if coalesce(p->'remit'->>'account_title','') = '' or coalesce(p->'remit'->>'bank_name','') = '' then
    raise exception 'the factor''s remit-to details (payee name + bank) are required — brokers must pay the FACTOR, not you' using errcode='22023';
  end if;
  if coalesce(p->'remit'->>'account_number','') = '' then
    raise exception 'We need the factor''s full account number, not just the last four digits — brokers pay the factor directly and the bank will reject a partial number.' using errcode='22023';
  end if;
  perform app_private.assert_bank_numbers(p->'remit'->>'account_number', p->'remit'->>'routing_number');
  v_doc := app_private.org_noa_document(v_org);
  if v_doc is null then
    raise exception 'Upload your factoring company''s NOA letter first — LoadBoot checks it before any broker is told to pay your factor.' using errcode='22023';
  end if;
  if v_mode = 'mixed' and (prof.org_id is null or coalesce(prof.account_number,'') = '') then
    raise exception 'Add your own bank account first — brokers you set to "direct" pay there.' using errcode='22023';
  end if;
  insert into app_private.org_payment_profiles as op (org_id, bank_name, account_title, account_number, factoring_company, factoring_noa, factor_details,
      noa_doc, noa_status, factoring_mode, updated_by, updated_at)
  values (v_org, '(no direct bank — factored)', '(factored)', '', v_company, true, coalesce(p->'remit','{}'::jsonb),
      coalesce(nullif(p->>'noa_doc',''), v_doc->>'file_path'), 'pending', v_mode, auth.uid(), now())
  on conflict (org_id) do update set
    factoring_company = excluded.factoring_company, factoring_noa = true,
    factor_details = excluded.factor_details,
    noa_doc = excluded.noa_doc, factoring_mode = excluded.factoring_mode,
    noa_status = 'pending', release_doc = null, noa_verified_by = null, noa_verified_at = null, noa_verify_method = null,
    updated_by = auth.uid(), updated_at = now();
  insert into app_private.factoring_noa_reviews(org_id, action, noa_doc, factoring_company, remit_snapshot, actor)
  values (v_org, 'submitted', v_doc->>'file_path', v_company,
    jsonb_build_object('account_title', p->'remit'->>'account_title', 'bank_name', p->'remit'->>'bank_name',
      'account_last4', right(p->'remit'->>'account_number',4), 'routing_last4', right(coalesce(p->'remit'->>'routing_number',''),4), 'mode', v_mode),
    auth.uid());
  begin
    insert into app_private.notifications(recipient_role, channel, template_key, payload)
    values ('staff','in_app','factoring.noa_submitted', jsonb_build_object('title','🏦 Factoring NOA to verify',
      'body',(select name from public.organizations where id=v_org) || ' → ' || v_company
             || case when v_mode = 'mixed' then ' (some brokers factor, some direct)' else '' end
             || ' — verify the NOA with the factor. Until verified, brokers pay the carrier''s own bank and are not told.','org',v_org));
  exception when others then null; end;
  return jsonb_build_object('ok',true,'noa_status','pending','mode',v_mode);
end; $function$;

-- ---------------------------------------------------------------- carrier: per-broker factor / direct
create or replace function public.carrier_factoring_broker_set(p_broker uuid, p_direct boolean)
returns jsonb language plpgsql security definer set search_path to 'app_private, public' as $function$
declare v_org uuid; prof app_private.org_payment_profiles; v_carrier text; v_broker record; v_before boolean; v_after boolean;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'carrier account required' using errcode='42501'; end if;
  if p_broker is null then raise exception 'broker required' using errcode='22023'; end if;
  select * into prof from app_private.org_payment_profiles where org_id = v_org;
  if prof.org_id is null or not coalesce(prof.factoring_noa,false) or coalesce(prof.noa_status,'none') not in ('pending','verified') then
    raise exception 'activate factoring first — without it every broker already pays you directly' using errcode='22023';
  end if;
  if p_direct and coalesce(prof.account_number,'') = '' then
    raise exception 'Add your own bank account first — a direct broker pays you there.' using errcode='22023';
  end if;
  v_before := app_private.factor_applies(v_org, p_broker);
  update app_private.org_payment_profiles set
    direct_brokers = case when p_direct then (coalesce(direct_brokers,'[]'::jsonb) - p_broker::text) || to_jsonb(p_broker::text)
                          else coalesce(direct_brokers,'[]'::jsonb) - p_broker::text end,
    factored_brokers = case when p_direct then coalesce(factored_brokers,'[]'::jsonb) - p_broker::text
                            else (coalesce(factored_brokers,'[]'::jsonb) - p_broker::text) || to_jsonb(p_broker::text) end,
    updated_at = now(), updated_by = auth.uid()
  where org_id = v_org;
  v_after := app_private.factor_applies(v_org, p_broker);
  -- the broker hears about it only when how they pay actually changes (only possible once the NOA is verified)
  if v_before is distinct from v_after then
    select name into v_carrier from public.organizations where id=v_org;
    select o.name, o.owner_user_id, u.email as owner_email into v_broker
      from public.organizations o left join auth.users u on u.id=o.owner_user_id where o.id=p_broker;
    begin
      insert into app_private.notifications(recipient_user, channel, template_key, payload, status, sent_at)
      values (v_broker.owner_user_id, 'in_app', 'factoring.mode_change', jsonb_build_object(
        'title', case when v_after then '🏦 ' || coalesce(v_carrier,'Carrier') || ' payments go to their FACTOR now'
                      else '🏛 ' || coalesce(v_carrier,'Carrier') || ' bills YOU directly now' end,
        'body', case when v_after
          then 'All bills from this carrier now go to ' || coalesce(prof.factoring_company,'their factoring company') || ' under an NOA — the pay panel shows the factor''s remit-to. Paying the carrier directly can mean paying twice (UCC §9-406).'
          else 'This carrier has excluded you from their factoring assignment — pay their own bank (shown on each load''s pay panel). If you ever received an NOA from ' || coalesce(prof.factoring_company,'their factor') || ', confirm the release with the factor before paying direct.' end,
        'tone', 'warning'), 'sent', now());
    exception when others then null; end;
    begin
      if v_broker.owner_email is not null then
        perform app_private.sys_email(v_broker.owner_email, 'factoring.mode_change',
          'LoadBoot: payment routing changed — ' || coalesce(v_carrier,'carrier'),
          app_private.email_kit(case when v_after then jsonb_build_object(
              'eyebrow', jsonb_build_object('text','Payment change','tone','warning'),
              'title', 'Pay ' || coalesce(prof.factoring_company,'the factor') || ' for ' || coalesce(v_carrier,'this carrier'),
              'intro', coalesce(v_carrier,'This carrier') || ' now assigns its invoices with you to ' || coalesce(prof.factoring_company,'its factoring company') || ' under a Notice of Assignment verified by LoadBoot.',
              'card', jsonb_build_object('title','Paying the carrier directly after an NOA can mean paying twice (UCC §9-406)','tone','danger',
                'items', jsonb_build_array('Pay the factoring company using the remit-to on each load''s pay panel')),
              'cta', jsonb_build_object('label','Open the pay panel','url','https://loadboot.com/app/broker/#payments'))
            else jsonb_build_object(
              'eyebrow', jsonb_build_object('text','Payment change','tone','info'),
              'title', coalesce(v_carrier,'This carrier') || ' now bills you directly',
              'intro', 'This carrier has excluded you from their factoring assignment. Their own bank shows on each load''s pay panel.',
              'card', jsonb_build_object('title','Before you pay direct','tone','warning',
                'items', jsonb_build_array('If you received an NOA from ' || coalesce(prof.factoring_company,'their factor') || ', confirm the release with the factor first')),
              'cta', jsonb_build_object('label','Open the pay panel','url','https://loadboot.com/app/broker/#payments')) end),
          null, 'factmode:' || v_org::text || ':' || p_broker::text || ':' || case when v_after then 'f' else 'd' end || ':' || to_char(now(),'YYYYMMDDHH24MI'));
      end if;
    exception when others then null; end;
  end if;
  return jsonb_build_object('ok', true, 'broker', p_broker, 'mode', case when p_direct then 'direct' else 'factor' end,
    'broker_notified', v_before is distinct from v_after);
end; $function$;

create or replace function public.carrier_factoring_brokers()
returns jsonb language plpgsql stable security definer set search_path to 'app_private, public' as $function$
declare v_org uuid; prof app_private.org_payment_profiles;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'carrier account required' using errcode='42501'; end if;
  select * into prof from app_private.org_payment_profiles where org_id = v_org;
  return jsonb_build_object(
    'factoring_on', coalesce(prof.factoring_noa,false) and coalesce(prof.noa_status,'none') in ('pending','verified'),
    'noa_status', coalesce(prof.noa_status,'none'),
    'mode', coalesce(prof.factoring_mode,'all'),
    'factoring_company', prof.factoring_company,
    'has_own_bank', coalesce(prof.account_number,'') <> '',
    'direct_brokers', coalesce(prof.direct_brokers,'[]'::jsonb),
    'factored_brokers', coalesce(prof.factored_brokers,'[]'::jsonb),
    'brokers', coalesce((select jsonb_agg(jsonb_build_object(
        'org_id', b.broker_org, 'name', b.name, 'trips', b.trips,
        'mode', case when coalesce(prof.direct_brokers,'[]'::jsonb) ? b.broker_org::text then 'direct'
                     when coalesce(prof.factoring_mode,'all') = 'mixed' and not (coalesce(prof.factored_brokers,'[]'::jsonb) ? b.broker_org::text) then 'ask'
                     else 'factor' end)
      order by b.trips desc)
      from (select l.broker_org, o.name, count(*) as trips
              from app_private.trips t join public.loads l on l.id=t.load_id
              join public.organizations o on o.id=l.broker_org
             where t.carrier_id = v_org and l.broker_org is not null
             group by l.broker_org, o.name) b), '[]'::jsonb));
end; $function$;

-- ---------------------------------------------------------------- booking notice: verified + this broker only
create or replace function app_private.trg_trip_noa_notice()
returns trigger language plpgsql security definer set search_path to 'app_private, public' as $function$
declare prof app_private.org_payment_profiles; l record; v_broker record; v_days text; v_carrier text;
begin
  select * into l from public.loads where id = new.load_id;
  if l.broker_org is null or not app_private.factor_applies(new.carrier_id, l.broker_org) then return new; end if;
  select * into prof from app_private.org_payment_profiles where org_id = new.carrier_id;
  select o.name, o.owner_user_id, u.email as owner_email into v_broker
    from public.organizations o left join auth.users u on u.id=o.owner_user_id where o.id = l.broker_org;
  select name into v_carrier from public.organizations where id = new.carrier_id;
  v_days := coalesce(prof.factor_details->>'terms_days_broker','30');
  begin
    insert into app_private.notifications(recipient_user, channel, template_key, payload, status, sent_at)
    values (v_broker.owner_user_id, 'in_app', 'factoring.booking_notice', jsonb_build_object(
      'title', '🏦 Booked with a FACTORED carrier — ' || coalesce(v_carrier,''),
      'body', l.origin || ' → ' || l.destination || ': ALL bills for this trip (freight + any approved claims) are assigned to ' || coalesce(prof.factoring_company,'their factoring company') || ' under an NOA verified by LoadBoot. Pay the factor within ' || v_days || ' days of delivery — the pay panel shows the factor''s remit-to. Paying the carrier directly can mean paying twice (UCC §9-406).',
      'tone', 'warning', 'trip', new.id), 'sent', now());
  exception when others then null; end;
  begin
    if v_broker.owner_email is not null then
      perform app_private.sys_email(v_broker.owner_email, 'factoring.booking_notice',
        'LoadBoot: ' || coalesce(v_carrier,'carrier') || ' is factored — pay ' || coalesce(prof.factoring_company,'the factor') || ' (' || l.origin || ' → ' || l.destination || ')',
        app_private.email_kit(jsonb_build_object(
          'eyebrow', jsonb_build_object('text','Factored carrier · NOA verified','tone','warning'),
          'title', 'This trip''s bills go to ' || coalesce(prof.factoring_company,'the factoring company'),
          'intro', l.origin || ' → ' || l.destination || ' just booked with ' || coalesce(v_carrier,'a carrier') || ', who factors with '
                   || coalesce(prof.factoring_company,'a factoring company') || '. LoadBoot has verified the Notice of Assignment.',
          'facts', jsonb_build_array(
            jsonb_build_object('k','Load','v', l.origin || ' → ' || l.destination),
            jsonb_build_object('k','Pay to','v', coalesce(prof.factoring_company,'')),
            jsonb_build_object('k','Due','v', 'Within ' || v_days || ' days of delivery')),
          'card', jsonb_build_object('title','Never pay the carrier directly — after an NOA that can mean paying twice (UCC §9-406)','tone','danger',
            'items', jsonb_build_array('Freight and any approved claims on this trip go to the factoring company','The remit-to is on the load''s pay panel')),
          'cta', jsonb_build_object('label','Open the pay panel','url','https://loadboot.com/app/broker/#payments'))),
        null, 'factbook:' || new.id::text);
    end if;
  exception when others then null; end;
  begin
    insert into app_private.notifications(recipient_user, channel, template_key, payload, status, sent_at)
    select o.owner_user_id, 'in_app', 'factoring.carrier_note', jsonb_build_object(
      'title', '🏦 This trip pays via ' || coalesce(prof.factoring_company,'your factor'),
      'body', 'The broker was notified to pay your factor. Your money comes from ' || coalesce(prof.factoring_company,'the factor') || ' per your agreement' || case when coalesce(prof.factor_details->>'advance_pct','') <> '' then ' (~' || (prof.factor_details->>'advance_pct') || '% advance after clean paperwork)' else '' end || '. Everything the factor needs — signed rate con, POD/BOL, receipts, invoice — is collected on this trip automatically; grab the 📦 Factoring packet in Finance after delivery.',
      'tone', 'info', 'trip', new.id), 'sent', now()
    from public.organizations o where o.id = new.carrier_id and o.owner_user_id is not null;
  exception when others then null; end;
  return new;
end; $function$;

-- ---------------------------------------------------------------- staff: verify with who / when / how
-- the old function is kept, not removed (a destructive statement stalled the migration tool twice): the 4-argument verify is new, and the old 3-argument
-- one becomes a thin wrapper that refuses a verify without a method but still rejects / reviews a release.
create or replace function public.cc_factoring_verify(p_org uuid, p_ok boolean, p_note text, p_method text)
returns jsonb language plpgsql security definer set search_path to 'app_private, public' as $function$
declare prof app_private.org_payment_profiles; v_doc jsonb; v_email text; v_name text; v_note text; n int := 0; v_status text;
begin
  if not (public.has_global_permission('finance.approve') or public.has_global_permission('carriers.approve')) then
    raise exception 'not authorized' using errcode='42501';
  end if;
  select * into prof from app_private.org_payment_profiles where org_id = p_org;
  if prof.org_id is null then raise exception 'no payment profile' using errcode='22023'; end if;
  v_note := nullif(trim(coalesce(p_note,'')),'');

  if prof.noa_status = 'released' then
    if not p_ok then
      update app_private.org_payment_profiles set factoring_noa = true, noa_status = 'verified' where org_id = p_org;
    end if;
    insert into app_private.factoring_noa_reviews(org_id, action, method, note, noa_doc, factoring_company, actor)
    values (p_org, case when p_ok then 'release_confirmed' else 'release_refused' end, p_method, v_note, prof.release_doc, prof.factoring_company, auth.uid());
    perform app_private.log_audit('factoring.release_' || case when p_ok then 'confirmed' else 'refused' end, 'org', p_org::text, p_org, 'factor release reviewed', jsonb_build_object('note', v_note));
    return jsonb_build_object('ok', true, 'noa_status', case when p_ok then 'released' else 'verified' end);
  end if;

  if prof.noa_status is distinct from 'pending' or not coalesce(prof.factoring_noa,false) then
    raise exception 'nothing to verify — this carrier''s factoring is "%"', coalesce(prof.noa_status,'none') using errcode='22023';
  end if;

  if p_ok then
    if p_method is null or p_method not in ('factor_call','factor_email','factor_portal') then
      raise exception 'say how you verified: a call to the factor (number from the factor''s own website), an email from the factor, or the factor''s portal' using errcode='22023';
    end if;
    v_doc := app_private.org_noa_document(p_org);
    if v_doc is null then
      raise exception 'no NOA letter on file — ask the carrier to upload it before verifying' using errcode='22023';
    end if;
    update app_private.org_payment_profiles
       set noa_status = 'verified', factoring_noa = true, noa_doc = coalesce(noa_doc, v_doc->>'file_path'),
           noa_verified_by = auth.uid(), noa_verified_at = now(), noa_verify_method = p_method
     where org_id = p_org;
    n := app_private.factoring_notify_brokers(p_org);
    v_status := 'verified';
  else
    if v_note is null then raise exception 'write the reason — the carrier sees it' using errcode='22023'; end if;
    update app_private.org_payment_profiles
       set noa_status = 'rejected', noa_verified_by = auth.uid(), noa_verified_at = now(), noa_verify_method = null
     where org_id = p_org;
    v_status := 'rejected';
  end if;

  insert into app_private.factoring_noa_reviews(org_id, action, method, note, noa_doc, factoring_company, remit_snapshot, brokers_notified, actor)
  values (p_org, v_status, case when p_ok then p_method end, v_note, coalesce(v_doc->>'file_path', prof.noa_doc), prof.factoring_company,
    jsonb_build_object('account_title', prof.factor_details->>'account_title', 'bank_name', prof.factor_details->>'bank_name',
      'account_last4', right(coalesce(prof.factor_details->>'account_number',''),4), 'routing_last4', right(coalesce(prof.factor_details->>'routing_number',''),4),
      'mode', prof.factoring_mode),
    case when p_ok then n end, auth.uid());
  perform app_private.log_audit('factoring.noa_' || v_status, 'org', p_org::text, p_org, 'factoring NOA ' || v_status,
    jsonb_build_object('method', p_method, 'note', v_note, 'brokers_notified', n));

  select o.name, u.email into v_name, v_email from public.organizations o left join auth.users u on u.id=o.owner_user_id where o.id=p_org;
  begin
    insert into app_private.notifications(recipient_user, channel, template_key, payload, status, sent_at)
    select o.owner_user_id, 'in_app', 'factoring.decision', jsonb_build_object(
      'title', case when p_ok then '✅ Factoring NOA verified' else '✕ Factoring NOA needs a fix' end,
      'body', coalesce(v_note, case when p_ok then 'Brokers now see your factoring company''s remit-to on loads set to "factor".' else 'Fix the NOA details and resubmit.' end),
      'tone', case when p_ok then 'success' else 'warning' end), 'sent', now()
    from public.organizations o where o.id=p_org and o.owner_user_id is not null;
  exception when others then null; end;
  begin
    if v_email is not null then
      perform app_private.sys_email(v_email, 'factoring.decision',
        case when p_ok then 'LoadBoot: your factoring setup is verified ✅' else 'LoadBoot: your factoring NOA needs a fix' end,
        app_private.email_kit(case when p_ok then jsonb_build_object(
            'eyebrow', jsonb_build_object('text','Factoring verified','tone','success'),
            'title', 'Your factoring setup is verified',
            'intro', 'We confirmed your Notice of Assignment with ' || coalesce(prof.factoring_company,'your factoring company')
                     || '. Brokers now see your factor''s remit-to on every load that is set to "factor".',
            'card', jsonb_build_object('title','What we checked','tone','success','items', jsonb_build_array(
              'NOA letter on file and matched to the remit-to you entered',
              case p_method when 'factor_call' then 'Confirmed by phone with ' when 'factor_email' then 'Confirmed by email with ' else 'Confirmed in the portal of ' end || coalesce(prof.factoring_company,'your factor'),
              'Brokers notified: ' || n)),
            'step', jsonb_build_object('label','Your next step','title','Pick factor or direct per broker','text','Finance → Factoring → Brokers. Any broker can be switched to direct pay at any time.'),
            'cta', jsonb_build_object('label','Open Finance → Factoring','url','https://loadboot.com/app/carrier/#finance'))
          else jsonb_build_object(
            'eyebrow', jsonb_build_object('text','Action needed','tone','warning'),
            'title', 'Your NOA was not accepted',
            'intro', 'We could not verify your factoring with ' || coalesce(prof.factoring_company,'your factoring company') || '. Brokers keep paying your own bank until it is fixed.',
            'card', jsonb_build_object('title','What our team said','tone','warning','items', jsonb_build_array(v_note)),
            'cta', jsonb_build_object('label','Fix it in Finance → Factoring','url','https://loadboot.com/app/carrier/#finance')) end),
        null, 'factdec:' || p_org::text || ':' || v_status || ':' || to_char(now(),'YYYYMMDDHH24MI'));
    end if;
  exception when others then null; end;
  return jsonb_build_object('ok', true, 'noa_status', v_status, 'brokers_notified', n);
end; $function$;
revoke execute on function public.cc_factoring_verify(uuid, boolean, text, text) from public, anon;
grant execute on function public.cc_factoring_verify(uuid, boolean, text, text) to authenticated, service_role;

create or replace function public.cc_factoring_verify(p_org uuid, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path to 'app_private, public' as $function$
begin
  if p_ok and coalesce((select noa_status from app_private.org_payment_profiles where org_id = p_org),'none') <> 'released' then
    raise exception 'say how you verified (call / email / portal) — reload the Command Center to get the new Verify dialog' using errcode='22023';
  end if;
  return public.cc_factoring_verify(p_org, p_ok, p_note, null::text);
end; $function$;

-- ---------------------------------------------------------------- anchor patches (bodies can differ staging vs prod)
create or replace function pg_temp.patch(p_fn regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text; i int;
begin
  d := pg_get_functiondef(p_fn);
  i := position(p_old in d);
  if i = 0 then raise exception '0669: anchor not found in %: %', p_fn, left(p_old, 80); end if;
  if position(p_old in substr(d, i + 1)) > 0 then raise exception '0669: anchor not unique in %', p_fn; end if;
  execute replace(d, p_old, p_new);
end $$;

-- pay panel: factor only when verified AND this broker pays the factor; otherwise the carrier's own bank
select pg_temp.patch('public.pay_instructions(text,uuid)',
  $a$    v_factoring := prof.org_id is not null and coalesce(prof.factoring_noa,false) and coalesce(prof.noa_status,'none') in ('pending','verified') and not (v_payer is not null and coalesce(prof.direct_brokers,'[]'::jsonb) ? v_payer::text);$a$,
  $a$    v_factoring := prof.org_id is not null and app_private.factor_applies(v_payee, v_payer);$a$);
select pg_temp.patch('public.pay_instructions(text,uuid)',
  $a$    elsif prof.org_id is not null then$a$,
  $a$    elsif prof.org_id is not null and coalesce(prof.account_number,'') = '' then
      -- factored-only profile, NOA not verified yet: there is no bank to show anyone
      v_bank := null;
      if coalesce(prof.factoring_noa,false) and prof.noa_status = 'pending' then
        v_warn := '⏳ LoadBoot is verifying this carrier''s payment details. Do not send this payment yet — the pay-to will appear here and we will email you.';
      end if;
    elsif prof.org_id is not null then$a$);
select pg_temp.patch('public.pay_instructions(text,uuid)',
  $a$      if coalesce(prof.noa_status,'none') = 'released' then$a$,
  $a$      if coalesce(prof.factoring_noa,false) and prof.noa_status = 'pending' then
        v_warn := 'ℹ This carrier has asked LoadBoot to verify a factoring NOA. Until LoadBoot verifies it, pay the carrier''s own bank below — you will be emailed if that changes.';
      elsif coalesce(prof.factoring_noa,false) and prof.noa_status = 'verified' then
        v_warn := 'ℹ This carrier factors with others but has set DIRECT pay for your loads — pay their own bank below.';
      elsif coalesce(prof.noa_status,'none') = 'released' then$a$);

-- bank save no longer wipes the factoring switch (only an explicit factoring_company / factoring_noa in p changes them)
select pg_temp.patch('public.cc_set_my_payment_profile(jsonb)',
  $a$tax_id=excluded.tax_id, factoring_company=excluded.factoring_company, factoring_noa=excluded.factoring_noa,$a$,
  $a$tax_id=excluded.tax_id,
    factoring_company=case when p ? 'factoring_company' then excluded.factoring_company else app_private.org_payment_profiles.factoring_company end,
    factoring_noa=case when p ? 'factoring_noa' then excluded.factoring_noa else app_private.org_payment_profiles.factoring_noa end,$a$);

-- onboarding cannot be submitted with factoring chosen and no NOA letter
select pg_temp.patch('public.cc_pocket_submit_onboarding()',
  $a$  if exists (select 1 from app_private.carrier_onboarding where carrier_id = v_org) then$a$,
  $a$  if exists (select 1 from public.profiles pf where pf.id = auth.uid() and pf.factoring_status in ('yes','mixed'))
     and app_private.org_noa_document(v_org) is null then
    raise exception 'You chose factoring, so we need your factoring company''s NOA letter before you can submit. Upload it at the Factoring & payment step.' using errcode='22023';
  end if;
  if exists (select 1 from app_private.carrier_onboarding where carrier_id = v_org) then$a$);

-- staff + carrier reads
select pg_temp.patch('public.cc_carrier_payment_profile(uuid)',
  $a$    'direct_brokers', r.direct_brokers,$a$,
  $a$    'direct_brokers', r.direct_brokers, 'factored_brokers', r.factored_brokers, 'factoring_mode', r.factoring_mode,
    'noa_document', app_private.org_noa_document(p_org),
    'noa_verified_by', r.noa_verified_by, 'noa_verified_at', r.noa_verified_at, 'noa_verify_method', r.noa_verify_method,
    'noa_history', coalesce((select jsonb_agg(jsonb_build_object('action', h.action, 'method', h.method, 'note', h.note, 'at', h.created_at,
        'by', coalesce(pp.contact_name, pp.email), 'brokers_notified', h.brokers_notified, 'factoring_company', h.factoring_company,
        'remit', h.remit_snapshot) order by h.created_at desc)
      from app_private.factoring_noa_reviews h left join public.profiles pp on pp.id = h.actor where h.org_id = p_org), '[]'::jsonb),$a$);
select pg_temp.patch('public.cc_my_payment_profile()',
  $a$    'noa_status', coalesce(r.noa_status,'none'),$a$,
  $a$    'noa_status', coalesce(r.noa_status,'none'), 'factoring_mode', r.factoring_mode,
    'noa_doc_on_file', app_private.org_noa_document(v_org) is not null, 'noa_verified_at', r.noa_verified_at,
    'has_own_bank', coalesce(r.account_number,'') <> '',$a$);

-- ---------------------------------------------------------------- email catalog (CLAUDE.md §6)
update app_private.email_catalog
   set trigger_source = 'app_private.factoring_notify_brokers (called by public.cc_factoring_verify)',
       purpose = 'NOA notice to each broker with an open load — sent only once LoadBoot has verified the NOA (bl_pay_0669)',
       updated_at = now()
 where key = 'factoring.broker_notice';
update app_private.email_catalog
   set purpose = 'Notice of assignment on a booking — only for a verified NOA and a broker set to "factor" (bl_pay_0669)', updated_at = now()
 where key = 'factoring.booking_notice';
update app_private.email_catalog
   set purpose = 'Factoring routing changed for one broker — sent only when how that broker pays actually changes (bl_pay_0669)', updated_at = now()
 where key = 'factoring.mode_change';
