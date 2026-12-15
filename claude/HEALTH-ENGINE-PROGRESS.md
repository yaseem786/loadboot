# Carrier Account Health engine — progress and handoff

Plan: `reports/Carrier account health engine.md` (+ Roman Urdu copy). Branch: `claude/happy-goodall-i6jax4`.

**Owner rule (15 Dec 2026, evening):** build ALL phases first on staging + this branch. Prod database, web and native go live
together at the end, in one release. Every commit carries `[no-deploy]`. Do not ask for prod phase by phase. If a session
gets heavy, update this file and hand off.

Decisions used = the report's recommended defaults (all in `app_private.health_policy_version.settings`, version 1):
0-1000, start 300, +5 per clean load; dues NOT in health; restriction/suspension/deactivation need a human; notice
7d / 72h / 30d; graded from 5 loads, window last 20 loads within 180 days; cargo claim High line $2,500; back-solicitation
row exists but `active=false` until the carrier agreement has a non-circumvention clause; lawyer review before Phase 5 goes live.

## Prod apply list (in this order, only after the owner's yes)

| # | Migration file | What | Staging |
|---|---|---|---|
| 1 | `migrations/bl_health_0701_phase0_quick_fixes.sql` | NULL-cancel not counted, deduction keys, 3-rating rule in `cc_my_rating`, rateable `to_rate` | applied 15 Dec |
| 2 | `migrations/bl_health_0702_policy_and_data_model.sql` | policy v1 (22 rows), ledger columns, new tables, cancel stamp trigger, adjustments retired | applied 15 Dec |
| 3 | `migrations/bl_health_0703_engine_shadow.sql` | engine, refresh triggers, daily/weekly cron, `cc_health_engine` (staff) | applied 15 Dec |
| 4 | `migrations/bl_health_0704_my_account_health.sql` | `cc_my_account_health(p_org)` — carrier page in one call (own org; staff may pass p_org). Body md5 743269cb… on staging | applied 15 Dec |
| 5 | `migrations/bl_health_0711_ladder_and_appeals.sql` | Phase 4: `cc_health_issue` / `_dispute` / `_request_exclusion` / `_decide` / `_action` / `_action_lift` / `_queue` / `_policy_rows`, `cc_issue_violation` wrapper, expiry sweep → hold (no points), `health_actions_tick` cron, 11 catalog emails | applied 15 Dec |

