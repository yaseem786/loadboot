-- bl_comp_0724 — a new W-9 no longer puts an approved carrier on hold (handoff 17 Dec 2026, B6).
--
-- Before: cc_carrier_submit_w9 always set the 'w9' requirement to 'pending'. A carrier whose W-9 was already approved
-- who filled the form again (to fix an address, a new EIN, or by mistake) went on hold until staff looked at it.
-- Now:
--   * w9_submissions gets a review stamp (approved / rejected / superseded; null = waiting for staff).
--   * Submitting while the W-9 is 'valid' keeps it 'valid'. The note says a new W-9 is waiting; the approved one stays in force.
--   * cc_set_compliance('w9','valid') approves the newest submission (older waiting ones become superseded).
--     cc_set_compliance('w9','rejected') while an approved W-9 is in force and a new one waits rejects ONLY the new one:
--     the requirement stays 'valid', the carrier gets an in-app notice with the reason (no hold, no e-mail).
--     Rejecting again (nothing waiting) is the normal rejection of the W-9 itself.
--   * cc_carrier_w9: the carrier's own executed copy is the approved one while a newer one waits ('newer_waiting').
--     Staff see the newest (the one to review) with 'waiting'.
--   * cc_get_carrier_compliance: 'replacement_waiting' on the W-9 row for the Carrier 360 chip.
-- No new public function. Grants are unchanged (create or replace keeps them).

alter table app_private.w9_submissions
  add column if not exists review text check (review in ('approved', 'rejected', 'superseded')),
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid;

-- Backfill: every submission but each carrier's newest is history; the newest takes the requirement's decision
-- when it was made after the signature, otherwise it is still waiting.
with ranked as (
  select w.id, w.carrier_id, w.signed_at,
         row_number() over (partition by w.carrier_id order by w.signed_at desc) rn
    from app_private.w9_submissions w
)
update app_private.w9_submissions w
   set review = case
                  when r.rn > 1 then 'superseded'
                  when c.status = 'valid' and c.verified_at >= r.signed_at then 'approved'
                  when c.status = 'rejected' and c.verified_at >= r.signed_at then 'rejected'
                  else null end,
       reviewed_at = case when r.rn > 1 then null else c.verified_at end
  from ranked r
  left join app_private.carrier_compliance c on c.carrier_id = r.carrier_id and c.requirement_key = 'w9'
 where w.id = r.id and w.review is null;
update app_private.w9_submissions set reviewed_at = null where review is null;

create or replace function pg_temp.lb_patchn(p_fn regprocedure, p_a text[], p_b text[])
returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn); v_n int; i int;
begin
  for i in 1 .. array_length(p_a, 1) loop
    v_n := (length(v_def) - length(replace(v_def, p_a[i], ''))) / greatest(length(p_a[i]), 1);
    if v_n <> 1 then raise exception 'bl_comp_0724: anchor % found % time(s) in % — patch by hand', i, v_n, p_fn; end if;
  end loop;
  for i in 1 .. array_length(p_a, 1) loop v_def := replace(v_def, p_a[i], p_b[i]); end loop;
  execute v_def;
end $$;

-- 1. submit: keep an approved W-9 in force
create or replace function public.cc_carrier_submit_w9(p jsonb)
 returns text
 language plpgsql
 security definer
 set search_path to 'app_private, public'
