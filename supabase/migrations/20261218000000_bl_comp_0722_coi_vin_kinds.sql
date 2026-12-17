-- bl_comp_0722 — COI vehicles: truck or trailer is decided at review and kept on the server (handoff 17 Dec 2026, B1 + B5)
--
-- What this file does:
--   1. app_private.coi_vehicles gets unit_kind (truck | trailer), decoded (the NHTSA vPIC answer the reviewer saw),
--      classified_by / classified_source (reviewer | carrier) / classified_at, and paired_truck_vin (a trailer may be
--      tied to a truck VIN on the same certificate). A reviewer's answer always outranks a carrier's (B2 adds the
--      carrier side; this file only stores 'reviewer').
--   2. app_private.coi_vehicles_sync(org, vins, document, by): the VIN list is DIFFED, never wiped. A VIN that stays
--      keeps its row (created_at, added_by, descr, unit_kind ...); only new VINs are inserted, only dropped ones
--      deleted. Used by cc_coi_review_save, cc_set_coi_coverage and coi_ingest_from_document (anchor patches) — all
--      three used to "delete every VIN, insert again" (B5: while the list held 1 VIN the other trucks could not post).
--      admin_review_document's reject path still clears the list on purpose: a rejected certificate covers nothing.
--   3. cc_coi_review_save gains p_units jsonb ([{vin, kind, decoded, pair, reset}]) and a QUIET re-save:
--      when the same certificate is already 'valid', saving again (VIN list, truck/trailer, coverage, expiry
--      correction) sends the carrier NOTHING — no "approved — that was the last one", no second agent-copy request.
--      Turning the agent-copy request OFF on such a re-save just closes the request; turning it ON sends it only if
--      this certificate was never asked before. (17 Dec, Universal: 4 saves in 3 minutes sent 1 request + 3 approvals.)
--      Every truck/trailer change, reset and VIN add/remove is in the audit row of that save.
--   4. compliance_decision_notify: the in-app notice is deduped on the same key as the e-mail (document + status + day),
--      so one decision is one notice even when two code paths record it.
--   5. cc_coi_review_context returns 'units' next to 'vins' (old key unchanged, old drawer keeps working).
--
-- Signature change: cc_coi_review_save gets a 12th argument, so the old one is dropped and the new one created.
-- Grants as before: authenticated + service_role; revoke from public, anon (CLAUDE.md §4). No new public name —
-- the anon SECURITY DEFINER surface is unchanged (prod 36 / staging 35).

-- ---------------------------------------------------------------- 1. columns
alter table app_private.coi_vehicles
  add column if not exists unit_kind text,
  add column if not exists decoded jsonb,
  add column if not exists classified_by uuid,
  add column if not exists classified_source text,
  add column if not exists classified_at timestamptz,
  add column if not exists paired_truck_vin text;

alter table app_private.coi_vehicles drop constraint if exists coi_vehicles_unit_kind_check;
alter table app_private.coi_vehicles add constraint coi_vehicles_unit_kind_check
  check (unit_kind is null or unit_kind in ('truck', 'trailer'));
alter table app_private.coi_vehicles drop constraint if exists coi_vehicles_classified_source_check;
alter table app_private.coi_vehicles add constraint coi_vehicles_classified_source_check
  check (classified_source is null or classified_source in ('reviewer', 'carrier'));
alter table app_private.coi_vehicles drop constraint if exists coi_vehicles_pair_only_trailer;
alter table app_private.coi_vehicles add constraint coi_vehicles_pair_only_trailer
  check (paired_truck_vin is null or unit_kind = 'trailer');

comment on column app_private.coi_vehicles.unit_kind is 'truck | trailer — decided by a reviewer (CC COI review) or answered by the carrier; null = not decided yet (bl_comp_0722)';
comment on column app_private.coi_vehicles.decoded is 'NHTSA vPIC decode the reviewer saw: make, model, year, vehicle_type, body_class, trailer_type, trailer_body_type (bl_comp_0722)';
comment on column app_private.coi_vehicles.paired_truck_vin is 'Trailer only: the truck VIN on the same certificate it runs with (optional, reviewer hint) (bl_comp_0722)';

