-- bl_comp_0664 — FMCSA INSURANCE FILING, CHECKED EVERY DAY (14 Dec 2026)
--
-- What FMCSA itself holds on file for a carrier's liability insurance (BI&PD), read live from QCMobile.
-- fmcsa-verify v37 already returns it as `carrier.insuranceOnFile`; the daily authority check
-- (fmcsa_authority_dispatch -> fmcsa_authority_collect) already calls fmcsa-verify for every carrier.
-- So no new fetch job: the collector hands each response to insurance_filing_record(), which keeps
-- one row per carrier and alerts staff when the filing DROPS (cancelled / lapsed / below the minimum).
--
-- Sources checked and rejected first (14 Dec 2026):
--   * data.transportation.gov "ActPendInsur" (qh9u-swkp): newest posting 14 May 2026 - stale.
--   * li-public.fmcsa.dot.gov: live, but behind reCAPTCHA.
-- QCMobile gives amounts (in $1,000s) and required flags, NOT the insurer's name or the policy number.
-- Those stay with the COI review (agent copy). Nothing here pauses a carrier: staff decide.
--
-- Status:
--   ok              BI&PD on file >= FMCSA's required amount
--   below_required  something on file, but less than required
--   none_on_file    required, nothing on file (cancelled or never filed)
--   not_required    FMCSA does not require a filing (intrastate / private carrier)
--
-- STAGING ONLY (data, not part of this file): staging has no FMCSA_WEBKEY secret, so on 14 Dec 2026
-- app_private.fmcsa_config.function_url on STAGING was pointed at PROD's fmcsa-verify (v37). The
-- request body carries only dot/mc - no carrier_org - so prod saves nothing. Revert it to the staging
-- URL once FMCSA_WEBKEY is set on staging. Prod's config is untouched.

create table if not exists app_private.carrier_insurance_filings (
  carrier_id            uuid primary key references public.organizations(id) on delete cascade,
  dot_number            text,
  status                text not null check (status in ('ok','below_required','none_on_file','not_required')),
  bipd_on_file          integer,          -- dollars
  bipd_required_amount  integer,          -- dollars
  bipd_required         text,             -- FMCSA flag as sent (Y / N / u)
  cargo_on_file         integer,
  cargo_required        text,
  bond_on_file          integer,
  bond_required         text,
  raw                   jsonb,
  checked_at            timestamptz not null default now(),
  status_since          timestamptz not null default now(),
  last_ok_at            timestamptz,
  prev_status           text,
  prev_bipd_on_file     integer,
  updated_at            timestamptz not null default now()
);
alter table app_private.carrier_insurance_filings enable row level security;
revoke all on app_private.carrier_insurance_filings from public, anon, authenticated;

create or replace function app_private.insurance_filing_record(p_org uuid, p_car jsonb)
returns text
language plpgsql
security definer
set search_path to 'app_private, public'
as $function$
declare
  ins jsonb := p_car->'insuranceOnFile'->'raw';
  v_on int; v_req_amt int; v_req text; v_status text;
  old app_private.carrier_insurance_filings%rowtype; v_name text;
  amt text;
