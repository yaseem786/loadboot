-- bl_cmp_0664 — close every gap behind the Warren's Courier listing (14 Dec 2026, owner request). Runs after bl_cmp_0663.
-- What went wrong, and what each part below changes:
--   A. Authority lapsed on ~11 Oct 2026 and staff got a daily alert, but for carriers the collector changed nothing.
--      Now a carrier FMCSA reports not active gets its mc_authority requirement set to 'expired' and is taken off the
--      broker portals. carrier_mandatory_ok() then fails, so match/pre-book/book refuse NEW loads. profiles.status is
--      NOT touched: the carrier can still sign in, and booked trips, tracking, invoices and payments keep running.
--      When FMCSA shows the authority active again, a row the collector expired goes to 'pending' with a staff alert;
--      only a staff approval makes it valid again. Broker visibility is never restored automatically.
--   B. Insurance: fmcsa-verify v37 now passes QCMobile's BIPD filing (bipdOnFile / bipdRequiredAmount). When both are
--      real numbers and on file < required, insurance_coi is set to 'expired' (same booking effect as A), staff and
--      the carrier are told, and the carrier is taken off the portals. Restoring it needs a new certificate review.
--      Missing or non-numeric values mean "unknown" and change nothing.
--   C. On 22 Aug an mc_authority screenshot was approved while the live check said "unknown". admin_review_document now
--      holds mc_authority at 'pending' (note 'Held for FMCSA:') unless carrier_safety shows authority active and not
--      out of service. The daily collector turns it 'valid' the day FMCSA confirms the authority (staff approval +
--      FMCSA active = both conditions). cc_set_compliance (staff's direct approve) refuses mc_authority 'valid' while
--      FMCSA does not show the authority active.
--   D. On 22 Aug the carrier was published to brokers with no actor on the audit row. A BEFORE trigger on organizations
--      now keeps any non-demo carrier off the portals unless authority is active, not out of service and every
--      mandatory requirement is valid (it sets broker_visible back to false and logs why). cc_set_broker_visibility
--      raises the reason instead. An AFTER trigger logs every broker_visible change with auth.uid() and db role.
--   E. Activation: refresh_carrier_status (auto-promote) and cc_set_carrier_status_core (staff button) no longer set a
--      carrier 'active' unless FMCSA shows its authority active and it is not out of service. cc_upsert_carrier_safety
--      no longer accepts authority 'active' unless it comes with a verified FMCSA result.
-- Anchor patches on the live definitions (pattern of bl_wa_0526 / bl_cmp_0663). Each anchor must match exactly once
-- or the block raises. Idempotent: a block returns early when its bl_cmp_0664 marker is present.

-- A + B) FMCSA collector
do $do$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('app_private.fmcsa_authority_collect()'::regprocedure);
  if position('bl_cmp_0664' in d) > 0 then return; end if;
  if position('bl_cmp_0663' in d) = 0 then raise exception 'bl_cmp_0664: apply bl_cmp_0663 first'; end if;

  a := $a$        v_lapsed := v_lapsed + 1;
      else
$a$;
  b := $b$        -- bl_cmp_0664 (A): not active = no new bookings and off the broker portals. Booked trips and
        -- profiles.status are untouched. Undone below when FMCSA shows the authority active again.
        update app_private.carrier_compliance
           set status = 'expired', updated_at = now(),
               note = 'FMCSA auto-check: operating authority not active (checked ' || to_char(now(),'YYYY-MM-DD')
                      || '). New bookings are blocked until FMCSA shows it active again.'
         where carrier_id = r.org_id and requirement_key = 'mc_authority' and status = 'valid';
        if found and v_owner is not null then
          insert into app_private.notifications(recipient_user, channel, template_key, payload, status, sent_at)
          values (v_owner, 'in_app', 'authority.lapsed',
            jsonb_build_object('title', 'New bookings paused: FMCSA authority',
              'body', 'FMCSA currently reports your operating authority as not active. Trips already booked keep running. New bookings open again as soon as FMCSA shows your authority active.',
              'tone', 'urgent', 'url', '/app/carrier/#documents'), 'sent', now());
        end if;
        update public.organizations set broker_visible = false where id = r.org_id and coalesce(broker_visible, false);
        if found then
          perform app_private.log_audit('carrier.broker_visibility', 'carrier', r.org_id::text, r.org_id,
            'UNPUBLISHED from broker portals: FMCSA authority not active', jsonb_build_object('cause', 'fmcsa_lapse'));
        end if;
        v_lapsed := v_lapsed + 1;
      else
