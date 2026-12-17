-- bl_disp_0725 — Truck + trailer pairing (handoff 17 Dec 2026, B3). Needs bl_comp_0722 (coi_vehicles.unit_kind).
--
-- Equipment that pulls a trailer: Dry Van, Reefer, Flatbed, Step Deck, Conestoga, Tanker, Car Hauler, Hotshot.
-- No trailer ever: Box Truck, Cargo Van, Sprinter Van, Power Only (Power Only hauls the customer's trailer).
--
--   1. app_private.trailer_equipment(eq) — that list, one place.
--   2. app_private.assert_trailer_dispatchable(org, eq, trailer_vin) — called by every posting path next to
--      assert_vin_dispatchable. A trailer VIN that is filled in must be a real VIN and on the insurance (scheduled COI),
--      same rule and same error codes as the truck. A MISSING trailer VIN does not block (owner question pending —
--      9 live prod trucks with trailer equipment have none on 17 Dec 2026); the truck form warns instead.
--      Prod impact on 17 Dec 2026: 0 trucks have a trailer VIN that is not covered.
--   3. public.carrier_coi_trailers() — the truck form's trailer picker: VINs on the certificate that are not a truck
--      (kind trailer, or not decided yet) and not a truck in Fleet, with the NHTSA label and the unit already using it.
--      New public function: authenticated + service_role only, revoke from public, anon (anon surface unchanged).

create or replace function app_private.trailer_equipment(p_eq text)
returns boolean language sql immutable set search_path to 'pg_temp' as $$
  select coalesce(p_eq, '') in ('Dry Van', 'Reefer', 'Flatbed', 'Step Deck', 'Conestoga', 'Tanker', 'Car Hauler', 'Hotshot')
$$;
revoke execute on function app_private.trailer_equipment(text) from public, anon, authenticated;

create or replace function app_private.assert_trailer_dispatchable(p_org uuid, p_eq text, p_trailer_vin text)
returns void
language plpgsql stable
set search_path to 'app_private', 'public', 'extensions', 'pg_temp'
as $$
declare v_vin text := nullif(btrim(coalesce(p_trailer_vin, '')), '');
begin
  if not app_private.trailer_equipment(p_eq) or v_vin is null then return; end if;
  if not app_private.vin_looks_valid(v_vin) then
    raise exception 'The trailer VIN on this truck (%) is not a valid 17-character VIN. Fix it in Fleet → Edit truck, or leave it empty.', v_vin
      using errcode = 'LB002';
  end if;
  if app_private.vin_coverage_state(p_org, v_vin) = 'not_covered' then
    raise exception 'The trailer VIN % is not listed on the certificate of insurance we have on file, so this truck cannot be dispatched with it. Pick a trailer from your insurance in Fleet → Edit truck, or ask your agent to add this trailer and re-upload the certificate.', v_vin
      using errcode = 'LB001';
  end if;
end $$;
revoke execute on function app_private.assert_trailer_dispatchable(uuid, text, text) from public, anon, authenticated;

create or replace function pg_temp.lb_patch_all(p_fn regprocedure, p_anchor text, p_new text)
returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn); v_n int;
begin
  v_n := (length(v_def) - length(replace(v_def, p_anchor, ''))) / greatest(length(p_anchor), 1);
  if v_n <> 1 then raise exception 'bl_disp_0725: anchor found % time(s) in % — patch by hand', v_n, p_fn; end if;
  execute replace(v_def, p_anchor, p_new);
end $$;

select pg_temp.lb_patch_all('public.cc_post_truck(jsonb)'::regprocedure,
  'perform app_private.assert_vin_dispatchable(v_org, v_truck.vin);',
  'perform app_private.assert_vin_dispatchable(v_org, v_truck.vin);
  perform app_private.assert_trailer_dispatchable(v_org, v_truck.equipment, v_truck.trailer_vin);   -- bl_disp_0725');
select pg_temp.lb_patch_all('public.cc_update_truck_posting(uuid,text,jsonb)'::regprocedure,
  'perform app_private.assert_vin_dispatchable(v_org, v_truck.vin);',
  'perform app_private.assert_vin_dispatchable(v_org, v_truck.vin);
        perform app_private.assert_trailer_dispatchable(v_org, v_truck.equipment, v_truck.trailer_vin);   -- bl_disp_0725');
select pg_temp.lb_patch_all('public.cc_update_truck_posting_place(uuid,jsonb)'::regprocedure,
  'perform app_private.assert_vin_dispatchable(v_org, v_truck.vin);',
  'perform app_private.assert_vin_dispatchable(v_org, v_truck.vin);
    perform app_private.assert_trailer_dispatchable(v_org, v_truck.equipment, v_truck.trailer_vin);   -- bl_disp_0725');

create or replace function public.carrier_coi_trailers()
returns jsonb
language plpgsql stable
security definer
set search_path to 'app_private', 'public', 'pg_temp'
as $$
declare v_org uuid := app_private.my_carrier_org();
begin
  if v_org is null then raise exception 'not a carrier account' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'vin', v.vin,
             'kind', v.unit_kind,
             'label', nullif(concat_ws(' ', v.decoded->>'year', initcap(v.decoded->>'make'), v.decoded->>'model'), ''),
             'used_by', (select string_agg(coalesce(t.unit_no, 'a truck'), ', ') from app_private.fleet_trucks t
                          where t.carrier_id = v_org and coalesce(t.status, 'active') <> 'retired'
                            and upper(t.trailer_vin) = v.vin))
           order by (v.unit_kind = 'trailer') desc nulls last, v.vin)
      from app_private.coi_vehicles v
     where v.org_id = v_org
       and v.unit_kind is distinct from 'truck'
       and not exists (select 1 from app_private.fleet_trucks t
                        where t.carrier_id = v_org and coalesce(t.status, 'active') <> 'retired' and upper(t.vin) = v.vin)
  ), '[]'::jsonb);
end $$;
revoke execute on function public.carrier_coi_trailers() from public, anon;
grant execute on function public.carrier_coi_trailers() to authenticated, service_role;

-- 4. A trailer VIN could never be removed: the update kept the old one when the form sent none (coalesce). The form
--    now sends trailer_clear = true when the trailer VIN is emptied or the equipment pulls no trailer. Old app
--    versions do not send it, so nothing changes for them.
select pg_temp.lb_patch_all('public.cc_pocket_upsert_truck(jsonb)'::regprocedure,
  '      trailer_vin = coalesce(excluded.trailer_vin, ft.trailer_vin),',
  '      trailer_vin = case when coalesce((p->>''trailer_clear'')::boolean, false) then null else coalesce(excluded.trailer_vin, ft.trailer_vin) end,   -- bl_disp_0725');