begin
  if p_org is null or ins is null or jsonb_typeof(ins) <> 'object' then return 'no_data'; end if;

  v_on      := nullif(regexp_replace(coalesce(ins->>'bipdInsuranceOnFile',''), '[^0-9]', '', 'g'), '')::int * 1000;
  v_req_amt := nullif(regexp_replace(coalesce(ins->>'bipdRequiredAmount',''),  '[^0-9]', '', 'g'), '')::int * 1000;
  v_req     := upper(btrim(coalesce(ins->>'bipdInsuranceRequired','')));

  v_status := case
    when v_req <> 'Y'                                   then 'not_required'
    when coalesce(v_on,0) = 0                           then 'none_on_file'
    when v_req_amt is not null and v_on < v_req_amt     then 'below_required'
    else 'ok' end;

  select * into old from app_private.carrier_insurance_filings where carrier_id = p_org;

  insert into app_private.carrier_insurance_filings as f
    (carrier_id, dot_number, status, bipd_on_file, bipd_required_amount, bipd_required,
     cargo_on_file, cargo_required, bond_on_file, bond_required, raw, checked_at, status_since, last_ok_at, updated_at)
  values
    (p_org, nullif(p_car->>'dotNumber',''), v_status, v_on, v_req_amt, nullif(v_req,''),
     nullif(regexp_replace(coalesce(ins->>'cargoInsuranceOnFile',''), '[^0-9]', '', 'g'), '')::int * 1000,
     nullif(btrim(coalesce(ins->>'cargoInsuranceRequired','')),''),
     nullif(regexp_replace(coalesce(ins->>'bondInsuranceOnFile',''), '[^0-9]', '', 'g'), '')::int * 1000,
     nullif(btrim(coalesce(ins->>'bondInsuranceRequired','')),''),
     p_car->'insuranceOnFile', now(), now(), case when v_status = 'ok' then now() end, now())
  on conflict (carrier_id) do update set
     dot_number = coalesce(excluded.dot_number, f.dot_number),
     status = excluded.status,
     bipd_on_file = excluded.bipd_on_file, bipd_required_amount = excluded.bipd_required_amount,
     bipd_required = excluded.bipd_required,
     cargo_on_file = excluded.cargo_on_file, cargo_required = excluded.cargo_required,
     bond_on_file = excluded.bond_on_file, bond_required = excluded.bond_required,
     raw = excluded.raw, checked_at = now(),
     status_since = case when f.status is distinct from excluded.status then now() else f.status_since end,
     last_ok_at = case when excluded.status = 'ok' then now() else f.last_ok_at end,
     prev_status = case when f.status is distinct from excluded.status then f.status else f.prev_status end,
     prev_bipd_on_file = case when f.bipd_on_file is distinct from excluded.bipd_on_file then f.bipd_on_file else f.prev_bipd_on_file end,
     updated_at = now();

  -- Only a CHANGE is news. First reading: alert only when it is already bad.
  if (old.carrier_id is null and v_status in ('none_on_file','below_required'))
     or (old.carrier_id is not null and old.status is distinct from v_status) then
    perform app_private.log_audit('compliance.insurance_filing.change', 'organization', p_org::text, p_org,
      'FMCSA insurance filing: ' || coalesce(old.status,'first read') || ' -> ' || v_status,
      jsonb_build_object('from', old.status, 'to', v_status, 'bipd_on_file', v_on,
                         'bipd_required_amount', v_req_amt, 'prev_bipd_on_file', old.bipd_on_file));
    if v_status in ('none_on_file','below_required') then
      select name into v_name from public.organizations where id = p_org;
      amt := case when v_on is null then 'nothing' else '$' || to_char(v_on, 'FM999,999,999') end;
      insert into app_private.notifications(recipient_role, channel, template_key, payload, status, sent_at)
      values ('staff','in_app','insurance.filing_dropped',
        jsonb_build_object(
          'title', 'FMCSA insurance filing ' || case when v_status = 'none_on_file' then 'missing' else 'below minimum' end
                   || ' — ' || coalesce(v_name,'carrier'),
          'body', 'FMCSA shows ' || amt || ' of liability insurance on file'
                  || coalesce(' (required $' || to_char(v_req_amt, 'FM999,999,999') || ')', '')
                  || case when old.status = 'ok' then '. It was fine on the last check - the policy may have been cancelled.' else '.' end
                  || ' Nothing has been paused. Check before dispatching.',
          'tone','urgent',
          'url', '/app/command-center/#/carrier?id=' || p_org::text,
          'org_id', p_org), 'sent', now());
    end if;
  end if;
  return v_status;
end;
$function$;
revoke execute on function app_private.insurance_filing_record(uuid, jsonb) from public, anon, authenticated;

-- Hook it into the daily collector. Anchor-patched so the rest of the function is untouched, and
-- wrapped so a fault here can never break the authority check.
do $do$
declare d text; a text := E'      v_carriers := v_carriers + 1;\n';
begin
  select pg_get_functiondef('app_private.fmcsa_authority_collect()'::regprocedure) into d;
  if position('insurance_filing_record' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then
    raise exception 'bl_comp_0664: anchor not found exactly once in fmcsa_authority_collect';
  end if;
  d := replace(d, a, a ||
    E'      begin perform app_private.insurance_filing_record(r.org_id, car);\n' ||
    E'      exception when others then raise warning ''insurance_filing_record % : %'', r.org_id, sqlerrm; end;\n');
  execute d;
end $do$;

-- Staff read for Carrier 360. Not anon; staff-checked inside.
create or replace function public.cc_carrier_insurance_filing(p_carrier uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'app_private, public'
as $function$
  select case when not (public.has_global_permission('carriers.view') or public.has_global_permission('carriers.approve')
                        or public.has_global_permission('dispatch.manage'))
    then jsonb_build_object('error','not authorized')
    else coalesce((select to_jsonb(f) - 'raw' || jsonb_build_object('read_from','FMCSA QCMobile (live)',
                     'stale', f.checked_at < now() - interval '3 days')
                     from app_private.carrier_insurance_filings f where f.carrier_id = p_carrier),
                  jsonb_build_object('none', true)) end;
$function$;
revoke execute on function public.cc_carrier_insurance_filing(uuid) from public, anon;
grant execute on function public.cc_carrier_insurance_filing(uuid) to authenticated;
