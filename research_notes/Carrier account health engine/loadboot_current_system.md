# LoadBoot current carrier account-health / rating / violation system (inventory, 15 Dec 2026)

Scope: read-only inventory of the repo at /home/user/loadboot (main = 11335cd8). No database was queried.

Big caveat that applies to every section below: **most of this engine's SQL is NOT in the repo.** Many migration files are only comment stubs ("Full SQL in supabase_migrations.schema_migrations", "applied via MCP"). Functions like `cc_issue_violation`, `cc_resolve_violation`, `cc_account_health_board`, `cc_pocket_my_strikes`, `cc_health_adjust`, `cc_health_reset_factor`, `cc_trust_profile`, `cc_my_rating`, `cc_rate_counterparty`, `cc_prebook_check`, `cc_partner_eligible_carriers`, `cc_pause_carrier`, `cc_pocket_submit_reinstatement`, `cc_review_reinstatement`, `cc_request_poa` have **no full CREATE in the repo**. The only full function body in the repo is `cc_account_health` v2.1, and even that is older than what is live (see Q2). A redesign has to read the live definitions from staging first.

## Q1. Migration files and tables: what exists and which file is the latest

### Takeaway
The repo has full SQL for one version of `cc_account_health` and only comment stubs for the rest. No CREATE TABLE exists in the repo for `account_violations`, `health_adjustments` or `party_ratings`. Their columns can only be pieced together from the queries that read them.

### Cited Findings
- `cc_account_health` full bodies: `migrations/ct-waveBK-health-v2/bk_health_0001_account_health_v2.sql:9` (v2) and `migrations/ct-waveBK-health-v2/bk_health_0002_pending_docs_in_review.sql:9` (v2.1, the latest full body in the repo). Both were committed in ef09c4aa on 2026-07-08 — `git log` on those paths.
- The original engine was migration `cxh_account_health`, and the later all-roles version was `cxi`. Neither file is in the repo, only changelog entries — `docs/SESSION-CHANGELOG.md:1435-1454`.
- `bl_health_0036` is a stub only. Per its header, `cc_account_health` was "patched IN PLACE (server-side replace): adjustments applied to score, negative ones itemized in deductions, 'adjustments' array in payload; score clamped 0..100". It also added `cc_health_adjust`, `cc_health_reset_factor` and `cc_pocket_my_strikes`. Applied to staging and prod on 2026-07-07 — `migrations/bl_health_0036_adjustments_engine.sql:1-8`.
- `bl_dir_0068_health_visible_to_brokers (+0069 fix)` changed the `cc_account_health` guard so that "partners may read health of broker_visible carriers ONLY". This is a comment only — `migrations/bl_load_0059_0063_full_address_pipeline.sql:55-56`. The repo's v2.1 guard does not contain it: it raises 'not authorized' for anyone except self or staff — `bk_health_0002...sql:30-31`.
- `bl_drv_0344` maps `cc_account_health` to the driver permission `docs.view_status` — `migrations/bl_drv_0344_driver_access.sql:273`.
- Ratings engine: `party_ratings`, `cc_rate_counterparty`, `cc_my_rating`, `cc_org_rating` and `cc_partner_rateable_trips` exist only as a stub — `migrations/ct-waveBJ-ratings/cwa_availability_and_ratings.sql:1-20`. `cc_carrier_rateable_trips` and the delivered-trip invite trigger are also a stub — `migrations/wave-driver/wd_0040_trip_rating_invites.sql:1-11`.
- The trust profile docs count was moved to the live `carrier_compliance` table in wd_0045 (stub) — `migrations/wave-driver/wd_0043_0045_notify_trust_polish.sql:9-12`. The real-ratings change `bl_trust_0249` exists only in a commit message, with no file — commit f9934612 (2026-08-20).
- `cc_trust_profile` and `cc_prebook_check` were patched by an anchor-replace for the mandatory-packet definition — `migrations/bl_bp_0451_packet_mandatory_definition.sql:72,74`.
- The appeal engine (`reinstatement_requests`, `cc_pocket_submit_reinstatement`, `cc_pocket_my_reinstatements`, `cc_reinstatement_queue`, `cc_review_reinstatement`, `cc_request_poa`, `cc_carrier_reinstatements`) exists only as a stub — `migrations/bl_appeal_0027_0028_reinstatement.sql:1-12`.
- The `organizations.status` check allows `active|suspended|paused|pending` — `migrations/bl_pause_0025_org_status_allow_paused.sql:4-6`.
- Columns of `app_private.account_violations`, inferred from reads: `id, org_id, kind, severity, points, note, created_at, resolved_at` — `migrations/bl_bp_0455_partner_360_v2.sql:512-513`; `points/resolved_at/created_at/org_id` — `bk_health_0002...sql:143-147`.
- Columns of `app_private.health_adjustments`, from the stub description: "+/- points per factor, reason, fix_hint, expiry, revocable" — `bl_health_0036...sql:2`. The client reads the RPC output keys `points, factor, reason, fix, at, expires` — `app/carrier/app.js:3624-3631`.
- Columns of `app_private.party_ratings`, inferred: `trip_id, rater_org` — `migrations/bl_comm_0402_ratings_campaigns.sql:156-157`. Per the stub it holds one rating per trip per side, stars 1-5 plus a comment, upserted — `cwa_availability_and_ratings.sql:18-21`.
- Other tables read by the engine: `app_private.trips`, `trip_exceptions`, `compliance_requirements`, `carrier_compliance`, `trip_emergency_requests`, `partner_invoices` — `bk_health_0002...sql:37-165`.

