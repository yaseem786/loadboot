-- bl_drv_0623 — server geofence, safe version (owner decision, 2 Dec 2026).
--
-- cc_pocket_post_location calls app_private.trip_geofence_tick on every posted position.
-- Staging had a version of it; prod never did (the call is exception-wrapped, so on prod
-- it silently did nothing — see docs/NEXT-SESSION-HANDOFF.md, "port it or drop it").
--
-- The staging version is NOT ported as it was. It:
--   * marked the trip DELIVERED by itself 800 m out of the delivery (no driver press);
--   * flipped the trip to in_transit without the rate-confirmation HOLD that
--     cc_pocket_advance_trip enforces;
--   * recorded a departure at 800 m, where GPS wobble at the edge of the circle can end
--     a detention clock early (the web and the phone app wait for 950 m);
--   * flipped planned -> dispatched as soon as the truck moved 800 m from wherever it was.
--
-- This version is a safety net behind the web/phone check-in, with the same rules:
--   B  inside 800 m of pickup, no pickup arrival yet   -> arrival recorded, planned -> dispatched
--   C  pickup arrival open, more than 950 m out        -> departure recorded; in_transit ONLY if
--                                                         the broker's rate con is not outstanding
--   D  inside 800 m of delivery, pickup departed,
--      trip in_transit, load has no extra stops        -> arrival recorded
--   E  delivery arrival open, more than 950 m out      -> departure recorded (dock time). Status untouched.
-- "Delivered" is never set here: the driver marks it, after the receiver has released the truck.
-- Extra stops (stop_1..9) are left to the client, which knows their order.

create or replace function app_private.trip_geofence_tick(p_trip uuid, p_lat double precision, p_lng double precision)
 returns void
 language plpgsql
 security definer
 set search_path to 'app_private', 'public'
as $function$
declare
  t record; v_free int; d_pu int; d_del int; v_open record; v_dwell int; v_det int;
  v_in constant int := 800; v_out constant int := 950;