-- ---------------------------------------------------------------- 2. the diff
create or replace function app_private.coi_vehicles_sync(p_org uuid, p_vins text[], p_document uuid, p_by uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $$
declare
  v_want text[]; v_removed text[]; v_added text[]; v_total int;
begin
  select coalesce(array_agg(distinct app_private.vin_norm(x)), array[]::text[]) into v_want
    from unnest(coalesce(p_vins, array[]::text[])) x where nullif(btrim(x), '') is not null;

  with d as (delete from app_private.coi_vehicles where org_id = p_org and not (vin = any (v_want)) returning vin)
  select coalesce(array_agg(vin order by vin), array[]::text[]) into v_removed from d;

  -- A trailer tied to a truck that just left the list is no longer tied to anything.
  update app_private.coi_vehicles set paired_truck_vin = null
   where org_id = p_org and paired_truck_vin = any (v_removed);

  -- Kept VINs now belong to this certificate; everything else on the row stays.
  if p_document is not null then
    update app_private.coi_vehicles set document_id = p_document
     where org_id = p_org and vin = any (v_want) and document_id is distinct from p_document;
  end if;

  with i as (
    insert into app_private.coi_vehicles (org_id, vin, document_id, added_by)
    select p_org, w, p_document, p_by from unnest(v_want) w
    on conflict (org_id, vin) do nothing
    returning vin)
  select coalesce(array_agg(vin order by vin), array[]::text[]) into v_added from i;

  select count(*) into v_total from app_private.coi_vehicles where org_id = p_org;
  return jsonb_build_object('added', to_jsonb(v_added), 'removed', to_jsonb(v_removed), 'total', v_total);
end $$;
revoke execute on function app_private.coi_vehicles_sync(uuid, text[], uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- anchor-patch helper (this transaction only)
create or replace function pg_temp.lb_patch(p_fn regprocedure, p_anchor text, p_new text)
returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn); v_n int;
begin
  v_n := (length(v_def) - length(replace(v_def, p_anchor, ''))) / greatest(length(p_anchor), 1);
  if v_n <> 1 then
    raise exception 'bl_comp_0722: anchor found % time(s) in % — the function changed, patch by hand', v_n, p_fn;
  end if;
  execute replace(v_def, p_anchor, p_new);
end $$;
-- two anchors that only compile together
create or replace function pg_temp.lb_patch2(p_fn regprocedure, p_a1 text, p_b1 text, p_a2 text, p_b2 text)
returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn); v_n int;
begin
  v_n := (length(v_def) - length(replace(v_def, p_a1, ''))) / greatest(length(p_a1), 1);
  if v_n <> 1 then raise exception 'bl_comp_0722: anchor 1 found % time(s) in %', v_n, p_fn; end if;
  v_n := (length(v_def) - length(replace(v_def, p_a2, ''))) / greatest(length(p_a2), 1);
  if v_n <> 1 then raise exception 'bl_comp_0722: anchor 2 found % time(s) in %', v_n, p_fn; end if;
  execute replace(replace(v_def, p_a1, p_b1), p_a2, p_b2);
end $$;

-- ---------------------------------------------------------------- 2b. the other two wipers use the diff
select pg_temp.lb_patch('public.cc_set_coi_coverage(uuid,text,text[],uuid,date,text)'::regprocedure,
$a$  delete from app_private.coi_vehicles where org_id = p_org;
  if p_mode = 'scheduled' then
    insert into app_private.coi_vehicles (org_id, vin, document_id, added_by)
    select distinct p_org, app_private.vin_norm(v), p_document, auth.uid()
      from unnest(p_vins) v where app_private.vin_looks_valid(v);
    get diagnostics v_n = row_count;
  end if;$a$,
$b$  -- bl_comp_0722: diff, never wipe (kept VINs keep their truck/trailer answer and history)
  v_n := (app_private.coi_vehicles_sync(p_org,
            case when p_mode = 'scheduled'
                 then array(select v from unnest(coalesce(p_vins, array[]::text[])) v where app_private.vin_looks_valid(v))
                 else array[]::text[] end,
            p_document, auth.uid())->>'total')::int;$b$);

select pg_temp.lb_patch('app_private.coi_ingest_from_document(uuid)'::regprocedure,
$a$  delete from app_private.coi_vehicles where org_id = v_org;
  if v_mode = 'scheduled' and coalesce(array_length(v_vins, 1), 0) > 0 then
    insert into app_private.coi_vehicles (org_id, vin, document_id)
    select distinct v_org, app_private.vin_norm(v), p_document
      from unnest(v_vins) v;
  end if;$a$,
$b$  -- bl_comp_0722: diff, never wipe
  perform app_private.coi_vehicles_sync(v_org,
            case when v_mode = 'scheduled' then coalesce(v_vins, array[]::text[]) else array[]::text[] end,
            p_document, null);$b$);