### Inferences
- The live `cc_account_health` is probably v2.1 + the 0036 adjustments patch + the 0068/0069 partner guard. bl_health_0036 (07-07) was applied after wave BK (wave BJ was 07-03), and the commit date 07-08 reflects only when the files were recorded. This is not verified, because the DB was not queried.

### Gaps
- Exact DDL (types, constraints, checks, indexes, RLS) of all three tables.
- Live bodies of every function listed above. Fix: read them from staging with filtered `pg_get_functiondef` before designing.

## Q2. `cc_account_health`: groups, formula, windows, grace, tiers, output

### Takeaway
The score is 100 minus capped deductions across 5 weighted groups (35/20/20/15/10) over a 180-day window. Tiers: healthy ≥ 90, at_risk 70-89, critical < 70. Carriers that are new get a "building" tier that skips performance deductions. Staff strikes expire by point size (≤5 pts: 90d, ≤15: 180d, otherwise 365d).

### Cited Findings (all from `migrations/ct-waveBK-health-v2/bk_health_0002_pending_docs_in_review.sql`)
- Signature: `public.cc_account_health(p_org uuid default null) returns jsonb`, `stable security definer`. The caller resolves its org as carrier, then broker partner, then shipper partner. Another org is allowed only for staff (`is_active_staff()`) — lines 9-31.
- Window `W = 180 days`, over trips with `created_at > now() - W`. Counts: delivered (`delivered|invoiced`), on-time (`delivered_at <= scheduled_delivery`), scheduled, cancelled, tracked (`last_loc_at` or `tracking_method` not null) — lines 18, 37-43.
- Grace: `v_grace := (v_del < 5 and v_age < 30)` (delivered < 5 AND account age < 30 days) — line 44.
- **G1 Service reliability (weight 35)**:
  - On-time is graded only when 3 or more deliveries had a scheduled time. `d = 0 if pct >= 95 else least(round((95-pct)/4), 20)`; zero in grace.
  - Cancellations: `least(cancel*5, 15)`; zero in grace.
  - Group capped at 35 — lines 49-69.
