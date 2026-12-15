-- bl_comp_0666 — Insurance ID cards as VIN proof (Insurance verification plan, step 2 of 3). 14 Dec 2026.
--
-- A carrier whose approved COI is "scheduled autos" with no VINs uploads insurance ID cards (or the policy's vehicle
-- schedule) from ONE popup, type preset to the new document type `insurance_id_card`. doc-precheck v9 reads every VIN,
-- the policy number and insurer. CC → Carrier 360 → "VIN proof" lists the cards with the VINs read, whether each is in
-- the fleet / already covered, and whether the card's policy matches the approved certificate. One click adds the VINs
-- to coverage (app_private.coi_vehicles); "Ask again" rejects the card with a reason and bells the carrier.
--
--   protect_document_insert          + 'insurance_id_card' in the carrier-insertable list (no compliance requirement row:
--                                      it is proof for the COI, not a checklist item of its own)
--   app_private.vin_proof_policy_match(card ai_verdict, coi ai_verdict) -> 'same' | 'different' | 'unknown'
--   app_private.vin_proof_rows(org)  the cards + VINs + match, shared by the CC read and the add
--   public.cc_vin_proof_list(carrier)               CC read
--   public.cc_vin_proof_add(carrier, doc, vins[])   add VINs to coverage + approve the card + carrier bell + audit
--   public.cc_vin_proof_ask_again(carrier, doc, why) reject the card + carrier bell (deep link to the popup) + audit
--
-- Anon SECDEF surface: the three public functions revoke execute from public, anon -> stays 36 / 35.

-- 1. Carriers may upload the new type. -------------------------------------------------------------------------
create or replace function public.protect_document_insert()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_ok boolean;
begin
  if not public.is_admin() then
    new.carrier_id  := auth.uid();
    new.status      := 'pending';
    new.reviewed_at := null;
    new.review_note := null;
    if new.file_path is null or position((auth.uid()::text || '/') in new.file_path) <> 1 then
      raise exception 'file_path must be under your own user folder';
    end if;
    if new.file_name is null or length(btrim(new.file_name)) = 0 then
      raise exception 'file_name is required';
    end if;
    if new.type is null then raise exception 'invalid document type'; end if;
    -- operational (trip paperwork + free-form) OR any active compliance requirement type
    -- bl_comp_0666: + insurance_id_card (VIN proof for the approved COI)
    v_ok := new.type in ('rate_con','bol','pod','agreement','other','noa','insurance_id_card')
            or exists (select 1 from app_private.compliance_requirements r
                       where r.active and r.doc_type = new.type);
    if not v_ok then
      raise exception 'invalid document type: %', new.type;
    end if;
  end if;
  return new;
end; $function$;

-- 2. Does the card belong to the same policy as the approved certificate? -------------------------------------
create or replace function app_private.vin_proof_policy_match(p_card jsonb, p_coi jsonb)
 returns text
 language plpgsql
 immutable
 set search_path to 'app_private', 'public', 'pg_temp'
as $function$
declare
  a text := upper(regexp_replace(coalesce(p_card->'fields'->>'policy_number', ''), '[^A-Za-z0-9]', '', 'g'));
  b text := upper(regexp_replace(coalesce(p_coi->'fields'->>'policy_number', ''), '[^A-Za-z0-9]', '', 'g'));
  ia text; ib text;
begin
  if length(a) >= 5 and length(b) >= 5 then
    return case when a = b then 'same' else 'different' end;
  end if;
  -- No policy number on one side: fall back to the insurer's first real word (Progressive, National, Northland...).
  ia := (select w from regexp_split_to_table(lower(coalesce(p_card->'fields'->>'insurer', '')), '[^a-z]+') w
          where length(w) >= 4 and w not in ('insurance', 'mutual', 'company', 'casualty', 'national', 'american', 'general', 'county', 'group', 'specialty', 'property')
          limit 1);
  ib := lower(coalesce(p_coi->'fields'->>'insurer', ''));
  if ia is null or ib = '' then return 'unknown'; end if;
  return case when position(ia in ib) > 0 then 'same' else 'different' end;