begin
  if p_lat is null or p_lng is null then return; end if;
  select * into t from app_private.trips where id = p_trip;
  if t.id is null or t.status not in ('planned','dispatched','in_transit','delivered') then return; end if;

  begin v_free := (coalesce((select nullif(l.accessorials->>'detention_free_hours','') from public.loads l where l.id = t.load_id),'2')::numeric * 60)::int;
  exception when others then v_free := 120; end;
  v_free := least(greatest(coalesce(v_free,120),0),1440);

  d_pu  := case when t.pickup_lat   is not null and t.pickup_lng   is not null then app_private.haversine_m(p_lat,p_lng,t.pickup_lat,t.pickup_lng)     end;
  d_del := case when t.delivery_lat is not null and t.delivery_lng is not null then app_private.haversine_m(p_lat,p_lng,t.delivery_lat,t.delivery_lng) end;

  -- B) arrive at pickup
  if t.status in ('planned','dispatched') and d_pu is not null and d_pu <= v_in
     and not exists (select 1 from app_private.trip_dwell_events e where e.trip_id = p_trip and e.stop_type = 'pickup') then
    insert into app_private.trip_dwell_events(trip_id, stop_type, free_minutes, created_by, lat, lng, distance_m)
      values (p_trip, 'pickup', v_free, auth.uid(), p_lat, p_lng, d_pu);
    update app_private.trips
       set started_at = coalesce(started_at, now()), dispatched_at = coalesce(dispatched_at, now()),
           status = case when status = 'planned' then 'dispatched' else status end
     where id = p_trip;
    if t.status = 'planned' then t.status := 'dispatched'; end if;
    perform app_private.log_audit('dispatch.dwell.arrive','trip',p_trip::text,null,'arrived at pickup (server geofence, '||d_pu||' m)', jsonb_build_object('stop','pickup','distance_m',d_pu,'source','geofence'));
    perform app_private.emit_event('trip.arrived','trip',p_trip::text, jsonb_build_object('stop','pickup','gps',true,'distance_m',d_pu,'source','geofence'));
  end if;

  -- C) leave pickup
  if t.status in ('planned','dispatched') and d_pu is not null and d_pu > v_out then
    update app_private.trip_dwell_events set departed_at = now()
     where trip_id = p_trip and stop_type = 'pickup' and departed_at is null
     returning * into v_open;
    if v_open.id is not null then
      v_dwell := floor(extract(epoch from (v_open.departed_at - v_open.arrived_at))/60)::int;
      v_det := greatest(v_dwell - v_open.free_minutes, 0);
      perform app_private.log_audit('dispatch.dwell.depart','trip',p_trip::text,null,
        format('departed pickup after %s min (detention %s min, server geofence)', v_dwell, v_det),
        jsonb_build_object('stop','pickup','dwell_minutes',v_dwell,'detention_minutes',v_det,'source','geofence'));
      perform app_private.emit_event('trip.departed','trip',p_trip::text,
        jsonb_build_object('stop','pickup','dwell_minutes',v_dwell,'detention_minutes',v_det,'source','geofence'));
    end if;
    -- Rolling: only when a pickup departure is on record and the broker's rate con is not outstanding
    -- (the same HOLD as cc_pocket_advance_trip; the alert to the broker is sent by that function, not here).
    if exists (select 1 from app_private.trip_dwell_events e where e.trip_id = p_trip and e.stop_type = 'pickup' and e.departed_at is not null)
       and not exists (
         select 1 from app_private.partner_loads pl
           join app_private.load_document_checklist c on c.subject_type = 'partner_load' and c.subject_id = pl.id and c.doc_key = 'rate_confirmation'
          where pl.posted_load_id = t.load_id and c.status in ('required','rejected')) then
      update app_private.trips
         set status = 'in_transit', dispatched_at = coalesce(dispatched_at, now()), updated_at = now()
       where id = p_trip and status in ('planned','dispatched');
      if found then
        t.status := 'in_transit';
        insert into app_private.trip_events(trip_id, kind, note, created_by)
          values (p_trip, 'note', 'Trip started — truck left the pickup zone (GPS)', auth.uid());
        perform app_private.emit_event('trip.status','trip',p_trip::text, jsonb_build_object('status','in_transit','source','geofence'));
        perform app_private.log_audit('pocket.trip.advance','trip',p_trip::text,t.carrier_id,'in_transit','{"source":"geofence"}'::jsonb);
      end if;
    end if;
  end if;

  -- D) arrive at delivery
  if t.status = 'in_transit' and d_del is not null and d_del <= v_in
     and not exists (select 1 from app_private.trip_dwell_events e where e.trip_id = p_trip and e.stop_type = 'delivery')
     and exists (select 1 from app_private.trip_dwell_events e where e.trip_id = p_trip and e.stop_type = 'pickup' and e.departed_at is not null)
     and coalesce((select case when jsonb_typeof(l.details->'stops') = 'array' then jsonb_array_length(l.details->'stops') end from public.loads l where l.id = t.load_id), 0) = 0 then
    insert into app_private.trip_dwell_events(trip_id, stop_type, free_minutes, created_by, lat, lng, distance_m)
      values (p_trip, 'delivery', v_free, auth.uid(), p_lat, p_lng, d_del);
    perform app_private.log_audit('dispatch.dwell.arrive','trip',p_trip::text,null,'arrived at delivery (server geofence, '||d_del||' m)', jsonb_build_object('stop','delivery','distance_m',d_del,'source','geofence'));
    perform app_private.emit_event('trip.arrived','trip',p_trip::text, jsonb_build_object('stop','delivery','gps',true,'distance_m',d_del,'source','geofence'));
  end if;

  -- E) leave delivery: dock time only. The trip's status is the driver's to set.
  if t.status in ('in_transit','delivered') and d_del is not null and d_del > v_out then
    v_open := null;
    update app_private.trip_dwell_events set departed_at = now()
     where trip_id = p_trip and stop_type = 'delivery' and departed_at is null
     returning * into v_open;
    if v_open.id is not null then
      v_dwell := floor(extract(epoch from (v_open.departed_at - v_open.arrived_at))/60)::int;
      v_det := greatest(v_dwell - v_open.free_minutes, 0);
      perform app_private.log_audit('dispatch.dwell.depart','trip',p_trip::text,null,
        format('departed delivery after %s min (detention %s min, server geofence)', v_dwell, v_det),
        jsonb_build_object('stop','delivery','dwell_minutes',v_dwell,'detention_minutes',v_det,'source','geofence'));
      perform app_private.emit_event('trip.departed','trip',p_trip::text,
        jsonb_build_object('stop','delivery','dwell_minutes',v_dwell,'detention_minutes',v_det,'source','geofence'));
    end if;
  end if;
end; $function$;

-- Only cc_pocket_post_location (SECURITY DEFINER) calls this. app_private is closed to anon
-- and authenticated at the schema level; this keeps the function closed too.
revoke execute on function app_private.trip_geofence_tick(uuid, double precision, double precision) from public, anon, authenticated;