- **G2 Communication & tracking (20)**:
  - Tracking is graded only at 3 or more deliveries. `d = 0 if pct >= 90 else least(round((90-pct)/7), 12)`; zero in grace.
  - Open trip exceptions: `least(open*3, 8)`, with **no grace exemption**.
  - Group capped at 20 — lines 74-95.
- **G3 Compliance & documents (20)**:
  - Mandatory active requirements, including the conditional `hazmat`/`bank` ones, that are missing, rejected or expired cost a flat 12. Pending (submitted) documents are "in review" and carry zero penalty, with `state` = missing/review/ok.
  - Expired verified documents: `least(expired*4, 8)`. A separate `expiring_soon` count covers documents expiring within 30 days.
  - No grace exemption. Group capped at 20 — lines 102-137.
- **G4 Conduct (15)**: the sum of `points` of unresolved `account_violations` inside the per-points window (≤5: 90d, ≤15: 180d, else 365d), plus 2 per denied or rejected `trip_emergency_requests` in 180d. Capped at 15, no grace exemption — lines 142-157.
- **G5 Financial (10)**: overdue unpaid `partner_invoices` (due_date < today): `least(over*5, 10)` — lines 162-172.
- Legacy flat `deductions[]` holds every item with deducted > 0 — lines 175-177.
- The broker branch has its own deductions: rejected broker docs 4 each up to 16, update requests open more than 48h 5 each up to 15, shipper requests unquoted for 48h 5 each up to 15, violations capped at 60. The shipper branch: incomplete requests 3 each up to 12, violations up to 60 — lines 179-225.
- Tier: `building` if carrier and grace; else `healthy` ≥ 90, `at_risk` ≥ 70, else `critical`. The score is floored at 0 — lines 227-232.
- Output keys: `org, kind, score, tier, grace, deductions[], groups[] {key,label,weight,deducted,earned,items[],expiring_soon?}, delivered_trips, window_days (180), basis`. Item keys: `key,label,value,target,deducted,basis,improve,state?` — lines 54-56, 116-125, 228-235.
- Original (cxh) point values were warning −5, violation −15, critical −40 (capped 60), compliance lapse −20, exceptions up to 12 — `docs/SESSION-CHANGELOG.md:1436-1441`. Severity labels in the UI: "Warning −5 points, auto-expires in 90 days / Violation −15, 180 days / Critical −40, stays 365 days" — `app/command-center/views/carrier360.js:1315-1319`.
- The 0036 patch adds an `adjustments` array and applies +/− adjustments, clamped 0..100 — `bl_health_0036...sql:3-4`.

### Inferences
- The G4 cap of 15 means one critical (−40) costs only 15 points for a carrier, while brokers and shippers can lose up to 60. A single critical strike cannot push a clean carrier below 85 (still `at_risk`, never `critical`) unless other groups also lose points.
- Strike expiry depends on `points`, not `severity`. Any custom points value changes its own expiry.
- In grace, only on-time, cancellations and tracking are zeroed. Exceptions, documents, strikes and fees still deduct.

### Gaps
- Whether the live version also applies adjustments, and how they interact with the group caps. The repo copy has no adjustments.

## Q3. Where the score gates anything; pause, suspend and reinstate

### Takeaway
The only server gate documented in the repo is the "account health not critical" check inside `cc_prebook_check`. Its exact threshold and whether it blocks or only advises cannot be verified from the repo. No automatic pause based on the score was found. Pausing is a manual staff action through `cc_pause_carrier`.