**Do NOT apply on prod:** `migrations/bl_health_0711b_permission_key.sql` — staging-only anchor patches (applied there as
`bl_health_0711b_permission_key` + `bl_health_0711c_issue_copy`) for two bugs found after 0711 went on staging
(`carriers.manage` does not exist → `carriers.approve`; email eyebrow "High item - 150 points" → "High item · −150
points"). Both fixes are already IN the 0711 file, so prod gets them from #5.

Each file is written to run as-is on prod (anchor patches check their anchor first; staging and prod bodies of the patched
functions were identical on 15 Dec). After applying on prod: anon SECURITY DEFINER list must still be the same 36 NAMES.

## Done

- **Phase 0** — web `loadHealth` + native `ratings.tsx`: Bronze-Platinum tier and "rank you higher" removed, 3-rating rule,
  fix buttons by server key, honest copy, dark tokens, trips×4% bar gone; CC carrier360 ladder text no longer claims an
  automatic pause. Preview: `mobile/tools/compare` mode `rate` (1-rating case; `RATED=1` for the old one).
- **Phase 1** — data model (see file 2). Free-form `health_adjustments` inserts now raise (CC "adjust" button will error).
- **Phase 2** — engine in shadow; Carrier 360 card "Account Health Rating (new engine)" marked SHADOW.
  Staging check: TRUCKING ENTERPRISE (cc000000-…01) = 345 (300 + 9 clean × 5); tracking 18%, on-time pickup 78%,
  delivery 75% would be red once locked. Ledger test (rolled back): High −150, disputed High still −150, first dispute
  on Low pauses, Critical → 0.
- **Phase 3** (commits 3cf273df, 365a1c58, 47f7075c) — `cc_my_account_health()` (file 4). Carrier tab renamed
  **Account Health** (web `app/carrier/app.js` loadHealth, native `mobile/src/screens/ratings.tsx`, nav in
  `mobile/src/lib/carrier.tsx`, tour tips both sides). Page: preview notice (until `live`), status banner, 0-1000 bar,
  Action needed (server-sent buttons: Dispute / Plan of action / View loads / Upload POD / Update profile), ladder,
  folding panels (policy compliance, performance, documents, history, policy & definitions) + the old rating / reviews /
  trust / approved-broker cards. Gone: 0-100 gauge, tiles, breakdown, strikes, "How your score works", the on-time
  number from `cc_my_rating` (it contradicted the new metric). Preview: `mobile/tools/compare` mode `rate`
  (`HB=risk` = at-risk case) web `STEPS=./steps13.mjs node web.mjs rate on '#health'`, native `node nat.mjs rate on`
  (needs expo web on 8081 + the trip-map stub, restore the real file after).
  Website: new `carrier-health-policy.html` (`health_policy_module.py`, legal-page family; footer, sitemap.html, legal
  links, llms.txt). Rewritten, not duplicated: `build_site.py` "Standards with due process" section, the "starts at 100 /
  surface first for offers" card, the broker FAQ, the matching FAQ (text + JSON-LD). `python3 build_site.py` = BUILD OK.

- **Phase 4** (15 Dec, file 5) — server: `cc_health_issue` (policy row → severity/points, repeat in 180 d steps up, 3rd
  High → Critical, expires_at, dispute deadline 7 d / Critical 72 h, Critical → `critical_hold` action), `cc_issue_violation`
  = wrapper (carrier + policy key → issue; carrier + `document` → in-app notice, 0 points; other carrier kinds refused;
  brokers/shippers unchanged), `cc_health_dispute` (first Low/Medium dispute pauses points), `cc_health_request_exclusion`
  (4 published reasons, 180 d, detention needs proof), `cc_health_decide` (overturn/uphold, approve/reject, reason ≥ 15,
  upheld Critical → proposed deactivation), `cc_health_action` / `_lift` (cure 0 d, restricted 7 d, suspended 72 h,
  deactivated 30 d notice; approves a proposed row in place), cron `lb-health-actions-tick` (:23 hourly), `cc_health_queue`,
  `cc_health_policy_rows`; expiry sweep → compliance HOLD + email, no ledger rows; 2 legacy carrier document warnings on
  staging → resolved. 11 catalog keys (`health.*`, `account_critical`, unsub off, SMS on the serious ones),
  `health.adjustment` / `health.reset` retired. Full ladder test on staging rolled back (12 emails queued, none sent).
  UI (web + native identical): reinstate screen has its own **Dispute this item** and **Ask to leave a load out** forms
  (`renderHealthAppeal` in app.js, `Appeal` in reinstate.tsx; red/amber metrics carry "Not my fault? Ask to exclude a
  load"); plan-of-action copy rewritten (/1000). CC: new shared `app/command-center/views/healthWork.js` (queue row,
  Issue item drawer, Ladder step drawer, steps list) used by **#/account-health** (tabs: Work queue · Carriers · Brokers &
  shippers (old partner score) · Onboarding packets) and the **Carrier 360** new-engine card ("Work on this carrier").
  Carrier 360's old "Health engine — live score" card is now **Plans of action & reinstatement** (only the request
  review kept; score, Warn, Adjust, Reset, ladder drawer gone). Compliance + Automations sweep copy = reminders/holds.
  Account tile (web + native) = rating /1000 in band colour → Account Health. Native Load Board + web dashboard
  compliance check read the engine's `compliance` hold. Previews: `HB=risk STEPS=./steps39.mjs node web.mjs rate off
  '#health'`, `HB=risk node nat.mjs appeal off`; tile `AHT=1 STEPS=./steps40.mjs node web.mjs premb off '#account'`,
  `AHT=1 ACCTILE=1 node nat.mjs premb off`. CC preview (no harness): scratch Playwright page that stubs
  `/app/shared/vendor/supabase-js.js` with canned `cc_health_queue` and renders `renderAccountHealth`.

## Next

- **At release (before publishing v1):** set version 1 `status='published'`, `notice_from`=release day,
  `effective_from`=+30 days; send the notice email (catalog key, `account_critical`); the policy page hero says
  "takes effect on the date shown in your portal" — put the real date there too.
- **Phase 5** (NEXT) — items 1, 8, Terms draft (item 2, lawyer review), then item 11 last.
- **Phase 5** — `app_private.health_gate(org, load)` inside `cc_request_book_load` + assignment functions +
  `cc_partner_eligible_carriers`; broker RPCs show facts not the score. Lawyer review before live.
  The policy page already PROMISES (Phase 5 must make it true): brokers see "open to book" + delivered-load facts, never
  the item list. Today `cc_partner_eligible_carriers` returns `'health', cc_account_health(...)->>'score'` (old 0-100) —
  replace with facts. `cc_my_trust_profile` / `cc_my_approved_partners` still show trust_score/100 and on_time_pct (a
  different formula than the new metric) on the carrier's page under "What brokers see" — align them here.
  Terms §13 (`terms_module.py`, "We may suspend or terminate accounts for material breach…") should incorporate the
  Carrier Health Policy by reference — contract change: lawyer + owner decide, do not edit alone.
- **Phase 6** — Top Carrier / Protected perks only once really built.
- **Phase 7** — FMCSA contact-change / bank-change / shared-identifier checks → verification hold.

## Release se pehle theek karna — old engine still showing (owner, 15 Dec 2026)

Owner: "en mn se kuch ghalt hai to wo bhe handoff mn daal do, wo bhe es new k hesab se thk karna hai". Each item below
still runs on the OLD 0-100 engine or says something the new policy contradicts. All must follow the new engine before the
release. Tick them off here as they are done.

1. **Brokers see the old 0-100 score** — `cc_partner_eligible_carriers` returns `'health', cc_account_health(...)->>'score'`.
   The policy page promises brokers see only "open to book" + delivered-load facts, never the item list. Phase 5:
   replace with facts (+ the health gate). Also `cc_my_trust_profile` / `cc_my_approved_partners`: trust_score/100 and
   an on_time_pct from a different formula, shown on the carrier page as "What brokers see" — align to the new metrics.
2. **Terms §13** (`terms_module.py`, "We may suspend or terminate accounts for material breach, fraud, safety risk or
   extended inactivity") — owner wants it updated for the new engine: add that standards, restrictions and suspensions
   follow the published Carrier Health Policy (notice, dispute, appeal). It is the contract: draft the change, show the
   owner a preview, lawyer review before it goes live (same review as Phase 5). Update the Terms "last updated" date.
3. ✅ (Phase 4) **Dispute button only opens the reinstate screen** — Phase 4: `cc_health_dispute` from the reinstate screen (web
   `app.js` ~L3108-3212, native `reinstate.tsx`; they already receive `action` + `violation_id`); the first dispute on a
   Low/Medium item pauses its points; rewrite "Your health score dropped" (web ~L3212, native ~L146).
4. ✅ (Phase 4) **Account page "Health" tile shows the old score** — web `app/carrier/account-view.js` L60/L79, native
   `mobile/src/screens/account.tsx` L454 + `mobile/src/lib/account.ts` L19/L38 read `cc_account_health().score`.
   Switch to `cc_my_account_health` (rating /1000 + band word) and link to the Account Health tab.
5. ✅ (Phase 4: it fed the Load Board's compliance check → now the engine's hold) **Native Load Board** `mobile/src/screens/loads.tsx` L46 warms `cc_account_health` — check what it is used for;
   move to the new engine / gate.
6. ✅ (Phase 4) **Dashboard compliance check** `app/carrier/app.js` ~L5235 reads old `deductions` for "mandatory compliance" — use
   the new `holds` (hold_compliance) instead.
7. ✅ (Phase 4) **CC Carrier 360** (`app/command-center/views/carrier360.js`): the old "LIVE HEALTH ENGINE" card (~L1346, still
   `cc_account_health`) and its Adjust / Reset buttons (`healthAdjust` ~L1522, `healthResetFactor` ~L1545) — inserts
   into `health_adjustments` now raise. Phase 4: remove the old card + buttons; staff act only through
   `cc_health_issue` / `cc_health_decide` on the new card.
8. **CC booking requests** `bookingRequests.js` L30 → `cc_prebook_check` shows the old tier — Phase 5: show the new
   gate's answer.
9. ✅ (Phase 4) **CC `/account-health` board** (`accountHealth.js`, `cc_account_health_board`) lists old scores — Phase 4 rebuilds it
   as the work queue.
10. ✅ (Phase 4) **`cc_run_compliance_expiry_sweep`** writes points for expired documents — new policy: hold, no points (Phase 4).
11. **Old `cc_account_health` / `cc_my_rating.on_time_pct`** — once 1-10 are done nothing should read them; drop or
    leave as staff-only, and record it here.

## Gotchas found

- `trips.status` has both `cancelled` and `canceled`; the engine treats both.
- Old writers still use severities `warning`/`violation` (`cc_issue_violation`, `cc_run_compliance_expiry_sweep`); the
  engine maps them to low/medium. The old `cc_account_health` still runs the carrier page until Phase 3 switches it.
- **`carriers.manage` is NOT a permission key** (staff keys: carriers.approve/edit/view, compliance.*, dispatch.*). Old
  code still checks it (`cc_issue_violation` broker path, sweep, compliance.js) — harmless OR-branches, but never rely on it.
- No CC preview harness exists (`mobile/tools/compare` is carrier-portal only) — see the scratch-page trick in Done.
- Testing inside one DO block: a subquery in the same statement as a function call does not see that function's writes
  (looked like the ladder stayed at `warning`; a separate read showed `restricted`).
- The Account Health page hands the reinstate screen a context (`lb:poa:ctx` web sessionStorage / `poa_ctx` native
  keepLocal): `action` dispute|poa|exclusion, `violation_id`, `deadline`, `severity`, `metric`. Dispute/exclusion render
  their own form; poa falls through to the old plan-of-action form.
- Approving a plan of action (`reviewReinstatement`) does NOT lift a suspension by itself — staff lift the step
  (Carrier 360 → Ladder steps → Lift). Decide in Phase 5 whether accepting a POA should lift it automatically.
- `account_violations.kind` must be one of policy/safety/document/service/conduct/legal (NOT NULL).
- Staging test users: carrier-owner@lb.test uid 33ff093f-… org cc000000-…01; owner-driver@lb.test uid a9d120b8-… org 37409446-…