$b$;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bl_cmp_0664: collector anchor A missing'; end if;
  d := replace(d, a, b);

  a := $a$      v_carriers := v_carriers + 1;
$a$;
  b := $b$      -- bl_cmp_0664 (A, C): FMCSA active again never makes a lapsed authority valid by itself (owner, 14 Dec:
      -- the auto check comes WITH staff review). A collector-expired row goes to 'pending' for staff review and staff
      -- are alerted. A row staff already approved but held for FMCSA becomes valid: both conditions are now met.
      if v_status = 'active' then
        update app_private.carrier_compliance
           set status = 'pending', updated_at = now(),
               note = 'Staff review needed: FMCSA shows operating authority active again (checked ' || to_char(now(),'YYYY-MM-DD')
                      || '). Bookings stay blocked until staff approve it.'
         where carrier_id = r.org_id and requirement_key = 'mc_authority'
           and status = 'expired' and note like 'FMCSA auto-check:%';
        if found then
          insert into app_private.notifications(recipient_role, channel, template_key, payload, status, sent_at)
          values ('staff', 'in_app', 'authority.restored_review',
            jsonb_build_object('title', 'FMCSA: authority active again for ' || coalesce(v_orgname, 'carrier') || ', review needed',
              'body', 'Check the FMCSA record and the MC authority document, then approve it to reopen bookings. Broker listing stays off until you publish it.',
              'tone', 'action', 'url', '/carriers', 'org_id', r.org_id), 'sent', now());
        end if;
        update app_private.carrier_compliance
           set status = 'valid', updated_at = now(),
               note = 'Staff approved; FMCSA confirmed operating authority active (checked ' || to_char(now(),'YYYY-MM-DD') || ').'
         where carrier_id = r.org_id and requirement_key = 'mc_authority'
           and status = 'pending' and note like 'Held for FMCSA:%' and document_id is not null;
      end if;
      -- bl_cmp_0664 (B): BIPD liability insurance FMCSA has on file (fmcsa-verify v37). Acts only on two real numbers.
      if coalesce(car->'insurance'->>'bipdOnFile', '') ~ '^[0-9]+(\.[0-9]+)?$'
         and coalesce(car->'insurance'->>'bipdRequiredAmount', '') ~ '^[0-9]+(\.[0-9]+)?$'
         and (car->'insurance'->>'bipdRequiredAmount')::numeric > 0
         and (car->'insurance'->>'bipdOnFile')::numeric < (car->'insurance'->>'bipdRequiredAmount')::numeric then
        update app_private.carrier_compliance
           set status = 'expired', updated_at = now(),
               note = 'FMCSA auto-check: no BIPD liability insurance on file with FMCSA (checked ' || to_char(now(),'YYYY-MM-DD')
                      || '). A current certificate is needed before new bookings.'
         where carrier_id = r.org_id and requirement_key = 'insurance_coi' and status = 'valid';
        if found then
          insert into app_private.notifications(recipient_role, channel, template_key, payload, status, sent_at)
          values ('staff', 'in_app', 'insurance.lapsed',
            jsonb_build_object('title', 'FMCSA: no liability insurance on file for ' || coalesce(v_orgname, 'carrier'),
              'body', 'Insurance requirement set to expired; new bookings are blocked until a current certificate is approved.',
              'tone', 'urgent', 'url', '/carriers', 'org_id', r.org_id), 'sent', now());
          if v_owner is not null then
            insert into app_private.notifications(recipient_user, channel, template_key, payload, status, sent_at)
            values (v_owner, 'in_app', 'insurance.lapsed',
              jsonb_build_object('title', 'New bookings paused: insurance',
                'body', 'FMCSA shows no liability insurance on file for your authority. Trips already booked keep running. Upload a current certificate to open new bookings.',
                'tone', 'urgent', 'url', '/app/carrier/#documents'), 'sent', now());
          end if;
          update public.organizations set broker_visible = false where id = r.org_id and coalesce(broker_visible, false);
          if found then
            perform app_private.log_audit('carrier.broker_visibility', 'carrier', r.org_id::text, r.org_id,
              'UNPUBLISHED from broker portals: no insurance on file with FMCSA', jsonb_build_object('cause', 'fmcsa_insurance'));
          end if;
        end if;
      end if;
      v_carriers := v_carriers + 1;
$b$;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bl_cmp_0664: collector anchor B missing'; end if;
  d := replace(d, a, b);
  execute d;
end $do$;