### Cited Findings
- `cc_prebook_check(load, carrier?)` is one itemized GO/NO-GO list. Its checks include "account health not critical"; packet completeness is "ADVISORY until owner enables hard enforcement" — `docs/SESSION-CHANGELOG.md:1571-1577`; also `SESSION-CHANGELOG.md:437-439`, `docs/PROJECT-STATUS-REPORT.md:62-63`.
- CC copy claims "40–69 CRITICAL — BOOKING PAUSED automatically by the prebook gate", "70–89 … No booking impact yet", "< 40 / repeat → ENFORCEMENT" — `app/command-center/views/carrier360.js:1687-1692`.
- Booking request gate `cc_request_book_load`: matching profile plus mandatory compliance — `SESSION-CHANGELOG.md:263-266`. The carrier app also checks `/mandatory compliance/` in `accountHealth().deductions` — `app/carrier/app.js:5246`.
- Directory and eligibility gates read `o.status='active'`, `broker_visible` and demo/training isolation. The anchor strings in the repo show no health threshold — `migrations/bl_ops_0547_staging_demo_isolation_parity.sql:127-132`, `migrations/bl_train_0548_carrier_training_sandbox.sql:593-598`, `bl_cmp_0663/0665` (patch anchors only).
- The directory exposes a carrier "health score" to brokers — `bl_load_0059_0063...sql:50-53`. The partner portal colours it ≥85 green, ≥60 amber, else red — `app/partner/app.js:1566-1567, 3436-3437`.
- `cc_partner_360` embeds `'health', cc_account_health(p_org)` and the last 10 violations — `migrations/bl_bp_0455_partner_360_v2.sql:511-513`.
- Pause is manual: `cc_pause_carrier(org, action pause|resume, scope all|booking, reason)` — `app/shared/api.js:94`. CC entry points: the Carriers list (`app/command-center/views/carriers.js:119,143`) and Carrier 360 (a "pause booking / pause all" choice attached to a strike, plus a per-factor "Pause booking" button) — `app/command-center/views/carrier360.js:1302-1312, 1500-1502`.
- The carrier portal shows "Account paused — booking is blocked / all services blocked" using `ov.account_status === 'paused'`, `ov.pause_scope` and `ov.pause_reason` from `cc_pocket_overview` — `app/carrier/app.js:4005-4013`.
- Self-service pause/close: `bl_acct_0700` sets `organizations.status='paused'` and resumes via `cc_pause_carrier(..., 'resume', 'all', null)` — `migrations/bl_acct_0700_account_requests_desk.sql:532-570`.

### Inferences
- The CC copy says critical "BOOKING PAUSED automatically". If `cc_prebook_check` only returns NO-GO (as the changelog suggests: "Approve confirms on NO-GO", `SESSION-CHANGELOG.md:442-443`), that copy overstates the enforcement. This needs checking against the live function.
- There are three different tier scales: server 90/70; CC Carrier 360 client `computeHealth` 85/60/35 (`app/command-center/views/carrier360.js:735-750`, a separate client-side score); partner portal colours 85/60.

### Gaps
- The live `cc_prebook_check` body (is the health check blocking, at what tier or score?) and whether `cc_request_book_load` or `cc_partner_eligible_carriers` call `cc_account_health`. The task context claims they do, but the repo cannot confirm it.

## Q4. Violations and strikes: how staff issue them, severities, notifications, expiry

### Takeaway
Every strike is issued by staff by hand through `cc_issue_violation(org, kind, severity, note)`. Kinds: policy/safety/document/service/conduct/legal. Severities: warning/violation/critical. The carrier is notified in-app, and the `account.violation` email is in the catalog. As of 2 Sep 2026 nothing had ever been issued.

### Cited Findings
- RPCs: `issueViolation → cc_issue_violation(p_org,p_kind,p_severity,p_note)`, `resolveViolation → cc_resolve_violation(p_id,p_note)`, `accountHealthBoard → cc_account_health_board(p_limit)` — `app/shared/api.js:234-237`.
- `cc_issue_violation`: written reason required, carrier notified instantly in-app with an urgent/warning tone, audited. `cc_resolve_violation` restores the score — `docs/SESSION-CHANGELOG.md:1442-1444`.
- Where staff issue strikes:
  - CC `/account-health` board: kind select (policy, safety, document, service, conduct, legal), severity select (Warning −5 / Violation −15 / Critical −40), and a suggested warning built from the account's deductions — `app/command-center/views/accountHealth.js:15-25, 77-84`.
  - Carrier 360 warn drawer: always kind `conduct`; reason categories include late/cancel, tracking off, false info, unprofessional, document, safety, other; optional pause — `app/command-center/views/carrier360.js:1314-1349`.
  - Carrier 360 document reject with warn: `issueViolation(orgId,'document','warning',…)` — `carrier360.js:1200`.
  - Compliance queue "⚠ Warn": `compliance.js:85`.
  - Partner 360 reject + warn: `partner360-kit.js:423`.
