-- bl_drv_0634 — the trip map's stop progress works for a driver again (7 Dec 2026)
--
-- Found while checking emergency contacts for the owner: app_private.caller_rpc_name() reads the RPC's name from
-- pg_context with the pattern  (PL/pgSQL function|SQL function) "?name"?(  — but Postgres writes a SQL-language frame
-- as  SQL function "name" statement 1  (no bracket). So for every LANGUAGE sql driver RPC the gate finds no name and
-- refuses the driver with "This part of LoadBoot is for the account owner", whatever driver_rpc_policy says.
-- Three such RPCs have an allow row: cc_trip_stops_progress (trips.checkin), cc_emergency_contacts (trips.emergency),
-- cc_emergency_contact_delete (profile.edit_own). The web trip map (app/carrier/trip-map.js :269) asks for stop
-- progress, so a driver's multi-stop progress never loaded.
--
-- Why not fix the pattern instead: SQL helpers such as app_private.my_any_org run INSIDE allowed plpgsql RPCs on the
-- way to driver_gate; a pattern that saw SQL frames would name the helper (no policy row -> deny) and break RPCs that
-- work today. Rewriting the one function as plpgsql (same body) changes nothing else.
-- The two emergency-contact RPCs are left for the owner's decision on who sees whose contacts.

create or replace function public.cc_trip_stops_progress(p_trip uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'app_private, public'
as $function$
begin
  return (select case when not app_private.can_touch_trip(p_trip) then jsonb_build_object('error','not authorized')
  else coalesce((select jsonb_agg(jsonb_build_object('stop', d.stop_type, 'arrived_at', d.arrived_at, 'departed_at', d.departed_at) order by d.arrived_at)
     from app_private.trip_dwell_events d
    where d.trip_id = p_trip and d.stop_type ~ '^stop_[1-9]$'), '[]'::jsonb) end);
end $function$;

revoke execute on function public.cc_trip_stops_progress(uuid) from public, anon;
grant execute on function public.cc_trip_stops_progress(uuid) to authenticated;
