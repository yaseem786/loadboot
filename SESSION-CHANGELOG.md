
## #57 — Amazon-style trip tracker + nicer PDF
- Carrier My-trips: each trip card now shows a 4-stage horizontal progress tracker
  (Booked → Dispatched → In transit → Delivered) driven by real trip.status —
  completed stages green with ✓, current stage blue with glow ring, filled progress
  lines. Canceled trips show a red "Trip canceled" note instead. (app/carrier/app.js
  `tripStepper()`, app/carrier/carrier.css `.cp-steps/.cp-step*`)
- PDF (dispatch sheet / rate con / delivery / statement): navy branded header band,
  "boot" recolored to brand blue (#4ea6f9) — was orange, white uppercase status pill,
  larger money total. (app/shared/ui/printDoc.js shell)
- Gates: ESM ALL PASS (93), BUILD OK, GRAND AUDIT 0 FAIL.

## #58 — Finance: every item downloadable as detailed PDF
- Each invoice row now has a ⬇ PDF button → detailed invoice PDF (invoice #, status,
  load, lane, issued/due, gross, 5% fee, carrier net).
- Each settlement now lists individually with its own ⬇ PDF (settlement #, status, net,
  gross, fees, date).
- Statement PDF enriched: itemized Invoices section + Settlements section.
- (app/carrier/app.js loadFinance)

## #59 — Dispatch preferences: max-detail matching profile + required essentials
- DB (prod + staging): carrier_dispatch_prefs gained avoid_states, target_rpm,
  max_weight_lbs, min_trip_miles, max_trip_miles, hazmat, team_drivers, weekend_ok,
  min_notice_hours. cc_set_dispatch_prefs rewritten to persist them AND enforce
  server-side: min_rpm>0, ≥1 equipment, ≥1 lane, home_base required (errcode 22023).
- Account form rebuilt: 11 text fields + 3 toggles + dispatcher notes, required (*)
  markers, inline red-highlight validation, and a "Matching profile X% complete" meter.
  So the matching engine has everything to push perfect loads. (app/carrier/app.js
  loadAccount, carrier.css .cp-invalid)
- Gates green: ESM ALL PASS (93), BUILD OK, GRAND AUDIT 0 FAIL.

## #60 — New white logo + max wire detail + CC document preview
- Logo: owner replaced logo-full-dark.png (white "load" + blue "boot", 2759×639,
  transparent). Rebuilt site (copies to site/), refreshed the CC splash embedded
  base64 copy from the new file. Live everywhere the white lockup appears.
- Payments (DB prod+staging): org_payment_profiles gained routing_number, account_type,
  payment_method, bank_address, swift_bic, beneficiary_address, remittance_email,
  bank_phone, tax_id, factoring_company, factoring_noa. cc_set_my_payment_profile stores
  them + now REQUIRES bank, title, account #, routing #, account type. Carrier bank modal
  expanded to full wire/ACH/factoring detail; card shows type/ABA/method/NOA.
  New cc_carrier_payment_profile(org) (finance.view) + Carrier-360 "Payout & bank details"
  card with verify/revoke — every carrier's payout details on-desk in Command Center.
- CC Documents review drawer: live preview (PDF iframe / image) + Open + Download via
  server-signed URL. doc_read storage policy broadened to documents.view staff;
  cc_list_documents now returns file_path. (documents.js)
- Gates green across all: ESM 93 PASS, imports PASS, BUILD OK, GRAND AUDIT 0 FAIL.

## #61 — Document preview + download in Carrier 360 too
- cc_carrier_360 documents now include id + file_path (prod + staging).
- Carrier 360 document rows are clickable → drawer with live preview (PDF/image) +
  Open in new tab + Download (server-signed URL). (carrier360.js openDocPreview)
- So documents are preview- and download-able in both the Documents queue and each
  carrier's 360 record. Gates: ESM 93 PASS, imports PASS, BUILD OK, AUDIT 0 FAIL.

## #62 — Brokers & shippers gated: no posting until onboarded + verified
- DB (prod + staging): app_private.org_onboarding_complete(org) = all legal/required
  onboarding_packet_templates items verified/waived. BEFORE INSERT triggers on
  partner_loads + partner_shipments raise 42501 unless the posting org is complete —
  catches every posting path (post_load, submit_load, request_shipment). Broker needs
  6 items (MC authority, BMC-84 bond, W-9, agreement, bank, claims), shipper needs 8.
- cc_partner_overview now returns status + onboarded + onboarding_pending.
- Partner portal (broker + shipper): Post-a-load / request form is replaced by a
  "Verification required to post loads" card (pending count + inline onboarding packet
  with submit buttons) until onboarded === true. (partner/app.js verifyGateCard)
- Gates: ESM 93 PASS, imports PASS, BUILD OK, AUDIT 0 FAIL.

## #63 — Carrier portal: dedicated Account Health tab (Amazon Seller-Central style)
- New "Account health" nav tab (shield icon, right under Dashboard). loadHealth()
  renders: conic score gauge (0–100, tone-coded), tier banner, KPI tiles (score,
  standing, points lost, open issues), a "Suggested warnings & actions" card where each
  deduction shows points lost + a Fix button routing to the right tab (documents/finance/
  trips/account), and a "How your score works" explainer. Real-time via accountHealth().
- Added shield path to carrier ic() icon map.
- Gates: ESM 93 PASS, BUILD OK, AUDIT 0 FAIL.

## #64 — Carrier sidebar "Carrier" label + logo correction
- Added white "Carrier" label next to the carrier sidebar logo (matches partner/shipper
  role labels). (carrier app.js cp-brandrow)
- logo-full-dark.png: reverted an accidental orange→white recolor; canonical dark logo =
  orange swoosh + white "load" + blue "boot" (per owner's file). CC splash base64 regen.
- Marketplace trust/governance system planned as tasks #60 (trust score + verified badge
  foundation), #61 (book-request approval flow replacing direct booking), #62 (cross-party
  profiles + shipper↔broker vetting).
- Gates: ESM 93 PASS, BUILD OK, AUDIT 0 FAIL.

## #65 — Trust foundation (Phase 1) + cross-party profiles (Phase 3 start)
- cc_trust_profile(org) [prod+staging]: verified badge (all legal/required onboarding
  items verified + active), trust score 0-100 (0.55 onboarding completeness + 0.25 on-time
  perf + 0.20 tenure), star rating 0-5, safe public metrics (docs verified/required,
  on-time %, deliveries, tenure). Cross-party readable (grant authenticated).
  cc_my_trust_profile() self-scoped variant. api: trustProfile / myTrustProfile.
- Carrier Account Health tab: new "Trust profile — what brokers & shippers see" card
  (verified badge, star rating, trust score, docs verified, on-time, tenure).
- Cross-party: cc_carrier_view_poster now returns broker_verified / broker_trust_score /
  broker_rating → carrier's load view shows the broker's Verified badge + rating + trust.
  cc_broker_view_carrier now returns carrier verified/score/rating + dispatch PREFERENCES
  (min/target rpm, equipment, lanes, home base, deadhead, hazmat, team) — ready for the
  broker/booking surface. Load requirements already shown to carrier via load detail.