- Staff adjustments: `cc_health_adjust(org,factor,points,reason,fix,expires_days)` notifies and emails the carrier with why and how to fix, and returns the new score. `cc_health_reset_factor(org,factor_key,reason)`: for conduct it resolves all open strikes; for any factor it adds a compensating credit — `bl_health_0036...sql:5-6`. UI: `carrier360.js:1469, 1483-1492`.
- Carrier view: `cc_pocket_my_strikes()` returns `strikes[] {severity, points, at, expires, resolved, note}` and `adjustments[]` — `bl_health_0036...sql:7`; rendered at `app/carrier/app.js:3604-3633`.
- Email catalog keys (seeded): `account.violation` (fired by `public.cc_issue_violation`, class T, group `account_critical`, no unsubscribe), `account.pause`, `account.resume` (`cc_pause_carrier`), `account.reopened`, `health.adjustment` (`cc_health_adjust`), `health.reset` (`cc_health_reset_factor`), `health.poa_required` (`cc_request_poa`), `rating.invite` — `migrations/bl_comm_0392_catalog_seed.sql:19-24, 99, 119-121`. Also `account.pause_confirmed` for self-requested pauses — `bl_acct_0700...sql:557`.
- Notification routing: text matching `/health|warning|violation|strike|score/` opens the `health` tab; `/reinstat|plan of action|poa|paused|more information/` opens `reinstate` — `app/carrier/app.js:347-352`.
- Usage: "`account_violations` = 0 rows after months live … `issueViolation` has never fired"; `health_adjustments` = 0 — `docs/CC-AUDIT-2026-09-02.md:23, 163, 263`. That audit also recommended merging `accountHealth.js` into compliance.

### Inferences
- No automatic strike engine exists: no event (a late delivery, a GPS gap, a cancel) creates a violation. Performance problems reach the score only through the rolling metrics.
- There is no warning ladder in code that escalates, for example, 3 warnings into a pause. Escalation is described only in the CC "ladder" help text.

### Gaps
- The live `cc_issue_violation` body: the severity-to-points map (assumed 5/15/40 from UI and changelog), the notification template key, and whether it sends `account.violation` email or only an in-app notice.

## Q5. Reinstatement / plan-of-action flow

### Takeaway
There is an Amazon-style appeal with two kinds. `reinstate` requires a paused account. `health_poa` is offered at at_risk/critical tiers or when staff demand it. Staff can move a request to in_review, approve, reject or ask for more_info. Approving a reinstatement automatically resumes the account.

