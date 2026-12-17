-- bl_disp_0720 — one read for the carrier's Availability card and the Insurance card's "more vehicles" line.
--
-- Owner plan 17 Dec 2026 (preview approved: "Plan bana do"). The Availability card on the Dashboard / Load Board
-- now picks one of these states per carrier, and some carry a close (✕):
--   H1 setup needed · H2 all trucks posted (✕) · H3 some trucks not posted (✕ for today, per-truck Post / Not today)
--   H4 post 20h+ old → confirm · H5 nothing posted ("Not working today") · H6 switched off (✕) · H7 on a load, no backhaul (✕)
--   HA insurance lists VINs that are not in Fleet (✕ per VIN)
-- and is not shown at all to a driver login or to an account whose bookings are on hold (health_gate block).
--
-- cc_my_availability_status() only counts posts, so it cannot say WHICH truck is unposted, which one is on a load, or
-- which insured VINs were never added. This read says it per truck; web (app/carrier/availability.js) and native
-- (mobile/src/screens/dash/availability.tsx) decide the state from it with the same rules.
--
-- Read-only. Nothing here writes, sends or changes a gate. Not anon-executable (revoked below).

create or replace function public.cc_my_availability_trucks()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'app_private', 'public', 'pg_temp'
as $function$
declare
  v_org   uuid := app_private.my_carrier_org();
  v_role  text;
  v_trucks jsonb;
  v_extra  jsonb := '[]'::jsonb;
  v_hold   jsonb := null;
  v_unlinked int;
  g jsonb;
begin
  if v_org is null then raise exception 'not a carrier account' using errcode = '42501'; end if;

  select m.member_role into v_role
    from public.organization_memberships m
   where m.org_id = v_org and m.user_id = auth.uid()
   limit 1;
  -- a driver never sees the card: tell the client so and give nothing else away
  if v_role = 'driver' then return jsonb_build_object('role', 'driver'); end if;

  select coalesce(jsonb_agg(x order by x->>'unit_no'), '[]'::jsonb) into v_trucks
  from (
    select jsonb_build_object(
      'id', t.id, 'unit_no', t.unit_no, 'equipment', t.equipment, 'vin', t.vin,
      'posted', exists (select 1 from app_private.truck_postings p
                         where p.truck_id = t.id and p.status = 'active' and p.available_to >= current_date
                           and p.last_confirmed_at >= now() - interval '24 hours'),
      'live', exists (select 1 from app_private.truck_postings p
                       where p.truck_id = t.id and p.status = 'active' and p.available_to >= current_date),
      'paused', exists (select 1 from app_private.truck_postings p where p.truck_id = t.id and p.status = 'paused')
                and not exists (select 1 from app_private.truck_postings p
                                 where p.truck_id = t.id and p.status = 'active' and p.available_to >= current_date),
      'confirmed_h', (select floor(extract(epoch from (now() - max(p.last_confirmed_at))) / 3600)::int
                        from app_private.truck_postings p
                       where p.truck_id = t.id and p.status = 'active' and p.available_to >= current_date),
      'backhaul_posted', exists (select 1 from app_private.truck_postings p
                                  where p.truck_id = t.id and p.status = 'active' and p.available_to >= current_date
                                    and p.post_kind = 'backhaul'),
      'trip', (select jsonb_build_object('id', tr.id, 'status', tr.status, 'destination', l.destination,
                                         'delivery_date', coalesce(tr.scheduled_delivery::date, l.delivery_date))
                 from app_private.trips tr join public.loads l on l.id = tr.load_id
                where tr.carrier_id = v_org and tr.status in ('planned', 'dispatched', 'in_transit')
                  and (tr.truck_id = t.id
                       or (tr.truck_id is null and t.unit_no is not null
                           and upper(btrim(tr.truck_no)) = upper(btrim(t.unit_no))))
                order by coalesce(tr.scheduled_delivery, now() + interval '100 years'), tr.created_at
                limit 1)
    ) x
    from app_private.fleet_trucks t
    where t.carrier_id = v_org and coalesce(t.status, 'active') not in ('inactive', 'retired')
  ) s;

  -- posts made before trucks were linked to posts (truck_id null) still count as "a truck is posted"
  select count(*) into v_unlinked from app_private.truck_postings p
   where p.carrier_id = v_org and p.truck_id is null and p.status = 'active' and p.available_to >= current_date
     and p.last_confirmed_at >= now() - interval '24 hours';

  -- HA: VINs on a scheduled certificate that are neither a truck nor a trailer in Fleet
  if (select c.mode from app_private.coi_coverage c where c.org_id = v_org) = 'scheduled' then
    select coalesce(jsonb_agg(jsonb_build_object('vin', v.vin, 'descr', v.descr) order by v.created_at), '[]'::jsonb)
      into v_extra
      from app_private.coi_vehicles v
     where v.org_id = v_org
       and not exists (select 1 from app_private.fleet_trucks t
                        where t.carrier_id = v_org and coalesce(t.status, 'active') <> 'retired'
                          and (app_private.vin_norm(t.vin) = v.vin or app_private.vin_norm(t.trailer_vin) = v.vin));
  end if;

  -- bookings on hold (paused account, compliance, verification / critical hold, suspended, deactivated): the card is
  -- replaced by the hold. Booking LIMITS (restricted) still allow posting, so they do not count here.
  begin
    g := app_private.health_gate(v_org);
    select b into v_hold from jsonb_array_elements(coalesce(g->'blocks', '[]'::jsonb)) b
     where coalesce(b->>'code', '') not like 'limit\_%' limit 1;
  exception when others then v_hold := null;   -- the card must never fail because the gate could not be read
  end;

  return jsonb_build_object('role', coalesce(v_role, 'owner'), 'trucks', v_trucks, 'unlinked_fresh', v_unlinked,
                            'coi_extra', v_extra,
                            'hold', case when v_hold is null then null
                                         else jsonb_build_object('code', v_hold->>'code', 'title', v_hold->>'title') end);
end
$function$;

revoke all on function public.cc_my_availability_trucks() from public, anon;
grant execute on function public.cc_my_availability_trucks() to authenticated;