as $function$
declare v_org uuid; v_tin text; v_last4 text; v_signer text;
        v_name text; v_class text; v_llc text; v_csz text; v_orgname text;
        v_prev text; v_id uuid; v_ret text;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'not a carrier account' using errcode='42501'; end if;

  v_signer := coalesce(trim(p->>'signer_name'),'');
  if v_signer = '' then raise exception 'signature required' using errcode='22023'; end if;

  v_name  := coalesce(trim(p->>'name'),'');
  v_class := coalesce(trim(p->>'classification'),'');
  v_llc   := coalesce(trim(p->>'llc_class'),'');
  v_csz   := coalesce(trim(p->>'city_state_zip'),'');
  v_tin   := regexp_replace(coalesce(p->>'tin',''),'[^0-9]','','g');
  select name into v_orgname from public.organizations where id = v_org;

  if v_name = '' then
    raise exception 'Line 1 needs a name.' using errcode='22023';
  end if;

  if v_class ilike 'Individual%'
     and (app_private.looks_like_company(v_name)
          or lower(v_name) = lower(coalesce(v_orgname,'\x00'))) then
    raise exception 'Line 1 says "%" but the tax classification is Individual / sole proprietor. The IRS treats those as two different taxpayers. Put your own legal name on Line 1 and "%" on Line 2 — or, if the company has its own EIN and files its own return, change the classification.',
      v_name, v_name using errcode='LB010';
  end if;

  if v_class ilike '%Limited liability%' and v_llc = '' then
    raise exception 'An LLC has to say how the IRS taxes it — C corporation, S corporation or Partnership. It is on your IRS election letter.'
      using errcode='LB013';
  end if;

  if not app_private.has_us_state_zip(v_csz) then
    raise exception 'City, state and ZIP must all be there — for example "Hazel Green, AL 35750". The two-letter state is the part that usually gets missed.'
      using errcode='LB011';
  end if;

  if length(v_tin) <> 9 then
    raise exception 'A TIN is nine digits — an EIN like 12-3456789 or an SSN like 123-45-6789.'
      using errcode='LB012';
  end if;

  v_last4 := right(v_tin,4);
  select c.status into v_prev from app_private.carrier_compliance c where c.carrier_id = v_org and c.requirement_key = 'w9';
  insert into app_private.w9_submissions(carrier_id,name,business_name,classification,llc_class,address,city_state_zip,tin,tin_last4,signer_name,signed_date,ref)
    values (v_org, v_name, nullif(p->>'business_name',''), v_class, nullif(v_llc,''), p->>'address', v_csz, v_tin, v_last4, v_signer, nullif(p->>'signed_date','')::date, coalesce(p->>'ref','LB-W9'))
    returning id into v_id;
  -- an earlier W-9 that was still waiting is replaced by this one
  update app_private.w9_submissions set review = 'superseded'
   where carrier_id = v_org and id <> v_id and review is null;

  if v_prev = 'valid' then
    -- bl_comp_0724: the approved W-9 stays in force; staff review the new one (Carrier 360 shows "New W-9 to review")
    update app_private.carrier_compliance
       set note = 'New W-9 completed by '||v_signer||' (TIN ****'||coalesce(v_last4,'')||') is waiting for review. The approved W-9 stays in force until then.',
           updated_at = now()
     where carrier_id = v_org and requirement_key = 'w9';
    v_ret := 'valid';
  else
    insert into app_private.carrier_compliance(carrier_id, requirement_key, status, note, updated_at)
      values (v_org, 'w9', 'pending', 'W-9 completed by '||v_signer||' (TIN ****'||coalesce(v_last4,'')||')', now())
    on conflict (carrier_id, requirement_key) do update set status='pending', note=excluded.note, updated_at=now();
    v_ret := 'pending';
  end if;
  perform app_private.log_audit('w9.submitted','carrier', v_org::text, null,
    'W-9 completed by '||v_signer || case when v_ret = 'valid' then ' (approved W-9 stays in force until review)' else '' end,
    jsonb_build_object('name',v_signer,'last4',v_last4,'kept_valid', v_ret = 'valid'));
  perform app_private.emit_event('w9.submitted','carrier', v_org::text, jsonb_build_object('name',v_signer,'replacement', v_ret = 'valid'));
  return v_ret;
end; $function$;