### Cited Findings
- Table `app_private.reinstatement_requests` (kind `reinstate|health_poa`; status `submitted|in_review|approved|rejected`; attachments jsonb; staff_note; decided_by/at; a snapshot of the pause reason and scope). A carrier can have one open request per kind. Approving a reinstate runs `cc_pause_carrier(resume)` and sends the welcome-back email. Rejecting requires a note and emails the carrier — `migrations/bl_appeal_0027_0028_reinstatement.sql:1-7`. A `more_info` status also exists in the UI — `carrier360.js:1651`, `app/carrier/app.js:4025`.
- `cc_request_poa(org,factor,note)` sends a staff demand: notification, email and audit entry, with a link to `#reinstate` — `bl_appeal...sql:9-12`.
- Carrier RPCs: `cc_pocket_submit_reinstatement(p_message,p_attachments,p_kind)`, `cc_pocket_poa_thread(p_kind)`, `cc_pocket_my_reinstatements()`. Staff RPCs: `cc_reinstatement_queue`, `cc_review_reinstatement(p_id,p_action,p_note)`, `cc_carrier_poa_demands(p_org)`, `cc_carrier_reinstatements(p_org)` — `app/shared/api.js:83-94`.
- Carrier web route `reinstate` → `loadReinstate()` — `app/carrier/app.js:3085-3335`. Kinds are "Account health — plan of action" and "Account reinstatement" (3155); the authority-proof requirement for FMCSA reinstatement is at 3099. A POA card appears on the Ratings tab when the tier is at_risk or critical, passing context through `sessionStorage 'lb:poa:ctx'` (3592-3603). Dashboard heroes cover paused, poa_required, more_info and in-review states (4005-4045).
- Native screen: `mobile/src/screens/reinstate.tsx` (481 lines; RPCs at lines 24-27, 333).
- CC review screens: Exception Center "Reinstatement requests" card — `app/command-center/views/exceptionCenter.js:48-77`; Carrier 360 "Health requests — plans of action & reinstatement" thread with accept/approve/reject/more-info — `carrier360.js:1525-1658`.

### Gaps
- The live bodies, including whether accepting a POA changes the score or tier at all. Nothing in the repo shows that it does.

## Q6. CC screens that show health

### Cited Findings
- `/account-health` → `app/command-center/views/accountHealth.js` (120 lines): board ranked worst-first with tier stat cards ("Critical — below 70"), expandable details, suggested warning, issue/resolve, onboarding-packets section — lines 7, 59-111; registered in `app/command-center/app.js:67`. Added in CXL, gated by carriers.view/dispatch.view — `docs/SESSION-CHANGELOG.md:1489-1494`.
- Carrier 360 → "Health engine — live score" card (same RPC, per-group controls: warn, demand POA, ± adjust, reset, pause booking, ladder/tips help) — `app/command-center/views/carrier360.js:1293-1700`. It also has a separate **client-side** `computeHealth()` score — `carrier360.js:735-750`.
- `carrierScorecards.js` → `cc_carrier_scorecard` grades A–D, a second "good standing" score — `app/shared/api.js:352-354`, `docs/CC-AUDIT-2026-09-02.md:163`.
- Partner 360 (broker/shipper) reads `health` and `violations` from `cc_partner_360` — `bl_bp_0455...sql:511-513`; `partner360-kit.js`.
- Exception Center appeal queue — `exceptionCenter.js:48`; Carriers list pause/resume — `carriers.js:119,143`; Compliance warn — `compliance.js:85`.

## Q7. Ratings: who rates whom, 3-rating minimum, where stars show

### Cited Findings
- Ratings are mutual and tied to a trip. Carrier ↔ broker/shipper can rate only on shared trips that are delivered/invoiced, one rating per trip per side (upsert). Stars 1-5 plus a comment — `cwa_availability_and_ratings.sql:18-21`.
- Carrier RPCs: `cc_rate_counterparty(p_trip,p_stars,p_comment)`, `cc_my_rating()` (avg, count, histogram, reviews, trips, on_time, to_rate), `cc_carrier_rateable_trips(p_limit)`, `cc_org_rating(p_org)` — `app/shared/api.js:188-192`. The rating card on the carrier dashboard is at `app/carrier/app.js:4281`; on the trip detail at 6063.
- Invites: hourly cron `lb-rating-invite`. It sends once a trip is delivered with its POD approved (delivered within 14 days), skips demo orgs, sends one reminder after 72h, and stops when that side rates. Catalog key `rating.invite`, started in Test mode — `migrations/bl_comm_0402_ratings_campaigns.sql:10-11, 140-165, 215-235`.
- `cc_trust_profile` (bl_trust_0249):
  - The rating comes from `party_ratings` and stays null until 3 ratings exist. It adds `rating_state / ratings_count / ratings_needed`.
  - On-time `perf` is null below 3 deliveries, so the maximum score without history is 75.
  - Adds `score_basis / score_max`. Originally the score was 0.55 onboarding + 0.25 on-time + 0.20 tenure.
  - Sources: commit f9934612; `SESSION-CHANGELOG.md:87-91`.
  - It is anonymized for brokers (`ref`, no company name) — `SESSION-CHANGELOG.md:108-109`.