end
$function$;
revoke execute on function app_private.vin_proof_policy_match(jsonb, jsonb) from public, anon, authenticated;

-- 3. The cards of one carrier, with what CC needs to decide. -------------------------------------------------
create or replace function app_private.vin_proof_rows(p_org uuid)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'app_private', 'public', 'pg_temp'
as $function$
  with o as (select id, owner_user_id from public.organizations where id = p_org and kind = 'carrier'),
  coi as (select d.ai_verdict from app_private.coi_coverage cv join public.documents d on d.id = cv.document_id
           where cv.org_id = p_org)
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', d.id, 'file_name', d.file_name, 'file_path', d.file_path, 'status', d.status, 'created_at', d.created_at,
      'review_note', d.review_note, 'reviewed_at', d.reviewed_at,
      'verdict', d.ai_verdict->>'verdict', 'summary', d.ai_verdict->>'summary',
      'ai_failed', coalesce((d.ai_verdict->>'ai_failed')::boolean, d.ai_verdict is null),
      'insurer', d.ai_verdict->'fields'->>'insurer', 'policy_number', d.ai_verdict->'fields'->>'policy_number',
      'expiry_date', d.ai_verdict->'fields'->>'expiry_date', 'insured_name', d.ai_verdict->'fields'->>'insured_name',
      'issues', coalesce(d.ai_verdict->'issues', '[]'::jsonb),
      'policy_match', app_private.vin_proof_policy_match(d.ai_verdict, (select ai_verdict from coi)),
      'vins', coalesce((
         select jsonb_agg(jsonb_build_object(
                  'vin', v.vin,
                  'valid', app_private.vin_looks_valid(v.vin),
                  'covered', exists (select 1 from app_private.coi_vehicles x where x.org_id = p_org and x.vin = v.vin),
                  'truck', (select t.unit_no from app_private.fleet_trucks t
                             where t.carrier_id = p_org and app_private.vin_norm(t.vin) = v.vin limit 1))
                order by v.vin)
           from (select distinct app_private.vin_norm(x) vin
                   from jsonb_array_elements_text(case when jsonb_typeof(d.ai_verdict->'fields'->'vins') = 'array'
                                                       then d.ai_verdict->'fields'->'vins' else '[]'::jsonb end) x) v
          where v.vin <> ''), '[]'::jsonb))
    order by d.created_at desc), '[]'::jsonb)
    from o join public.documents d on d.carrier_id = o.owner_user_id
   where d.type = 'insurance_id_card' and d.status in ('pending', 'approved', 'rejected')
$function$;
revoke execute on function app_private.vin_proof_rows(uuid) from public, anon, authenticated;

-- 4. CC read. ---------------------------------------------------------------------------------------------------
create or replace function public.cc_vin_proof_list(p_carrier uuid)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'app_private', 'public', 'pg_temp'
as $function$
declare v_cov app_private.coi_coverage; v_coi jsonb;
begin
  if not (public.has_global_permission('compliance.verify') or public.has_global_permission('documents.review')) then
    raise exception 'not authorized' using errcode='42501';
  end if;
  if not exists (select 1 from public.organizations where id = p_carrier and kind = 'carrier') then
    raise exception 'carrier not found' using errcode='22023';
  end if;
  select * into v_cov from app_private.coi_coverage where org_id = p_carrier;
  select d.ai_verdict into v_coi from public.documents d where d.id = v_cov.document_id;
  return jsonb_build_object(
    'mode', v_cov.mode,
    'vins_pending', app_private.coi_vins_pending(p_carrier),
    'coi', jsonb_build_object('document', v_cov.document_id, 'expiry', v_cov.expiry_date,
             'insurer', v_coi->'fields'->>'insurer', 'policy_number', v_coi->'fields'->>'policy_number'),
    'covered', (select count(*) from app_private.coi_vehicles where org_id = p_carrier),
    'fmcsa_units', (select cv.power_units from app_private.carrier_verifications cv
                     where cv.carrier_org = p_carrier and cv.power_units is not null
                     order by cv.verified_at desc nulls last limit 1),
    'proofs', app_private.vin_proof_rows(p_carrier));
