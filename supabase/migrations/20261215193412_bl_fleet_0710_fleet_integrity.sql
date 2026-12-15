-- bl_fleet_0710 — Fleet integrity (Add truck / Add driver test, 15 Dec 2026)
--
-- What the staging test found, and what this file closes:
--   1. A driver with an EXPIRED license or medical could be put on a trip (cc_pocket_assign_trip checked nothing,
--      trip_valid_driver only asks "does the carrier have ANY valid driver"), and the trip could then be dispatched.
--      -> cc_pocket_assign_trip refuses an expired / removed driver and a removed / inactive truck;
--         trg_trip_requires_crew refuses to DISPATCH with an expired driver on the trip.
--   2. The same truck could be added twice (same unit number, same VIN). The web and native forms already map a
--      23505 to "Unit number already used", but nothing on the server ever raised it.
--      -> cc_pocket_upsert_truck raises 23505 (hint DUP_UNIT / DUP_VIN) — anchor patch, the body is NOT retyped.
--   3. The same license # could be saved on two drivers.            -> cc_pocket_upsert_driver raises 23505 (DUP_LICENSE).
--   4. The license / date checks lived only in the forms; a direct call saved "A!" / "Texas" / expired dates.
--      -> the same checks now run in cc_pocket_upsert_driver (dates only when new or changed, so an old row can
--         still be edited the way it could before).
--   5. No way to take a truck or a driver off the account.
--      -> cc_pocket_remove_truck: status 'retired' (every fleet / dispatch / availability read already skips it;
--         the table's check constraint simply did not allow it yet). Its open postings expire, availability goes 'off'.
--      -> cc_pocket_remove_driver: archived_at + status 'inactive' (cc_pocket_drivers already hides archived rows);
--         app access is ended through cc_driver_set_status(...,'removed') when the driver has a login.
--      Both refuse while the truck / driver is on an open trip (planned, dispatched, in transit). History stays.
--
-- Demo / store-review orgs (organizations.is_demo) keep their old freedom on the expiry checks, same as
-- carrier_has_valid_driver.
-- New public functions: revoke from public, anon (CLAUDE.md §4) — the anon SECURITY DEFINER surface is unchanged.

-- ---------------------------------------------------------------- 5a. trucks may be retired
alter table app_private.fleet_trucks drop constraint if exists fleet_trucks_status_check;
alter table app_private.fleet_trucks add constraint fleet_trucks_status_check
  check (status = any (array['active'::text, 'inactive'::text, 'maintenance'::text, 'retired'::text]));

-- ---------------------------------------------------------------- helper: is this driver valid to drive today?
create or replace function app_private.fleet_driver_block_reason(p_driver uuid)
returns text
language sql
stable
security definer
set search_path to 'app_private', 'public'
as $$
  select case
    when d.id is null then 'driver not found for your account'
    when d.archived_at is not null or coalesce(d.status, 'active') <> 'active'
      then d.name || ' has been removed from your fleet. Pick another driver.'
    when coalesce((select o.is_demo from public.organizations o where o.id = d.carrier_id), false) then null
    when d.license_exp is not null and d.license_exp < current_date
      then d.name || '''s license expired on ' || to_char(d.license_exp, 'Mon DD, YYYY') || '. Update it in Fleet → Drivers, or pick another driver.'
    when d.medical_exp is not null and d.medical_exp < current_date
      then d.name || '''s DOT medical card expired on ' || to_char(d.medical_exp, 'Mon DD, YYYY') || '. Update it in Fleet → Drivers, or pick another driver.'
    else null
  end
  from (select 1) one
  left join app_private.fleet_drivers d on d.id = p_driver;
$$;
revoke execute on function app_private.fleet_driver_block_reason(uuid) from public, anon;

-- ---------------------------------------------------------------- 1. assign: no expired / removed driver, no removed truck
create or replace function public.cc_pocket_assign_trip(p_trip uuid, p_driver uuid default null::uuid, p_truck uuid default null::uuid)
returns void
language plpgsql
security definer
set search_path to 'app_private, public'
as $function$
declare v_org uuid; v_dname text; v_block text; v_tst text;
begin
  v_org := app_private.my_carrier_org(); perform app_private.assert_trip_mine(p_trip, v_org); if app_private.my_fleet_driver(v_org) is not null and exists (select 1 from public.organization_memberships where org_id=v_org and user_id=auth.uid() and member_role='driver') and p_driver is distinct from app_private.my_fleet_driver(v_org) then raise exception 'Drivers can only change the truck on their own trip.' using errcode='42501', hint='DRIVER_SELF_ONLY'; end if;
  if v_org is null then raise exception 'not a carrier account' using errcode='42501'; end if;
  if not exists (select 1 from app_private.trips t where t.id=p_trip and t.carrier_id=v_org) then
    raise exception 'trip not found for your account' using errcode='42501'; end if;
  if p_driver is not null then
    select name into v_dname from app_private.fleet_drivers where id=p_driver and carrier_id=v_org;
    if v_dname is null then raise exception 'driver not found for your account' using errcode='42501'; end if;
    -- bl_fleet_0710: a driver must hold a current license and DOT medical card to be put on a trip
    v_block := app_private.fleet_driver_block_reason(p_driver);
    if v_block is not null then raise exception '%', v_block using errcode='23514', hint='DRIVER_NOT_VALID'; end if;
  end if;
  if p_truck is not null then
    select coalesce(status,'active') into v_tst from app_private.fleet_trucks where id=p_truck and carrier_id=v_org;
    if v_tst is null then
      raise exception 'truck not found for your account' using errcode='42501'; end if;
    if v_tst in ('retired','inactive') then   -- bl_fleet_0710
      raise exception 'That truck has been removed from your fleet. Pick another truck.' using errcode='23514', hint='TRUCK_REMOVED'; end if;
  end if;
  update app_private.trips
    set driver_id = coalesce(p_driver, driver_id),
        truck_id  = coalesce(p_truck, truck_id),
        driver_name = coalesce(v_dname, driver_name),
        updated_at = now()
  where id=p_trip and carrier_id=v_org;
  perform app_private.log_audit('carrier.trip.assign','trip',p_trip::text,v_org,
    format('driver=%s truck=%s', coalesce(p_driver::text,'-'), coalesce(p_truck::text,'-')), '{}'::jsonb);
end; $function$;

-- ---------------------------------------------------------------- 1b. dispatch: the driver on the trip must be valid
create or replace function app_private.trg_trip_requires_crew()
returns trigger
language plpgsql
set search_path to 'app_private', 'public', 'extensions', 'pg_temp'
as $function$
declare v_block text;
begin
  -- Gate: a trip cannot go DISPATCHED / IN_TRANSIT without a driver + truck on it.
  -- (Booking stays crew-free on purpose — the 15-min offer race. Crew is the dispatch gate.)
  if new.status in ('dispatched','in_transit')
     and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and (old.status is null or old.status in ('planned','booked')) then
    if coalesce(nullif(btrim(new.driver_name),''), null) is null and new.driver_id is null then
      raise exception 'Assign a DRIVER before dispatching this trip — the dispatch sheet, tracking and detention proof all run on the driver.' using errcode='23514';
    end if;
    if coalesce(nullif(btrim(new.truck_no),''), null) is null and new.truck_id is null then
      raise exception 'Assign a TRUCK before dispatching this trip.' using errcode='23514';
    end if;
    -- bl_fleet_0710: the driver named on the trip must hold a current license and medical card
    if new.driver_id is not null then
      v_block := app_private.fleet_driver_block_reason(new.driver_id);
      if v_block is not null and v_block <> 'driver not found for your account' then
        raise exception 'This trip cannot be dispatched: %', v_block using errcode='23514', hint='DRIVER_NOT_VALID';
      end if;
    end if;
  end if;
  return new;
end $function$;

-- ---------------------------------------------------------------- 3 + 4. driver: the form's checks on the server, no duplicate license
create or replace function public.cc_pocket_upsert_driver(p_id uuid, p_name text, p_phone text default null::text, p_email text default null::text, p_license_no text default null::text, p_license_state text default null::text, p_license_exp date default null::date, p_medical_exp date default null::date)
returns uuid
language plpgsql
security definer
set search_path to 'app_private, public'
as $function$
declare v_org uuid; v_id uuid; v_old app_private.fleet_drivers%rowtype; v_dup text;
  v_lic text := nullif(upper(btrim(coalesce(p_license_no,''))),'');
  v_st  text := nullif(upper(btrim(coalesce(p_license_state,''))),'');
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'not a carrier account' using errcode='42501'; end if;
  if p_name is null or btrim(p_name)='' then raise exception 'driver name required' using errcode='22023'; end if;
  if p_id is not null then
    select * into v_old from app_private.fleet_drivers where id=p_id and carrier_id=v_org;
    if v_old.id is null then raise exception 'driver not found for your account' using errcode='42501'; end if;
  end if;
  -- bl_fleet_0710: the same checks the Add driver form makes (app/carrier/app.js driverForm, mobile fleet-forms.tsx)
  -- format checks only when the license # or state is new or changed, so an older row can still be edited
  if (v_lic is distinct from nullif(upper(btrim(coalesce(v_old.license_no,''))),'') or v_st is distinct from nullif(upper(btrim(coalesce(v_old.license_state,''))),''))
     and v_lic is not null and v_lic !~ '^[A-Z0-9-]{4,20}$' then
    raise exception 'License # looks wrong — CDL numbers are 4–20 letters/digits. Copy it exactly from the card.' using errcode='22023', hint='BAD_LICENSE';
  end if;
  if (v_lic is distinct from nullif(upper(btrim(coalesce(v_old.license_no,''))),'') or v_st is distinct from nullif(upper(btrim(coalesce(v_old.license_state,''))),''))
     and v_lic is not null and (v_st is null or v_st !~ '^[A-Z]{2}$') then
    raise exception 'License STATE is required with the license # (2 letters, e.g. TX) — CDLs are state-issued and verified against the issuing state.' using errcode='22023', hint='BAD_STATE';
  end if;
  if p_license_exp is not null and p_license_exp is distinct from v_old.license_exp then
    if p_license_exp <= current_date then raise exception 'License expiry must be a FUTURE date — an expired or same-day document cannot be saved. Renew it first.' using errcode='22023', hint='BAD_DATE'; end if;
    if p_license_exp > current_date + interval '10 years' then raise exception 'License expiry more than 10 years out looks like a typo — check the card.' using errcode='22023', hint='BAD_DATE'; end if;
  end if;
  if p_medical_exp is not null and p_medical_exp is distinct from v_old.medical_exp then
    if p_medical_exp <= current_date then raise exception 'Medical expiry must be a FUTURE date — an expired or same-day document cannot be saved. Renew it first.' using errcode='22023', hint='BAD_DATE'; end if;
    if p_medical_exp > current_date + interval '24 months' then raise exception 'DOT medical certificates are valid for a MAXIMUM of 24 months (FMCSA rule) — an expiry more than 2 years out cannot be real. Check the med card date.' using errcode='22023', hint='BAD_DATE'; end if;
  end if;
  if v_lic is not null and (p_id is null or v_lic is distinct from nullif(upper(btrim(coalesce(v_old.license_no,''))),'') or v_st is distinct from nullif(upper(btrim(coalesce(v_old.license_state,''))),'')) then
    select d.name into v_dup from app_private.fleet_drivers d
     where d.carrier_id=v_org and d.archived_at is null and d.id is distinct from p_id
       and upper(btrim(d.license_no))=v_lic and upper(btrim(coalesce(d.license_state,'')))=coalesce(v_st,'')
     limit 1;
    if v_dup is not null then
      raise exception 'License % (%) is already on your driver %. Edit that driver instead of adding them twice.', v_lic, v_st, v_dup using errcode='23505', hint='DUP_LICENSE';
    end if;
  end if;
  if p_id is null then
    insert into app_private.fleet_drivers(carrier_id,name,phone,email,license_no,license_state,license_exp,medical_exp,created_by,status)
      values (v_org,btrim(p_name),p_phone,p_email,v_lic,v_st,p_license_exp,p_medical_exp,auth.uid(),'active') returning id into v_id;
  else
    update app_private.fleet_drivers set name=btrim(p_name),phone=p_phone,email=p_email,license_no=v_lic,license_state=v_st,license_exp=p_license_exp,medical_exp=p_medical_exp
      where id=p_id and carrier_id=v_org returning id into v_id;
    if v_id is null then raise exception 'driver not found for your account' using errcode='42501'; end if;
  end if;
  perform app_private.log_audit('carrier.driver.upsert','fleet_driver',v_id::text,null,format('driver %s',p_name),'{}'::jsonb);
  return v_id;
end; $function$;

-- ---------------------------------------------------------------- 2. truck: no second truck with the same unit number or VIN (anchor patch)
do $patch$
declare
  v_def text := pg_get_functiondef('public.cc_pocket_upsert_truck(jsonb)'::regprocedure);
  v_anchor text := 'perform app_private.assert_vin_registrable(v_org, v_vin);';
  v_add text := $add$
  -- bl_fleet_0710: one truck per unit number and per VIN in a carrier (a removed / 'retired' truck does not count)
  if exists (select 1 from app_private.fleet_trucks x where x.carrier_id = v_org and coalesce(x.status,'active') <> 'retired'
               and x.id is distinct from nullif(p->>'id','')::uuid and upper(btrim(x.unit_no)) = upper(v_unit)) then
    raise exception 'You already have a truck with unit number "%". Give this truck its own unit number, or edit the existing truck instead.', v_unit
      using errcode = '23505', hint = 'DUP_UNIT';
  end if;
  if v_vin is not null and exists (select 1 from app_private.fleet_trucks x where x.carrier_id = v_org and coalesce(x.status,'active') <> 'retired'
               and x.id is distinct from nullif(p->>'id','')::uuid and x.vin = app_private.vin_norm(v_vin)) then
    raise exception 'This VIN is already on your truck "%". Edit that truck instead of adding it twice.',
      (select x.unit_no from app_private.fleet_trucks x where x.carrier_id = v_org and coalesce(x.status,'active') <> 'retired'
         and x.id is distinct from nullif(p->>'id','')::uuid and x.vin = app_private.vin_norm(v_vin) limit 1)
      using errcode = '23505', hint = 'DUP_VIN';
  end if;$add$;
begin
  if position('bl_fleet_0710' in v_def) > 0 then return; end if;   -- already patched
  if (length(v_def) - length(replace(v_def, v_anchor, ''))) / length(v_anchor) <> 1 then
    raise exception 'bl_fleet_0710: anchor not found exactly once in cc_pocket_upsert_truck — patch by hand';
  end if;
  execute replace(v_def, v_anchor, v_anchor || v_add);
end $patch$;

-- ---------------------------------------------------------------- 5b. remove a truck
create or replace function public.cc_pocket_remove_truck(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $function$
declare v_org uuid; v_unit text; v_trip uuid;
begin
  v_org := app_private.require_carrier_owner();
  select unit_no into v_unit from app_private.fleet_trucks where id=p_id and carrier_id=v_org and coalesce(status,'active') <> 'retired';
  if v_unit is null then raise exception 'truck not found for your account' using errcode='42501'; end if;
  select t.id into v_trip from app_private.trips t where t.carrier_id=v_org and t.truck_id=p_id and t.status in ('planned','dispatched','in_transit') limit 1;
  if v_trip is not null then
    raise exception 'Unit % is on an open trip. Finish the trip or put another truck on it first, then remove this truck.', v_unit using errcode='23514', hint='TRUCK_ON_TRIP';
  end if;
  update app_private.fleet_trucks set status='retired', default_driver_id=null where id=p_id and carrier_id=v_org;
  update app_private.truck_postings set status='expired' where truck_id=p_id and status in ('active','paused');
  update app_private.truck_availability set status='off' where truck_id=p_id and status <> 'off';
  perform app_private.log_audit('carrier.truck.remove','fleet_truck',p_id::text,v_org,format('truck %s removed',v_unit),'{}'::jsonb);
  return jsonb_build_object('ok',true,'unit_no',v_unit);
end $function$;

-- ---------------------------------------------------------------- 5c. remove a driver
create or replace function public.cc_pocket_remove_driver(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $function$
declare v_org uuid; v_d app_private.fleet_drivers%rowtype; v_trip uuid;
begin
  v_org := app_private.require_carrier_owner();
  select * into v_d from app_private.fleet_drivers where id=p_id and carrier_id=v_org and archived_at is null;
  if v_d.id is null then raise exception 'driver not found for your account' using errcode='42501'; end if;
  select t.id into v_trip from app_private.trips t where t.carrier_id=v_org and t.driver_id=p_id and t.status in ('planned','dispatched','in_transit') limit 1;
  if v_trip is not null then
    raise exception '% is on an open trip. Finish the trip or put another driver on it first, then remove this driver.', v_d.name using errcode='23514', hint='DRIVER_ON_TRIP';
  end if;
  -- a driver with a login loses app access the same way "Remove from app" does
  if v_d.user_id is not null and v_d.user_id <> auth.uid() and exists (select 1 from public.organization_memberships m
       where m.org_id=v_org and m.user_id=v_d.user_id and m.member_role='driver') then
    perform public.cc_driver_set_status(v_d.user_id, 'removed');
  end if;
  update app_private.carrier_driver_invites set status='revoked', revoked_at=now(), revoked_by=auth.uid() where fleet_driver_id=p_id and status='pending';
  update app_private.fleet_trucks set default_driver_id=null where default_driver_id=p_id and carrier_id=v_org;
  update app_private.fleet_drivers set archived_at=now(), status='inactive' where id=p_id and carrier_id=v_org;
  perform app_private.log_audit('carrier.driver.remove','fleet_driver',p_id::text,v_org,format('driver %s removed',v_d.name),'{}'::jsonb);
  return jsonb_build_object('ok',true,'name',v_d.name);
end $function$;

revoke execute on function public.cc_pocket_remove_truck(uuid) from public, anon;
revoke execute on function public.cc_pocket_remove_driver(uuid) from public, anon;
grant execute on function public.cc_pocket_remove_truck(uuid) to authenticated;
grant execute on function public.cc_pocket_remove_driver(uuid) to authenticated;
