-- bl_trip_0639 (8 Dec 2026) — the tracking-blackout alert never stopped.
-- cron_tracking_blackout re-alerts a dark dispatched/in_transit trip every 3 hours with no upper limit, so a trip left
-- stuck in transit pushed "Tracking dark for 73 d 17 h" to the carrier (and alerted the broker and staff) 8 times a day
-- for ever (seen on a staging test trip). A trip dark for more than 48 h is stuck or abandoned, not a blackout.
-- Patched by anchor so the rest of the function stays exactly as deployed. No ACL change (app_private, cron only).
do $$
declare d text; a text := $a$coalesce(tr.last_loc_at, tr.dispatched_at, tr.created_at) < now() - interval '45 minutes'$a$;
begin
  d := pg_get_functiondef('app_private.cron_tracking_blackout'::regproc);
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'anchor not found exactly once'; end if;
  execute replace(d, a, a || E'\n       -- bl_trip_0639: a trip dark for more than 48 h is stuck or abandoned, not a blackout: stop repeating the alert every 3 h for ever\n       and coalesce(tr.last_loc_at, tr.dispatched_at, tr.created_at) > now() - interval ''48 hours''');
end $$;
