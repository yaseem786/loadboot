-- bl_health_0701 · Carrier Account Health engine, Phase 0 (server half of the quick fixes).
-- Plan: reports/Carrier account health engine.md (Phase 0). Staging first, prod only after the owner says yes.
--
-- Patched IN PLACE from the live bodies (anchor replace, aborts if an anchor is not found exactly once).
-- Staging and prod bodies of both functions were identical on 15 Dec 2026 (md5 0e8a910a… / f4985fd9…).
--
-- 1. public.cc_account_health(uuid)
--    a) A trip cancelled with cancelled_by NULL no longer counts as a CARRIER cancellation. Only
--       cancelled_by = 'carrier' counts, and a no-penalty cancel (cancel_no_penalty) never counts -
--       the same rule cc_my_cancellation_rate and the broker/agent carrier directories already use.
--    b) Each item in 'deductions' now carries its 'key' (ontime, pickup, cancels, tracking, exceptions,
--       mandatory, expiry, violations, fees) so the carrier app sends the "fix" button to the right
--       screen instead of guessing from the label (dues were going to Trips, violations to Documents).
-- 2. public.cc_my_rating()
--    a) The 3-rating rule everywhere: 'avg' is NULL until 3 ratings exist (cc_trust_profile already keeps
--       the account "New" until then). Adds 'rating_state' ('new' | 'rated') and 'ratings_needed'.
--       Individual reviews and the histogram are unchanged - a carrier may still read each review.
--    b) 'to_rate' (carrier) counts only trips that CAN be rated - the load has a broker_org, the same
--       filter cc_carrier_rateable_trips uses. LoadBoot-direct trips were counted but never listed.
--
-- No new function, no ACL change (CREATE OR REPLACE keeps grants): anon SECURITY DEFINER list unchanged.

do $mig$
declare d text; n text;
begin
  -- 1 · cc_account_health
  d := pg_get_functiondef('public.cc_account_health(uuid)'::regprocedure);
  n := d;
  if (length(n) - length(replace(n, $a$coalesce(cancelled_by, 'carrier') = 'carrier'$a$, ''))) / length($a$coalesce(cancelled_by, 'carrier') = 'carrier'$a$) <> 1 then
    raise exception 'bl_health_0701: cancel anchor not found exactly once in cc_account_health';
  end if;
  n := replace(n, $a$coalesce(cancelled_by, 'carrier') = 'carrier'$a$,
                  $a$cancelled_by = 'carrier' and coalesce(cancel_no_penalty, false) = false$a$);
  if (length(n) - length(replace(n, $a$jsonb_build_object('label', i->>'label', 'deducted', (i->>'deducted')::int$a$, ''))) / length($a$jsonb_build_object('label', i->>'label', 'deducted', (i->>'deducted')::int$a$) <> 1 then
    raise exception 'bl_health_0701: deductions anchor not found exactly once in cc_account_health';
  end if;
  n := replace(n, $a$jsonb_build_object('label', i->>'label', 'deducted', (i->>'deducted')::int$a$,
                  $a$jsonb_build_object('key', i->>'key', 'label', i->>'label', 'deducted', (i->>'deducted')::int$a$);
  execute n;

  -- 2 · cc_my_rating
  d := pg_get_functiondef('public.cc_my_rating()'::regprocedure);
  n := d;
  if (length(n) - length(replace(n, $a$'avg', v_avg, 'count', coalesce(v_cnt,0),$a$, ''))) / length($a$'avg', v_avg, 'count', coalesce(v_cnt,0),$a$) <> 1 then
    raise exception 'bl_health_0701: avg anchor not found exactly once in cc_my_rating';
  end if;
  n := replace(n, $a$'avg', v_avg, 'count', coalesce(v_cnt,0),$a$,
                  $a$'avg', case when coalesce(v_cnt,0) >= 3 then v_avg end, 'count', coalesce(v_cnt,0),
    'rating_state', case when coalesce(v_cnt,0) >= 3 then 'rated' else 'new' end,
    'ratings_needed', greatest(0, 3 - coalesce(v_cnt,0)),$a$);
  if (length(n) - length(replace(n, E'select count(*) into v_pending from app_private.trips t\n      where t.carrier_id = v_org and', ''))) / length(E'select count(*) into v_pending from app_private.trips t\n      where t.carrier_id = v_org and') <> 1 then
    raise exception 'bl_health_0701: to_rate anchor not found exactly once in cc_my_rating';
  end if;
  n := replace(n, E'select count(*) into v_pending from app_private.trips t\n      where t.carrier_id = v_org and',
                  E'select count(*) into v_pending from app_private.trips t\n      join public.loads l on l.id = t.load_id\n      where t.carrier_id = v_org and l.broker_org is not null and');
  execute n;
end
$mig$;
