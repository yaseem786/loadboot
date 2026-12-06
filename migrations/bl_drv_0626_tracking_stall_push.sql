-- bl_drv_0626 — "Tracking stopped" push (owner yes, 6 Dec 2026; native plan Step 2.4).
--
-- A running trip that is tracked by a phone (tracking_method driver_app / owner_app, consent on,
-- status planned / dispatched / in_transit) and has sent no location for 10 minutes:
--   * the phone's user (whoever posted the last location: the driver, or the owner driving it)
--     gets a push "Trip tracking stopped - open LoadBoot";
--   * 'planned' counts too once the phone has posted: "I am on my way" starts GPS but leaves the trip
--     planned until the pickup geofence dispatches it (mobile/src/lib/trip-task.ts beginTrip), so a
--     phone that goes quiet on the way to pickup must be caught as well (found in the owner's itel test).
--   * the carrier's other active members (owner / staff = whoever dispatches) get a push and an
--     in-app notice "Last location N min ago".
-- Once per gap: trips.tracking_stall_at remembers when we told them; a new location
-- (last_loc_at > tracking_stall_at) opens a new gap. The 45-minute blackout
-- (cron_tracking_blackout: broker + staff + audit) is unchanged and still runs on top.
--
-- Not flagged: ELD-tracked or manual trips, trips whose phone already left the receiver
-- (trip_dwell_events delivery departed_at - the app stops GPS there on purpose), and gaps older
-- than 3 hours (so a deploy does not wake every long-dead trip at once).
-- Phone posts every 25 s with distanceInterval 0 (mobile/src/lib/trip-task.ts), so a parked
-- truck with the app running does not trip this.
-- Pushes go through app_private.push_enqueue (push_outbox -> push-worker), which skips users with
-- no device and inherits the training / comm-hold guards on push_outbox.
-- Not a public function: the anon SECURITY DEFINER surface is unchanged.

alter table app_private.trips add column if not exists tracking_stall_at timestamptz;

create or replace function app_private.cron_tracking_stall()
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public', 'pg_temp'
as $function$
declare
  t record; m record;
  v_phone uuid; v_has_push boolean; v_min int; v_lane text; v_who text; v_title text; v_body text;
  v_trips int := 0; v_driver int := 0; v_disp int := 0;
begin
  for t in
    select tr.id, tr.carrier_id, tr.last_loc_at, tr.driver_id, tr.driven_by_owner,
           l.origin, l.destination
      from app_private.trips tr join public.loads l on l.id = tr.load_id
     where tr.status in ('planned','dispatched','in_transit')
       and coalesce(tr.location_consent, false)
       and tr.tracking_method in ('driver_app','owner_app')
       and tr.last_loc_at <  now() - interval '10 minutes'
       and tr.last_loc_at >  now() - interval '3 hours'
       and (tr.tracking_stall_at is null or tr.tracking_stall_at < tr.last_loc_at)
       and not exists (select 1 from app_private.trip_dwell_events d
                        where d.trip_id = tr.id and d.stop_type = 'delivery' and d.departed_at is not null)
     for update of tr skip locked
  loop
    v_trips := v_trips + 1;
    v_min  := floor(extract(epoch from (now() - t.last_loc_at)) / 60)::int;
    v_lane := coalesce(t.origin, '?') || ' → ' || coalesce(t.destination, '?');

    -- the phone that went quiet = whoever posted the last phone location (that row and
    -- last_loc_at are written together by cc_pocket_post_location; an older row is not trusted)
    select tl.created_by into v_phone
      from app_private.trip_locations tl
     where tl.trip_id = t.id and tl.source in ('driver_app','owner_app') and tl.created_by is not null
       and tl.created_at >= t.last_loc_at - interval '5 minutes'
     order by tl.created_at desc limit 1;
    if v_phone is null and not coalesce(t.driven_by_owner, false) then
      select d.user_id into v_phone from app_private.fleet_drivers d where d.id = t.driver_id;
    end if;

    v_has_push := v_phone is not null
                  and exists (select 1 from app_private.push_subscriptions s where s.user_id = v_phone);
    if v_has_push then
      begin
        perform app_private.push_enqueue(v_phone,
          'LoadBoot: trip tracking stopped',
          'No location from your phone for ' || v_min || ' min on ' || v_lane || '. Open LoadBoot to restart tracking.',
          '/app/carrier/#trips', 'trip-stall-' || t.id::text);
        v_driver := v_driver + 1;
      exception when others then null; end;
    end if;

    select coalesce(nullif(trim(d.name), ''), 'Your driver') into v_who
      from app_private.fleet_drivers d where d.id = t.driver_id;
    if coalesce(t.driven_by_owner, false) or v_who is null then v_who := 'Driver'; end if;
    v_title := 'Tracking stopped: ' || v_who;
    v_body  := 'Last location ' || v_min || ' min ago · ' || v_lane || '. '
               || case when v_has_push then 'The driver got a reminder to open LoadBoot.'
                       else 'The driver''s phone has no LoadBoot notifications — give them a call.' end;

    for m in
      select om.user_id as uid
        from public.organization_memberships om
       where om.org_id = t.carrier_id and om.status = 'active' and om.member_role <> 'driver'
         and om.user_id is distinct from v_phone
       limit 3
    loop
      begin
        insert into app_private.notifications(recipient_user, channel, template_key, payload, status, sent_at)
        values (m.uid, 'in_app', 'tracking.stalled',
          jsonb_build_object('title', v_title, 'body', v_body, 'tone', 'warning', 'url', '/app/carrier/#trips'),
          'sent', now());
      exception when others then null; end;
      begin
        perform app_private.push_enqueue(m.uid, v_title, v_body, '/app/carrier/#trips', 'trip-stall-' || t.id::text);
        v_disp := v_disp + 1;
      exception when others then null; end;
    end loop;

    update app_private.trips set tracking_stall_at = now() where id = t.id;
  end loop;
  return jsonb_build_object('trips', v_trips, 'driver_pushes', v_driver, 'dispatcher_notices', v_disp);
end $function$;

revoke execute on function app_private.cron_tracking_stall() from public, anon, authenticated;

select cron.unschedule('lb-tracking-stall') where exists (select 1 from cron.job where jobname = 'lb-tracking-stall');
select cron.schedule('lb-tracking-stall', '*/2 * * * *', 'select app_private.cron_tracking_stall()');
