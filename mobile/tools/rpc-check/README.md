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
Staging applied and checked in a rolled-back transaction; prod waits for the owner's yes.
**Also found, not changed (owner's call):** a driver may add/delete the carrier's emergency contacts (`profile.edit_own`)
but `cc_emergency_contacts` (the list) has no driver policy row, so the driver's Safety page cannot list them.