-- C) screenshot / letter approval does not make mc_authority valid on its own
do $do$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.admin_review_document(uuid,text,text)'::regprocedure);
  if position('bl_cmp_0664' in d) > 0 then return; end if;
  a := $a$  v_status := case when p_decision = 'approved' then 'valid' else 'rejected' end;
$a$;
  b := $b$  v_status := case when p_decision = 'approved' then 'valid' else 'rejected' end;
  -- bl_cmp_0664 (C): an authority document is not proof the authority is live today. Hold at 'pending' until the
  -- daily FMCSA check shows it active; the collector then turns it 'valid'.
  if v_status = 'valid' and v_key = 'mc_authority' and v_corg is not null
     and not coalesce((select o.is_demo from public.organizations o where o.id = v_corg), false)
     and not exists (select 1 from app_private.carrier_safety cs where cs.carrier_id = v_corg
                      and cs.authority_status = 'active' and not coalesce(cs.out_of_service, false)) then
    v_status := 'pending';
    p_note := left('Held for FMCSA: document accepted, but FMCSA does not show this authority active yet. It turns valid automatically when the daily check confirms it.'
                   || coalesce(' Reviewer note: ' || p_note, ''), 1000);
  end if;
$b$;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bl_cmp_0664: admin_review_document anchor missing'; end if;
  execute replace(d, a, b);
end $do$;

-- E) auto-promotion needs live authority
do $do$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.refresh_carrier_status(uuid)'::regprocedure);
  if position('bl_cmp_0664' in d) > 0 then return; end if;
  a := '= 4);';
  b := $b$= 4
          -- bl_cmp_0664 (E): documents complete is not enough; FMCSA must show the authority active.
          and (coalesce(o.is_demo, false)
               or exists (select 1 from app_private.carrier_safety cs
                           where cs.carrier_id = o.id and cs.authority_status = 'active'
                             and not coalesce(cs.out_of_service, false))));$b$;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bl_cmp_0664: refresh_carrier_status anchor missing'; end if;
  execute replace(d, a, b);
end $do$;

-- E) staff "activate" button needs live authority
do $do$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.cc_set_carrier_status_core(uuid,text,text)'::regprocedure);
  if position('bl_cmp_0664' in d) > 0 then return; end if;
  a := $a$select id into v_corg from public.organizations where kind='carrier' and owner_user_id=p_carrier;$a$;
  b := $b$select id into v_corg from public.organizations where kind='carrier' and owner_user_id=p_carrier;
 -- bl_cmp_0664 (E): no carrier is opened or re-opened for dispatch unless FMCSA shows its authority active.
 if p_status = 'active' and v_before is distinct from 'active' and v_corg is not null
    and not coalesce((select o.is_demo from public.organizations o where o.id = v_corg), false)
    and not exists (select 1 from app_private.carrier_safety cs where cs.carrier_id = v_corg
                     and cs.authority_status = 'active' and not coalesce(cs.out_of_service, false)) then
   raise exception 'Cannot activate: FMCSA does not show this carrier''s operating authority as active. Run the FMCSA check first.' using errcode = '22023';
 end if;
$b$;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bl_cmp_0664: cc_set_carrier_status_core anchor missing'; end if;
  execute replace(d, a, b);
end $do$;