-- ---------------------------------------------------------------- 4. one decision, one in-app notice
select pg_temp.lb_patch2('app_private.compliance_decision_notify(uuid,text,text,text,date,uuid)'::regprocedure,
$a$    begin
      insert into app_private.notifications(recipient_role, recipient_user, channel, template_key, payload, status, sent_at)$a$,
$b$    begin
      -- bl_comp_0722: same key as the e-mail — two saves of one decision on one day = one notice
      if not exists (select 1 from app_private.notifications x
                      where x.recipient_user = m.uid and x.channel = 'in_app'
                        and x.template_key = 'document.reviewed.' || p_status and x.payload->>'dedupe' = v_key) then
      insert into app_private.notifications(recipient_role, recipient_user, channel, template_key, payload, status, sent_at)$b$,
$a$          'url', '/app/carrier/#documents'), 'sent', now());$a$,
$b$          'url', '/app/carrier/#documents', 'dedupe', v_key), 'sent', now());
      end if;$b$);

-- ---------------------------------------------------------------- 5. context: per-VIN detail
select pg_temp.lb_patch('public.cc_coi_review_context(uuid,uuid)'::regprocedure,
$a$        'vins', coalesce((select jsonb_agg(v.vin order by v.vin) from app_private.coi_vehicles v where v.org_id = p_carrier), '[]'::jsonb)),$a$,
$b$        'vins', coalesce((select jsonb_agg(v.vin order by v.vin) from app_private.coi_vehicles v where v.org_id = p_carrier), '[]'::jsonb),
        -- bl_comp_0722: truck / trailer per VIN, who decided it, what NHTSA said
        'units', coalesce((select jsonb_agg(jsonb_build_object(
                    'vin', v.vin, 'kind', v.unit_kind, 'source', v.classified_source, 'at', v.classified_at,
                    'by', (select u.email from auth.users u where u.id = v.classified_by),
                    'pair', v.paired_truck_vin, 'decoded', v.decoded, 'added_at', v.created_at) order by v.vin)
                  from app_private.coi_vehicles v where v.org_id = p_carrier), '[]'::jsonb)),$b$);

-- ---------------------------------------------------------------- 3. the review save
drop function if exists public.cc_coi_review_save(uuid, uuid, text, date, text, text[], text, boolean, text, text, integer);

