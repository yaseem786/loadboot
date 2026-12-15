-- bl_health_0712 · Carrier Account Health engine, Phase 5: the server gate, broker facts, POA lifts a suspension.
-- Plan: reports/Carrier account health engine.md ("Gates, notifications and the staff side"). Staging first; prod only
-- with the whole release, after the owner's yes, and only AFTER 0701-0704 + 0711 (this file calls their tables).
--
-- 1. app_private.health_gate(org, load) -> {ok, blocks[], level}. One answer for every door:
--      always blocks (fail CLOSED - no exception handler): org paused/suspended, compliance hold (carrier_mandatory_ok),
--      ladder steps a PERSON started: deactivated, suspended (until lifted - its ends_at is only the earliest end),
--      critical_hold, verification_hold;
--      restricted scope (fail OPEN if it errors): active-load cap, hazmat, high-value/high-theft (the broker's own words
--      on the load: requirements/commodity "high value"/"high theft", or details.high_value - there is no cargo-value
--      field). "Direct premium lanes" do not exist yet (Phase 6), so nothing to check.
--    A rating or a red metric on its own never blocks: only steps a person approved (report decision 3).
--    app_private.health_gate_assert(org, load, audience) raises LB022 with a sentence for the carrier, a neutral one for
--    a broker/shipper ("not open to book"), or the block titles for staff.
-- 2. The gate inside every door that gives a carrier a load: cc_request_book_load, cc_pocket_book_load, book_load,
--    cc_decide_book_request + lb_email_ping_approve (broker approves - state may have changed in 30 min),
--    cc_dispatcher_booking_decide, cc_assign_load_core, cc_create_trip, and app_private.match_eligibility (which feeds
--    offers, book_accepted_offer's recheck, cc_partner_eligible_carriers and cc_partner_eligible_detail).
-- 3. Brokers see facts, not a score (policy page promise). app_private.carrier_broker_facts(org): open_to_book,
--    delivered_loads, on_time_pct = the engine's on-time-delivery metric (only once graded, last 20 loads).
--    cc_partner_eligible_carriers: 'health' (old 0-100) -> 'facts'. cc_partner_carrier_directory: 'health' -> 'facts',
--    on_time_pct -> the engine metric. cc_trust_profile for CARRIERS: trust_score -> null, on_time_pct -> engine metric,
--    + open_to_book / on_time_basis (brokers and shippers keep their partner score: Phase 4 left that board as is).
-- 4. cc_prebook_check: "account health not critical" (old tier) -> "account open to book (Account Health)" from the gate;
--    and a weight typed "8,000 lbs" no longer breaks the whole checklist (staging: applied as bl_health_0712b).
-- 5. health_compute: a suspended / deactivated / critical step no longer drops off the page at its ends_at.
-- 6. Owner decision 15 Dec 2026: accepting a plan of action LIFTS the suspension by itself, never before the 7-day
--    minimum. cc_review_reinstatement (kind health_poa, approve) -> app_private.health_poa_accepted: lifts now if the
--    minimum has passed, else marks the step and health_actions_tick lifts it on the day (carrier gets the lift email).
--    cc_health_action_lift becomes a wrapper over app_private.health_action_lift_do (shared with the tick).
--
-- Anchor patches read the live body and abort unless the anchor is found exactly once; each one skips itself when its
-- marker is already present (safe to re-run). Staging and prod bodies were compared on 15 Dec 2026: identical for every
-- patched function except book_load, cc_assign_load_core, cc_partner_carrier_directory, cc_trust_profile and
-- cc_partner_eligible_carriers - the anchors below were chosen to exist in BOTH versions.
--
-- New functions are app_private only, revoked from public/anon/authenticated: anon SECURITY DEFINER list unchanged.

-- ---------------------------------------------------------------- 0 · patch helper (session only)
create or replace function pg_temp.lb_patch(p_fn regprocedure, p_anchor text, p_new text, p_marker text, p_tag text)
returns void language plpgsql as $h$
declare d text; k int;
begin
  d := pg_get_functiondef(p_fn);
  if position(p_marker in d) > 0 then raise notice 'bl_health_0712: % already applied', p_tag; return; end if;
  k := (length(d) - length(replace(d, p_anchor, ''))) / length(p_anchor);
  if k <> 1 then raise exception 'bl_health_0712: % anchor found % times in %', p_tag, k, p_fn; end if;
  execute replace(d, p_anchor, p_new);
end $h$;

-- ---------------------------------------------------------------- 1 · the gate
create or replace function app_private.health_gate(p_org uuid, p_load uuid default null) returns jsonb
language plpgsql stable security definer set search_path = app_private, public as $f$
declare b jsonb := '[]'::jsonb; a record; v_ostatus text; v_scope jsonb; l record; v_active int; v_max int; v_level text;
begin
  if p_org is null then
    return jsonb_build_object('ok', true, 'org', null, 'load', p_load, 'blocks', b, 'level', null, 'note', 'no carrier org');
  end if;
  select status into v_ostatus from public.organizations where id = p_org;
  if v_ostatus in ('paused', 'suspended') then
    b := b || jsonb_build_object('code', 'account_paused', 'title', 'Account paused',
      'detail', 'LoadBoot paused new bookings on this account.', 'lifts', 'when LoadBoot resumes the account');
  end if;
  if not app_private.carrier_mandatory_ok(p_org) then
    b := b || jsonb_build_object('code', 'compliance', 'title', 'Compliance hold',
      'detail', 'A required document (authority, insurance or another required document) is missing or expired.',
      'lifts', 'as soon as the document is uploaded and verified');
  end if;
  -- steps a person started. Fail CLOSED: no exception handler, an error stops the booking.
  for a in select * from app_private.health_actions x
            where x.org_id = p_org and x.status = 'active'
              and x.level in ('deactivated', 'suspended', 'critical_hold', 'verification_hold')
              and (x.level <> 'verification_hold' or x.ends_at is null or x.ends_at > now())
            order by array_position(array['deactivated','suspended','critical_hold','verification_hold'], x.level) loop
    b := b || jsonb_build_object('code', a.level, 'action_id', a.id, 'since', a.effective_at,
      'title', case a.level when 'deactivated' then 'Account deactivated' when 'suspended' then 'Account suspended'
                            when 'critical_hold' then 'Critical item under review' else 'Verification hold' end,
      'detail', case a.level
        when 'deactivated' then 'This carrier account is closed under the Carrier Health Policy.'
        when 'suspended' then 'New bookings are suspended under the Carrier Health Policy. Loads already in transit finish and are paid.'
        when 'critical_hold' then 'A Critical item is open on your account, so new bookings wait for a decision.'
        else coalesce(a.facts->>'detail', 'Your account details are being verified.') end,
      'lifts', case a.level
        when 'deactivated' then 'only through an appeal'
        when 'suspended' then 'when a person accepts your plan of action' || coalesce(', not before '
                              || to_char(a.ends_at at time zone 'America/Chicago', 'Mon DD'), '')
        when 'critical_hold' then 'when the item is decided'
        else 'when the verification is complete' end);
  end loop;
  -- booking limits while Restricted. Fail OPEN: a bug here must not strand the carrier.
  begin
    select x.scope into v_scope from app_private.health_actions x
     where x.org_id = p_org and x.status = 'active' and x.level = 'restricted' order by x.effective_at desc limit 1;
    if v_scope is not null then
      v_max := coalesce((v_scope->>'max_active_loads')::int, 2);
      select count(*) into v_active from app_private.trips t
       where t.carrier_id = p_org and t.status in ('planned', 'dispatched', 'in_transit')
         and (p_load is null or t.load_id is distinct from p_load);
      if v_active >= v_max then
        b := b || jsonb_build_object('code', 'limit_active_loads', 'title', 'Booking limit',
          'detail', 'While your account is Restricted you can run at most ' || v_max || ' active loads at a time (you have ' || v_active || ').',
          'lifts', 'when one of them is delivered, or the restriction ends');
      end if;
      if p_load is not null then
        select ld.hazmat, ld.requirements, ld.commodity, ld.details into l from public.loads ld where ld.id = p_load;
        if coalesce((v_scope->>'no_hazmat')::boolean, true)
           and (coalesce(l.hazmat, false) or coalesce(l.requirements, '') ~* 'hazmat') then
          b := b || jsonb_build_object('code', 'limit_hazmat', 'title', 'Booking limit',
            'detail', 'While your account is Restricted you cannot book hazmat loads.', 'lifts', 'when the restriction ends');
        end if;
        if coalesce((v_scope->>'no_high_value')::boolean, true)
           and (coalesce(l.requirements, '') || ' ' || coalesce(l.commodity, '') ~* 'high[ -]?(value|theft)'
                or coalesce(l.details->>'high_value', '') = 'true') then
          b := b || jsonb_build_object('code', 'limit_high_value', 'title', 'Booking limit',
            'detail', 'While your account is Restricted you cannot book high-value or high-theft loads.', 'lifts', 'when the restriction ends');
        end if;
      end if;
    end if;
  exception when others then
    raise warning 'health_gate restriction check failed for %: %', p_org, sqlerrm;
  end;
  select h.level into v_level from app_private.carrier_health_current h where h.org_id = p_org;
  return jsonb_build_object('ok', jsonb_array_length(b) = 0, 'org', p_org, 'load', p_load, 'blocks', b, 'level', v_level,
                            'checked_at', now());
end $f$;
revoke all on function app_private.health_gate(uuid, uuid) from public, anon, authenticated;

create or replace function app_private.health_gate_assert(p_org uuid, p_load uuid default null, p_audience text default 'carrier')
returns void language plpgsql stable security definer set search_path = app_private, public as $f$
declare g jsonb; b jsonb;
begin
  g := app_private.health_gate(p_org, p_load);
  if coalesce((g->>'ok')::boolean, false) then return; end if;
  b := g->'blocks'->0;
  if p_audience = 'partner' then
    raise exception 'This carrier is not open to book right now. Choose another carrier.' using errcode = 'LB022';
  elsif p_audience = 'staff' then
    raise exception 'This carrier is not open to book (Account Health): %',
      (select string_agg(x->>'title' || ' - ' || (x->>'detail'), '; ') from jsonb_array_elements(g->'blocks') x)
      using errcode = 'LB022';
  else
    raise exception '% - %  This lifts %. Open Account Health for the details.', b->>'title', b->>'detail', b->>'lifts'
      using errcode = 'LB022';
  end if;
end $f$;
revoke all on function app_private.health_gate_assert(uuid, uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- 3 · what a broker may see about a carrier
create or replace function app_private.carrier_broker_facts(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = app_private, public as $f$
declare m jsonb; v_deliv int; v_open boolean; v_graded boolean;
begin
  v_open := coalesce((app_private.health_gate(p_org, null)->>'ok')::boolean, false);
  select count(*) into v_deliv from app_private.trips t where t.carrier_id = p_org and t.status in ('delivered', 'invoiced');
  select h.metrics->'on_time_delivery' into m from app_private.carrier_health_current h where h.org_id = p_org;
  v_graded := m is not null and coalesce(m->>'state', 'not_graded') <> 'not_graded' and (m->>'value') is not null;
  return jsonb_build_object('open_to_book', v_open, 'delivered_loads', v_deliv,
    'on_time_pct', case when v_graded then round((m->>'value')::numeric) end,
    'on_time_basis', case when v_graded then 'last ' || coalesce(m->>'denominator', '?') || ' delivered loads'
                          else 'shown after ' || coalesce(m->>'min_loads', '5') || ' delivered loads' end);
end $f$;
revoke all on function app_private.carrier_broker_facts(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- 2 · the gate inside every door
do $mig$
begin
  -- carrier asks to book
  perform pg_temp.lb_patch('public.cc_request_book_load(uuid,text)'::regprocedure,
    $a$  select pl.broker_org into v_broker from app_private.partner_loads pl where pl.posted_load_id=p_load limit 1;$a$,
    $a$  perform app_private.health_gate_assert(v_org, p_load, 'carrier'); -- bl_health_0712
  select pl.broker_org into v_broker from app_private.partner_loads pl where pl.posted_load_id=p_load limit 1;$a$,
    'bl_health_0712', 'cc_request_book_load');

  -- carrier books a pocket / LoadBoot-direct load
  perform pg_temp.lb_patch('public.cc_pocket_book_load(uuid)'::regprocedure,
    $a$  update public.loads set status='booked', assigned_to=auth.uid() where id = p_load and status='available';$a$,
    $a$  perform app_private.health_gate_assert(v_org, p_load, 'carrier'); -- bl_health_0712
  update public.loads set status='booked', assigned_to=auth.uid() where id = p_load and status='available';$a$,
    'bl_health_0712', 'cc_pocket_book_load');

  -- legacy book_load (still granted): same gate
  perform pg_temp.lb_patch('public.book_load(uuid)'::regprocedure,
    $a$update public.loads set status='booked', assigned_to=auth.uid()$a$,
    $a$perform app_private.health_gate_assert(app_private.my_carrier_org(), p_load, 'carrier'); -- bl_health_0712
  update public.loads set status='booked', assigned_to=auth.uid()$a$,
    'bl_health_0712', 'book_load');

  -- broker / shipper approves a booking request (in the portal or from the email)
  perform pg_temp.lb_patch('public.cc_decide_book_request(uuid,text,text)'::regprocedure,
    $a$    update public.loads set status='booked', assigned_to=r.carrier_user where id=r.load_id and status='available' returning * into ld;$a$,
    $a$    perform app_private.health_gate_assert(r.carrier_org, r.load_id, 'partner'); -- bl_health_0712
    update public.loads set status='booked', assigned_to=r.carrier_user where id=r.load_id and status='available' returning * into ld;$a$,
    'bl_health_0712', 'cc_decide_book_request');
  perform pg_temp.lb_patch('app_private.lb_email_ping_approve(uuid)'::regprocedure,
    $a$  update public.loads set status='booked', assigned_to=r.carrier_user where id=r.load_id and status='available' returning * into ld;$a$,
    $a$  if not coalesce((app_private.health_gate(r.carrier_org, r.load_id)->>'ok')::boolean, false) then -- bl_health_0712
    return jsonb_build_object('error', 'This carrier is not open to book right now. Choose another carrier.');
  end if;
  update public.loads set status='booked', assigned_to=r.carrier_user where id=r.load_id and status='available' returning * into ld;$a$,
    'bl_health_0712', 'lb_email_ping_approve');

  -- staff approve a dispatcher booking
  perform pg_temp.lb_patch('public.cc_dispatcher_booking_decide(uuid,text,text)'::regprocedure,
    $a$    if v_b.status not in ('pending_rc','rc_received') then return jsonb_build_object('error','already ' || v_b.status); end if;$a$,
    $a$    if v_b.status not in ('pending_rc','rc_received') then return jsonb_build_object('error','already ' || v_b.status); end if;
    if not coalesce((app_private.health_gate(v_b.carrier_org_id, v_b.load_id)->>'ok')::boolean, false) then -- bl_health_0712
      return jsonb_build_object('error', 'this carrier is not open to book (Account Health: '
        || coalesce((select string_agg(gb->>'title', ', ') from jsonb_array_elements(app_private.health_gate(v_b.carrier_org_id, v_b.load_id)->'blocks') gb), '?')
        || ') - see Carrier 360');
    end if;$a$,
    'bl_health_0712', 'cc_dispatcher_booking_decide');

  -- staff assign a load to a carrier user
  perform pg_temp.lb_patch('public.cc_assign_load_core(uuid,uuid)'::regprocedure,
    $a$update public.loads set assigned_to=p_carrier, status='booked' where id=p_load;$a$,
    $a$perform app_private.health_gate_assert(coalesce( -- bl_health_0712
      (select o.id from public.organizations o where o.kind = 'carrier' and o.owner_user_id = p_carrier limit 1),
      (select om.org_id from public.organization_memberships om join public.organizations o2 on o2.id = om.org_id and o2.kind = 'carrier'
        where om.user_id = p_carrier and om.status = 'active' limit 1)), p_load, 'staff');
  update public.loads set assigned_to=p_carrier, status='booked' where id=p_load;$a$,
    'bl_health_0712', 'cc_assign_load_core');

  -- staff create a trip for a carrier org
  perform pg_temp.lb_patch('public.cc_create_trip(uuid,uuid,text,text,text,timestamp with time zone,timestamp with time zone)'::regprocedure,
    $a$  insert into app_private.trips(load_id,carrier_id,driver_name,driver_phone,truck_no,rate,miles,$a$,
    $a$  if p_carrier is not null then perform app_private.health_gate_assert(p_carrier, p_load, 'staff'); end if; -- bl_health_0712
  insert into app_private.trips(load_id,carrier_id,driver_name,driver_phone,truck_no,rate,miles,$a$,
    'bl_health_0712', 'cc_create_trip');

  -- eligibility (offers, the acceptance recheck, partner lists)
  perform pg_temp.lb_patch('app_private.match_eligibility(uuid)'::regprocedure,
    $a$      app_private.carrier_mandatory_ok(o.id) compliant,$a$,
    $a$      app_private.carrier_mandatory_ok(o.id) compliant,
      app_private.health_gate(o.id, p_load) hg, -- bl_health_0712$a$,
    'bl_health_0712', 'match_eligibility select');
  perform pg_temp.lb_patch('app_private.match_eligibility(uuid)'::regprocedure,
    $a$      || (case when not c.compliant then array['compliance / authority / insurance incomplete'] else '{}'::text[] end)$a$,
    $a$      || (case when not c.compliant then array['compliance / authority / insurance incomplete'] else '{}'::text[] end)
      || (case when exists (select 1 from jsonb_array_elements(c.hg->'blocks') gb where gb->>'code' not in ('compliance', 'account_paused'))
               then array['not open to book right now (Account Health)'] else '{}'::text[] end)$a$,
    'not open to book right now', 'match_eligibility hard fail');

  -- 4 · pre-booking checklist reads the same gate
  perform pg_temp.lb_patch('public.cc_prebook_check(uuid,uuid)'::regprocedure,
    $a$  begin v_health := public.cc_account_health(v_carrier); exception when others then v_health := null; end;
  if v_health is not null then
    c := v_health->>'tier' <> 'critical';
    checks := checks || jsonb_build_object('check','account health not critical','pass',c,'basis','live health ' || (v_health->>'score') || ' (' || (v_health->>'tier') || ')');
    if not c then v_go := false; end if;
  end if;$a$,
    $a$  v_health := app_private.health_gate(v_carrier, p_load); -- bl_health_0712
  c := coalesce((v_health->>'ok')::boolean, false);
  checks := checks || jsonb_build_object('check', 'account open to book (Account Health)', 'pass', c, 'blocks', v_health->'blocks',
    'basis', case when c then 'no hold, suspension or booking limit stops this load'
                   || coalesce(' · rating ' || (select h.rating || '/1000 ' || h.band from app_private.carrier_health_current h where h.org_id = v_carrier), '')
                  else (select string_agg((gb->>'title') || ' - ' || (gb->>'detail'), '; ') from jsonb_array_elements(v_health->'blocks') gb) end);
  if not c then v_go := false; end if;$a$,
    'bl_health_0712', 'cc_prebook_check');
  -- found while testing: a weight typed "8,000 lbs" made the whole checklist fail (22P02) - read the digits only
  perform pg_temp.lb_patch('public.cc_prebook_check(uuid,uuid)'::regprocedure,
    $a$coalesce(nullif(l.weight,'')::numeric, 0)$a$,
    $a$coalesce(nullif(regexp_replace(coalesce(l.weight,''), '[^0-9.]', '', 'g'),'')::numeric, 0)$a$,
    'regexp_replace(coalesce(l.weight', 'cc_prebook_check weight');

  -- 3 · brokers see facts, not a score
  perform pg_temp.lb_patch('public.cc_partner_carrier_directory()'::regprocedure,
    $a$'health', (select (public.cc_account_health(o.id))->>'score'),$a$,
    $a$'facts', app_private.carrier_broker_facts(o.id), -- bl_health_0712: facts, never the rating$a$,
    'bl_health_0712', 'cc_partner_carrier_directory health');
  perform pg_temp.lb_patch('public.cc_partner_carrier_directory()'::regprocedure,
    $a$'on_time_pct', case when ts.ontime_base > 0 then round(100.0 * ts.ontime / ts.ontime_base) else null end,$a$,
    $a$'on_time_pct', (app_private.carrier_broker_facts(o.id)->>'on_time_pct')::numeric, -- engine metric, graded only$a$,
    'engine metric, graded only', 'cc_partner_carrier_directory on_time');

  perform pg_temp.lb_patch('public.cc_trust_profile(uuid)'::regprocedure,
    $a$'trust_score',v_score,$a$,
    $a$'trust_score', case when o.kind = 'carrier' then null else v_score end, -- bl_health_0712: carriers show facts
    'open_to_book', case when o.kind = 'carrier' then (app_private.carrier_broker_facts(o.id)->>'open_to_book')::boolean end,
    'on_time_basis', case when o.kind = 'carrier' then app_private.carrier_broker_facts(o.id)->>'on_time_basis' end,$a$,
    'bl_health_0712', 'cc_trust_profile score');
  perform pg_temp.lb_patch('public.cc_trust_profile(uuid)'::regprocedure,
    $a$'on_time_pct', case when perf is not null then round(perf*100) else null end,$a$,
    $a$'on_time_pct', case when o.kind = 'carrier' then (app_private.carrier_broker_facts(o.id)->>'on_time_pct')::numeric
                       when perf is not null then round(perf*100) else null end,$a$,
    $a$->>'on_time_pct')::numeric$a$ || chr(10), 'cc_trust_profile on_time');

  -- 5 · a suspension stays until it is lifted (ends_at = earliest end), deactivation / critical hold too
  perform pg_temp.lb_patch('app_private.health_compute(uuid)'::regprocedure,
    $a$   where a.org_id = p_org and a.status = 'active' and (a.ends_at is null or a.ends_at > now())$a$,
    $a$   where a.org_id = p_org and a.status = 'active' and (a.ends_at is null or a.ends_at > now() or a.level in ('suspended','deactivated','critical_hold'))$a$,
    'a.level in (''suspended'',''deactivated'',''critical_hold''))', 'health_compute');
end $mig$;

-- brokers' eligible list: facts instead of the old score (whole function; prod and staging differed only in a comment)
create or replace function public.cc_partner_eligible_carriers(p_load uuid) returns jsonb
language plpgsql stable security definer set search_path = app_private, public as $f$
declare v_org uuid;
begin
  v_org := app_private.my_partner_org();
  if v_org is null then raise exception 'not a partner account' using errcode='42501'; end if;
  if not exists (select 1 from public.loads where id=p_load and broker_org=v_org) then
    select pl2.posted_load_id into p_load from app_private.partner_loads pl2
     where pl2.id = p_load and pl2.broker_org = v_org and pl2.posted_load_id is not null;
    if p_load is null then raise exception 'not authorized' using errcode='42501'; end if;
  end if;
  -- bl_health_0712: brokers see facts (open to book, delivered loads, graded on-time), never the rating or the items
  return coalesce((select jsonb_agg(jsonb_build_object('id', el.carrier_id, 'name', o.name,
      'facts', app_private.carrier_broker_facts(el.carrier_id)) order by o.name)
    from app_private.match_eligibility(p_load) el
    join public.organizations o on o.id = el.carrier_id
    where el.eligible and o.is_demo = app_private.session_is_demo() and app_private.training_org_ok(o.id) and coalesce(o.broker_visible, false)), '[]'::jsonb);
end $f$;
revoke execute on function public.cc_partner_eligible_carriers(uuid) from public, anon;
grant execute on function public.cc_partner_eligible_carriers(uuid) to authenticated;

-- ---------------------------------------------------------------- 6 · plan of action accepted -> suspension lifts (not before 7 days)
create or replace function app_private.health_action_lift_do(p_action uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
declare a record; v_new text;
begin
  select * into a from app_private.health_actions where id = p_action and status in ('proposed','approved','active') for update;
  if not found then raise exception 'Running or scheduled step not found' using errcode = '22023'; end if;
  v_new := case when a.status = 'active' then 'lifted' else 'cancelled' end;
  update app_private.health_actions set status = v_new, lifted_at = now(), lift_reason = trim(p_reason) where id = a.id;
  begin perform app_private.health_refresh(a.org_id); exception when others then null; end;
  if a.status <> 'proposed' then
    perform app_private.health_notify(a.org_id, 'health.action_lifted',
      case when v_new = 'lifted' then initcap(replace(a.level, '_', ' ')) || ' lifted' else 'Scheduled ' || replace(a.level, '_', ' ') || ' cancelled' end,
      jsonb_build_object('eyebrow', jsonb_build_object('text', case when v_new = 'lifted' then 'Lifted' else 'Cancelled' end, 'tone', 'success'),
        'title', case when v_new = 'lifted' then 'The ' || replace(a.level, '_', ' ') || ' step is lifted' else 'The scheduled ' || replace(a.level, '_', ' ') || ' will not start' end,
        'intro', 'Good news: this step of the Account Health ladder no longer applies to your account.',
        'facts', jsonb_build_array(jsonb_build_object('k', 'Reason', 'v', trim(p_reason))),
        'cta', jsonb_build_object('label', 'Open Account Health', 'url', 'https://loadboot.com/app/carrier/#health')),
      initcap(replace(a.level, '_', ' ')) || ' ' || v_new, trim(p_reason), 'success', 'hlift:' || a.id);
  end if;
  perform app_private.log_audit('health.action_lift', 'org', a.org_id::text, a.org_id, a.level || ' ' || v_new || ': ' || trim(p_reason), jsonb_build_object('action', a.id));
  return jsonb_build_object('ok', true, 'id', a.id, 'status', v_new);
end $f$;
revoke all on function app_private.health_action_lift_do(uuid, text) from public, anon, authenticated;

create or replace function public.cc_health_action_lift(p_action uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
begin
  if not public.has_global_permission('carriers.approve') then raise exception 'not authorized' using errcode = '42501'; end if;
  if length(trim(coalesce(p_reason, ''))) < 10 then raise exception 'Write why it is lifted (at least 10 characters)' using errcode = '22023'; end if;
  return app_private.health_action_lift_do(p_action, p_reason);
end $f$;
revoke execute on function public.cc_health_action_lift(uuid, text) from public, anon;
grant execute on function public.cc_health_action_lift(uuid, text) to authenticated;

-- returns the sentence for the carrier, or null when no suspension is running / scheduled
create or replace function app_private.health_poa_accepted(p_org uuid, p_request uuid) returns text
language plpgsql security definer set search_path = app_private, public as $f$
declare a record; v_msg text;
begin
  for a in select * from app_private.health_actions x where x.org_id = p_org and x.level = 'suspended'
             and x.status in ('approved', 'active') order by x.created_at for update loop
    if a.status = 'active' and (a.ends_at is null or a.ends_at <= now()) then
      perform app_private.health_action_lift_do(a.id, 'Plan of action accepted');
      v_msg := 'Plan of action accepted - your suspension is lifted and you can book new loads again.';
    else
      update app_private.health_actions
         set facts = facts || jsonb_build_object('poa_accepted_at', now(), 'poa_request', p_request)
       where id = a.id;
      v_msg := 'Plan of action accepted - your suspension lifts by itself on '
        || to_char(coalesce(a.ends_at, now()) at time zone 'America/Chicago', 'Mon DD') || ' (the 7-day minimum). Nothing more to send.';
    end if;
  end loop;
  if v_msg is not null then
    perform app_private.log_audit('health.poa_accepted', 'org', p_org::text, p_org, v_msg, jsonb_build_object('request', p_request));
  end if;
  return v_msg;
end $f$;
revoke all on function app_private.health_poa_accepted(uuid, uuid) from public, anon, authenticated;

do $mig$
begin
  perform pg_temp.lb_patch('public.cc_review_reinstatement(uuid,text,text)'::regprocedure,
    $a$declare r record; m record; v_sub text; v_html text; v_new text;$a$,
    $a$declare r record; m record; v_sub text; v_html text; v_new text; v_lift_msg text; -- bl_health_0712$a$,
    'v_lift_msg text', 'cc_review_reinstatement declare');
  perform pg_temp.lb_patch('public.cc_review_reinstatement(uuid,text,text)'::regprocedure,
    $a$  if p_action='approve' and r.kind='reinstate' then$a$,
    $a$  if p_action='approve' and r.kind='health_poa' then
    v_lift_msg := app_private.health_poa_accepted(r.carrier_org, p_id); -- owner 15 Dec 2026: POA accepted lifts the suspension
  end if;
  if p_action='approve' and r.kind='reinstate' then$a$,
    'health_poa_accepted', 'cc_review_reinstatement lift');
  perform pg_temp.lb_patch('public.cc_review_reinstatement(uuid,text,text)'::regprocedure,
    $a$'body', coalesce(p_note, case when p_action='approve' then 'Follow your plan — your health score recovers as new on-time trips come in.' else '' end),$a$,
    $a$'body', case when v_lift_msg is not null then v_lift_msg || coalesce(' Reviewer note: ' || nullif(trim(p_note), ''), '')
                    else coalesce(p_note, case when p_action='approve' then 'Follow your plan - your rating recovers as clean loads come in.' else '' end) end,$a$,
    'v_lift_msg || ', 'cc_review_reinstatement copy');
end $mig$;

-- the hourly tick also lifts a suspension whose plan was accepted, once the 7-day minimum has passed
create or replace function app_private.health_actions_tick() returns int
language plpgsql security definer set search_path = app_private, public as $f$
declare a record; n int := 0; v_key text; v_title text;
begin
  for a in select * from app_private.health_actions where status = 'approved' and effective_at <= now() for update skip locked loop
    update app_private.health_actions set status = 'active' where id = a.id;
    begin perform app_private.health_refresh(a.org_id); exception when others then null; end;
    v_key := case a.level when 'restricted' then 'health.restriction_started' when 'suspended' then 'health.suspension_started'
                          when 'deactivated' then 'health.deactivation_notice' else null end;
    v_title := case a.level when 'restricted' then 'Booking limits are now on' when 'suspended' then 'New bookings are suspended'
                            when 'deactivated' then 'Your account is deactivated' else null end;
    if v_key is not null then
      perform app_private.health_notify(a.org_id, v_key, v_title, jsonb_build_object(
          'eyebrow', jsonb_build_object('text', initcap(a.level), 'tone', 'danger'), 'title', v_title,
          'intro', 'The step announced in your earlier notice has now started. Loads already in transit finish and are paid.',
          'facts', jsonb_build_array(jsonb_build_object('k', 'Reason', 'v', coalesce(a.facts->>'reason', 'See your Account Health page'))),
          'step', jsonb_build_object('title', 'Next step', 'text', 'Send a plan of action or an appeal from Account Health.'),
          'cta', jsonb_build_object('label', 'Open Account Health', 'url', 'https://loadboot.com/app/carrier/#health')),
        v_title, coalesce(a.facts->>'reason', ''), 'urgent', 'hact:' || a.id || ':active');
    end if;
    n := n + 1;
  end loop;
  -- bl_health_0712: plan of action accepted + 7-day minimum reached -> lift
  for a in select id from app_private.health_actions where level = 'suspended' and status = 'active'
             and facts ? 'poa_accepted_at' and ends_at is not null and ends_at <= now() for update skip locked loop
    perform app_private.health_action_lift_do(a.id, 'Plan of action accepted and the 7-day minimum has passed');
    n := n + 1;
  end loop;
  return n;
end $f$;
revoke all on function app_private.health_actions_tick() from public, anon, authenticated;

-- refresh every carrier so pages and the broker facts read the new rules at once
do $mig$
declare o record;
begin
  for o in select org_id from app_private.carrier_health_current loop
    begin perform app_private.health_refresh(o.org_id); exception when others then null; end;
  end loop;
end $mig$;

-- ---------------------------------------------------------------- 7 · item 11: nothing outside staff reads a carrier's old score
-- (staging: applied as bl_health_0712c.) The agent carrier directory had the same 'health' (old 0-100) + its own on-time
-- formula as the partner directory -> the same facts. cc_health_adjust / cc_health_reset_factor wrote health_adjustments,
-- which raise since 0702 and have no button since Phase 4: no longer callable. cc_account_health itself stays - it is
-- still the brokers'/shippers' partner score (CC Account Health -> Brokers & shippers, cc_partner_360).
do $mig$
begin
  perform pg_temp.lb_patch('public.cc_agent_carrier_directory()'::regprocedure,
    $a$'health', (select (public.cc_account_health(o.id))->>'score'),$a$,
    $a$'facts', app_private.carrier_broker_facts(o.id), -- bl_health_0712: facts, never the rating$a$,
    'bl_health_0712', 'cc_agent_carrier_directory health');
  perform pg_temp.lb_patch('public.cc_agent_carrier_directory()'::regprocedure,
    $a$'on_time_pct', case when ts.ontime_base > 0 then round(100.0 * ts.ontime / ts.ontime_base) else null end,$a$,
    $a$'on_time_pct', (app_private.carrier_broker_facts(o.id)->>'on_time_pct')::numeric, -- engine metric, graded only$a$,
    'engine metric, graded only', 'cc_agent_carrier_directory on_time');
end $mig$;
revoke execute on function public.cc_health_adjust(uuid, text, integer, text, text, integer) from public, anon, authenticated;
revoke execute on function public.cc_health_reset_factor(uuid, text, text) from public, anon, authenticated;