-- E) authority 'active' only from a verified FMCSA result
do $do$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.cc_upsert_carrier_safety(uuid,text,text,text,text,integer,boolean,jsonb)'::regprocedure);
  if position('bl_cmp_0664' in d) > 0 then return; end if;
  a := $a$  insert into app_private.carrier_safety(carrier_id,$a$;
  b := $b$  -- bl_cmp_0664 (E): 'active' only with a verified FMCSA answer (fmcsa-verify sends its result as p_snapshot).
  if p_authority = 'active' and not (coalesce(p_snapshot->>'authorityVerified', '') = 'true'
                                     and coalesce(p_snapshot->>'authority', '') = 'active') then
    raise exception 'Authority can only be set to active from a verified FMCSA check.' using errcode = '22023';
  end if;
  insert into app_private.carrier_safety(carrier_id,$b$;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bl_cmp_0664: cc_upsert_carrier_safety anchor missing'; end if;
  execute replace(d, a, b);
end $do$;

-- C) staff's direct approve path: mc_authority 'valid' needs FMCSA active too
do $do$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.cc_set_compliance(uuid,text,text,date,text)'::regprocedure);
  if position('bl_cmp_0664' in d) > 0 then return; end if;
  a := $a$  v_final := case when p_status='valid'$a$;
  b := $b$  -- bl_cmp_0664 (C): staff approval and an active FMCSA authority are both required for mc_authority.
  if p_status = 'valid' and p_requirement_key = 'mc_authority'
     and not coalesce((select o.is_demo from public.organizations o where o.id = p_carrier), false)
     and not exists (select 1 from app_private.carrier_safety cs where cs.carrier_id = p_carrier
                      and cs.authority_status = 'active' and not coalesce(cs.out_of_service, false)) then
    raise exception 'MC authority cannot be approved yet: FMCSA does not show this carrier''s operating authority as active. Run the FMCSA check first.' using errcode = '22023';
  end if;
  v_final := case when p_status='valid'$b$;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bl_cmp_0664: cc_set_compliance anchor missing'; end if;
  execute replace(d, a, b);
end $do$;

-- D) broker portal guard + audit
create or replace function app_private.carrier_broker_block_reason(p_org uuid)
returns text language sql stable security definer set search_path = 'app_private, public' as $f$
  -- bl_cmp_0664 (D): null = may be shown to brokers; otherwise the reason it may not.
  select case
    when coalesce((select o.is_demo from public.organizations o where o.id = p_org), false) then null
    when not exists (select 1 from app_private.carrier_safety cs where cs.carrier_id = p_org and cs.authority_status = 'active')
      then 'FMCSA does not show this carrier''s operating authority as active'
    when exists (select 1 from app_private.carrier_safety cs where cs.carrier_id = p_org and coalesce(cs.out_of_service, false))
      then 'the carrier is out of service'
    when not app_private.carrier_mandatory_ok(p_org)
      then 'required compliance documents are not all valid'
  end
$f$;
revoke all on function app_private.carrier_broker_block_reason(uuid) from public, anon, authenticated;

create or replace function app_private.trg_org_broker_visible_guard()
returns trigger language plpgsql security definer set search_path = 'app_private, public' as $f$
declare v_reason text;
begin
  -- bl_cmp_0664 (D): every path that shows a carrier to brokers goes through this check.
  if new.kind::text <> 'carrier' or not coalesce(new.broker_visible, false) or coalesce(new.is_demo, false) then return new; end if;
  if tg_op = 'UPDATE' and coalesce(old.broker_visible, false) then return new; end if;
  v_reason := app_private.carrier_broker_block_reason(new.id);
  if v_reason is not null then
    new.broker_visible := false;
    perform app_private.log_audit('carrier.broker_visibility.blocked', 'carrier', new.id::text,
      case when tg_op = 'UPDATE' then new.id end,
      'Kept off broker portals: ' || v_reason, jsonb_build_object('db_role', current_user));
  end if;
  return new;
end $f$;

create or replace function app_private.trg_org_broker_visible_audit()
returns trigger language plpgsql security definer set search_path = 'app_private, public' as $f$
begin
  -- bl_cmp_0664 (D): who changed broker visibility, whatever path they used.
  if new.kind::text = 'carrier' and coalesce(old.broker_visible, false) is distinct from coalesce(new.broker_visible, false) then
    perform app_private.log_audit('carrier.broker_visibility.changed', 'carrier', new.id::text, new.id,
      case when new.broker_visible then 'Shown on broker portals' else 'Removed from broker portals' end,
      jsonb_build_object('from', old.broker_visible, 'to', new.broker_visible, 'actor', auth.uid(), 'db_role', current_user));
  end if;
  return null;
end $f$;

drop trigger if exists trg_org_broker_visible_guard on public.organizations;
create trigger trg_org_broker_visible_guard before insert or update of broker_visible on public.organizations
  for each row execute function app_private.trg_org_broker_visible_guard();
drop trigger if exists trg_org_broker_visible_audit on public.organizations;
create trigger trg_org_broker_visible_audit after update of broker_visible on public.organizations
  for each row execute function app_private.trg_org_broker_visible_audit();

-- D) the staff publish button says why instead of being quietly overridden by the guard
do $do$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.cc_set_broker_visibility(uuid,boolean,text)'::regprocedure);
  if position('bl_cmp_0664' in d) > 0 then return; end if;
  a := $a$  update public.organizations set broker_visible = p_visible where id = v_org;
$a$;
  b := $b$  -- bl_cmp_0664 (D): refuse with the reason rather than publish a carrier brokers should not see.
  if p_visible and app_private.carrier_broker_block_reason(v_org) is not null then
    raise exception 'Cannot show this carrier to brokers: %', app_private.carrier_broker_block_reason(v_org) using errcode = '22023';
  end if;
  update public.organizations set broker_visible = p_visible where id = v_org;
$b$;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bl_cmp_0664: cc_set_broker_visibility anchor missing'; end if;
  execute replace(d, a, b);
end $do$;
