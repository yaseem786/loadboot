# rpc-check — do the native app's server calls match the database?

Made 7 Dec 2026. A wrong argument name in `supabase.rpc('x', { p_foo })` only fails at run time ("Could not find the
function …"), so the browser preview with canned answers never catches it. This checks every call site at once.

1. From `mobile/`: `node tools/rpc-check/scan.mjs src > /tmp/calls.json` — every `rpc` / `peekRpc` / `rpcCached` /
   `rpcFast` / `call` / `[name, {args}]` site with its argument names.
2. Read the server's signatures (staging `snslhvmkjusozgjelghi`, or prod), one line per overload, into `sig.txt`:

   ```sql
   select string_agg(p.proname || '|' || coalesce(array_to_string(p.proargnames[1:p.pronargs], ','), '') || '|'
          || (p.pronargs - p.pronargdefaults), E'\n' order by p.proname)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute');
   ```

3. `node tools/rpc-check/compare.mjs /tmp/calls.json sig.txt` — prints calls whose name is not on the server and calls
   whose argument names fit no overload (unknown key, or a required argument left out).

The scanner also picks up plain string keys shaped like names (`'facility_likes'`); the "not on server" list is read by eye.

Run of 7 Dec 2026 against staging: 549 call sites, 292 distinct names, no argument mismatch, no missing function.
Then every read with no required argument (83), and every trip/load read for each of the carrier's trips (182), was run
on staging as `carrier-owner@lb.test` in a rolled-back transaction (`set role authenticated` + `request.jwt.claims`,
then `raise exception` with the result so nothing is kept): no error. Same as `owner-driver@lb.test`: 99 calls, no error.
As `driver@lb.test`: 16 refusals, all the server's own permission messages ("Your carrier has not turned on …",
"for the account owner"). The Fleet tab uses the same gate as the web's `driver-mode.js:33`.
**Found (web and native alike, not changed):** the driver sees Support, but `cc_pocket_my_issues` and
`cc_pocket_raise_issue` refuse a driver with "not a carrier account": the ticket list says "Failed to load." and sending
a ticket fails. **Fixed the same day at the owner's request: `bl_drv_0633`** (both RPCs accept an active driver through
`driver_gate`, `driver_rpc_policy` rows → `support.chat`; a driver sees only his own tickets, the owner only his).
Staging and prod applied 7 Dec 2026 (prod with his yes; md5 equal to staging, anon SECURITY DEFINER 36, names unchanged).
**Gate blind spot (found the same day):** `app_private.caller_rpc_name()` cannot see `LANGUAGE sql` frames (Postgres writes
`SQL function "x" statement 1`, the pattern wants a bracket), so `driver_gate` refuses a driver in every SQL-language RPC,
whatever `driver_rpc_policy` says: `cc_trip_stops_progress`, `cc_emergency_contacts`, `cc_emergency_contact_delete`.
A NEW driver RPC must be plpgsql, or it is closed to drivers. Do not "fix" the pattern: SQL helpers like `my_any_org`
run inside allowed plpgsql RPCs and would then be named instead (no row → deny). `bl_drv_0634` rewrote
`cc_trip_stops_progress` as plpgsql; `bl_drv_0635` made emergency contacts per person (both plpgsql now) and added
`cc_driver_emergency_contacts` (owner reads his drivers', read only) with a card on the web and native Safety page.
Both on staging and prod 7 Dec 2026 with the owner's yes (md5 equal, anon 36).