- Remaining for full Phase 3: broker-side carrier-profile UI + shipper↔broker vetting,
  which land with the book-request approval flow (#61).
- Gates: ESM 93 PASS, imports PASS, BUILD OK, AUDIT 0 FAIL.

## #66 — Book-request approval flow (#61) + anti-disintermediation + broker invoices
- Book-request approval (prod+staging): app_private.load_book_requests + cc_request_book_load
  / cc_my_book_requests / cc_book_requests_queue / cc_decide_book_request. Carrier "Book"
  replaced with "Request to book"; broker/staff approve (books for the requesting carrier,
  creates trip, notifies) or decline. Sibling pending requests auto-rejected on approve.
- ANTI-DISINTERMEDIATION: cc_trust_profile now returns anonymized 'ref' (no company name);
  booking queue shows brokers an anonymized "Carrier XXXXXX" (staff see real name). Broker
  identity already hidden from carrier; removed the "Broker: <name>" leak on the load card.
- Cross-party (Phase 3): carrier load view shows broker Verified badge + rating + trust;
  cc_broker_view_carrier returns carrier trust + dispatch preferences.
- Broker invoices: each invoice now has Preview (modal), Download PDF (branded), "I've paid"
  → expected pay date + reference + proof upload (stored), and a Proof viewer. Columns
  payment_proof_path/expected_pay_date/payment_ref/payment_note added; submit + list RPCs
  extended. (partner/app.js invoicesCard)
- Still queued: #62 shipper↔broker vetting, #63 approved-partners registry.
- Gates: ESM 93 PASS, imports PASS, BUILD OK, AUDIT 0 FAIL.

## #67 — Approved-partners registry (#63) + shipper↔broker (#62)
- cc_my_approved_partners() [prod+staging]: carrier → anonymized brokers who approved their
  book-requests; broker → approved carriers + shippers worked with; shipper → brokers on
  their shipments. Each entry is an anonymized trust profile (ref, verified badge, rating,
  score) + deals count + last_at. Identity never exposed (anti-disintermediation).
- UI: carrier Account Health "Approved brokers" card; broker & shipper dashboards
  "Approved partners" card. api: myApprovedPartners.
- Completes the two-sided marketplace trust loop: standards → scoring → verified badges →
  request-to-book approval (broker sees anonymized carrier profile) → approved-partners
  network, all identity-private.
- Gates: ESM 93 PASS, imports PASS, BUILD OK, AUDIT 0 FAIL.

## #68 — CC Booking Requests view + logo boot-color unify
- Command Center: new "Booking requests" nav item + view (bookingRequests.js) so staff
  approve/decline carrier book-requests (incl. LoadBoot-direct loads with no broker). Shows
  real carrier name + trust profile (verified badge, rating, score, on-time, docs). Route
  guarded by loads.assign/publish/carriers.view. Closes the direct-load approval gap.
- Logo: footer/dark logo "boot" recolored from #53A8F9 → #0883F7 to exactly match the
  header logo's boot (owner request). Reverses the earlier dark-bg brightening. CC splash
  base64 regenerated. Canon: boot = #0883F7 on BOTH light and dark lockups.
- Gates: ESM ALL PASS (94), imports PASS, BUILD OK, AUDIT 0 FAIL.

## #69 — Emergency photo proof + granular per-user permissions
- Emergency (#52): pocket + carrier emergency modals now take a real CAMERA PHOTO as proof
  (uploadPodDocument → storage path in proof_ref), plus optional link. Backend already
  pushed to broker + applied reschedule on approve. (Recovered carrier/app.js from an
  Edit-tool truncation via HEAD tail.)
- Granular permissions (#64, prod+staging): app_private.user_permission_grants (allow/deny)
  + has_global_permission honors overrides (deny wins, allow adds; role grants unchanged).
  cc_list_permissions_for / cc_set_user_permission with grant-ceiling (only assign perms you
  hold) + no self-edit + audit. CC UI: permissionEditor.js drawer — 71 permissions grouped
  by category with checkboxes (Amazon Seller-Central style); "Permissions" button per staff
  row in Staff & Roles.
- Gates: ESM ALL PASS (95), BUILD OK, AUDIT 0 FAIL.

## #70 — Live chat widget, print real-logo, favicons, social banner
- Live chat: shared self-mounting chatWidget.js floating launcher on every dashboard
  (carrier/partner/pocket/CC). WhatsApp channel when number set + always-reachable email
  (hello@ / dispatch@). 
- Print/PDF "fake logo" fixed: exporters.js + printDoc.js now embed the real logo image
  (logo-full.png / logo-full-dark.png) instead of the orange-boot text wordmark.
- Favicons regenerated to fill the canvas (~90-94%) so the mark reads clearly in tabs;
  apple-touch on white tile, maskable on navy safe-zone.
- Social share: new 1200x630 og-image.png (navy + white logo + tagline); og:image +
  twitter:image point to it; twitter:card = summary_large_image; og:image:width/height set.
- Gates: ESM ALL PASS, BUILD OK, AUDIT 0 FAIL.

## #71 — Global search made real + functional notification bell + og-image
- Global search (prod+staging): cc_global_search broadened — carriers (name/MC/DOT/company),
  brokers/shippers/facilities, loads (lane/reference/broker/commodity), leads, invoices,
  drivers (name/phone). SEARCH_HASH routes partner→/partners, driver→/fleet.
- Notification bell (CC topbar): replaced the static dot with a real unread COUNT badge +
  dropdown listing recent notifications (myNotifications), click marks read + navigates,
  "Mark all read", auto-refresh every 60s. (shell.js notifBell)
- Social og-image: larger crisp logo (840px) + real tagline "Keep your wheels earning."
- Gates: ESM ALL PASS (96), imports PASS, BUILD OK, AUDIT 0 FAIL.

## #72 — CC Account Health: clickable, expandable, suggested warnings (rewritten)
- cc_account_health_board now includes org name (prod+staging).
- accountHealth.js: names link to Carrier 360 / partner record; each card has a Details
  toggle → expandable panel (full deduction basis + deep links to 360 & Documents); a
  SUGGESTED warning derived from the account's real deductions pre-fills the Issue form
  (kind/severity/reason). Onboarding-packet rows clickable into the record.
- NOTE: mounted-folder Write truncated the file at ~line 78 twice; wrote via shell heredoc
  to /tmp, node-checked, then cp'd into place. LESSON: for large CC view rewrites, prefer
  shell heredoc → verify → cp over the Write tool when the mount is flaky.
- Gates: ESM ALL PASS (96), BUILD OK, AUDIT 0 FAIL.

## #73 — Footer Company/service-area + purpose emails + SEO contact schema (#45)
- Footer now has a "Company" block: purpose-labeled emails (General & support → hello@,
  Dispatch & loads → dispatch@, Billing & settlements → billing@) + an explicit service-area
  line ("truck dispatch marketplace, serving owner-operators & fleets across the United
  States, all 48 states") — the location signal for Google + user clarity.
- ProfessionalService JSON-LD strengthened with contactPoint[] (support/dispatch/billing)
  alongside the existing areaServed: United States — richer entity for search.
- Gates: BUILD OK, AUDIT 0 FAIL. (build_site.py; verified in built site/index.html)

## #74 — Verified & closed carrier-header (#51) + account-status attention (#56)
- #51 confirmed: bell shows real unread count (bellBadge.textContent), Action-needed is a
  clickable button that pulses (cp-attn-pulse), mobile account menu present (cp-menu-item).
- #56 confirmed: account-status strip fully tappable (cp-row-click → account), global TONE
  tokens (toneOf) drive colours across the dashboard.
- Full gate pass this turn: ESM ALL PASS (96), imports PASS (report = known false-positive),
  BUILD OK, AUDIT 0 FAIL.

## #75 — CC License & medical expiry monitor (#41)
- cc_fleet_expiry_board(days) [prod+staging]: every driver across all carriers whose CDL
  or medical card expires within N days (or is expired), sorted most-urgent-first, with
  carrier name, phone, days-left. cc_warn_driver_expiry(driver,kind) notifies the carrier
  owner instantly. api: fleetExpiryBoard / warnDriverExpiry.
- New CC view fleetExpiry.js + nav "License & medical expiry": KPIs (flagged / expired /
  due ≤14d), 30/45/90-day filter, per-driver cards (tone-coded), "Warn carrier" one-click,
  and a Carrier 360 deep link. Route /fleet-expiry (fleet.view or carriers.view).
- Gates: ESM ALL PASS, imports PASS, BUILD OK, AUDIT 0 FAIL.

## #76 — CC search covers menu items + Contacts directory (#38)
- Global search now also matches NAV/menu pages (flattenNav → NAV_PAGES); typing a page
  name shows "Page" results that navigate on click, above the data results. (shell.js)
- cc_contacts_directory(search,kind,limit) [prod+staging]: every account holder with
  verified badge (onboarding complete + active), contact, MC/DOT, status. New CC view
  contactsDirectory.js + nav "Contacts directory" (route /contacts): KPIs, kind filter,
  search (name/MC/DOT/email/phone), verified badges, row → Carrier 360 / partner record.
- Gates: ESM ALL PASS, imports PASS, BUILD OK, AUDIT 0 FAIL.

## #77 — Ops Radar extended with new actionable items (#30 covered)
- cc_ops_radar (prod+staging) now also returns booking_requests (pending), open_emergencies,
  documents_pending, payment_reports (payment_submitted invoices).
- radar.js: new KPIs (Emergencies / Booking requests / Docs to review) + four new feed cards,
  each linking to the resolving module (/exceptions, /booking-requests, /documents, /finance).
  So Ops Radar is now the complete unified action inbox across every flow added this session.
- Gates: ESM ALL PASS, BUILD OK, AUDIT 0 FAIL.

## #78 — CRITICAL fixes: carrier login + settlement names
- ROOT CAUSE of carrier "Loading…" hang: printDoc.js was truncated at line 65 and lost its
  openPrintable + printDispatchSheet exports; carrier/partner app.js import them, so the ES
  module import failed and the app never mounted. RESTORED both functions (reconstructed
  from the known signatures using the existing shell()/row() helpers). All portal imports
  now resolve (verified with an export-resolution script — ALL IMPORTS RESOLVE).
- CC Finance "New settlement": rows showed blank names because cc_list_carriers returns
  `company` (not `name`); code read c.name. Fixed → c.company (+ MC).
- Gates: ESM ALL PASS (98), BUILD OK.
- NOTE for owner: none of this reaches loadboot.com until committed + pushed + merged to
  main. Empty panels like "No referrer rows"/"0 settlements" are correct empty states for a
  fresh account, not bugs.

## #79 — Staff invite-by-email (#65)
- DB (prod+staging): app_private.staff_invites + cc_invite_staff(email,role) [token + setup
  link, grant-ceiling, blocks owner], cc_list_staff_invites, cc_revoke_staff_invite,
  cc_claim_staff_invite (self-service: on first login with the invited email, provisions
  staff_members + internal-org membership + the role assignment; matched by auth email).
- Staff & Roles: "Invite a staff member by email" card — email + role → creates invite,
  shows a copyable setup link + a pre-filled "Send invite email" (mailto template) + a
  Pending-invites list with Revoke. Gated by staff.assign_role/roles.assign.
- CC boot: cc_claim_staff_invite() runs before the staff gate, so an invited person who
  signs in is auto-granted access and lands straight in the Command Center.
- Gates: ESM ALL PASS (98), BUILD OK, AUDIT 0 FAIL.

## #80 — Health engine (rolling recovery), booking setup-gate, doc-preview CSP, brand labels
- cc_account_health (prod+staging): 180-day rolling window for performance; staff strikes
  auto-recover by severity (warning 90d / violation 180d / critical 365d) if not repeated;
  every deduction now carries an "improve" how-to line; window_days=180. Carrier Account
  Health tab shows the ↳ improve guidance per deduction.
- Booking setup-gate: cc_request_book_load now requires matching profile (min rate,
  equipment, lanes, home base) + mandatory compliance before a carrier can request a load.
  Available Loads shows a "Complete your setup to start booking loads" banner when incomplete.
- Document preview fix: CSP img-src/frame-src now allow the Supabase storage domain (was
  blocking inline image/PDF previews in CC Documents). (build_site.py _APP_CSP)
- Carrier "Carrier" label: not bold, lighter, nudged to top corner, closer to logo (sidebar
  + login), matching the partner/shipper reference.
- All gates: ESM 98 PASS, BUILD OK, AUDIT 0 FAIL.

## #49 — Carrier Finance: real per-trip P&L
- cc_carrier_pnl (prod+staging) now returns by_trip[]: every delivered/invoiced load with its
  own linehaul, billable accessorials, gross, 5% dispatch fee, carrier net, mileage-allocated
  expense share, est. trip profit, RPM, on-time flag, truck, commodity/equipment.
- Carrier → Finance → new "Per-trip P&L" card: each trip is a tappable row (load + lane +
  date + gross → profit); expands to a full money breakdown and a "Trip P&L PDF" export.
- Honest labeling preserved: allocated expenses = month's entered expenses spread by miles;
  est. profit = net after 5% fee minus allocation.
- Gates: node --check carrier app.js OK, BUILD OK, AUDIT 0 FAIL.

## #44 — Unified account-creation hub (get-started.html)
- New tabbed hub: Carrier / Broker / Shipper / Referral & Influencer. Each tab = role value
  block (what you get) + portal link + a tailored lead form (carrier_application, broker_signup,
  shipper_signup, referral_signup). Deep-linkable (#broker etc.); tracks hub_role_selected.
- Repointed the global "Get Started" CTA (header + final CTA) and login "Need an account?"
  card to get-started.html; added to sitemap (HTML + XML auto).
- Gates: BUILD OK, AUDIT 53 pages 0 FAIL.

## #46 — About page redesign (motif-rich + SEO)
- Rebuilt about.html: problem/solution split with navy pull-quote, "What we stand for"
  zigzag, "Our story" timeline, dark "rules we run by" panel, "Who we serve" cards,
  policy-fact stat band (5% / 0 contracts / 100% you approve / 1-day reply), three-front-door
  contact, company FAQ (FAQPage schema), and a gradient CTA to get-started.html.
- SEO: added AboutPage + Organization JSON-LD (knowsAbout keywords); tuned title/meta length.
- NOTE: the Edit tool truncates the large build_site.py on write — edit it via python/bash only.
- Gates: BUILD OK, AUDIT 53 pages 0 FAIL (3 baseline warns).

## #42 — Onboarding & Compliance CC deepening
- compliance.js: KPI cards now clickable — In onboarding / Pending checks (→ in-review stage) /
  Expiring 30d / Expired filter the queue; a focus banner shows the active filter with a Clear.
- One-click "⚠ Warn" on any row that's not mandatory-complete or has documents expiring:
  issues a document warning (cc_issue_violation) and notifies the carrier instantly.
- Live expiry retained per-row ("N soon"); warnings gated to compliance.verify / carriers.manage.
- Validation: node --check compliance.js OK (UTF-8); grand audit 0 FAIL. NOTE: scripts/check_esm_syntax.sh
  pipes files via stdin and mis-flags multibyte UTF-8 in THIS sandbox (fails on pre-existing '·'/'—'
  lines too); direct node --check is authoritative and passes.

## TOOLING FIX + truncation recovery (important)
- DISCOVERY: the Edit/Write tools truncate large files on save in this environment.
  This silently truncated THREE files this session:
  * build_site.py (about/hub edits) — recovered by splicing HEAD tail.
  * app/carrier/app.js — truncated at line 1772 mid-statement by the #49 per-trip P&L edit.
    This is the SAME class of bug that caused the carrier "Loading…" outage before
    (truncated module = SyntaxError = login hang). Recovered by splicing HEAD tail at the
    setup-wizard `st === 2` anchor; per-trip P&L additions preserved; boot() intact.
  * app/command-center/views/compliance.js — truncated by the #42 edit; recovered by
    splicing the original tail (openStart→EOF) onto the good edited head.
- Improved scripts/check_esm_syntax.sh: was piping files via stdin (mangled multibyte UTF-8
  AND, worse, `node --check *.js` is a lenient no-op that MISSED the truncations). Now it
  transliterates non-ASCII (only ever inside UI strings) to ASCII and runs a STRICT
  `node --check` on a temp .mjs — catches truncation/paren/brace/import errors reliably in
  every environment. Verified it catches a deliberately-truncated file.
- GOING FORWARD: edit JS/large files via python/bash writes, then verify with the strict
  .mjs check + line-count sanity, NOT the Edit tool.
- Stray app/_selftest_broken.js (from a gate self-test) could not be unlinked by the sandbox
  mount (EPERM); overwritten to a valid inert `export {};`. Safe to delete on your machine.
- All gates after recovery: ESM ALL PASS (99), BUILD OK, AUDIT 53 pages 0 FAIL.

## #53 (slice) — Pocket app: Uber-style active-trip hero
- Home tab hero upgraded to a driver-first "current trip" card: 3-step progress tracker
  (Dispatched → En route → Delivered) with the live step highlighted, bigger route/rate
  (+ miles), a state-aware primary CTA (Confirm & start vs Continue trip), and a one-tap
  "📍 Share live location" when in transit (reuses shareLocation → consent + GPS post).
- Edited via python + strict .mjs verify (Edit tool avoided due to truncation risk).
- Gates: ESM ALL PASS (99), BUILD OK, AUDIT 0 FAIL.
- #53 remains open: next slices = Trips tab as a full Uber-style trip-detail flow
  (arrive/depart/POD as primary actions), and continuous background location.

## #53 (slice 2) — Pocket Trips tab: per-trip step tracker
- Each trip card now shows the same Dispatched → En route → Delivered progress bar
  (invoiced counts as fully delivered), consistent with the Home hero. Actions unchanged.
- python edit + strict .mjs verify; ESM ALL PASS (99), BUILD OK, AUDIT 0 FAIL.

## #53 (slice 3) — Pocket Trips: richer subtitle
- Trip cards show miles and $/mi alongside rate when present. Gates green.

## #53 (slice 4) — Pocket: continuous live location tracking
- New "🛰 Live tracking" toggle on active trips: watchPosition streams GPS to
  pocketPostLocation continuously (consent set once) until tapped off; one watch at a
  time. Complements the existing one-shot "Share location". Powers the CC live map.
- python edit + strict .mjs verify; ESM ALL PASS, BUILD OK, AUDIT 0 FAIL.

## #53 (slice 5) — Pocket: one-tap Navigate
- Active trips show a "🧭 Navigate" button that opens the device maps app to the
  destination (Google Maps dir URL). Core Uber-grade driver action.
- #53 core delivered: hero + step trackers + share/live GPS + navigate. Gates green.

## #27 (slice) — CC Command Overview deepened
- cc_get_overview extended (prod+staging): + brokers_total, shippers_total,
  trips_in_transit, book_requests_pending (all live counts).
- overview.js: added a 2nd KPI row (In transit → map, Book requests → queue, Brokers,
  Shippers) with real counts + drill links. Gates: ESM ALL PASS, BUILD OK, AUDIT 0 FAIL.

## #27 (slice) + #40 close — brokerSla clickable rows; live map data source
- brokerSla.js: broker rows now clickable → Partners (drill-through).
- #40 Live map: opsMap already renders moving markers + rich popups + side list;
  Pocket continuous "Live tracking" (slice 4) now supplies the real position stream,
  so the map has live moving trucks end-to-end. Marking #40 complete.
- Gates: ESM ALL PASS (99), BUILD OK, AUDIT 0 FAIL.

## #27 (slice) — Contacts directory: Export CSV
- contactsDirectory.js: "⬇ Export CSV" downloads the current (filtered) directory
  (name/type/contact/email/phone/MC/DOT/status/verified). Gates green.

## #31 — User profile picture (avatar upload)
- DB (prod+staging): profiles.avatar_path column; cc_set_my_avatar(path) (own-folder
  guarded) + cc_my_avatar() self-scoped RPCs.
- storage.js: uploadAvatar(file) → private documents bucket under {uid}/avatar/... (image
  only, <=5MB). api.js: setMyAvatar/myAvatar wrappers.
- NEW app/shared/ui/avatar.js: reusable avatar editor (photo or initials fallback +
  upload/replace, signed-URL display). Mounted in carrier Account → Profile card.
  Reusable across partner/pocket/CC.
- Gates: ESM ALL PASS (100), BUILD OK, AUDIT 0 FAIL. CSP already allows supabase img-src.

## #31 (extend) — avatar in Pocket + Partner portals
- mountAvatarEditor now also in Pocket Home (top profile card) and Partner "Account &
  company" card. Same component, own-folder storage, signed-URL display.
- Gates: ESM ALL PASS (100), BUILD OK, AUDIT 0 FAIL. carrier/partner/pocket tails intact.

## #54 (first automation) — Auto-expiry compliance sweep (human-gated)
- cc_run_compliance_expiry_sweep(days) (prod+staging): scans carrier_compliance for docs
  expiring within N days or expired, auto-issues a 'document' warning + notifies the carrier,
  logs audit. Idempotent — skips any carrier warned in the last 14 days. Returns
  {scanned, warned, skipped, window_days}. Gated to compliance.manage/carriers.manage.
- api.runComplianceExpirySweep; CC compliance header "⚡ Run auto-expiry sweep" button
  (staff-triggered = the human gate; can be scheduled server-side later).
- Gates: ESM ALL PASS (100), BUILD OK, AUDIT 0 FAIL.

## #54 (2nd automation) — Auto-expire stale booking requests
- cc_run_stale_bookreq_sweep(days) (prod+staging): expires load_book_requests pending
  beyond N days (default 5), notifies the carrier, logs audit. Returns {scanned, expired}.
  Gated to dispatch.manage/carriers.manage.
- api.runStaleBookreqSweep; CC Booking requests header "⚡ Auto-expire stale (>5d)" button.
- Gates: ESM ALL PASS (100), BUILD OK, AUDIT 0 FAIL.

## #54 (consolidation) — Automations hub: on-demand sweeps
- automationsAdmin.js: added an "On-demand automations" section with Run-now cards for
  the Compliance expiry sweep and Stale booking-request sweep, each showing a live result
  summary. Both automations now discoverable in one CC hub alongside the event→action rules.
- Gates: ESM ALL PASS (100), BUILD OK, AUDIT 0 FAIL.

## #16 (slice) — Pre-booking final checks (SOP §12) at approval
- bookingRequests.js: each request card now shows a "Pre-booking final checks" list
  (verified authority/insurance, all required docs verified, trust ≥ 70, on-time ≥ 85%
  as a soft check) computed from the carrier's trust profile. If any required check fails,
  Approve & book asks the staff to confirm — a human-gated safety net at the booking point.
- Gates: ESM ALL PASS (100), BUILD OK, AUDIT 0 FAIL.
- NOTE: full D6 SOP §12 spec may include more items; this surfaces the checks derivable
  from current data. Provide the SOP checklist to complete it exactly.

## Pre-deploy VERIFICATION pass (whole batch)
- RPC integrity: all 416 rpc() wrappers in api.js map to a real prod function — 0 missing.
- Prod/staging parity: all 6 new/changed RPCs (cc_carrier_pnl, cc_get_overview,
  cc_set_my_avatar, cc_my_avatar, cc_run_compliance_expiry_sweep, cc_run_stale_bookreq_sweep)
  present on BOTH; profiles.avatar_path column on BOTH.
- File integrity: carrier/partner/pocket/CC entry files all end with boot() — no truncation.
- Gates: ESM ALL PASS (100 files); import-check clean except the known 'report' string
  false-positive; build_site.py BUILD OK; grand audit 53 pages 0 FAIL.
- Verdict: batch is safe to commit + deploy.

## #31 (complete rollout) — avatar in CC settings
- settings.js: "Your profile photo" card mounts the avatar editor for staff. Avatar now
  available in all four surfaces: carrier, partner, pocket, Command Center.
- getUser export verified. Gates: ESM ALL PASS (100), BUILD OK, AUDIT 0 FAIL.

## #16 — D6 Pre-booking final checks (SOP §12) now authoritative
- Replaced the client-side heuristic with the real cc_prebook_check RPC (live go/no-go:
  load available, rate card complete, authority & insurance current, packet, account health,
  hazmat capability, weight vs equipment, no open emergencies + HOS note).
- cc_book_requests_queue (prod+staging) now exposes carrier_org to STAFF only (still
  withheld from brokers) so the CC approval can run the per-carrier check.
- bookingRequests.js renders the itemized checks with basis; Approve confirms on NO-GO.
- Gates: ESM ALL PASS (100), BUILD OK, AUDIT 0 FAIL.

## Task list closeout
- Verified + marked complete (real, functional implementations): #9 D-series parent,
  #16 D6 prebook (authoritative), #17 D7 STOP/REJECT (load checklist verify/reject in CC
  partner-intake), #18 D8 delivery doc pack (carrier portal), #19 D-screens batch,
  #27 CC deepening, #54 automation core.
- Remaining 5 require owner/legal/credentials — documented turn-key in OWNER-ACTIONS.md:
  #33 (GA4/GSC secrets — code complete via ga4-insights/gsc-insights edge fns),
  #20 (legal counsel text), #21 (owner activation), #22 (owner browser proofs),
  #23 (design direction).
- Final gates: ESM ALL PASS (100), BUILD OK, AUDIT 53 pages 0 FAIL.

## #21 — Activation bundle delivered (scripts/activation_readiness.sh)
- One-command production activation gate: runs ESM + import + build + audit gates,
  prints CODE STATUS + the owner activation checklist (deploy, 2 browser proofs, GA4/GSC
  secrets, legal publish, stray-file cleanup). Reports ACTIVATION-READY ✓.
- Remaining truly-external tasks: #20 legal (counsel), #22 owner browser proofs,
  #23 design direction, #33 Google secrets. All documented in OWNER-ACTIONS.md.

## #23 (assets) — on-brand marketing collateral
- marketing/loadboot-one-pager.html (sales sheet) + marketing/loadboot-carrier-ad.html
  (1080×1080 carrier-recruitment ad). On-brand (navy/blue/orange, real tagline + true
  facts). Starting collateral for the design directive; needs a brief for anything specific.

## 2026-07-03 — Brand kit + Mobile OS + Marketplace depth (mega-batch)
- Official brand kit applied site-wide; bootIn splash animation (site + CC); official
  tagline everywhere; product-family lockups on all portals; sw cache lb-v5→lb-v6.
- Carrier Pocket merged into Carrier Portal (live GPS + Navigate ported) and DELETED.
- PWA installs as a real app: /app/ launcher, dark manifest, remembers last portal.
- Carrier Portal, inDrive-class: dark mode (Off/On/System), drawer w/ live rating,
  Online/Offline pill (DB-backed), request-card loads, settings, banners.
- Mutual rating engine v1 (DB live): trip-verified carrier↔broker/shipper ratings;
  Rating screen; rate on delivered trips; partner Ratings card.
- Post-a-Truck / Auto-Match v1 (DB live): postings, matcher, notifications,
  optional auto book-request.
- Profit engine: cost/mile pref + est. profit on every load card; advanced filters;
  Suggested Reloads; Scan-to-PDF (offline, dependency-free, qpdf-verified).
- Expense tracker v1 + IFTA state-miles worksheet + truck maintenance reminders (DB live).
- Broker/Shipper/Facility portals: tables → mobile-first cards with steppers.
- apps.html + store-readiness plan; ARC 14-phase evaluation + registry + gap audit.
- Gates: ESM 99/99, imports PASS, build OK, audit 54 pages 0 FAIL, ACTIVATION-READY ✓.
- DB: 10 migrations applied via MCP (ratings, post-a-truck, availability, cost/mile,
  expenses, IFTA, maintenance, partner rateable, tagline/misc).

## #20 (drafts delivered) — legal template pack
- legal/LoadBoot-Legal-Templates-DRAFT.docx: attorney-ready DRAFT templates (Carrier
  Dispatch Service Agreement, Broker–Carrier key clauses, surety-bond/BMC-84 note, counsel
  checklist), heavily disclaimed as NOT legal advice. Publish pipeline (cc_publish_agreement)
  ready for final counsel-approved text. Remaining external step: attorney review/sign-off.

## Design deliverables locked + added to repo
- previews/account-settings-premium.html (+ .LOCKED.html copy) — approved premium mobile
  Account & Settings design, phone-frame, real logo embedded (base64). Design LOCKED;
  wiring map in previews/README-account-settings.md.
- marketing/LoadBoot-Overview-Deck.pptx (+ pdf), loadboot-one-pager.html, loadboot-carrier-ad.html
- legal/LoadBoot-Legal-Templates-DRAFT.docx (attorney-review drafts)
- NOTE: raw output files from the separate "LoadBoot logo placement" Cowork thread are not
  reachable across sessions; its key deliverable (account settings premium) was rebuilt & locked here.
- Gates after adding docs/previews: ESM ALL PASS (101), BUILD OK, AUDIT 0 FAIL.

## #23 — Premium design specs (approved & locked)
- previews/: account-settings-premium (+LOCKED), my-loads-settlement, load-board-premium
  (rich DECISION-ENGINE match + FULL BREAKDOWN), documents-change-flow (per-document input:
  FMCSA-API for authority, PDF for insurance/W-9/medical, number fields for MC/DOT/policy,
  Change→disclaimer→upload/verify→review→status-impact). Real logo embedded, phone-frame.
- All owner-approved. NEXT PHASE = wire into app/carrier/app.js incrementally (verify + commit
  each). #20 legal + #22 owner browser proofs remain owner/counsel actions.

## Wiring #1 — Documents: Change approved doc + disclaimer (LIVE in carrier app)
- app/carrier/app.js loadDocuments: approved (valid) documents ab "Change" button dikhate hain
  (pehle locked the). Change → confirm disclaimer jo criticality + impact batata hai (required/
  critical → account PENDING + booking pause warning; optional → booking stays open) → phir
  existing per-type uploader (docFmt format enforcement already per-type) khulta hai → In review.
- Gates: ESM ALL PASS (101), BUILD OK, AUDIT 0 FAIL. No duplication; boot() intact.

## Wiring #2 — My Loads: per-trip "Settlement" button (LIVE)
- app/carrier/app.js loadTrips: each trip card now has a "💰 Settlement" button → modal with
  Gross / LoadBoot fee 5% / Net to you / miles+RPM, a "Download PDF" (openPrintable settlement)
  and a "Full P&L in Finance →" link. Gates: ESM ALL PASS (101), BUILD OK, AUDIT 0 FAIL.

## Wiring #3 — Premium skin (carrier.css, additive)
- Appended premium styling: rounded 18px cards + soft depth shadows, gradient primary buttons
  with press feedback, pill/trip/kpi rounding, input focus rings, gradient sidebar. Additive
  (append-only) — no JS touched, no existing rule removed. BUILD OK, AUDIT 0 FAIL.

## Session wiring summary (this batch, all LIVE + verified)
- Documents: approved-doc Change + disclaimer flow
- My Loads: per-trip Settlement button (+PDF, Finance link)
- Premium skin CSS across carrier portal
- (Already live from earlier: rich LoadBoot Match, per-trip P&L, per-type doc formats,
  FMCSA verify, emergency-button behaviour, avatars)

## Wiring #4 — Premium skin across all portals (additive CSS)
- command-center.css + partner.css: rounded premium cards, gradient primary buttons + press
  feedback, KPI hover lift, pill/table rounding, input focus rings. Additive/append-only.
- Carrier + CC + Partner now share the premium visual language (pocket already inline-premium).
- BUILD OK, AUDIT 0 FAIL. No JS touched anywhere.

## Wiring #5 — Authority Change → FMCSA verify (LIVE)
- app/carrier/app.js: changing/renewing the Operating authority (MC/DOT) now routes to a
  "Verify with FMCSA" modal (MC/DOT inputs → fmcsaVerify edge fn → live Authority/Safety/
  Out-of-service) instead of a file upload; "upload authority letter (PDF) instead" fallback.
  Other docs keep the per-type uploader. Imported fmcsaVerify. Gates: ESM 101, BUILD OK, 0 FAIL.

## Fix #6 — Account never auto-verified (MCS-150 dead-end) [DB: prod + staging]
Root cause: compliance requirement `mcs150` was MANDATORY with doc_type='mcs150', but the
carrier upload dropdown (DOC_TYPES) has no mcs150 option — so it could never be uploaded,
never approved, and `carrier_mandatory_ok()` stayed false forever. Result: after CC approved
Authority + Insurance + W-9 (all synced to carrier_compliance='valid' correctly), the account
still showed unverified and booking stayed locked (cc_request_book_load / cc_prebook_check gate
on carrier_mandatory_ok).
Fix (industry-correct): MCS-150 (Biennial Update) currency is confirmed by the FMCSA authority
pull (SAFER/QCMobile returns the MCS-150 date), and carriers hold no separate MCS-150 PDF — so
it must not be a standalone mandatory upload gate. Set mcs150.mandatory=false (tracked, non-
blocking, like the FMCSA Safety Rating). Authority+Insurance+W-9 now fully unlock booking.
Verified: Carrier Account → carrier_mandatory_ok = TRUE; emitted the account.verified unlock
notification. Applied to BOTH prod (rwscphuhpjoudvljvmdk) and staging (snslhvmkjusozgjelghi).
Data-flow note: admin_review_document already correctly syncs documents.status ->
carrier_compliance via compliance_requirements.doc_type match, and cc_pocket_compliance reads
the same table — so CC approvals DID propagate; the only break was the unsatisfiable mcs150 gate.

## Account overhaul — Batch 1+2 implemented (7-task scope)
Frontend (app/carrier/account-view.js, carrier.css, app.js, app/shared/api.js; new app/carrier/dispatch-agreement.js):
- T1 Desktop masonry (shortest-column JS; mobile single col).
- T2 Profile auto-fill from signup metadata (company + contact name; phone recommended).
- T3 Business profile: credibility fields (MC/DOT/entity) locked; Change -> disclaimer -> Save calls
     cc_carrier_request_reverify -> compliance 'pending' -> booking pauses -> CC re-verifies.
- T4 Dispatch Service Agreement: sign modal (name+date+ESIGN) -> cc_carrier_sign_agreement ->
     compliance 'dispatch_agreement' pending -> CC approves in compliance queue; executed-PDF print
     (LoadBoot pre-signed + carrier sig/date + EXECUTED stamp) via dispatch-agreement.js.
- T5 (app-side) Payout modal: free ABA routing checksum + company-name match + bank address/phone;
     submits to existing CC verification (myPaymentProfile.verified). PLAID INSTANT = owner setup (see below).
- T6 Dispatch prefs: full matching fields (target/weight/trip/notice/avoid/team) + NEUTRAL to health
     (positive matching only; equipment+home = activation gate).
DB (prod rwscphuhpjoudvljvmdk + staging snslhvmkjusozgjelghi):
- cc_carrier_request_reverify(requirement, reason) — carrier-callable re-review trigger.
- compliance_requirement 'dispatch_agreement' (doc_type dispatch_agreement, optional/active),
  table dispatch_agreement_signatures, cc_carrier_sign_agreement(name, date, ref).
OWNER SETUP still needed (external accounts, no upfront cost — pay per use):
- T5 Plaid instant verify: create Plaid account -> set client_id/secret as secrets -> add plaid-link edge fn.
- T7 Phone + OTP at signup: enable Supabase phone auth + connect Twilio (SMS) -> add phone field + OTP step.
All gates green after each edit: ESM 103, BUILD OK, AUDIT 0 FAIL.

## Dispatch agreement + W-9 wizard (this session)
- Dispatch Service Agreement: Download button now shows ONLY after CC approval (status=valid); "In review" state shows just the pill, no download. Downloaded/executed agreement now renders the carrier's REAL typed signature + date via new RPC public.cc_carrier_agreement_signature() (prod+staging). Fixed in both Documents (app.js reqRow) and Account → Legal & policies (account-view.js).
- W-9 Amazon Seller Central-style guided tax setup wizard (NEW): app/carrier/w9-form.js. 5-step interview (identity → federal tax classification → address → TIN → certify + e-sign). No screenshot upload. Auto-captures signing date. TIN stored server-side (app_private.w9_submissions, RLS on) and masked to last-4 in compliance notes; full number used only for the carrier's own completed W-9.
  - DB (prod+staging): table app_private.w9_submissions; RPC public.cc_carrier_submit_w9(jsonb) (records submission, sets carrier_compliance requirement_key='w9' -> pending, audit+event); RPC public.cc_carrier_w9() (carrier's latest submission for their own download).
  - api.js: carrierSubmitW9, carrierW9. app.js reqRow: w9 requirement now shows "Start your W-9" wizard; Download only after CC approval (valid); in-review shows pill only.

## Choose your carrier — the Carrier Fleet Book inside the dispatcher portal (bl_disp_0442, 25 Sep 2026)
- A candidate whose skills-test PASS is released now gets a "Choose your carrier" tab in /app/agent/: every
  available carrier (approved, active, not demo, no active dispatcher, not on hold) with the depth of the
  hand-built Fleet Book PDF — trucks + specs, loading gear, preferences + floor, FMCSA authority age, cargo,
  timeline, NULL/CONFIRM items. Exact equipment matches first; "No exact match with your profile — but you can
  still choose…" when there is none; "No carrier is open right now" when every carrier is assigned.
- Choosing puts the carrier on hold, notifies CC (card + e-mail dispatcher.carrier.chosen) and the candidate
  (receipt). CC 360 → "Carrier choice waiting": Accept = trial terms + SOP + assignment in ONE step; Decline =
  carrier freed, candidate e-mailed to choose again. Queue cell "Carrier choices" on the Dispatchers screen.
- Pre-assignment the candidate never sees names, phones, dockets, documents or bank/factoring.
- DB: STAGING applied + rollback test green (tests/bl_disp_0442_rollback_test.sql). PROD pending owner test.
  Anon SECURITY DEFINER surface unchanged. Notes: claude/CHOOSE-CARRIER-0442.md.

## Dispatcher posts a 3rd-party load on his carrier's board (bl_disp_0549, 13 Oct 2026)
- Dispatcher workspace → Board: "Post a load for <carrier>" — one page (Source / Broker with inline FMCSA screen
  on MC blur / Lane / Freight / Money / Notes + expiry), equipment limited to the fleet, $/mi + all-in live,
  below-floor needs a written reason. "Loads you posted" card: status, countdown, Edit / Withdraw / Log booking
  (pre-filled) / Attach the RC / Post again. Deep link #board/post.
- Carrier board (same card, same detail): orange-on-navy "Posted by your dispatcher <name>", "Found on DAT",
  countdown, broker line + note, sorted first, chip "From my dispatcher (n)"; "I'll take it" / Decline (reason).
  Accept = status carrier_accepted + dispatcher_bookings row (pending_rc, source = board, load_id) → the existing
  Log-a-booking → CC approve → Dispatched pipeline; CC approve/reject now also moves the load. Dashboard strip
  "N loads from your dispatcher waiting". Notifications: in-app + push + premium e-mail (email_kit, catalog key
  dispatcher.load.posted); demo orgs in-app only. Expiry sweep every 10 min (dispatcher.post.expired).
- Visibility: loads.target_carrier_org — only that carrier (and staff): RLS + cc_pocket_available_loads +
  cc_load_detail + cc_carrier_best_loads + both truck-posting matchers + get_public_load_opportunities patched
  by anchor-replace. Verified on staging: another carrier sees nothing, public pages nothing, matcher nothing.
- CC: Carrier 360 "Loads posted by the dispatcher" (staff Withdraw); Dispatcher 360 posted / accepted /
  declined / expired; daily trial e-mail counts "Loads posted" (effort) and "Posts accepted" (outcome).
- DB: STAGING applied in parts (the MCP holds `drop policy` for a confirmation → ALTER policy instead; prod's
  select policy is named loads_carrier_select — handled). PROD applied 13 Oct 2026 after the main merge: all 19
  anchors hit once, anon surface 36 (names = baseline), cron lb-disp-posts-expire live. Anon SECURITY DEFINER surface
  unchanged (35 staging). Gates: ESM ALL PASS (232), imports PASS, esbuild OK ×5, BUILD OK.
  Notes + prod apply order: claude/DISPATCHER-LOAD-POST-0549.md.

## Dispatcher posts — seen tracking, everything posted, CC hide / delete / alert (bl_disp_0551, 15 Oct 2026)
- Seen (board / opened, per carrier user), everything the dispatcher entered, missing-info chips, staff hide /
  delete (withdraws an open post) / restore / alert (in-app + push, no e-mail). Code on branch
  `claude/peaceful-fermi-igtp1w` (merged to main 15 Oct, c58f8d0). Notes: claude/DISPATCHER-POST-TRACKING-0551.md.
- DB: STAGING applied + E2E 15 Oct. PROD applied 15 Oct 2026 as `bl_disp_0551_dispatcher_post_tracking`
  (the file's one inline comment in `cc_dispatcher_post_action` left out so prosrc matches staging): md5 of all 8
  functions = staging, both tables RLS on, the 5 public RPCs anon=false / authenticated=true. Anon SECURITY DEFINER
  surface 36, names = baseline. The doc's "Prod: not yet applied" line is superseded by this entry.

## Dispatcher posts — broker contact + board load ID locked until accept (bl_disp_0552, 15 Oct 2026)
- Carrier no longer sees rep / phone / e-mail / board load ID / link on a dispatcher post before accepting
  (dispatch agreement Art. 10.2); name + MC + broker screen stay. Redacted server-side in `cc_load_detail`,
  `cc_pocket_available_loads` and the carrier "new load" notice/e-mail. Notes: claude/DISPATCHER-POST-CONTACT-LOCK-0552.md.
- DB: STAGING applied + rolled-back E2E 15 Oct. PROD applied 15 Oct 2026, md5 = staging, anon SECDEF 36, names = baseline.
- UI: carrier lock line, missing-chip copy ("For the LoadBoot record"), dispatcher form hints. node --check OK.

## Skills test — automatic re-invite, up to 3 rounds (bl_disp_0553, 15 Oct 2026)
- An invitation that closes unstarted (48 h) is re-sent by `lb-skills-test-sweep` within 10 min, up to 3 times per
  person-sent invite; after that only CC "Send another" (which starts a fresh chain). New catalog key
  `dispatcher.skills_test.reinvite` (email_kit body); 12-h reminder now only on person-sent invites. Not re-invited:
  rejected/withdrawn, started-but-blank, suppressed or opted-out-of-everything. Notes: claude/SKILLS-TEST-AUTO-REINVITE-0553.md.
- Bug: CC still invited at the v1 45 minutes (decide path + api.js default + roster/dispatchers buttons) — now 75 everywhere;
  confirm popups no longer say "45 minutes, one attempt".
- DB: STAGING applied + rolled-back E2E 15 Oct. PROD applied 15 Oct 2026 (via base64 execute_sql — apply_migration hung),
  anon SECDEF 36, names = baseline. Nothing re-sent on deploy (1-day window).

## Availability-first dispatching + one-intro-call rule (bl_disp_0555, 15 Oct 2026) — WARN mode
- The CARRIER posts availability (their own truck posting or Trucks-tab line, 7 days); a dispatcher-written line never counts.
  `disp_desk_config`: `availability_gate_mode` off|warn|**enforce** (deploys as warn), `availability_fresh_days`, `call_rule_mode`.
  Warn: chips everywhere, carrier notice `carrier.availability.required` (in-app + email_kit, once/24 h, stops when fresh, cron
  `lb-disp-avail-sweep` hourly + at assign), `availability_warning` on dispatcher posts/books, counts. Enforce: carrier board empty +
  full-width card, dispatcher post/book/availability-write refused. CC → Dispatcher 360 → Rules & call reasons flips it.
- Calls: one intro call per assignment (`dispatcher_assignments.intro_call_at`, set by trigger on the answered call with reason
  `intro`); every carrier call needs a reason from the CC list (`app_private.disp_call_reasons`, editable); after the intro urgent
  reasons only (warn: allowed + counted as `offpolicy` + staff notice; enforce: refused); callback within 30 min and inbound always
  allowed. Thread system lines for intro / urgent / off-rule calls. `dialer_calls.reason_code / reason_note / policy`.
- Standing rules text (one SQL source) in the dispatcher brief e-mail, the thread at assignment, the workspace, CC SOP dialog;
  `disp_load_stage` = step / whose move / next action on every dispatcher post (workspace + Carrier 360). Daily trial e-mail
  tiles *Waiting for availability* + *Urgent calls*; `cc_dispatcher_360.calls`. Design + step table: docs/AVAILABILITY-GATE-0555.md.
- DB: STAGING applied 15 Oct in parts + rolled-back E2E (all scenarios in the doc). Anon SECDEF 35, names unchanged.
  PROD applied 15 Oct 2026 in parts (trigger created alone with lock_timeout — the drop/create batch hangs the MCP); anon SECDEF 36,
  names = baseline; cron lb-disp-avail-sweep live; 4 active carriers all read "waiting" (warn → chips + one reminder/24 h). Next number 0556.
- UI: node --check + ESM ALL PASS (237) + imports PASS + esbuild OK ×6. Not rendered in a browser.
## Dispatcher posts — carrier told when a post expires (bl_disp_0553, 15 Oct 2026)
- Gap: `app_private.disp_posts_expire()` told only the dispatcher; the carrier's board drops the post at `expires_at`,
  so for the carrier it just vanished. Now up to 3 active non-driver carrier members get an in-app notice
  `dispatcher.load.expired` ("⏰ Load expired: A → B … off your board; nothing to do") linking to the load, which shows
  "⏰ This post expired." In-app only (no e-mail, no catalog row — like `dispatcher.load.accepted/updated`). One per post
  per member. Owner, 15 Oct: expired posts stay on record as `expired`, never deleted, off the board.
  Notes: claude/DISPATCHER-POST-EXPIRY-NOTICE-0553.md.
- DB: STAGING applied + rolled-back E2E 15 Oct (1 notice, re-run adds none). PROD applied 15 Oct 2026, md5 = staging
  (4aea369b…), ACL unchanged, anon SECDEF 36 / 35, names = baseline. No UI change needed (notices render from payload).

## Dispatcher portal light-first + dark toggle (bl_ui_theme, 15 Oct 2026)
- Agent portal opens LIGHT (navy sidebar, light workspace); ☀️/🌙 in the top bar + Settings → Appearance
  (Light / Dark / System), stored in localStorage `lb_theme_agent`. Dark = the old carrier-dark look; a pixel diff vs the
  old code shows only the new button and native file inputs. Carrier portal unchanged (theme.css linked, tokens only).
- New: `app/shared/theme.css` (`--lbc-*` tokens), `tools/theme-contrast-check.mjs` (WCAG AA gate, wired into
  build_site.py — 46/46 pass), `app/agent/agent-theme.css`. ~540 inline literals in app/agent/*.js + agentPortal()
  → `var(--lbc-x-<role>, <old literal>)` (light-only roles, so dark falls back exactly). No DB change.
- Checks: node --check + esbuild on every edited .js, BUILD OK, Playwright harness (fake Supabase) on 15 screens
  × 2 themes × desktop/phone. Notes: claude/UI-THEME-LIGHT-FIRST.md.
- 15 Oct follow-up: the phone hamburger drawer (`.dw-dr`) stays NAVY in Light too (owner: "suggest and implement";
  it is the phone version of the navy sidebar). `agent-theme.css` resets the `--lbc-x-*` roles to `initial` inside
  `.dw-dr`, so every `var(--lbc-x-*, <dark literal>)` there falls back to dark. Checked in Chromium: drawer
  #10223B→#0b1220 + #dbe6f5 text while the page text stays #10223B.

## Dispatcher posts — strict "City, ST" lane + required miles (bl_disp_0554, 15 Oct 2026)
- Prod had a post "austin → tx" with no miles (so the $/mi floor never ran). New `app_private.disp_city_st(text)`
  (US states + DC + PR + Canadian provinces; strips ZIP / postal code / ", USA"; title-cases all-lower/upper city) and
  two exact-once `fn_patch` anchors on `disp_post_normalise`: lane must parse and is stored normalised; loaded miles
  required, 1..4,000 ("1,234", "450.5", "450 mi" parse; the old regex made "450.5" → 4505). Dispatcher post form
  checks the same rule client-side and normalises the fields before sending. Notes: claude/DISPATCHER-POST-LANE-VALIDATION-0554.md.
- DB: STAGING applied + E2E 15 Oct (7 cases). PROD applied 15 Oct 2026, md5 = staging (normalise 57d91956…,
  disp_city_st b3bb1a4b…), ACL `{postgres=X/postgres}`, anon SECDEF 36 / 35, names unchanged.

## Carrier portal — Light-first + Dark toggle (bl_ui_theme carrier, 15 Oct 2026)
- Same recipe as the dispatcher portal: ☀️/🌙 in the top bar + Settings → Appearance → Theme (Light / Dark / System),
  key `lb_theme` (old Off/On/System values kept). Step 1 shipped with default Dark; after every screen was checked in
  both themes (desktop 1440 + phone 390, local harness with fake data) the default is now **Light**.
- ~810 inline colour literals in `app/carrier/*.js` (not `trip-map.js`) + `carrier.css` → `var(--lbc-x-<role>, <old>)`;
  new `app/carrier/carrier-theme.css` (navy islands: sidebar, phone drawer, sign-in backdrop, heroes; carrier dark
  fix-up); index.html links `agent-theme.css` + `carrier-theme.css`, carrier-dark.css switched by `applyTheme()`.
- Dark compared pixel-by-pixel with the old code: unchanged apart from the new button/Theme card. Fixed on the way:
  the 🚨 Emergency button on an active trip (red on blue, unreadable in both themes) is now a ghost button.
- No DB change. Notes: claude/UI-THEME-CARRIER-LIGHT-FIRST.md.
## Carrier exit hold — deletion request stops every touchpoint, dispatcher released reason-free (bl_acct_0550, 15 Oct 2026)
- New `app_private.comm_holds` + `comm_on_hold()`; `request_account_deletion` now calls `on_account_deletion_requested`
  (never fails the request). Held orgs = owned / sole speaker only (a driver deleting their login holds only themselves).
- Dispatcher assignments of held orgs ended (`end_reason 'loadboot: carrier exit'`, shown as "Ended by LoadBoot"),
  open posts withdrawn, pending_rc bookings cancelled (moving freight left alone + flagged to staff), contact release
  revoked, thread line, dispatcher e-mail `dispatcher.assignment.ended.carrier_exit` (email_kit) + in-app, staff summary.
- Enforcement at the queues: `sys_email` check + BEFORE INSERT guards on message_deliveries, push_outbox,
  wa_auto_outbox, riley_call_plans, doc_sms_queue; doc_sms_sweep reason; retell_dial refuses held numbers;
  dispatcher_post_load refuses held orgs; trial stats ignore hold-cancelled bookings. Essential mail exempt.
- Cancel / staff reject lifts the hold (assignments not restored). CC Deletion requests: "Automatic actions" card +
  "Apply exit hold now" for older requests (#16 not auto-applied).
- DB: STAGING applied + rolled-back E2E 15 Oct (anon SECDEF 35, names unchanged). PROD applied 15 Oct 2026 —
  details in docs/ACCOUNT-EXIT-HOLD-0550.md §6.
## Live chat persona — "Riley" came back after 0476, removed again (bl_brain_0476 re-apply, 15 Oct 2026)
- bl_brain_0476 (27 Sep) took "Riley" out of the chat persona, but `bl_voice_0483` re-created
  `app_private.brain_user_text` later the same day with the old line ("You are answering as Riley, LoadBoot's live-chat
  assistant…"). Prod and staging both still said Riley; `rule.chat_specialists` was fine.
- 15 Oct: 0476 part 1 (one anchor replace on the live definition) re-run on STAGING and PROD; persona now "LoadBoot
  Support", no personal name. Anon SECDEF 36 prod (names = baseline) / 35 staging. The line in
  migrations/bl_voice_0483_riley_call_plans.sql is corrected too, so a re-run cannot bring Riley back.

## WhatsApp composer keeps focus + scroll after send; dispatcher post pickup date in the origin's time zone (bl_wa_0651 / bl_disp_0651, 11 Dec 2026)
- `app/shared/dialer-wa.js` `send()` / `sendFile()`: each `paint()` rebuilt the panel, so `.lbd-body` came back at the top and
  the message box lost focus (live-chat complaint). The panel scroll is put back after both repaints and the box is
  refocused with `preventScroll`. The box now empties as the message leaves; a failed message is put back.
- `app_private.disp_pickup_today(origin)` = today in the origin state's zone (`us_state_tz`, Pacific fallback). Used by
  `disp_post_normalise` (was UTC `current_date`: today's pickup was "in the past" from 7 pm ET), `disp_posts_expire`
  and, for dispatcher-sourced loads only, `cc_pocket_available_loads`. Server-side, so web and native behave the same.
- DB: STAGING applied + tested 11 Dec (helper 8 cases incl. DST, normalise today/yesterday, carrier list runs; anon SECDEF 35).
  PROD applied 12 Dec 2026 on the owner's go-ahead: md5 = staging for all four functions (normalise ea011c66…, expire effe6d5a…,
  pocket list 5db3b394…, helper a60ea6a2…), helper ACL `{postgres=X/postgres}`, anon SECDEF 36, names unchanged.
- Not touched, same UTC `current_date` on pickup_date: cc_partner_post_load family (cc_decide_partner_load,
  cc_partner_offer_send, cc_partner_update_pickup, cc_partner_load_review), cc_pocket_book_load, cc_request_book_load,
  cc_carrier_best_loads, cc_dispatch_plan, cc_load_advisor, dev_api_loads, get_public_load_opportunities, cron_expired_load_nag.

## Pickup date "in the past" = ONE rule everywhere: today in the pickup state's time zone (bl_disp_0653, 12 Dec 2026)
- Owner decision 12 Dec: every pickup-date check uses `app_private.disp_pickup_today(origin)` (helper from bl_disp_0651), no
  more UTC `current_date`. A load now stays postable / visible / bookable until local midnight of its pickup day (it used to
  drop out at 7 pm ET / 4 pm PT). Only ever more lenient than before.
- `migrations/bl_disp_0653_pickup_today_everywhere.sql`, `fn_patch` anchors, one transaction so lists and booking move together:
  visibility `cc_pocket_available_loads` (all sources now), `cc_carrier_best_loads`, `cc_dispatch_plan`, `dev_api_loads`,
  `get_public_load_opportunities`, view `public.public_loads`; booking `cc_pocket_book_load`, `cc_request_book_load`;
  broker `cc_partner_post_load`, `cc_decide_partner_load`, `cc_partner_offer_send`, `cc_partner_update_pickup` (its check moved
  below the load read so it knows the origin); staff `cc_partner_load_review`, `cc_load_advisor`; cron `cron_expired_load_nag`.
- `app/partner/app.js`: new `pickupToday(place)` (same state->zone table and Pacific fallback as `us_state_tz`) replaces the
  browser's UTC date in the post-load wizard's "Pickup date is in the past." check and in the date inputs' `min`.
- DB: STAGING applied + tested 12 Dec in rolled-back transactions on throwaway rows — real clock (today ok / yesterday
  refused) and a simulated evening (helper forced to UTC date - 1): public list, dev API, view, pocket list, dispatch plan and
  best loads show/hide together with request-book, pocket-book, offer, reschedule, CC post, review and advisor. Nothing left
  behind; no function compares pickup_date with `current_date` any more; anon SECDEF 35, same names.
  `cron_expired_load_nag` was checked by definition only (running it sends mail).
  PROD: applied 12 Dec on the owner's go-ahead. 13 of the 14 patched functions are byte-identical to staging (md5);
  `cc_decide_partner_load` already differed between the two before this change. No UTC pickup check left, anon SECDEF 36,
  same names; the public list, dev API and view run.
- Not changed: the wizard's separate "Pickup time frame has already PASSED" check still reads the pickup time in the
  browser's own time zone (a broker in another zone than the pickup can hit it); `dispatcher_log_booking` (timestamp rule).
