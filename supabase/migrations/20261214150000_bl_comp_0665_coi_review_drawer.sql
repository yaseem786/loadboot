-- bl_comp_0665 — CC CARRIER 360: ONE COI REVIEW DRAWER (14 Dec 2026)
--
-- Plan: "Insurance verification plan" artifact, section 2. The certificate of insurance is approved in ONE
-- place (Carrier 360 -> Onboarding & compliance -> COI -> Review). Coverage (Any auto / Scheduled + VINs)
-- is saved in the same click, and the agent copy is asked for EVERY time, unless the certificate itself
-- came from the insurance agent (and the PDF edit check is clean).
--
-- New:
--   app_private.coi_ai_read(doc)          one reading of the AI's answer: coverage_basis FIRST, then VINs,
--                                         then the old wording guess. Used by the ingest AND the drawer.
--   public.cc_coi_review_context(org,doc) everything the drawer shows, in one read (staff only).
--   public.cc_coi_review_save(...)        approve/reject + expiry + coverage + VINs + provenance + agent-copy
--                                         request + audit, in one transaction (staff only).
-- Fixed (bugs listed in the plan):
--   * "Approve · agent copy" never ran the VIN reading -> cc_compliance_approve_agent_copy now ingests the
--     certificate on file (the ingest itself keeps a reviewer's same-document decision, bl_fix_0311).
--   * the same path muted the carrier's "add your truck" notice: trg_coi_approved_add_truck no longer reads
--     lb.compdec_mute (that switch is for the decision EMAIL only; the notice is in-app).
--   * VIN reading ignored the AI's coverage_basis answer -> coi_ingest_from_document uses coi_ai_read.
-- Anon SECDEF surface: both new public functions revoke execute from public, anon -> stays 36 / 35.

-- 1. One reading of the AI's coverage answer. -------------------------------------------------------------
create or replace function app_private.coi_ai_read(p_document uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'app_private', 'public'
as $function$
declare
  v_doc public.documents;
  v_txt text; v_basis text; v_vins text[]; v_mode text; v_why text;
begin
  select * into v_doc from public.documents where id = p_document;
  if v_doc.id is null then
    return jsonb_build_object('mode', 'unknown', 'vins', '[]'::jsonb, 'why', 'document not found');
  end if;
  v_txt   := coalesce(v_doc.ai_verdict->'fields'->>'vehicles_listed', '');
  v_basis := coalesce(v_doc.ai_verdict->'fields'->>'coverage_basis', '');

  -- Strip hyphens and dots first: certificates print VINs broken up, and a
  -- missed VIN locks a carrier out of their own truck.
  select array_agg(distinct m[1]) into v_vins
    from regexp_matches(
      upper(regexp_replace(regexp_replace(v_txt, '[-.]', '', 'g'), '[^A-Za-z0-9]', ' ', 'g')),
      '(?:^|[[:space:]])([A-HJ-NPR-Z0-9]{17})(?:[[:space:]]|$)',
      'g'
    ) m;

  if v_basis ~* '(any auto|all owned|owned autos|all autos|any vehicle)' then
    v_mode := 'any_auto';  v_why := 'AI read the box: ' || v_basis;
  elsif coalesce(array_length(v_vins, 1), 0) > 0 then
    v_mode := 'scheduled'; v_why := 'VINs printed on the certificate';
  elsif v_basis ~* 'schedul' then
    v_mode := 'scheduled'; v_why := 'AI read the box: ' || v_basis || ' (no VINs printed)';
  elsif v_txt ~* '(any auto|all owned|owned autos|all autos|any vehicle)' then
    v_mode := 'any_auto';  v_why := 'Wording on the certificate';
  else
    v_mode := 'unknown';   v_why := 'AI could not tell';
  end if;

  return jsonb_build_object('mode', v_mode, 'why', v_why, 'basis', nullif(v_basis, ''),
    'vins', coalesce(to_jsonb(v_vins), '[]'::jsonb));
end
$function$;
revoke execute on function app_private.coi_ai_read(uuid) from public, anon, authenticated;

-- 2. The approval-time ingest uses that reading (body otherwise as on prod, bl_fix_0311 kept). --------------
create or replace function app_private.coi_ingest_from_document(p_document uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'app_private', 'public'
as $function$
declare
  v_doc public.documents;
  v_org uuid;
  v_read jsonb;
  v_vins text[];
  v_mode text;
  v_exp date;
  v_existing app_private.coi_coverage;
  v_existing_vins integer := 0;
begin
  select * into v_doc from public.documents where id = p_document;
  if v_doc.id is null or v_doc.type <> 'insurance' then
    return jsonb_build_object('ok', false, 'reason', 'not an insurance document');
  end if;

  select id into v_org
    from public.organizations
   where kind = 'carrier' and owner_user_id = v_doc.carrier_id
   limit 1;
  if v_org is null then
    return jsonb_build_object('ok', false, 'reason', 'no carrier org');
  end if;

  -- bl_fix_0311: approval must not erase a reviewer's same-document decision.
  select * into v_existing
    from app_private.coi_coverage
   where org_id = v_org;

  if v_existing.org_id is not null
     and v_existing.source = 'staff'
     and v_existing.document_id = p_document then
    select count(*)::integer into v_existing_vins
      from app_private.coi_vehicles
     where org_id = v_org;

    return jsonb_build_object(
      'ok', true,
      'preserved', true,
      'mode', v_existing.mode,
      'vins', v_existing_vins
    );
  end if;

  -- bl_comp_0665: the AI's own "any auto / scheduled" answer first (coi_ai_read).
  v_read := app_private.coi_ai_read(p_document);
  v_mode := v_read->>'mode';
  select array_agg(x) into v_vins from jsonb_array_elements_text(v_read->'vins') x;

  begin
    v_exp := nullif(v_doc.ai_verdict->'fields'->>'expiry_date', '')::date;
  exception when others then
    v_exp := null;
  end;

  insert into app_private.coi_coverage
    (org_id, mode, document_id, expiry_date, source, note, updated_at)
  values
    (v_org, v_mode, p_document, v_exp, 'ai',
     case when v_mode = 'unknown'
          then 'AI could not tell whether this policy is scheduled-autos or any-auto — confirm it in the Command Center.'
          else 'Read automatically from the approved certificate (' || (v_read->>'why') || ').' end,
     now())
  on conflict (org_id) do update set
    mode = excluded.mode,
    document_id = excluded.document_id,
    expiry_date = excluded.expiry_date,
    source = 'ai',
    confirmed_by = null,
    confirmed_at = null,
    note = excluded.note,
    updated_at = now();

  delete from app_private.coi_vehicles where org_id = v_org;
  if v_mode = 'scheduled' and coalesce(array_length(v_vins, 1), 0) > 0 then
    insert into app_private.coi_vehicles (org_id, vin, document_id)
    select distinct v_org, app_private.vin_norm(v), p_document
      from unnest(v_vins) v;
  end if;

  begin
    if v_mode = 'unknown' then
      insert into app_private.notifications
        (recipient_role, channel, template_key, payload, status, sent_at)
      values
        ('staff', 'in_app', 'compliance.coi_coverage',
         jsonb_build_object(
           'title', 'COI approved — confirm what it covers',
           'body', 'We could not read the vehicle schedule off this certificate. Set it to scheduled autos (with VINs) or any auto so truck registration works.',
           'tone', 'warning',
           'url', '/carriers'),
         'sent', now());
    elsif exists (
      select 1
        from app_private.fleet_trucks t
       where t.carrier_id = v_org
         and app_private.vin_coverage_state(v_org, t.vin) = 'not_covered'
    ) then
      insert into app_private.notifications
        (recipient_role, channel, template_key, payload, status, sent_at)
      values
        ('staff', 'in_app', 'compliance.coi_coverage',
         jsonb_build_object(
           'title', 'Truck not on the new certificate',
           'body', 'This carrier has a registered truck whose VIN does not appear on the certificate just approved. It cannot be dispatched until the policy schedule is updated.',
           'tone', 'urgent',
           'url', '/carriers'),
         'sent', now());
    end if;
  exception when others then
    null;
  end;

  return jsonb_build_object(
    'ok', true,
    'mode', v_mode,
    'vins', coalesce(array_length(v_vins, 1), 0)
  );
end
$function$;

-- 3. "Add your truck" notice is in-app; the decision-mail mute must not swallow it. ------------------------
create or replace function app_private.trg_coi_approved_add_truck()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'app_private', 'public'
as $function$
declare v_owner uuid;
begin
  begin
    if new.requirement_key = 'insurance_coi' and new.status = 'valid'
       and (tg_op = 'INSERT' or old.status is distinct from 'valid')
       and (new.expiry_date is null or new.expiry_date >= current_date)
       -- bl_comp_0665: no lb.compdec_mute check here any more (it muted this notice on the agent-copy path).
       and not exists (select 1 from app_private.fleet_trucks t
                        where t.carrier_id = new.carrier_id
                          and coalesce(t.status, 'active') not in ('inactive', 'retired')) then
      select o.owner_user_id into v_owner
        from public.organizations o where o.id = new.carrier_id and o.kind = 'carrier';
      if v_owner is not null
         and not exists (select 1 from app_private.notifications n
                          where n.recipient_user = v_owner and n.template_key = 'fleet.truck_unlocked'
                            and n.read_at is null and n.created_at > now() - interval '7 days') then
        insert into app_private.notifications(recipient_role, recipient_user, channel, template_key, payload, status, sent_at)
        values ('carrier', v_owner, 'in_app', 'fleet.truck_unlocked',
          jsonb_build_object(
            'title', 'Your insurance is approved. You can add your truck now',
            'body',  'Open Fleet and add your truck: unit number, VIN, equipment and size. It takes about three minutes, and loads are matched to it.',
            'tone',  'action',
            'url',   '/app/carrier/#fleet/add-truck',
            'subject', new.carrier_id::text), 'sent', now());
      end if;
    end if;
  exception when others then null;   -- a notice must never block a compliance decision
  end;
  return new;
end
$function$;

-- 4. The old "Approve · agent copy" button now reads the VINs too. -----------------------------------------
create or replace function public.cc_compliance_approve_agent_copy(p_carrier uuid, p_requirement_key text, p_expiry date, p_agent text default null::text, p_note text default null::text, p_days integer default 14)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'app_private', 'public'
as $function$
declare v text; v_due date; v_sent int; v_doc uuid; v_ing jsonb;
begin
  if not public.has_global_permission('compliance.verify') then raise exception 'not authorized' using errcode='42501'; end if;
  if p_expiry is null then raise exception 'Enter the policy expiry date from the certificate first.' using errcode='22023'; end if;
  if p_days is null or p_days < 3 or p_days > 45 then raise exception 'The window must be 3–45 days.' using errcode='22023'; end if;
  perform set_config('lb.compdec_mute', '1', true);
  v := public.cc_set_compliance(p_carrier, p_requirement_key, 'valid', p_expiry,
         coalesce(nullif(btrim(p_note), ''), 'Approved — waiting for the insurance agent''s own copy by e-mail.'));
  perform set_config('lb.compdec_mute', '', true);
  if v <> 'valid' then
    raise exception 'The certificate is % (expiry date in the past) — it cannot be approved.', v using errcode='22023';
  end if;
  -- bl_comp_0665: this path skipped the VIN reading (admin_review_document is the only other caller).
  if p_requirement_key = 'insurance_coi' then
    select document_id into v_doc from app_private.carrier_compliance
     where carrier_id = p_carrier and requirement_key = p_requirement_key;
    if v_doc is not null then
      begin v_ing := app_private.coi_ingest_from_document(v_doc); exception when others then v_ing := null; end;
    end if;
  end if;
  v_due := current_date + p_days;
  update app_private.carrier_compliance
     set agent_copy_pending = true, agent_copy_due = v_due, agent_copy_agent = nullif(btrim(p_agent), ''),
         agent_copy_requested_at = now(), agent_copy_reminders = 0, agent_copy_verified_at = null
   where carrier_id = p_carrier and requirement_key = p_requirement_key;
  v_sent := app_private.agent_copy_mail(p_carrier, p_requirement_key, 'request');
  perform app_private.log_audit('compliance.agent_copy_requested', 'carrier', p_carrier::text, null,
     format('%s approved; agent copy due %s', p_requirement_key, v_due),
     jsonb_build_object('requirement', p_requirement_key, 'due', v_due, 'agent', p_agent, 'mails', v_sent, 'coverage', v_ing));
  return jsonb_build_object('ok', true, 'status', v, 'due', v_due, 'mails', v_sent, 'coverage', v_ing);
end $function$;

-- 5. Drawer read: certificate, AI ticks, coverage, FMCSA filing, agent-copy state. -------------------------
create or replace function app_private.coi_money(t text)
returns numeric language sql immutable set search_path to 'app_private', 'public' as $function$
  select case when t is null or btrim(t) = '' then null
              when upper(t) ~ '[0-9][[:space:]]*M\M' or upper(t) ~ 'MILLION'
                then nullif(regexp_replace(t, '[^0-9.]', '', 'g'), '')::numeric * 1000000
              else nullif(regexp_replace(split_part(t, '.', 1), '[^0-9]', '', 'g'), '')::numeric end
$function$;
revoke execute on function app_private.coi_money(text) from public, anon, authenticated;

create or replace function app_private.coi_name_norm(t text)
returns text language sql immutable set search_path to 'app_private', 'public' as $function$
  select btrim(regexp_replace(regexp_replace(upper(coalesce(t, '')),
           '\m(LLC|L L C|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LTD|LP|LLP|THE)\M', ' ', 'g'),
           '[^A-Z0-9]', '', 'g'))
$function$;
revoke execute on function app_private.coi_name_norm(text) from public, anon, authenticated;

create or replace function public.cc_coi_review_context(p_carrier uuid, p_document uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'app_private', 'public'
as $function$
declare
  v_org public.organizations; c app_private.carrier_compliance; v_doc public.documents;
  v_cov app_private.coi_coverage; f jsonb; v_fx jsonb; v_al numeric; v_cg numeric;
  v_edit boolean; v_read jsonb; v_from_agent boolean;
begin
  if not public.has_global_permission('compliance.verify') then raise exception 'not authorized' using errcode='42501'; end if;
  select * into v_org from public.organizations where id = p_carrier and kind = 'carrier';
  if v_org.id is null then raise exception 'carrier not found' using errcode='22023'; end if;
  select * into c from app_private.carrier_compliance where carrier_id = p_carrier and requirement_key = 'insurance_coi';

  if p_document is not null then
    select * into v_doc from public.documents
     where id = p_document and type = 'insurance' and carrier_id = v_org.owner_user_id;
    if v_doc.id is null then raise exception 'That document is not an insurance certificate of this carrier.' using errcode='22023'; end if;
  else
    select * into v_doc from public.documents where id = c.document_id and type = 'insurance';
    if v_doc.id is null then
      select * into v_doc from public.documents
       where type = 'insurance' and carrier_id = v_org.owner_user_id order by created_at desc limit 1;
    end if;
  end if;

  select * into v_cov from app_private.coi_coverage where org_id = p_carrier;
  f    := coalesce(v_doc.ai_verdict->'fields', '{}'::jsonb);
  v_fx := coalesce(f->'pdf_forensics', '{}'::jsonb);
  begin v_al := app_private.coi_money(f->>'auto_liability'); exception when others then v_al := null; end;
  begin v_cg := app_private.coi_money(f->>'cargo_limit');    exception when others then v_cg := null; end;
  v_edit := nullif(btrim(coalesce(v_fx->>'editor_hint', '')), '') is not null;
  v_read := case when v_doc.id is not null then app_private.coi_ai_read(v_doc.id) end;
  v_from_agent := coalesce(v_cov.provenance, '') = 'agent' and v_cov.document_id is not distinct from v_doc.id;

  return jsonb_build_object(
    'carrier', jsonb_build_object('id', v_org.id, 'name', v_org.name, 'dot', v_org.dot_number, 'mc', v_org.mc_number),
    'compliance', case when c.id is null then null else jsonb_build_object(
        'status', c.status, 'expiry_date', c.expiry_date, 'note', c.note, 'document_id', c.document_id,
        'verified_at', c.verified_at, 'agent_copy_pending', coalesce(c.agent_copy_pending, false),
        'agent_copy_due', c.agent_copy_due, 'agent_copy_agent', c.agent_copy_agent,
        'agent_copy_reminders', c.agent_copy_reminders) end,
    'document', case when v_doc.id is null then null else jsonb_build_object(
        'id', v_doc.id, 'file_name', v_doc.file_name, 'status', v_doc.status, 'source', v_doc.source,
        'source_note', v_doc.source_note, 'created_at', v_doc.created_at,
        'ai_status', v_doc.ai_verdict->>'ai_status', 'verdict', v_doc.ai_verdict->>'verdict',
        'summary', v_doc.ai_verdict->>'summary', 'issues', v_doc.ai_verdict->'issues',
        'fields', f - 'pdf_forensics',
        'forensics', jsonb_build_object('producer', v_fx->>'producer', 'creator', v_fx->>'creator',
                                        'editor_hint', v_fx->>'editor_hint',
                                        'mod_after_creation_days', v_fx->>'mod_after_creation_days')) end,
    'documents', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'file_name', d.file_name,
                    'status', d.status, 'created_at', d.created_at) order by d.created_at desc)
                  from (select * from public.documents where type = 'insurance' and carrier_id = v_org.owner_user_id
                         order by created_at desc limit 8) d), '[]'::jsonb),
    'checks', case when v_doc.id is null then null else jsonb_build_object(
        'holder',  jsonb_build_object('value', f->>'certificate_holder', 'ok',
                     case when f->>'certificate_holder' is null then null else (f->>'certificate_holder') ~* 'load\s*boot' end),
        'auto',    jsonb_build_object('value', f->>'auto_liability', 'amount', v_al, 'min', app_private.auto_liability_min_required(),
                     'ok', case when v_al is null then null else v_al >= app_private.auto_liability_min_required() end),
        'cargo',   jsonb_build_object('value', f->>'cargo_limit', 'amount', v_cg, 'min', app_private.cargo_min_required(),
                     'ok', case when v_cg is null then null else v_cg >= app_private.cargo_min_required() end),
        'name',    jsonb_build_object('value', f->>'insured_name', 'ok',
                     case when f->>'insured_name' is null then null
                          else app_private.coi_name_norm(f->>'insured_name') = app_private.coi_name_norm(v_org.name)
                            or position(app_private.coi_name_norm(v_org.name) in app_private.coi_name_norm(f->>'insured_name')) > 0 end),
        'expiry',  jsonb_build_object('value', f->>'expiry_date'),
        'insurer', jsonb_build_object('value', f->>'insurer'),
        'edit',    jsonb_build_object('flagged', v_edit, 'editor', v_fx->>'editor_hint', 'producer', v_fx->>'producer'),
        'coverage', v_read) end,
    'coverage', jsonb_build_object(
        'mode', coalesce(v_cov.mode, 'unset'), 'source', v_cov.source, 'provenance', v_cov.provenance,
        'document_id', v_cov.document_id, 'note', v_cov.note,
        'vins_pending', app_private.coi_vins_pending(p_carrier),
        'vins', coalesce((select jsonb_agg(v.vin order by v.vin) from app_private.coi_vehicles v where v.org_id = p_carrier), '[]'::jsonb)),
    'from_agent', v_from_agent,
    'filing', coalesce((select to_jsonb(x) - 'raw' || jsonb_build_object('stale', x.checked_at < now() - interval '3 days')
                          from app_private.carrier_insurance_filings x where x.carrier_id = p_carrier),
                       jsonb_build_object('none', true)),
    'trucks', coalesce((select jsonb_agg(jsonb_build_object('unit_no', t.unit_no, 'vin', t.vin) order by t.unit_no)
                          from app_private.fleet_trucks t where t.carrier_id = p_carrier
                           and coalesce(t.status, 'active') not in ('inactive', 'retired')), '[]'::jsonb));