end
$function$;
revoke execute on function public.cc_vin_proof_list(uuid) from public, anon;
grant execute on function public.cc_vin_proof_list(uuid) to authenticated;

-- 5. Add the VINs of one card to coverage. -------------------------------------------------------------------
create or replace function public.cc_vin_proof_add(p_carrier uuid, p_document uuid, p_vins text[] default null, p_note text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'app_private', 'public', 'pg_temp'
as $function$
declare
  v_org public.organizations; v_row jsonb; v_cov app_private.coi_coverage;
  v_vins text[]; v_vin text; v_bad text; v_added int := 0; v_total int;
begin
  if not (public.has_global_permission('compliance.verify') and public.has_global_permission('documents.review')) then
    raise exception 'not authorized' using errcode='42501';
  end if;
  select * into v_org from public.organizations where id = p_carrier and kind = 'carrier';
  if v_org.id is null then raise exception 'carrier not found' using errcode='22023'; end if;
  select r into v_row from jsonb_array_elements(app_private.vin_proof_rows(p_carrier)) r where (r->>'id')::uuid = p_document;
  if v_row is null then raise exception 'That document is not an insurance ID card of this carrier.' using errcode='22023'; end if;
  if v_row->>'status' = 'rejected' then raise exception 'This card was sent back to the carrier; wait for the new upload.' using errcode='22023'; end if;
  if v_row->>'policy_match' = 'different' then
    raise exception 'The card''s policy (% · %) is not the policy on the approved certificate. Ask the carrier again instead.',
      coalesce(v_row->>'insurer', 'insurer not read'), coalesce(v_row->>'policy_number', 'no policy number') using errcode='22023';
  end if;
  select * into v_cov from app_private.coi_coverage where org_id = p_carrier;
  if v_cov.org_id is null or v_cov.mode not in ('any_auto', 'scheduled') then
    raise exception 'Approve the insurance certificate (coverage any auto / scheduled) before adding VINs.' using errcode='22023';
  end if;
  if p_note is not null and length(p_note) > 1000 then raise exception 'Note is over 1000 characters.' using errcode='22023'; end if;

  if p_vins is null then
    select array_agg(x->>'vin') into v_vins from jsonb_array_elements(v_row->'vins') x;
  else
    select array_agg(distinct app_private.vin_norm(x)) into v_vins from unnest(p_vins) x where btrim(coalesce(x, '')) <> '';
  end if;
  if coalesce(array_length(v_vins, 1), 0) = 0 then
    raise exception 'No VIN to add — none was read from this card. Type them in, or ask the carrier again.' using errcode='22023';
  end if;
  foreach v_vin in array v_vins loop
    if not app_private.vin_looks_valid(v_vin) then v_bad := coalesce(v_bad || ', ', '') || v_vin; end if;
  end loop;
  if v_bad is not null then raise exception 'Not a valid VIN: %', v_bad using errcode='22023'; end if;

  with ins as (
    insert into app_private.coi_vehicles (org_id, vin, document_id, added_by)
    select p_carrier, v, p_document, auth.uid() from unnest(v_vins) v
    on conflict (org_id, vin) do nothing
    returning 1)
  select count(*) into v_added from ins;
  select count(*) into v_total from app_private.coi_vehicles where org_id = p_carrier;

  update public.documents
     set status = 'approved', reviewed_at = now(),
         review_note = coalesce(nullif(btrim(p_note), ''), 'VIN proof accepted — ' || array_length(v_vins, 1) || ' VIN(s) on coverage.')
   where id = p_document;

  if v_added > 0 and v_org.owner_user_id is not null then
    begin
      insert into app_private.notifications(recipient_role, recipient_user, channel, template_key, payload, status, sent_at)
      values ('carrier', v_org.owner_user_id, 'in_app', 'compliance.vins_added',
        jsonb_build_object(
          'title', case when v_added = 1 then '1 more truck is covered. You can post it now'
                        else v_added || ' more trucks are covered. You can post them now' end,
          'body',  'We matched the VIN' || case when v_added = 1 then '' else 's' end || ' on your insurance ID card'
                   || case when v_added = 1 then '' else 's' end || ' to your policy. Trucks with these VINs can be posted and dispatched.',
          'tone',  'success',
          'url',   '/app/carrier/#fleet',
          'subject', p_carrier::text), 'sent', now());
    exception when others then null;   -- a notice must never block the decision
    end;
  end if;

  perform app_private.log_audit('compliance.vin_proof_add', 'carrier', p_carrier::text, p_carrier,
    format('%s VIN(s) added to coverage from insurance ID card (%s new, %s on coverage now)', array_length(v_vins, 1), v_added, v_total),
    jsonb_build_object('document', p_document, 'vins', to_jsonb(v_vins), 'added', v_added, 'policy_match', v_row->>'policy_match'));

  return jsonb_build_object('ok', true, 'added', v_added, 'vins', to_jsonb(v_vins), 'covered', v_total,
    'vins_pending', app_private.coi_vins_pending(p_carrier));
end
$function$;
revoke execute on function public.cc_vin_proof_add(uuid, uuid, text[], text) from public, anon;
grant execute on function public.cc_vin_proof_add(uuid, uuid, text[], text) to authenticated;

-- 6. Send a card back. -------------------------------------------------------------------------------------
create or replace function public.cc_vin_proof_ask_again(p_carrier uuid, p_document uuid, p_reason text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'app_private', 'public', 'pg_temp'
as $function$
declare v_org public.organizations; v_doc public.documents;
begin
  if not (public.has_global_permission('compliance.verify') and public.has_global_permission('documents.review')) then
    raise exception 'not authorized' using errcode='42501';
  end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'Say what is wrong — the carrier sees it.' using errcode='22023'; end if;
  if length(p_reason) > 1000 then raise exception 'Reason is over 1000 characters.' using errcode='22023'; end if;
  select * into v_org from public.organizations where id = p_carrier and kind = 'carrier';
  if v_org.id is null then raise exception 'carrier not found' using errcode='22023'; end if;
  select * into v_doc from public.documents
   where id = p_document and type = 'insurance_id_card' and carrier_id = v_org.owner_user_id;
  if v_doc.id is null then raise exception 'That document is not an insurance ID card of this carrier.' using errcode='22023'; end if;

  update public.documents set status = 'rejected', reviewed_at = now(), review_note = btrim(p_reason) where id = p_document;

  if v_org.owner_user_id is not null then
    begin
      insert into app_private.notifications(recipient_role, recipient_user, channel, template_key, payload, status, sent_at)
      values ('carrier', v_org.owner_user_id, 'in_app', 'compliance.vin_proof_again',
        jsonb_build_object(
          'title', 'Please upload your insurance ID card again',
          'body',  btrim(p_reason),
          'tone',  'action',
          'url',   '/app/carrier/#documents/id-cards',
          'subject', p_carrier::text), 'sent', now());
    exception when others then null;
    end;
  end if;

  perform app_private.log_audit('compliance.vin_proof_again', 'carrier', p_carrier::text, p_carrier,
    'Insurance ID card sent back: ' || left(btrim(p_reason), 200), jsonb_build_object('document', p_document));
  return jsonb_build_object('ok', true);
end
$function$;
revoke execute on function public.cc_vin_proof_ask_again(uuid, uuid, text) from public, anon;
grant execute on function public.cc_vin_proof_ask_again(uuid, uuid, text) to authenticated;
