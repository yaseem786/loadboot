-- bl_drv_0625 (3 Dec 2026) — "Report a problem on this trip" (Safety tab / cc_report_trip_incident) could never send.
-- bl_drv_0344a (14 Sep 2026) put `perform app_private.assert_trip_mine(p_trip, <org variable>)` at the top of every
-- trip RPC, taking the variable's name from the declare line. This function declares `v_org uuid := ...`, so the word
-- "uuid" was taken instead of "v_org" and every call failed with 42703 `column "uuid" does not exist`.
-- Found while copying the Safety screen to the native app (a rolled-back call as carrier-owner@lb.test on staging).
-- Fix: replace that one line with the intended `assert_trip_mine(p_trip, v_org)`; nothing else changes
-- Applied: staging 20261203224651, prod 20261203230653 (owner's go-ahead, 3 Dec 2026).
-- (CREATE OR REPLACE keeps the grants: authenticated + service_role, no anon). Fails loudly if the anchor is gone.
do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('public.cc_report_trip_incident'::regproc);
  if position('assert_trip_mine(p_trip, uuid)' in d) = 0 then
    raise exception 'bl_drv_0625: anchor not found in cc_report_trip_incident — already fixed or changed';
  end if;
  n := replace(d, 'assert_trip_mine(p_trip, uuid)', 'assert_trip_mine(p_trip, v_org)');
  execute n;
end
$mig$;
