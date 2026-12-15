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

## Next

- **Phase 3** — `public.cc_my_account_health()` (carrier, one call), new page web (`app/carrier/app.js` loadHealth) + native
  (`mobile/src/screens/ratings.tsx`), tab renamed "Account Health"; `carrier-health-policy.html` (pattern: other
  `*-policy.html`, `build_site.py` list ~L10043) generated from `health_policy`; rewrite old site copy
  (`build_site.py` ~L8108 section "Standards with due process" — rewrite, do not add a new one; ~L8217, ~L8417, ~L8538,
  ~L8731, ~L8877, ~L9142-9144, ~L9338; `terms_module.py` ~L170, ~L183; `legal_module.py` ~L316; `app/shared/faq.js`,
  `app/carrier/tour-content.js` + `mobile/src/lib/tour-content.ts`). Publishing = set version 1 `status='published'`,
  `notice_from`, `effective_from` (30 days later) — do that only at release.
- **Phase 4** — `cc_health_issue` (policy row picks severity/points, repeat step-up, dispute deadline, expires_at),
  `cc_issue_violation` becomes a wrapper; `cc_health_dispute`, `cc_health_request_exclusion`, `cc_health_decide`,
  `cc_health_queue`; ladder actions with staff approval; catalog emails (keys in report §Notifications, `email_kit`,
  `account_critical`); CC `/account-health` queue.
- **Phase 5** — `app_private.health_gate(org, load)` inside `cc_request_book_load` + assignment functions +
  `cc_partner_eligible_carriers`; broker RPCs show facts not the score. Lawyer review before live.
- **Phase 6** — Top Carrier / Protected perks only once really built.
- **Phase 7** — FMCSA contact-change / bank-change / shared-identifier checks → verification hold.

## Gotchas found

- `trips.status` has both `cancelled` and `canceled`; the engine treats both.
- Old writers still use severities `warning`/`violation` (`cc_issue_violation`, `cc_run_compliance_expiry_sweep`); the
  engine maps them to low/medium. The old `cc_account_health` still runs the carrier page until Phase 3 switches it.
- `cc_run_compliance_expiry_sweep` writes ledger rows for expired documents; under the new policy expired documents are a
  HOLD, not points — change it in Phase 4.
- No CC preview harness exists (`mobile/tools/compare` is carrier-portal only).