end
$function$;
revoke execute on function public.cc_coi_review_context(uuid, uuid) from public, anon;
grant execute on function public.cc_coi_review_context(uuid, uuid) to authenticated;

-- 6. Drawer save: one transaction. ---------------------------------------------------------------------------
create or replace function public.cc_coi_review_save(
  p_carrier    uuid,
  p_document   uuid,
  p_decision   text,                    -- 'approve' | 'reject'
  p_expiry     date    default null,
  p_mode       text    default null,    -- 'any_auto' | 'scheduled' (null = take the AI reading)
  p_vins       text[]  default null,
  p_provenance text    default null,    -- 'carrier' | 'agent' | 'broker_platform' | 'unknown' (where this PDF came from)
  p_agent_copy boolean default true,
  p_agent      text    default null,
  p_note       text    default null,
  p_days       integer default 14
) returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $function$
declare
  k constant text := 'insurance_coi';
  v_org public.organizations; v_doc public.documents; v_read jsonb; v_mode text; v_vins text[];
  v_bad text; v_vin text; v_n int := 0; v_status text; v_due date; v_sent int := 0; v_vreq jsonb;
  v_edit boolean; v_prov text; v_pending boolean;
begin
  if not (public.has_global_permission('compliance.verify') and public.has_global_permission('documents.review')) then
    raise exception 'not authorized' using errcode='42501';
  end if;
  if p_decision not in ('approve', 'reject') then raise exception 'decision must be approve or reject' using errcode='22023'; end if;
  select * into v_org from public.organizations where id = p_carrier and kind = 'carrier';
  if v_org.id is null then raise exception 'carrier not found' using errcode='22023'; end if;
  select * into v_doc from public.documents
   where id = p_document and type = 'insurance' and carrier_id = v_org.owner_user_id;
  if v_doc.id is null then raise exception 'That document is not an insurance certificate of this carrier.' using errcode='22023'; end if;
  if p_note is not null and length(p_note) > 1000 then raise exception 'Note is over 1000 characters.' using errcode='22023'; end if;

  -- The decision is about THIS certificate.
  insert into app_private.carrier_compliance (carrier_id, requirement_key, status, document_id, updated_at)
  values (p_carrier, k, 'pending', p_document, now())
  on conflict (carrier_id, requirement_key) do update set document_id = excluded.document_id;

  if p_decision = 'reject' then
    if nullif(btrim(coalesce(p_note, '')), '') is null then
      raise exception 'Rejection needs a written reason — the carrier sees it.' using errcode='22023';
    end if;
    v_status := public.cc_set_compliance(p_carrier, k, 'rejected', null, btrim(p_note));
    update app_private.carrier_compliance set agent_copy_pending = false
     where carrier_id = p_carrier and requirement_key = k and agent_copy_pending;
    perform app_private.log_audit('compliance.coi_review', 'carrier', p_carrier::text, p_carrier,
      'COI rejected', jsonb_build_object('document', p_document, 'decision', 'reject'));
    return jsonb_build_object('ok', true, 'status', v_status);
  end if;

  -- Approve ------------------------------------------------------------------------------------------------
  if p_expiry is null then raise exception 'Enter the policy expiry date from the certificate first.' using errcode='22023'; end if;
  if p_expiry < current_date then raise exception 'That expiry date is in the past — the certificate cannot be approved.' using errcode='22023'; end if;
  if p_days is null or p_days < 3 or p_days > 45 then raise exception 'The window must be 3–45 days.' using errcode='22023'; end if;
  if p_provenance is not null and p_provenance not in ('carrier', 'agent', 'broker_platform', 'unknown') then
    raise exception 'provenance must be carrier, agent, broker_platform or unknown' using errcode='22023';
  end if;

  v_edit := nullif(btrim(coalesce(v_doc.ai_verdict->'fields'->'pdf_forensics'->>'editor_hint', '')), '') is not null;
  v_prov := coalesce(p_provenance, (select provenance from app_private.coi_coverage where org_id = p_carrier and document_id = p_document), 'unknown');
  if not coalesce(p_agent_copy, true) then
    if v_prov <> 'agent' then
      raise exception 'The agent copy can only be skipped when this certificate came straight from the insurance agent. Set "Came from" to the agent, or keep the request on.' using errcode='22023';
    end if;
    if v_edit then
      raise exception 'The edit check flagged this PDF (%). Approve it only with the agent copy request on, or reject it.',
        v_doc.ai_verdict->'fields'->'pdf_forensics'->>'editor_hint' using errcode='22023';
    end if;
  end if;

  -- Coverage first, so the approval trigger (trg_coi_approved_needs_vins) finds a row and stays quiet.
  v_read := app_private.coi_ai_read(p_document);
  v_mode := coalesce(nullif(p_mode, ''), nullif(v_read->>'mode', 'unknown'), 'scheduled');
  if v_mode not in ('any_auto', 'scheduled') then raise exception 'coverage must be any_auto or scheduled' using errcode='22023'; end if;
  if v_mode = 'scheduled' then
    if p_vins is null and p_mode is null then
      select array_agg(x) into v_vins from jsonb_array_elements_text(v_read->'vins') x;
    else
      v_vins := p_vins;
    end if;
    foreach v_vin in array coalesce(v_vins, array[]::text[]) loop
      if not app_private.vin_looks_valid(v_vin) then v_bad := coalesce(v_bad || ', ', '') || v_vin; end if;
    end loop;
    if v_bad is not null then
      raise exception 'These do not look like valid 17-character VINs: %', v_bad using errcode='22023';
    end if;
  end if;

  insert into app_private.coi_coverage (org_id, mode, document_id, expiry_date, source, confirmed_by, confirmed_at, provenance, note, updated_at)
  values (p_carrier, v_mode, p_document, p_expiry, 'staff', auth.uid(), now(), v_prov,
          case when v_mode = 'scheduled' and coalesce(array_length(v_vins, 1), 0) = 0
               then 'VINs needed from carrier/agent — scheduled autos, no VINs on the certificate.'
               else 'Confirmed in the COI review drawer.' end, now())
  on conflict (org_id) do update set
    mode = excluded.mode, document_id = excluded.document_id, expiry_date = excluded.expiry_date,
    source = 'staff', confirmed_by = auth.uid(), confirmed_at = now(), provenance = excluded.provenance,
    note = excluded.note, updated_at = now();
  delete from app_private.coi_vehicles where org_id = p_carrier;
  if v_mode = 'scheduled' and coalesce(array_length(v_vins, 1), 0) > 0 then
    insert into app_private.coi_vehicles (org_id, vin, document_id, added_by)
    select distinct p_carrier, app_private.vin_norm(v), p_document, auth.uid() from unnest(v_vins) v;
    get diagnostics v_n = row_count;
  end if;

  -- Status + expiry. With the agent copy on, the decision mail is replaced by the ONE request mail.
  if coalesce(p_agent_copy, true) then perform set_config('lb.compdec_mute', '1', true); end if;
  v_status := public.cc_set_compliance(p_carrier, k, 'valid', p_expiry,
                coalesce(nullif(btrim(p_note), ''),
                  case when coalesce(p_agent_copy, true) then 'Approved — waiting for the insurance agent''s own copy by e-mail.'
                       else 'Approved — certificate received from the insurance agent.' end));
  perform set_config('lb.compdec_mute', '', true);
  if v_status <> 'valid' then
    raise exception 'The certificate is % — it cannot be approved.', v_status using errcode='22023';
  end if;

  if coalesce(p_agent_copy, true) then
    v_due := current_date + p_days;
    update app_private.carrier_compliance
       set agent_copy_pending = true, agent_copy_due = v_due, agent_copy_agent = nullif(btrim(p_agent), ''),
           agent_copy_requested_at = now(), agent_copy_reminders = 0, agent_copy_verified_at = null
     where carrier_id = p_carrier and requirement_key = k;
    v_sent := app_private.agent_copy_mail(p_carrier, k, 'request');
  else
    update app_private.carrier_compliance
       set agent_copy_pending = false, agent_copy_verified_at = coalesce(agent_copy_verified_at, now())
     where carrier_id = p_carrier and requirement_key = k;
  end if;

  v_pending := app_private.coi_vins_pending(p_carrier);
  -- Until the agent-copy mail carries the VIN ask (next step of the plan), a certificate that came from
  -- the agent and still lists no VINs gets the existing VIN request.
  if v_pending and not coalesce(p_agent_copy, true) then
    begin v_vreq := public.cc_coi_request_vins(p_carrier);
    exception when others then v_vreq := jsonb_build_object('ok', false, 'error', sqlerrm); end;
  end if;

  perform app_private.log_audit('compliance.coi_review', 'carrier', p_carrier::text, p_carrier,
    format('COI approved to %s · %s · %s VIN(s) · agent copy %s', p_expiry, v_mode, v_n,
           case when coalesce(p_agent_copy, true) then 'due ' || v_due else 'not needed (from agent)' end),
    jsonb_build_object('document', p_document, 'decision', 'approve', 'expiry', p_expiry, 'mode', v_mode, 'vins', v_n,
      'ai', v_read, 'provenance', v_prov, 'agent_copy', coalesce(p_agent_copy, true), 'agent', p_agent,
      'due', v_due, 'mails', v_sent, 'vin_request', v_vreq, 'edit_flag', v_edit));

  return jsonb_build_object('ok', true, 'status', v_status, 'mode', v_mode, 'vins', v_n, 'vins_pending', v_pending,
    'agent_copy_due', v_due, 'mails', v_sent, 'vin_request', v_vreq);
end
$function$;
revoke execute on function public.cc_coi_review_save(uuid, uuid, text, date, text, text[], text, boolean, text, text, integer) from public, anon;
grant execute on function public.cc_coi_review_save(uuid, uuid, text, date, text, text[], text, boolean, text, text, integer) to authenticated;
