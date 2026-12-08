-- bl_trip_0633 (8 Dec 2026) — extra stops could never be checked in or left.
-- cc_trip_arrive_gps / cc_trip_depart accept 'stop_1'..'stop_9' and trg_auto_detention files a 'stop_off'
-- accessorial when an extra stop is left, but the two table rules were never widened with them:
--   trip_dwell_events.stop_type  allowed only pickup / delivery  -> every stop check-in failed
--   trip_accessorials.kind       had no 'stop_off'               -> every stop departure failed
-- Found by running the calls on staging (rolled back). No function changes; no anon surface change.
alter table app_private.trip_dwell_events drop constraint trip_dwell_events_stop_type_check;
alter table app_private.trip_dwell_events add constraint trip_dwell_events_stop_type_check
  check (stop_type in ('pickup','delivery') or stop_type ~ '^stop_[1-9]$');
alter table app_private.trip_accessorials drop constraint trip_accessorials_kind_check;
alter table app_private.trip_accessorials add constraint trip_accessorials_kind_check
  check (kind in ('detention','lumper','layover','tonu','reconsignment','stop_off','other'));