-- 2. the executed copy
create or replace function public.cc_carrier_w9(p_org uuid default null::uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'app_private', 'public'
as $function$
declare v_org uuid; v jsonb; v_ok jsonb; v_valid boolean;
begin
  if p_org is not null then
    if not public.is_active_staff() then raise exception 'not authorized' using errcode='42501'; end if;
    v_org := p_org;
  else
    v_org := app_private.my_carrier_org();
    if v_org is null then return null; end if;
  end if;
  select to_jsonb(w) into v from app_private.w9_submissions w where w.carrier_id=v_org order by w.signed_at desc limit 1;
  if v is null then return null; end if;
  v_valid := exists (select 1 from app_private.carrier_compliance c where c.carrier_id = v_org and c.requirement_key = 'w9' and c.status = 'valid');
  if v_valid and v->>'review' is null then
    if p_org is not null then
      -- staff: the newest is the one to review
      return v || jsonb_build_object('waiting', true);
    end if;
    -- carrier: their executed copy is the approved one until the new one is reviewed
    select to_jsonb(w) into v_ok from app_private.w9_submissions w
     where w.carrier_id = v_org and w.review = 'approved' order by w.signed_at desc limit 1;
    return coalesce(v_ok, v) || jsonb_build_object('newer_waiting', true);
  end if;
  return v;
end; $function$;

-- 3. staff decision
select pg_temp.lb_patchn('public.cc_set_compliance(uuid,text,text,date,text)'::regprocedure,
  array[
$a$declare v_req app_private.compliance_requirements; v_final text; v_name text; v_doc uuid;$a$,
$a$  if v_name is null then raise exception 'carrier not found' using errcode='22023'; end if;$a$,
$a$  update app_private.carrier_onboarding set stage='compliance_check'$a$
  ],
  array[
$b$declare v_req app_private.compliance_requirements; v_final text; v_name text; v_doc uuid; v_w9 uuid; v_w9_review text;$b$,
$b$  if v_name is null then raise exception 'carrier not found' using errcode='22023'; end if;

  -- bl_comp_0724: an approved W-9 is in force and a newer one waits → "rejected" rejects only the newer one.
  if p_requirement_key = 'w9' and p_status = 'rejected'
     and exists (select 1 from app_private.carrier_compliance c where c.carrier_id = p_carrier and c.requirement_key = 'w9' and c.status = 'valid') then
    select w.id, w.review into v_w9, v_w9_review from app_private.w9_submissions w
     where w.carrier_id = p_carrier order by w.signed_at desc limit 1;
    if v_w9 is not null and v_w9_review is null
       and exists (select 1 from app_private.w9_submissions w where w.carrier_id = p_carrier and w.review = 'approved') then
      update app_private.w9_submissions set review = 'rejected', reviewed_at = now(), reviewed_by = auth.uid() where id = v_w9;
      update app_private.carrier_compliance
         set note = left('Your new W-9 was not accepted: ' || coalesce(nullif(btrim(p_note), ''), 'please fill it in again.')
                         || ' The W-9 approved earlier stays in force.', 1000),
             updated_at = now()
       where carrier_id = p_carrier and requirement_key = 'w9';
      begin
        insert into app_private.notifications(recipient_role, recipient_user, channel, template_key, payload, status, sent_at)
        select 'carrier', om.user_id, 'in_app', 'document.reviewed.rejected',
               jsonb_build_object('title', '⚠ Your new W-9 was not accepted',
                 'body', coalesce(nullif(btrim(p_note), ''), 'Please fill it in again.')
                         || ' Your earlier W-9 stays on file, so nothing is on hold.',
                 'tone', 'warning', 'url', '/app/carrier/#documents', 'dedupe', 'w9repl:' || v_w9::text),
               'sent', now()
          from public.organization_memberships om
         where om.org_id = p_carrier and om.status = 'active'
         limit 3;
      exception when others then null; end;
      perform app_private.log_audit('compliance.set', 'carrier', p_carrier::text, null,
         'w9 replacement -> rejected (approved W-9 stays in force)',
         jsonb_build_object('requirement', 'w9', 'status', 'valid', 'replacement', v_w9, 'replacement_review', 'rejected', 'note', p_note));
      return 'valid';
    end if;
  end if;$b$,
$b$  -- bl_comp_0724: stamp the in-app W-9 the decision was about
  if p_requirement_key = 'w9' and v_final in ('valid', 'rejected') then
    select w.id into v_w9 from app_private.w9_submissions w where w.carrier_id = p_carrier order by w.signed_at desc limit 1;
    if v_w9 is not null then
      update app_private.w9_submissions
         set review = case when v_final = 'valid' then 'approved' else 'rejected' end, reviewed_at = now(), reviewed_by = auth.uid()
       where id = v_w9;
      update app_private.w9_submissions set review = 'superseded'
       where carrier_id = p_carrier and id <> v_w9 and review is null;
    end if;
  end if;
  update app_private.carrier_onboarding set stage='compliance_check'$b$
  ]);

-- 4. Carrier 360 chip
select pg_temp.lb_patchn('public.cc_get_carrier_compliance(uuid)'::regprocedure,
  array[$a$'verified_at',c.verified_at,'note',c.note,'document_id',c.document_id)$a$],
  array[$b$'verified_at',c.verified_at,'note',c.note,'document_id',c.document_id,
            'replacement_waiting', (r.key = 'w9' and c.status = 'valid'
               and exists (select 1 from app_private.w9_submissions w where w.carrier_id = p_carrier and w.review is null)))$b$]);