- Where stars show to brokers: the booking-request queue, approved partners, the carrier directory (rating plus a reviews modal, "✨ New on LoadBoot — not rated yet") — `app/partner/app.js:1561-1564`; `cc_partner_carrier_reviews` — `bl_load_0059...sql:62-63`; `cc_broker_view_carrier` returns the carrier's verified flag, score and rating — `SESSION-CHANGELOG.md:94-97`.
- The carrier Ratings tab shows a rating card (Excellent ≥ 4.7 / Great ≥ 4.2 / Good ≥ 3.5 / Needs work), reviews, and a trust card with a "New · no rating yet" pill — `app/carrier/app.js:3520-3590`.

## Q8. The carrier "Ratings" tab (route `health`) and its native copy

### Cited Findings
- The nav entry `['health','Ratings','shield']` is at `app/carrier/app.js:2688`. The router calls `loadHealth()` at 3013, and the function is at 3380-3636.
- Card order: client Bronze/Silver/Gold/Platinum status tier, KPI tiles, hero gauge, POA card, strikes, "What to fix today", "Performance breakdown" groups, rating, reviews, trust profile, approved brokers, explainer — line 3635.
- The status tier is computed on the client from `pocketTrips(200)`: Bronze 0, Silver 5, Gold 20 (≥90% on-time), Platinum 50 (≥95%). The copy claims "Higher tiers rank you higher in broker matching" — lines 3386-3405.
- `fixDest()` maps deduction labels to tabs by regex — lines 3412-3417.
- The explainer copy says points come off for "open disputes, and incomplete dispatch preferences". Neither is in the v2.1 formula — line 3513 (compare with `bk_health_0002...sql`).
- Native: `mobile/src/screens/ratings.tsx` (555 lines) reads the same 6 RPCs: `cc_account_health`, `cc_my_rating`, `cc_pocket_trips(200)`, `cc_my_trust_profile`, `cc_my_approved_partners`, `cc_pocket_my_strikes` — lines 20-22, 117-122. Commit a7f59a51 ("Native: Ratings (2.11)").

### Inferences (possible bugs and design gaps to raise)
- The explainer text does not match the real formula (disputes and dispatch preferences are not scored).
- The Bronze to Platinum tier claim that it affects matching has no server source in the repo. It appears to be client-only.
- Grace does not cover exceptions, documents, strikes or fees. The copy says "nothing counts against you yet" — `app/carrier/app.js:3441, 3460`. That is true only for the performance items.
- The hero's "N item(s) need attention" and "Points lost" use the legacy `deductions[]`. Staff adjustments may not be reflected unless the live function folds them in (the 0036 patch says negative ones are itemized).
- There are several overlapping scores: health (server), trust score (server, different formula), scorecard grade A–D, the Carrier 360 client `computeHealth`, and the client Bronze-Platinum tier.
- The engine has never been used in production: 0 violations and 0 adjustments as of 2 Sep 2026 (`docs/CC-AUDIT-2026-09-02.md:163`).

### Gaps
- Design docs: no dedicated health design doc exists under `docs/` or `claude/`. The only sources are changelog entries (`SESSION-CHANGELOG.md` #63, #72, #80; `docs/SESSION-CHANGELOG.md` CXH/CXI/CXL), `docs/PROJECT-STATUS-REPORT.md:58-63`, `docs/CC-AUDIT-2026-09-02.md`, and `docs/INDUSTRY-COMPLIANCE-SOP.md` (compliance canon, not health-specific).