create or replace function public.cc_coi_review_save(
  p_carrier uuid, p_document uuid, p_decision text, p_expiry date default null, p_mode text default null,
  p_vins text[] default null, p_provenance text default null, p_agent_copy boolean default true,
  p_agent text default null, p_note text default null, p_days integer default 14, p_units jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $function$
declare
  k constant text := 'insurance_coi';
  v_org public.organizations; v_doc public.documents; v_read jsonb; v_mode text; v_vins text[];
  v_bad text; v_vin text; v_n int := 0; v_status text; v_due date; v_sent int := 0; v_vreq jsonb;
  v_edit boolean; v_prov text; v_pending boolean;
  -- bl_comp_0722
  v_prev app_private.carrier_compliance; v_quiet boolean := false; v_sync jsonb; v_ask boolean;
  u jsonb; v_cur app_private.coi_vehicles; v_kind text; v_pair text; v_changes jsonb := '[]'::jsonb; v_agent_change text;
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
  if p_units is not null and jsonb_typeof(p_units) <> 'array' then raise exception 'units must be a list' using errcode='22023'; end if;

  -- bl_comp_0722: is this the SAME certificate, already approved? Then this save is a correction, not a decision.
  select * into v_prev from app_private.carrier_compliance where carrier_id = p_carrier and requirement_key = k;
  v_quiet := p_decision = 'approve' and v_prev.status = 'valid' and v_prev.document_id = p_document;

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
  if p_provenance is not null and p_provenance not in ('carrier', 'agent', 'carrier_and_agent', 'broker_platform', 'unknown') then
    raise exception 'provenance must be carrier, agent, carrier_and_agent, broker_platform or unknown' using errcode='22023';
  end if;

  v_edit := nullif(btrim(coalesce(v_doc.ai_verdict->'fields'->'pdf_forensics'->>'editor_hint', '')), '') is not null;
  v_prov := coalesce(p_provenance, (select provenance from app_private.coi_coverage where org_id = p_carrier and document_id = p_document), 'unknown');
  if not coalesce(p_agent_copy, true) then
    if v_prov not in ('agent', 'carrier_and_agent') then
      raise exception 'The agent copy can only be skipped when this certificate came straight from the insurance agent. Set "Came from" to the agent (or both), or keep the request on.' using errcode='22023';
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

  -- bl_comp_0722: diff the VIN list (kept VINs keep their date, who added them and their truck/trailer answer).
  v_sync := app_private.coi_vehicles_sync(p_carrier,
              case when v_mode = 'scheduled' then coalesce(v_vins, array[]::text[]) else array[]::text[] end,
              p_document, auth.uid());
  v_n := (v_sync->>'total')::int;

  -- bl_comp_0722: truck / trailer, decided by the reviewer. kind null = leave as is; reset = back to "not decided".
  for u in select * from jsonb_array_elements(coalesce(p_units, '[]'::jsonb)) loop
    v_vin := app_private.vin_norm(nullif(btrim(u->>'vin'), ''));
    continue when v_vin is null;
    select * into v_cur from app_private.coi_vehicles where org_id = p_carrier and vin = v_vin;
    continue when v_cur.id is null;
    v_kind := nullif(btrim(coalesce(u->>'kind', '')), '');
    if v_kind is not null and v_kind not in ('truck', 'trailer') then
      raise exception 'VIN %: kind must be truck or trailer', v_vin using errcode='22023';
    end if;
    if jsonb_typeof(u->'decoded') = 'object' then
      update app_private.coi_vehicles set decoded = u->'decoded' where id = v_cur.id and decoded is distinct from u->'decoded';
    end if;
    if coalesce((u->>'reset')::boolean, false) then
      if v_cur.unit_kind is not null or v_cur.classified_source is not null then
        update app_private.coi_vehicles
           set unit_kind = null, classified_by = null, classified_source = null, classified_at = null, paired_truck_vin = null
         where id = v_cur.id;
        update app_private.coi_vehicles set paired_truck_vin = null where org_id = p_carrier and paired_truck_vin = v_vin;
        v_changes := v_changes || jsonb_build_object('vin', v_vin, 'reset', true, 'was', v_cur.unit_kind, 'was_by', v_cur.classified_source);
      end if;
    elsif v_kind is not null then
      v_pair := case when v_kind = 'trailer' then app_private.vin_norm(nullif(btrim(coalesce(u->>'pair', '')), '')) end;
      if v_pair = v_vin then v_pair := null; end if;
      if v_kind is distinct from v_cur.unit_kind or v_cur.classified_source is distinct from 'reviewer'
         or v_pair is distinct from v_cur.paired_truck_vin then
        update app_private.coi_vehicles
           set unit_kind = v_kind, paired_truck_vin = v_pair,
               classified_by = auth.uid(), classified_source = 'reviewer', classified_at = now()
         where id = v_cur.id;
        if v_kind = 'trailer' then
          update app_private.coi_vehicles set paired_truck_vin = null where org_id = p_carrier and paired_truck_vin = v_vin;
        end if;
        v_changes := v_changes || jsonb_build_object('vin', v_vin, 'kind', v_kind, 'pair', v_pair,
                                                     'was', v_cur.unit_kind, 'was_by', v_cur.classified_source);
      end if;
    end if;
  end loop;
  -- A trailer can only run with a VIN on this certificate that is a truck.
  if exists (select 1 from app_private.coi_vehicles t where t.org_id = p_carrier and t.paired_truck_vin is not null
              and not exists (select 1 from app_private.coi_vehicles x where x.org_id = p_carrier
                                and x.vin = t.paired_truck_vin and x.unit_kind = 'truck')) then
    raise exception 'A trailer can only be paired with a VIN on this certificate that is marked Truck.' using errcode='22023';
  end if;

  -- Status + expiry. With the agent copy on, the decision mail is replaced by the ONE request mail.
  -- bl_comp_0722: a re-save of an approved certificate sends no decision mail at all.
  if coalesce(p_agent_copy, true) or v_quiet then perform set_config('lb.compdec_mute', '1', true); end if;
  v_status := public.cc_set_compliance(p_carrier, k, 'valid', p_expiry,
                coalesce(nullif(btrim(p_note), ''),
                  case when coalesce(p_agent_copy, true) then 'Approved — waiting for the insurance agent''s own copy by e-mail.'
                       else 'Approved — certificate received from the insurance agent.' end));
  perform set_config('lb.compdec_mute', '', true);
  if v_status <> 'valid' then
    raise exception 'The certificate is % — it cannot be approved.', v_status using errcode='22023';
  end if;

  -- Agent copy. First decision: as before. Re-save (bl_comp_0722): never sends a request - quiet means quiet.
  v_ask := coalesce(p_agent_copy, true) and not v_quiet;
  if v_ask then
    v_due := current_date + p_days;
    update app_private.carrier_compliance
       set agent_copy_pending = true, agent_copy_due = v_due, agent_copy_agent = nullif(btrim(p_agent), ''),
           agent_copy_requested_at = now(), agent_copy_reminders = 0, agent_copy_verified_at = null
     where carrier_id = p_carrier and requirement_key = k;
    v_sent := app_private.agent_copy_mail(p_carrier, k, 'request');
    v_agent_change := 'requested';
  elsif coalesce(p_agent_copy, true) then
    -- quiet re-save with the request still on: keep the running request (due date, reminders); only the agent name may change
    if coalesce(v_prev.agent_copy_pending, false) then
      v_due := v_prev.agent_copy_due;
      update app_private.carrier_compliance
         set agent_copy_agent = coalesce(nullif(btrim(p_agent), ''), agent_copy_agent)
       where carrier_id = p_carrier and requirement_key = k;
    end if;
    v_agent_change := 'kept';
  else
    update app_private.carrier_compliance
       set agent_copy_pending = false, agent_copy_verified_at = coalesce(agent_copy_verified_at, now())
     where carrier_id = p_carrier and requirement_key = k;
    v_agent_change := case when coalesce(v_prev.agent_copy_pending, false) and v_quiet then 'closed_quietly' else 'not_needed' end;
  end if;

  v_pending := app_private.coi_vins_pending(p_carrier);
  -- Until the agent-copy mail carries the VIN ask (next step of the plan), a certificate that came from
  -- the agent and still lists no VINs gets the existing VIN request. Not on a quiet re-save.
  if v_pending and not coalesce(p_agent_copy, true) and not v_quiet then
    begin v_vreq := public.cc_coi_request_vins(p_carrier);
    exception when others then v_vreq := jsonb_build_object('ok', false, 'error', sqlerrm); end;
  end if;

  perform app_private.log_audit('compliance.coi_review', 'carrier', p_carrier::text, p_carrier,
    format('COI %s to %s · %s · %s VIN(s)%s%s · agent copy %s',
           case when v_quiet then 're-saved (no message to the carrier)' else 'approved' end,
           p_expiry, v_mode, v_n,
           case when jsonb_array_length(v_sync->'added') + jsonb_array_length(v_sync->'removed') > 0
                then format(' (+%s / −%s)', jsonb_array_length(v_sync->'added'), jsonb_array_length(v_sync->'removed')) else '' end,
           case when jsonb_array_length(v_changes) > 0 then format(' · %s truck/trailer change(s)', jsonb_array_length(v_changes)) else '' end,
           case when v_due is not null then 'due ' || v_due else v_agent_change end),
    jsonb_build_object('document', p_document, 'decision', 'approve', 'quiet', v_quiet, 'expiry', p_expiry, 'mode', v_mode, 'vins', v_n,
      'vins_added', v_sync->'added', 'vins_removed', v_sync->'removed', 'units', v_changes,
      'ai', v_read, 'provenance', v_prov, 'agent_copy', coalesce(p_agent_copy, true), 'agent_copy_change', v_agent_change,
      'agent', p_agent, 'due', v_due, 'mails', v_sent, 'vin_request', v_vreq, 'edit_flag', v_edit));

  return jsonb_build_object('ok', true, 'status', v_status, 'mode', v_mode, 'vins', v_n, 'vins_pending', v_pending,
    'agent_copy_due', v_due, 'mails', v_sent, 'vin_request', v_vreq,
    'quiet', v_quiet, 'agent_copy_change', v_agent_change,
    'vins_added', v_sync->'added', 'vins_removed', v_sync->'removed', 'units_changed', jsonb_array_length(v_changes));
end
$function$;

revoke execute on function public.cc_coi_review_save(uuid, uuid, text, date, text, text[], text, boolean, text, text, integer, jsonb) from public, anon;
grant execute on function public.cc_coi_review_save(uuid, uuid, text, date, text, text[], text, boolean, text, text, integer, jsonb) to authenticated, service_role;
