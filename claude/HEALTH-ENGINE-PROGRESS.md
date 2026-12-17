# Carrier Account Health engine — progress and handoff

Plan: `reports/Carrier account health engine.md` (+ Roman Urdu copy). Branch: `claude/trusting-albattani-u9gd0h` since Phase 6 (carries all of `claude/nice-hamilton-loz35e`, which stopped at 7b / 7bf406f4); `claude/nice-hamilton-loz35e` since Phase 7
(it carries all of `claude/happy-goodall-i6jax4`, which stopped at Phase 5 / b65d3241).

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
| 6 | `migrations/bl_health_0712_gate_and_broker_facts.sql` | Phase 5: `app_private.health_gate` / `_assert` (LB022) inside every booking/assignment door + `match_eligibility`; `carrier_broker_facts`; broker/agent directories, eligible list and `cc_trust_profile` show facts (no score); `cc_prebook_check` reads the gate (+ "8,000 lbs" weight fix); suspension stays until lifted; POA accepted lifts the suspension (never before day 7; `health_poa_accepted`, tick); old `cc_health_adjust` / `cc_health_reset_factor` revoked | applied 15 Dec (as 0712 + 0712b + 0712c) |
| 7 | `migrations/bl_health_0713_identity_watch.sql` | Phase 7: identity watch → verification hold. `carrier_identity_baseline`, `identity_watch_events`; triggers on `carrier_safety.fmcsa_snapshot` (census email/phone/address change, shared FMCSA phone/email = review only) and `org_payment_profiles` (bank change pending = hold, resolves itself when staff verify/reject the bank; shared own bank = hold); `cc_health_identity_decide` (staff: verified lifts / fraud keeps); `cc_health_queue` identity rows; `cc_my_account_health` gains `fmcsa` panel + hold band text; census refresh keeps contact + every 7 days (was 30); catalog `health.verification_hold` / `_cleared`; review-only scan of today's shared banks | applied 15 Dec (as 0713 + 0713b + 0713c + 0713d) |
| 8 | `migrations/bl_health_0714_pay_change_one_or_two_methods.sql` | Owner rule (15 Dec): bank OR factoring change holds booking ONLY when it is the carrier's single pay method. Both on file + one changes = no hold, CC queue row "... - no hold (other pay method still verified)". New `health_identity_hold`, `health_paywatch(org)` (re-checks live both ways: if the other method also goes pending, the first event starts holding too); kind `factoring_change` (remit edit pending, release requested, new NOA after an earlier verified one); bank trigger also fires on the factoring columns; settings `factoring_change:'hold'`, `pay_change_holds_only_if_single_method:true`. What brokers see is NOT changed (owner decided 15 Dec: keep it so) | applied 15 Dec (as 0714 + 0714b) |
| 9 | `migrations/bl_health_0715_rewards_top_carrier_protected.sql` | Phase 6 (owner: "Badge + Protected"): `carrier_broker_facts.top_carrier` (live policy + open to book + not restricted) → partner/agent directories, eligible list, `cc_trust_profile`; `health_protected_calls` + `cc_health_protected_call` (staff log the call, carrier emailed the 72h window); `cc_health_action` refuses restricted/suspended/deactivated for a Protected carrier until a call (≤30 days old) is ≥72h old (upheld Critical skips it); queue rows `protected_call` / `protected_window`; `cc_my_account_health.rewards` (`health_rewards`); earned/lost trigger on `carrier_health_current.badges` (only when live, max 1 email per badge per 7 days, `health_reward_events`); 5 catalog keys `health.protected_call`, `health.top_carrier_earned/_lost`, `health.protected_earned/_lost`; settings `rewards.protected.call_hours/call_valid_days`, `rewards.top_carrier.broker_badge` | applied 15 Dec |
| 10 | `migrations/bl_health_0716_protected_needs_verified_phone.sql` | Protected also needs a VERIFIED owner phone (report's "verified emergency contact"; reuses `app_private.carrier_phone_verified` from bl_onb_0490, live on prod): badge condition in `health_compute`, `health_rewards.protected.phone_verified/phone_on_file` (masked), queue row names the number to call, reward email + catalog text; setting `rewards.protected.verified_phone:true` | applied 15 Dec |
| 11 | `migrations/bl_health_0717_back_solicitation_on.sql` | Back-solicitation rule ON (owner 15 Dec). `cc_health_issue` refuses it unless the carrier e-signed the DSA on/after 9 Jul 2026 (clause 13 non-circumvention); helper `app_private.carrier_has_noncircumvention` (not anon). Staging test: unsigned refused, signed filed (rolled back). |

**Do NOT apply on prod:** `bl_health_0712b_prebook_weight` / `bl_health_0712c_agent_directory_old_rpcs` (staging-only names, no
files - both are sections of the 0712 file). Also `migrations/bl_health_0711b_permission_key.sql` — staging-only anchor patches (applied there as
`bl_health_0711b_permission_key` + `bl_health_0711c_issue_copy`) for two bugs found after 0711 went on staging
(`carriers.manage` does not exist → `carriers.approve`; email eyebrow "High item - 150 points" → "High item · −150
points"). Both fixes are already IN the 0711 file, so prod gets them from #5.
Same for `bl_health_0713b_bank_note`, `bl_health_0713c_hold_band_text`, `bl_health_0713d_verif_headline` (staging-only names;
all three are already in the 0713 file - prod applies only #7).
Same for `bl_health_0714b_verified_note` (staging-only; `>` → `>=` so a bank verified in the same second says "verified"; already in the 0714 file).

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

- **Phase 5** (15 Dec, file 6) — owner decision the same day: **POA accepted → suspension lifts by itself, not before day 7.**
  Gate rules: blocks (fail CLOSED) org paused, compliance hold, active deactivated / suspended (until LIFTED, its ends_at is only
  the earliest end - `health_compute` patched to match) / critical_hold / verification_hold; restricted (fail OPEN) = active-load
  cap, hazmat, high-value/high-theft by the broker's own words on the load (no cargo-value field exists). A rating or a red metric
  alone never blocks. "Direct premium lanes" do not exist yet → not checked (Phase 6). Doors: `cc_request_book_load`,
  `cc_pocket_book_load`, `book_load`, `cc_decide_book_request` (broker gets the neutral "not open to book" sentence),
  `lb_email_ping_approve`, `cc_dispatcher_booking_decide`, `cc_assign_load_core`, `cc_create_trip`, `match_eligibility` (offers,
  `book_accepted_offer` recheck, partner lists). Test on staging (rolled back): suspended → request + pocket refused with LB022,
  broker list hard-fail, prebook NO-GO, facts open=false; POA before day 7 → marked, tick on day 7 lifts + `health.action_lifted`
  queued; POA after day 7 → lifted at once; restricted → `limit_active_loads` + `limit_hazmat`.
  UI: web `app.js` + native `ratings.tsx` Trust profile tile "Trust score /100" → **Open to book** (Yes / Not now), on-time
  label "(last N loads)"; partner portal carrier cards / full profile / offer picker: Health → Open to book, sort "Best health" →
  "Open to book first", strip "Avg health score" → "Open to book now"; partner + CC booking-request lines; CC POA accept confirm and
  Suspend-step copy say the lift is automatic; `errors.js` LB022 title. Previews: `STEPS=./steps41.mjs node web.mjs rate <off|on>
  '#health'` (`NOTOPEN=1`), `node nat.mjs brokers <off|on>`; CC booking requests via a scratch page that stubs `/app/shared/api.js`.
  Prod read 15 Dec: 23 of 24 broker-visible carriers are open to book (1 has a missing document).
  Item 11 decision: `cc_account_health` STAYS (it is still the brokers'/shippers' partner score: CC Brokers & shippers tab,
  `cc_partner_360`); no carrier- or broker-facing reader of a carrier's old score is left. `cc_my_rating` stays for the stars;
  its `on_time_pct` is unread by every client (left in place). Dead client exports `accountHealth`, `healthAdjust`,
  `healthResetFactor` in `api.js` are harmless (the last two now get "permission denied").
  Terms §13: **applied on the branch 15 Dec 2026** (`terms_module.py` Clauses 9 + 13, review in `claude/TERMS-13-HEALTH-DRAFT.md`;
  owner: no outside lawyer for now, Claude reviewed it - not a lawyer's opinion).

- **Phase 7** (15 Dec, file 7) — identity watch. Detectors: (1) FMCSA census (az4n-8mr2) refresh now keeps phone / cell /
  email / mailing address / officer and runs every 7 days; `carrier_identity_baseline` = last contact seen FROM THAT SOURCE only
  (SAFER/QCMobile snapshots ignored, so a format difference is never a "change"); first snapshot sets the baseline, a later
  email/phone/physical-address change → event + **verification hold** (gate already blocks it, 0 points, in-transit loads go on).
  (2) bank change: while a new own bank is pending (bl_pay_0672 keeps brokers on `bank_live`) bookings are held too; staff verify
  or reject the bank → event resolves itself + hold lifts. (3) shared identifier: new own bank already on another real carrier →
  hold; same FMCSA phone/email on another carrier → **review only** (dispatch services / family fleets share contacts
  legitimately) - setting `identity_watch.shared_contact` = 'hold' turns it on. Demo/store-review orgs never watched. Existing data
  at release is not held (review-only scan of shared banks; prod had 0 on 15 Dec). Staff: CC work queue rows **Identity check** /
  **Identity review** → "Decide…" drawer (verified / fraud, how checked: old number / old email / documents / video / other,
  internal note) = `cc_health_identity_decide`; fraud keeps the hold → issue the Critical "Fraud & identity" item next.
  Carrier: hold banner "A safety check, not a penalty… we contact you on the details we had before the change" + Contact
  support (web + native; was "Open profile"); band text under ANY hold = "New bookings are on hold…" (was "No risk to your
  booking" under a compliance hold too); new folding panel **Your FMCSA record** (web + native). Policy page hold line rewritten.
  Test on staging (rolled back): baseline → same contact other format = no event → phone change = hold, gate blocks, queue row,
  1 email → short note refused → verified = lifted + cleared email; bank ..4567→..7766 = hold → reject = resolved "not accepted",
  lifted; verify path (bank_live moves) = resolved "verified", lifted; shared bank on OWNER DRIVER TEST = hold, fraud keeps it;
  shared FMCSA email = review row, no hold. Anon list 35 staging (unchanged). Previews: `STEPS=./steps42.mjs node web.mjs rate
  <off|on> '#health'` (`IDH=1` = the hold), `node nat.mjs fmcsa <off|on>` (`IDH=1`); CC drawer via a scratch page that serves
  `app/` and stubs `/shared/api.js` + `/shared/permissions.js`.
  Not done in Phase 7: the report's "Cannot ... receive new payouts to the new bank" is already bl_pay_0672 (live on prod).
  LoadBoot's own signup phone/email are not compared (only FMCSA + bank).
- **Phase 7b — one pay method vs two (0714, owner 15 Dec).** Rule: a change to the bank or to factoring holds new bookings
  only if the carrier has no OTHER verified pay method. Bank + verified factor on file: bank change = review row, no hold;
  factor remit edit / release / new NOA = review row, no hold. Only one method (bank only, or factor only) and it changes =
  verification hold. If both go pending at once, both events hold. Verify or reject resolves the event and lifts the hold.
  Test on staging (rolled back, 0 error rows): A bank change with factor intact = no hold, gate open; B plus a remit edit =
  both hold, gate blocks; C bank verified = bank resolved, factoring event flips to no-hold, gate open; C2 remit verified =
  resolved; D factor only + remit edit = hold, D2 verified = lifted; E bank only + bank change = hold, E2 reject = resolved,
  lifted. Anon list 35 staging (unchanged).

- **Phase 6 — rewards (0715, owner 15 Dec: "Badge + Protected").** Top Carrier badge reaches brokers through
  `carrier_broker_facts` (partner directory card + list + profile modal, booking-request facts line, carrier's own "What brokers
  see" card web + native); paused while Restricted; only once the policy is live. LoadBoot Protected = staff call + 72 hours
  before restricted/suspended/deactivated, enforced in `cc_health_action`; CC queue row "Protected · call first" with a
  **Log call…** drawer (`healthWork.js` `openProtectedCall`), then "Protected · 72h window" with its end time. Carrier page
  (web `rewardsCard`, native `RewardBox/Prog/Check/Perks` in `ratings.tsx`): Rewards card after the ladder - progress bars
  (metrics on target, loads in 90 days, days at 400+), checks, "What you get", Protected call window, not covered; badge pills
  now say "★ Top Carrier" / "🛡 LoadBoot Protected" (were raw keys). Policy page: new **Rewards** section + nav + FAQ; brokers
  line and FAQ mention the badge; Restricted row says the badge pauses. Protected needs a VERIFIED owner phone since 0716 (owner left it to
  me; the existing Dashboard "Verify your phone number" check - a changed number loses it); the card links to the Dashboard. Test on staging (rolled back): no call → refused; call logged →
  refused until window ends; window over → approved; non-Protected → call refused; queue rows switch call→window; live
  policy: badge in facts, earned email once, lost/earned flicker within 7 days silent. Anon list 35 staging (unchanged).
  Previews: `STEPS=./steps43.mjs node web.mjs rate off '#health'` (`RW=1` = both earned + call window), `node nat.mjs rewards off`
  (`RW=1`); CC via the scratch page (stub `/shared/api.js` + `/shared/permissions.js`).

## Release — 15 Dec 2026 (night), owner's yes ("acha ... main or native pe le k ay sub changes")

- Prod `rwscphuhpjoudvljvmdk`: files #1-#11 applied in order 15 Dec 2026 ~22:00-22:15 UTC (all success; anon SECDEF = the same 36 NAMES;
  crons lb-health-refresh-daily / lb-health-lock-weekly / lb-health-actions-tick), then
  `migrations/bl_health_0718_policy_v1_published.sql` (#12): policy v1 `published`, `notice_from` 2026-12-15,
  `effective_from` 2027-01-14; catalog key `health.policy_notice` (T, carrier, account_critical, no unsub, SMS on).
  0718 applied on prod and staging the same night. Prod: 217 real active/paused carrier orgs to notify.
- `terms_module.py`: `HEALTH_NOTICE = '15 December 2026'`, `HEALTH_EFFECTIVE = '14 January 2027'`; policy page hero names
  14 January 2027. `python3 build_site.py` = BUILD OK.
- Notice email: body = `email_kit` (preview `health-policy-notice-preview.html`, not committed), sent once per real carrier org
  (active/paused, not demo, not closed) through `app_private.health_notify(org,'health.policy_notice',...)`, idem
  `health.policy_notice:v1:<org>`. Send it only AFTER the Netlify deploy is live (the email links to
  carrier-health-policy.html and the Account Health tab). `cc_email_can_send` checked for every address first.
- **Done 17 Dec 2026:** web live on loadboot.com (policy page + Terms 15 Dec 2026 seen). Notice sent once: 221 carrier orgs in-app,
  210 emails queued in `message_deliveries`, 11 refused by the suppression list (CC → Unsubscribes → Blocked sends). SMS turned
  OFF on `health.policy_notice` before the send (owner approved email only). Native: Beta APK (runtime 5b36f202, main 9038173c)
  sent to the owner; iOS dev build 8c1bbb3e. An OTA to the old 0c6a4009 APK is impossible (react-native-webview came with the
  dispatcher merge).
- **Fleet too, 17 Dec 2026 (owner: "sub complete karo"):** `bl_fleet_0710` applied on prod (anon list still the same 36 names),
  `claude/zealous-keller-tcgvkw` merged to main `6fcf5ef0` (one Netlify build, live), Beta OTA group `83940a8a` (runtime 5b36f202,
  reaches only the new APK). No health/fleet branch has commits left outside main.
- Identity watch (0713) is live from today: staff work CC → Account Health → Work queue Identity rows within 1 business day.

## Next

- **At release (before publishing v1):** set version 1 `status='published'`, `notice_from`=release day,
  `effective_from`=+30 days; send the notice email (catalog key, `account_critical`); the policy page hero says
  "takes effect on the date shown in your portal" — put the real date there too.
- **Done 15 Dec 2026 (Claude review, owner said no outside lawyer yet):** Terms §13 + Phase 5 review - see `claude/TERMS-13-HEALTH-DRAFT.md`
  (residual risks listed there for the future lawyer, incl. the pre-existing Terms §17 courts vs DSA §15 arbitration mismatch).
- **Done 15 Dec (owner: "suggest implement karo"):** back-solicitation ON via 0717 with the DSA-version guard. Prod read-only
  check: 59 e-signed carriers, 1 pre-clause-13 signer is a demo org, 1 real carrier has only an UPLOADED agreement (guard refuses
  the rule for it). Terms §17: carriers with a signed DSA go to the DSA's AAA arbitration (Dallas), courts only to compel/enforce;
  same effective date as §13 (`HEALTH_EFFECTIVE`).
- **Decided 15 Dec (0714):** brokers are NOT shown the other pay method during a change - they keep seeing the last VERIFIED
  details (owner chose the recommended option; UCC 9-406 double-payment risk). Nothing to build.
- **Later perks (not built, not advertised):** first offer on LoadBoot-direct loads, faster pay, "direct premium lanes".
  Owner chose Badge + Protected only (15 Dec). Add a perk to `health_rewards().perks` + the policy page only once it is built.
- **At release, Phase 7:** verification holds start the day 0713 is applied (a security hold, not a penalty - it does not wait
  for `effective_from`). Staff must work the CC queue's Identity rows within 1 business day from that day.

## Release se pehle theek karna — old engine still showing (owner, 15 Dec 2026)

Owner: "en mn se kuch ghalt hai to wo bhe handoff mn daal do, wo bhe es new k hesab se thk karna hai". Each item below
still runs on the OLD 0-100 engine or says something the new policy contradicts. All must follow the new engine before the
release. Tick them off here as they are done.

1. ✅ (Phase 5) **Brokers see the old 0-100 score** — `cc_partner_eligible_carriers` returns `'health', cc_account_health(...)->>'score'`.
   The policy page promises brokers see only "open to book" + delivered-load facts, never the item list. Phase 5:
   replace with facts (+ the health gate). Also `cc_my_trust_profile` / `cc_my_approved_partners`: trust_score/100 and
   an on_time_pct from a different formula, shown on the carrier page as "What brokers see" — align to the new metrics.
2. ✅ (applied on branch 15 Dec; on release day fill `HEALTH_NOTICE`/`HEALTH_EFFECTIVE` at the top of `terms_module.py`) **Terms §13** (`terms_module.py`, "We may suspend or terminate accounts for material breach, fraud, safety risk or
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
8. ✅ (Phase 5) **CC booking requests** `bookingRequests.js` L30 → `cc_prebook_check` shows the old tier — Phase 5: show the new
   gate's answer.
9. ✅ (Phase 4) **CC `/account-health` board** (`accountHealth.js`, `cc_account_health_board`) lists old scores — Phase 4 rebuilds it
   as the work queue.
10. ✅ (Phase 4) **`cc_run_compliance_expiry_sweep`** writes points for expired documents — new policy: hold, no points (Phase 4).
11. ✅ (Phase 5: kept for brokers/shippers only, see Done) **Old `cc_account_health` / `cc_my_rating.on_time_pct`** — once 1-10 are done nothing should read them; drop or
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
- Since 0712, accepting a `health_poa` lifts an active suspension (now, or by the hourly tick on day 7). A Restricted step is
  still lifted by hand (Carrier 360 → Ladder steps → Lift).
- `mobile/tools/compare` needs Playwright: `ln -s /opt/node22/lib/node_modules/playwright mobile/tools/compare/node_modules/playwright`
  in a cloud session (delete before committing); native preview needs `npm ci` in `mobile/` first.
- `account_violations.kind` must be one of policy/safety/document/service/conduct/legal (NOT NULL).
- Staging test users: carrier-owner@lb.test uid 33ff093f-… org cc000000-…01; owner-driver@lb.test uid a9d120b8-… org 37409446-…
- `cc_verify_payment_profile` refuses a SQL test ("A current signed-in session is required") even with jwt claims set - test
  the bank-verify path by writing what it writes (`verified = true, bank_live = bank_snapshot(op) || '{"verified":true}'`).
- Staging staff test user with `carriers.approve`: `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1` (set both `request.jwt.claims` and
  `request.jwt.claim.sub` inside the DO block). End a test DO block with `raise exception 'RESULT %', r` = results + rollback.
- An anchor patch that only makes sense together with another (e.g. adding a `case` and its `end`) must be ONE replace -
  `lb_patch` executes after each replace, so half a change fails as invalid SQL.
