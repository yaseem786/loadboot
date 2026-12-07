# Partner portal — copy checklist (before native work)

Source: the web Partner portal, `app/partner/` (`app.js` 5710 lines, `broker-trust.js`, `broker-agents.js`,
`shipper-onboarding.js`, `shipper-trust.js`, `commodities.js`, `tour-content.js`, `index.html`) plus the
`app/shared/` modules it imports. One app serves three kinds of account: broker, shipper and facility.
Broker and shipper both render `brokerDash` (:1891) and branch on `ov.kind`; facility renders `facilityDash` (:5565).
`shipperDash` (:5481) is dead code: `appView` (:5643) never calls it.

Rules used while writing this: a label, field or RPC name appears only if it was read in the code. Anything not read
line by line is marked **(unsure)** here and listed in section 5. Button labels are quoted exactly; emoji and
arrows inside a quote are part of the label as shipped. `app.js` line numbers are written as `:N`.
Native-status notes are deliberately absent.

---

## 0. Before the portal

What a person sees, in order.

| # | Step | Source | Notes |
|---|------|--------|-------|
| 1 | Splash "Partner Portal" | `index.html` | Animated splash; loads `env-config.js`, `native.js`, `iosInstall.js`, `inAppLinks.js`, `playInstall.js`, then module `./app.js`. |
| 2 | Boot | `boot` :5672 | `getSession()`; no session goes to the auth screen. |
| 3 | Sign in / create account | `authScreen` :574 | One screen, two modes. |
| 4 | Two-factor gate | `renderMfaGateP` :5689 | Only if `mfaRequired()` returns a factor. |
| 5 | Role chooser | `choosePartnerType` :728 | Only when `partnerOverview` says "not a partner account". |
| 6 | Overview load | `appView` :5643 | `partnerOverview()`; kind decides the dashboard. |
| 7 | Dashboard | `brokerDash` / `facilityDash` | Banners and gates described in 2.1 and 2.13. |

### 0.1 Sign in / create account (`authScreen` :574)
- Title "Welcome back", sub "Sign in to your partner portal.", main button "Sign in".
- Toggle link: "New partner? " + "Create an account"; in create mode "Already have an account? " + "Sign in".
- Create mode: title "Create your account", sub "Set up your partner account — it’s free.", button "Create account".
- Fields: Email (placeholder `you@company.com`), Password (placeholder `Password`), in create mode "Your name"
  (placeholder `Your full name`).
- Create mode also shows "What kind of partner are you?" with four cards (these are the exact titles and subtitles):
  - "Freight Broker / 3PL" — "Post loads under your own MC authority — brokers, 3PLs and freight forwarders."
  - "Shipper" — "Request freight, get it moved, and track shipments."
  - "Facility / Warehouse" — "Schedule dock appointments and manage check-ins."
  - "Broker Agent" — "Post under the brokerage you work for — they confirm you with one click."
- Validation messages, in order:
  - "Enter your email and password."
  - "Enter your name." (create only)
  - "Pick whether you are a broker, broker agent, shipper or facility." (create only)
  - "Use at least 8 characters for your password." (create only)
- Busy labels: "Signing in…" / "Creating…".
- Create success (no session yet): "✓ Account created! We emailed a confirmation link to <email>. Click it (check spam too),
  then sign in here." The screen then flips to sign-in mode.
- Already registered email: "That email already has a LoadBoot account. Sign in below with your password."
- Confirmation-mail failure: "We could not send the confirmation email just now. Check the address and try again in a
  minute — or tap chat and we’ll help."
- "Forgot password?" button: needs an email typed first, else "Type your email above first, then tap “Forgot password?”."
  Success: "✓ Password-reset link sent to <email> — check your inbox (and spam)." Failure fallback: "Could not send the reset email."
- Footer links: "Are you a carrier? →" (`/app/carrier/`), "Staff? Command Center →" (`/app/command-center/`). Terms line under the button **(unsure of exact wording)**.
- Auth calls: `signUp`, `signInWithPassword`, `resetPassword` from `shared/session.js` (Supabase auth, not `rpc`). The agent kind sends
  different sign-up metadata (:65) **(unsure of the exact keys)**.
- A right-hand marketing panel with mock toasts (e.g. "✓ Booked — TRUCKING ENTERPRISE · other offers auto-closed",
  "📍 GPS tracking on — arrive/depart recorded as proof") is drawn on desktop (:700-720).

### 0.2 Two-factor gate (`renderMfaGateP` :5689)
- Title "🔐 Two-factor check"; sub "This account is protected with 2FA. Enter the code from your authenticator app."
- Field: 6-digit code (placeholder `6-digit code`, `maxlength 6`, one-time-code). Button "Verify" / "Verifying…".
- Errors: "Enter the 6-digit code from your authenticator app." / server message / "Wrong code — try again."
- Second button: "Use a different account" (signs out and reloads). Enter key submits.
- Calls: `mfaRequired`, `mfaVerify(factorId, code)`.

### 0.3 Role chooser (`choosePartnerType` :728)
- Title "Welcome to LoadBoot"; sub "What kind of partner are you? You can set up more later."
- Same four cards as 0.1. Fields: "Company name" (placeholder `Company name`); broker shows "MC number (e.g. 123456)";
  agent shows "Brokerage MC number", "Brokerage legal name", "Their compliance / ops email (optional)".
- Button "Continue"; busy labels "Checking FMCSA…", "Setting up…"; second chance button "Continue anyway →".
- Messages: "Pick what type of partner you are." / "Enter your company name." /
  "Enter your MC number — brokers need active authority to post loads." /
  "That MC number is too long — it is at most 8 digits." /
  "FMCSA has no record for MC-<n> yet. New authority can take weeks to appear in their index, so this may be fine — check
  the number, then press Continue again and we will verify it dur…" (full tail not read) /
  "Enter the MC number of the brokerage you post for." / "Enter the brokerage legal name." /
  fallback "Could not set up your account."
- Footer: "Sign out" link.
- Calls: `fmcsaVerify` (pre-check), `partnerRegister(kind, company, mc)` (`cc_partner_register`), then `kickoffScreening`
  (`broker-trust.js` :646) which starts the FMCSA screen, then `appView`.
- If `partnerOverview` fails for any other reason: title "Could not load", sub "Please refresh and try again.", button "Retry".

### 0.4 Pending, blocked, suspended
- There is **no dedicated blocked or suspended screen** in `app.js`. The equivalents are banners and gates inside the dashboard
  (see `obHero` in 2.1 and the packet gate in 2.12). A true account suspension may be enforced server-side **(unsure)**.

### 0.5 Agreements
- Brokers/shippers: the master agreement is accepted from the Documents / Verification page (2.12) via `currentAgreement` and
  `acceptAgreement`; button "Accept agreement (recorded once)" (:4711).
- Shippers on the two-lane flow sign per-kind agreements in `shipper-onboarding.js` (2.12).

### 0.6 Boot order after sign-in (`boot` :5672)
1. `mountOfflineBanner`, `initInstallPrompt`, `ensurePushHealthy('Partner portal')`.
2. Device key stored in `localStorage.lb_device_key`; `deviceSeen(key, …)` reports the device.
3. `showWhatsNew([...])` with four lines: "Post-a-load now auto-saves a draft as you type", "Delete account, push notifications,
   help center and legal — new on the Account page", "Forgot-password link on the sign-in screen", "Pull down on any page to refresh".
4. `mfaRequired()` gate. 5. `getUser()`. 6. `appView(user)`: silent `claimPendingReferral(localStorage.lb_ref)`, then `partnerOverview()`.
- Auth watcher (:5659): after a real sign-out the page reloads.

---

## 1. Shell and navigation

- Routing is by hash (`#dashboard`, `#loads`, …) through `bgo(id)` :5328 and the `BNAV` array :4717. An unknown hash falls back to
  `dashboard`. `#post` opens the post-load wizard on the dashboard.
- Rendering: `brender` :5268; sidebar built with `mountSideRail`; phone bottom bar and a "☰" drawer (:4931-5000);
  floating "Post" button (`cp-fab`, label "Post", :4955). Top title `bTitle` starts as "Dashboard".
- Nav items (id, label), in order:
  1. `dashboard` "Dashboard"
  2. `loads` "My Loads"
  3. `claims` "Claims"
  4. `requests` "Requests"
  5. `carriers` "Carriers"
  6. `brokers` "Brokers" — **shipper on the two-lane flow only** (`shipV2(ov)`: shipper with `ov.shipper_stage`)
  7. `rates` "Market Rates"
  8. `network` "Network"
  9. `agents` "Agents & team" — **broker only**
  10. `onboarding` — label is "Verification" when `shipV2(ov)`, otherwise "Documents"
  11. `invoices` "Invoices"
  12. `developers` "API & Keys"
  13. `account` — present in `PAGES`; its nav label was not read (**unsure**; it is the page the phone bar and drawer reach).
- Pull to refresh (`attachPullToRefresh`), page skeletons (`showSkeleton`), haptics (`haptic`).
- Notification bell `notifBell` :829: panel title "Notifications", loading text "Loading…", per-item "Mark read", plus a
  mark-all control (label **unsure**). Calls: `partnerNotifications`, `partnerMarkNotificationRead`,
  `partnerMarkAllNotificationsRead`.
- Tab badges `refreshTabBadges9` :5357 refresh every 120 000 ms (`setInterval`). Badge sources not itemised (**unsure**).
- Side rail has a "Sign out" button (`cp-side-out`, :5370); the drawer also has a sign-out item (:4986); the shell header
  has a "Sign out" button (:894).
- Header extras: `chatWidget` (live chat), `waSupport` (WhatsApp support button following the contact switch), `brandLogo`.
- Guided tour: `tourBoot` :5400, content `tour-content.js` (`PARTNER_TOUR`), progress in `localStorage lb_tour.partner.v1`;
  `mountHelp` floating "?" help. Tour steps use `data-tour` attributes (`rates`, `packet`, …). Step text not read (**unsure**).
- Agent mode: when `isMyOrgAgent()` is true a slim workspace replaces this nav (:5415+). Minimise control "✕ Minimize".
  Contents of the agent workspace beyond that are **(unsure)**.
- Facility kind has no tab nav (2.13).

---

## 2. Screens

Kind notes appear inside each screen. "B" = broker, "S" = shipper, "F" = facility.

### 2.1 Dashboard (`brender` dashboard, section builders :5045-5190)
- Hero state card `obHero` (:4728-4778) shows one of these, chosen top-down (title text as shipped):
  - Approved: "Approved — load posting is unlocked" (🎉).
  - Hold: "Your account is on hold" (⛔) — with a "Before your account can go further, our team needs to confirm a few…" body.
  - S two-lane verified: "Verified — …" (✅); S unverified: "Verify your company to start shipping" (📋).
  - B authority failed: "New posting is paused —…" (⛔); B authority stale: "We could not re-confirm…" (🕐).
  - B cleared to post: "Cleared to post — verification lifts your limits" (🛡).
  - Under review: "Onboarding under review" (⏳), "<n> item(s) with our team — …".
  - Default: "Finish onboarding to start posting" (📋), "A few required items are still missing — the guided…".
  - Buttons seen in these cards: "Fix now →" (goes to `onboarding`), "Go to dashboard →", "Run FMCSA screen →".
- B also mounts the trust block `mountBrokerTrust` (see 2.15) at the top of the dashboard.
- S also shows the lane card `shipperLaneCard` (see 2.12) **(placement unsure)**.
- Post-a-load promo row: "Post a load" with button "Start →" (:5043-5047). Opens the wizard (2.2).
- KPI cards (`kpiCard`): "Loads submitted" (sub "all time"), "Open" ("awaiting dispatch"), "Posted" ("on the board").
- Loads strip: "Live on board", "Booked / in transit", "Delivered", "Total loads".
- Network strip (:5162): "Browse carriers →"; stats "Verified carriers", "Trucks in network", "Loads delivered" (from the
  carrier network header, 2.5).
- Activity panel `bdActivity` ("Loading…" then rows) **(row wording unsure)**.
- Rating prompt (:5288): after a delivered trip not yet rated (`localStorage lb:rated:<trip_id>`), a card with stars, a "Not now"
  close (title attribute), and "Submit rating" (`rateCounterparty`).
- Calls: `partnerOverview`, `partnerTrustStatus`, `partnerShipperStatus`, `partnerMyLoads`, `partnerRateableTrips`,
  `partnerCarrierDirectory`, `partnerCarrierCapacity`.

### 2.2 Post a load wizard (inside `brokerDash`, `renderStep` ~:2290-3060; card head "Post a load" :3055)
Five steps: `STEPS = ['Lane', 'Schedule', 'Equipment & commodity', 'Requirements', 'Review']` (:1914).
Header "Step <n> of 5 — <name>". Buttons "Back", "Next", last step "Submit load"; if a duplicate was detected "Submit anyway".
- Draft: auto-saved to `localStorage lb_pl_draft` (volatile keys stripped); cleared on submit. Billing details remembered in
  `localStorage lb:billing` (`bn`, `be`, `bp`).
- Step 1 Lane — pickup and delivery: street, city, state, ZIP, with `attachAddressSuggest` / `geocodeExact` pins; sections
  headed "Pickup facility", "Delivery facility", "Lane". Optional extra stops (each with street, city, state, date, FCFS or
  appointment). Agent orgs must also name the load source (source type, source company, source email).
  Messages: "pickup street address", "pickup city", "pickup state (2 letters)", "pickup ZIP (5 digits)", same four for
  delivery, "load source type (agent posts must name the source)", "source company name", "source email",
  "extra stop <n> pin (pick a suggestion or complete the address)", "extra stop <n> city", "extra stop <n> state (2 letters)"
  — shown as "Required: …." Also "🚫 One of your extra stops is far OFF this lane — the route balloons past what any carrier
  runs as one trip. Remove that stop (post it as its own load) to continue."
  Route data: `geoFetch` (OSRM and Photon through the geo edge function).
- Step 2 Schedule: pickup scheduling (FCFS or Appointment), pickup date, FCFS window from/to (stored as `HH:MM–HH:MM`) or
  appointment time; same for delivery; extra stops have date and window or time.
  Messages: "pickup scheduling (FCFS or appointment)", "pickup date", "pickup FCFS window (from & to)",
  "pickup appointment time", "delivery scheduling (FCFS or appointment)", "delivery date", "delivery FCFS window (from & to)",
  "delivery appointment time", "extra stop <n> date / appointment time / FCFS window"; plus
  "Pickup date is in the past.", "Pickup time frame has already PASSED — it’s …",
  "Pickup window: “to” must be after “from”.", "Delivery date cannot be before the pickup date.",
  "Delivery time frame must be in the FUTURE of the pickup time frame — fix the delivery date/time.",
  "Delivery window: “to” must be after “from”.", "Not possible for one driver: ~…" (hours-of-service feasibility check),
  "🏁 Final delivery is too early for this multi-stop run: after serving …".
- Step 3 Equipment & commodity: equipment choice (quick link "Reefer"; extra-equipment toggles `alt_equipment`), weight, rate,
  commodity (`lookupCommodity` / `suggestCommodities` from `commodities.js`), reefer temperature, loading methods.
  Messages: "weight", "rate", "rate is $x/mi — BELOW the industry minimum $y/mi for <equipment>. Carriers will not book it and i…",
  "reefer temperature", "pickup loading method", "delivery unloading method", and direct-carrier checks
  "🎯 <carrier> does NOT run <equipment> (their fleet: …) — change equipment or press “✕ Remove target” above".
  Rate help: `laneRate`, `marketRpm`.
- Step 4 Requirements: optional services ("Optional services for this load"; lumper "Lumpers load/unload (fee)", "Driver assists
  (load/unload)"), "Hazmat? (required)" select ("No — not hazmat" and a yes option), hazmat UN number (4 digits), hazard class (1–9),
  proper shipping name, accessorial rates (detention rate, free hours, layover rate, TONU rate, lumper policy, driver assist rate),
  appointment required, tracking required. Policy links: Detention, TONU, Layover, Lumper, Driver assist, FCFS
  (`/detention-pay-policy.html`, `/tonu-policy.html`, `/layover-policy.html`, `/lumper-policy.html`,
  `/driver-assist-policy.html`, `/fcfs-policy.html`). Checkboxes: accessorial terms
  (S: "agree the accessorial terms apply (checkbox)"; B: "agree to the LoadBoot standard accessorial rates (checkbox)"),
  extra-service rates, "Emergency Rescheduling Policy" (`/emergency-rescheduling-policy.html`).
  Messages: "Required before posting: …." with items "hazmat declaration (yes/no)", "a lumper policy that covers the lumper —
  you marked a lumper stop, so “Not covered” is not allowed", "Emergency Rescheduling Policy acceptance (required)".
  Billing fields (`doc_bn`, `doc_be`, `doc_bp`) are collected here for the invoice **(labels unsure)**.
  S: cargo value required (**unsure of the exact label**). B: brokerage picker when the org holds more than one brokerage **(unsure)**.
- Step 5 Review: "READY TO POST — FINAL CHECK" summary card, then "Submit load".
- Duplicate guard: "Possible duplicate in the last 24h. Press “Submit anyway” to proceed." and button
  "This is a DIFFEREN…" (full label not read; sets `__dup_ack`).
- Success: "✓ Load submitted". Then `postSimilar` (:3067) and quick repost are available from the list (2.3).
- Calls: `partnerSubmitLoad` (B and S share it; the S two-lane flow may also use `shipperPostLoad` **(unsure which path)**),
  `partnerEligibleCarriers`, `ccLoadStops`, `laneRate`, `marketRpm`, `rateStandards`.

### 2.3 My Loads (`loadList` :3144)
- Search box: "🔎 Search origin, destination, ref, carrier…". Progress steps per load: Submitted, Posted, Booked, Delivered.
- Per-load buttons (exact): "🛰 Track live", "🔓 Carrier packet", "🔒 Packet after booking", "🎯 Offer to specific carriers",
  "⏰ Update pickup time", "📄 Open Docs — sign the rate confirmation", "⚡ Quick repost", "⧉ Post similar",
  "Save changes" (edit), "Send change request", "Decline" (booking request), "Review →" (orange row button).
- Edit form fields include "Rate ($)", "Weight (lbs)", "Notes", and a change request box with placeholder
  "What needs to change? (rate, dates, address…)".
- Toast on booking: "✓ Booked to <carrier>…".
- Popups: reschedule `openReschedule` :222 (button "Update & re-activate"), cancel/delete `openCancelLoadModal` :348
  (buttons "Delete load", "Keep load"; label "Reason"), cancellation history `openCancellationHistory` :466
  ("Loading cancellation history…"), claim review `openClaimReviewSheet` :408, offer picker `openOfferPicker` :3573
  ("Loading your verified carrier network…", "This load is still with dispatch", "No eligible carriers for this load yet",
  "No carriers match the filters."), carrier packet `openCarrierPacket` :3525
  ("Locked — unlocks the moment a carrier accepts"), full carrier profile `openCarrierFullProfile` :3383.
- Note (code inconsistency): here a booking request is declined with action `'decline'`; the Requests card (2.4) uses `'reject'`.
- Calls: `partnerMyLoads`, `partnerLoadFull`, `partnerUpdateLoad`, `partnerLoadChangeRequest`, `partnerCancelLoad`,
  `partnerLoadCancellations`, `partnerUpdatePickup`, `loadPickupStatus`, `partnerOfferSend`, `partnerOfferWithdraw`,
  `partnerExtendOffer`, `partnerEligibleCarriers`, `partnerEligibleDetail`, `decideBookRequest`, `partnerCarrierPacket`.

### 2.4 Requests (`bookRequestsCard` :1780; B adds `shipmentInboxCard` :4325)
- S: only `bookRequestsCard`. B: `bookRequestsCard` plus "Shipper requests (assigned to you)".
- Book requests: loading text "Loading…"; per row buttons "Approve & book" and "Decline" (calls `decide('reject')`); the
  approve popup has a "✍ Sign & book" button and "Loading carrier packet…".
- Shipper requests card (B): shows shipments assigned to the broker; actions through `brokerClaimShipment`,
  `brokerQuoteShipment`, `brokerTenderShipment` (labels **unsure**). Stages `requested, quoted, booked, in_transit, delivered`
  = "Requested", "Quoted", "Booked", "Moving", "Delivered".
- Calls: `bookRequestsQueue`, `decideBookRequest`, `bookRequestCarrierPacket`, `brokerShipmentInbox`, `brokerClaimShipment`,
  `brokerQuoteShipment`, `brokerTenderShipment`, `shipperMyShipments`.

### 2.5 Carriers (`brokerCarriersPage` :1437)
- Network header: "LoadBoot Carrier Network" with counters "Verified carriers", "Trucks in network", "Loads delivered".
- Filters: search "Search carriers by name, DOT, MC, equipment, lane or home base…" and lane box "Pickup / delivery state or city…".
- Card buttons: "View full profile", "🎯 Post a load to this carrier", "🚚 All trucks booked" (disabled), tab chips
  "🛡 Live FMCSA profile", "☢ HAZMAT", "⭐ Reviews", "👥 Team", "📦 Carrier packet 🔒".
- Locked packet text: "Locked — unlocks once you start a deal with this carrier", "WHAT YOU RECEIVE ON ACCEPTANCE".
- Popup `openCarrierPacketPreview` :1418; "Loading live FMCSA profile…", "Loading reviews…". FMCSA block via `renderFmcsaOnly`.
- Calls: `partnerCarrierDirectory`, `partnerCarrierCapacity`, `partnerCarrierReviews`, `partnerCarrierPacket`.

### 2.6 Brokers (S two-lane only; `shipperBrokersPage` shipper-onboarding.js :547)
- Lists verified brokers the shipper can tender to. Buttons seen: "Send tender →", "Send tender to <broker>",
  "Post a load →", "Post to verified carriers today". Empty state text **(unsure)**.
- Call: `shipperBrokers`; posting hands back through the `onPost` callback (`window.__lbOpenPost`).

### 2.7 Market Rates
- `renderMarketWidget` from `shared/market-widget.js`, wrapped with `data-tour="rates"`. Contents of the widget not read (**unsure**).

### 2.8 Network (`approvedPartnersCard` :1758, `ratingCard` :1284, `referralCard` :1323)
- Approved partners: "Loading…" then a list from `myApprovedPartners`.
- Ratings: head "Ratings", "No ratings yet", "Rate the carrier on your delivered trips:" and star pickers (`rateCounterparty`, `myRating`,
  `partnerRateableTrips`).
- Referral program: head "Referral program"; states "Checking…", "The referral program is not active yet — it is coming soon.";
  buttons "Copy my link", "Link referrer". Calls: `myReferral`, `claimReferral`.

### 2.9 Agents & team (B only; `broker-agents.js`, `mountBrokerAgents`)
- Mounted lazily on first visit into `#bd-agents`. Block "How it works", "Loading…".
- Agent request rows: "✓ Approve", "Decline", "Revoke access". Invites: field "agent@yourbrokerage.com", "Name (optional)",
  button "Send invite →"; pending invites have "Cancel invite".
- Calls: `partnerAgentsList`, `partnerAgentDecide`, `partnerAgentInvite`, `partnerAgentInviteRevoke`.
  Agent-side calls `partnerAgentDeclare`, `partnerAgentParentRemove`, `partnerAgentParentResend` are used from the broker trust
  block (2.15).

### 2.10 Invoices (`carrierInvoicesCard` :950, `payablesCard` :4785, `invoicesCard` :1015)
- Carrier invoices: head "Carrier invoices — per trip".
- Payables: head "Payables — money you owe carriers"; per trip a remit popup ("Loading payee details…") with the button
  "I paid the trip total — submit ONE receipt"; helper `payRailBlock` :89 renders payment rails; "I have paid — submit receipt"
  (:114). Calls: `payDueItems`, `payInstructions`, `payMarkSent`, `payTripMarkSent`, `getPaymentInstructions`.
- My invoices (LoadBoot billing): "Loading…", rows with "Preview" and a payment form button "Submit payment report".
  **S sees no LoadBoot billing section** (**unsure how it is hidden**). Calls: `partnerMyInvoices`, `partnerSubmitInvoicePayment`.
- Print: `printExecutedRateCon` :4008 via `openPrintable`.

### 2.11 API & Keys (`developersView` :5207)
- Intro card "Post loads from your own system" with a link to `https://loadboot.com/api.html`.
- "Your API keys" list ("Loading your keys…") with "Revoke". "Create a key" form: scopes "Read loads (always on)" and "Post loads";
  button "Create key". One-time reveal: "Copy this key now — we cannot show it again" with a copy button.
- Calls: `listApiKeys`, `createApiKey`, `revokeApiKey`.

### 2.12 Documents (B) / Verification (S two-lane)
**B and non-two-lane S: `brokerOnboardingWizard` :4573** (card head uses `window.__lbKindLabel`, "Broker" or "Shipper").
- Four steps: "Company", "Authority & legal", "Documents", "Review & submit". Buttons "Save & continue →", "Go to dashboard →",
  "Track on dashboard →".
- Items come from `myOnboardingPacket`; the item list is kind-aware (`PACKET_SPEC` :489, `PACKET_RULES`, `PACKET_FMT` :489-531).
  Submit through `openPacketSubmit` :532 (button "Submit") and `onboardingSubmitItem`. Upload through `uploadDocument(file, category)`.
- Document rows `packetDocRow` :4534; executed agreement printing `printExecutedAgreementDoc` :4447; sign popup
  `openBrokerAgreementSign` :4486 (placeholder "Type your full legal name to SIGN", buttons "Sign & submit", "Done");
  W-9 popup `openBrokerW9` :4380 (labels "Legal name", "Business name", "Federal tax classification",
  "LLC tax classification (C / S / P)", "Select the LLC tax letter…", "Address", "TIN (EIN / SSN)", "Signature",
  button "⬇ Download executed W-9", "Done"; PDF via `printExecutedW9`).
- Master agreement block: "Accept agreement (recorded once)" (`currentAgreement`, `acceptAgreement`).
- `packetAgreementCards` :4680 (heads "Industry onboarding packet", "Master agreement") is defined but apparently unused.
- Docs card for loads `brokerDocs` :4106: "Loading checklist…", "Submit", "Required: …" (checklist items). Calls `loadChecklist`,
  `partnerChecklistSubmit`.
- Packet copies: `requestPacketCopies`.

**S two-lane: `shipperVerificationPage` (shipper-onboarding.js :428)**
- Hero with two lanes (direct and broker) and a progress bar; lane card `shipperLaneCard` :495.
- Seven collapsible sections: A "Company identity", B "Billing & credit", C "Agreements", D "Cargo & liability",
  E "Special freight" (only when the cargo needs it), F "Pickup & delivery locations", G "Acknowledgements".
- Item pills: "Done ✓", "Waived", "In review", "Fix needed", "Coming soon", "Expired", "To do". Buttons "Start", "Save", "Saved ✓".
- Forms (keys match `app_private.shipper_validate`), field labels as shipped:
  - `legal_entity`: "Legal company name", "Doing business as (optional)", "EIN (Federal tax ID)", "Entity type" (LLC, Corporation,
    S corporation, Partnership, Sole proprietor, Nonprofit…), "State of formation", "State entity / file number".
  - `physical_address`: "Street address" (no PO box), "City", "State", "ZIP code", "Mailing address is the same" (Yes/No),
    "Mailing address (if different)".
  - `authorized_signer`: "Full name", "Title", "Direct phone" (receives a one-time code), "Company email".
  - `payment_terms`: "Your payment terms" (Quick pay (within 7 days), Net 15, Net 30, Net 45, Net 60).
  - `billing_instructions`: "Email where invoices go", "Documents that must come with an invoice" (Rate agreement, Signed BOL,
    Proof of delivery, PO number on invoice, lumper…), "Supplier / AP portal (optional)", "Anything else about invoicing (optional)".
  - `ap_contact`: "AP contact name", "AP phone", "AP email".
  - `credit_application`: "Years in business", "Loads per month (approx.)", "D-U-N-S number (optional)",
    "Trade references (at least two)" (Company / Contact / Phone or email, "+ Add reference"), "Bank reference (optional)".
  - `cargo_profile`: "What you ship" (29 commodity chips), "If "Other", describe it", "Equipment you need" (16 chips),
    "Typical cargo value per load ($)", "Maximum cargo value per load ($)", "Temperature-controlled freight",
    "Needs a food-grade trailer", "Includes hazardous materials".
  - `insurance_requirements`: "Minimum cargo insurance you require ($)", "Minimum auto liability you require ($)".
  - `declared_value_policy`: "Liability basis" (Full value / Released value), "Released value amount ($) — only for released value",
    "Released value basis" (Per lb / Per shipment).
  - `claims_contact`: "Claims contact name", "Claims phone", "Claims email".
  - `hazmat`: "24-hour emergency response phone", "Emergency contact or service name", "PHMSA hazmat registration",
    "PHMSA registration number (if registered)", "We provide proper hazmat shipping papers with every load",
    "Our hazmat employees are trained (49 CFR 172.704)".
  - `food_sanitary`: "Temperature requirement", "Trailer must be pre-cooled", "Trailer cleaning / washout requirement",
    "Prior-cargo restrictions", "These requirements go to the carrier in writing with each load".
  - `high_value`: "Cargo cover a carrier must carry for these loads ($)", "Live tracking is required on high-value loads",
    "Extra security (optional)".
  - Acknowledgements G: `ack_non_coercion`, `ack_accurate_declarations`, `ack_direct_choice` (full text in `ACK_TEXT`, not copied here).
- Agreements (C): view text, type name and title, consent, "Sign <name>"; after signing "Signed by …" and
  "Signed ✓ — a copy stays in your account." Calls `shipperAgreement`, `shipperAgreementSign`, `shipperAgreementCopy`.
- Documents: upload row (message "Choose the file first."), `Signed BOL` is one required-doc option.
- Facilities (F): "Add a location" / "Add locations", form "Save location", archive. Calls `shipperFacilities`,
  `shipperFacilitySave`, `shipperFacilityArchive` (the facility form fields were **not read**).
- Phone check: "Send me a code" / "Send me a code →", code confirm (`shipperPhoneCodeSend`, `shipperCodeVerify`).
- Other S verification calls: `shipperOnboarding`, `shipperItemSave(key, data, confirm)`, `partnerShipperCompanyEmail`, `partnerShipperVerify`.
- Shipper trust block `mountShipperTrust` (shipper-trust.js :73): "Send me a code →", "Posting is on hold", "Open the packet (…)";
  `shipperBadge` :26. Full text **(unsure)**.

### 2.13 Account (`accountCard` :1257, `securityCard` :1097, `pnotifCard` :1199, `phelpCard` :1214, `plegalCard` :1219, `pdeleteCard` :1231)
- Account & company: head "Account & company"; save button "Save changes". Fields (from `partnerUpdateProfile`): company, contact
  name, phone, email, address (and any more — labels **unsure**). Avatar/logo via `mountAvatarEditor`; logos live in the public
  bucket `org-logos`.
- Security — email & password: head "Security — email & password"; buttons "Change email", "Send password-reset email"
  (failure text "Could not send — try later"), 2FA enrol with "Activate 2FA" (`mfaEnrollTotp`, `mfaVerify`, `mfaUnenroll`,
  `mfaListFactors`), sign out of all devices (`signOutEverywhere`, label **unsure**), and a "Devices" list (`myDevices`; this
  device is matched by `lb_device_key`).
- Notifications card: one toggle button whose label starts as "…" (push on/off; `enablePush`, `disablePush`, `isPushEnabled`,
  `pushSupported`). Exact on/off labels **unsure**.
- Help: `phelpCard` with `renderFaq(PARTNER_FAQ)` **(wording unsure)**.
- Legal: links "Privacy policy" (`/privacy.html`), "Terms of service" (`/terms.html`), button "Sign out".
- Delete account: `pdeleteCard`; button "Delete my account"; also a cancel-deletion button (label **unsure**) when a deletion is pending.
  Calls `requestAccountDeletion`, `cancelAccountDeletion`, `myAccountDeletionStatus`.
- Profile load: `partnerGetProfile`.

### 2.14 Claims (`claimsCard` :4212)
- Head "💰 Claims on your loads". Empty: "No claims filed on your loads."
- Detail: timeline (left border blue), "GPS evidence — recorded on scene", "No dwell events recorded.", payment box with
  "I have paid — submit receipt" (:4287). Review sheet `openClaimReviewSheet` :408 (button "Submit"). Escalation `claimEscalate`.
- Calls: `partnerClaims`, `partnerReviewClaim`, `claimEscalate`, `payInstructions`, `payMarkSent`.

### 2.15 Broker trust block (`broker-trust.js`, `mountBrokerTrust` :585; B only, on the dashboard)
- Polls every 5 s while a step is waiting, 20 s otherwise. Cards: `authorityCard`, `screenCard`, `voiceOtpBlock`, `companyBlock`,
  `identityCard`, `agentCard`, `agreementCard`, `allowanceCard`. Tiers named in `TIER_LABEL` (names **not read**).
- Strings seen: "Pick the one that matches you.", "🏢 I hold my own broker MC", "🤝 I’m an agent of a brokerage",
  "MC number — e.g. 1234567", "USDOT", "✓ Broker authority active on FMCSA — bond on file", "I’m an agent →",
  "📞 Automated call — no waiting on anyone at LoadBoot", "6-digit code from the call", "Confirm code →",
  "📞 We’re confirming with your company", "Company main phone line", "Your direct number / extension (optional)",
  "Company website", "Best time to reach you (optional)", "Confirm through my company →", "🏢 Confirm through your company",
  "Resend the email", "6-digit code", "Re-check FMCSA →", "Ask FMCSA", "Resend email", "Re-check FMCSA", "📬 Verify by hand",
  "↻ Check again now", "Screen it instead →", "Post a load →", "Step 4 · lifts the limit", "Brokerage MC number",
  "Brokerage legal name", "Their ops email on the company domain (optional)".
  Status chips: "⏳ waiting for their code", "✕ did not pass", "FMCSA gave no clear answer", "✕ said you are not their agent".
  Support address shown: hello@loadboot.com.
- Calls: `partnerTrustStatus`, `partnerBrokerScreen`, `partnerVerifyCall`, `partnerVerifyCode`, `partnerIdentityCompanyRequest`,
  `partnerIdentityResend`, `partnerAgentDeclare`, `partnerAgentParentRemove`, `partnerAgentParentResend`, `fmcsaVerify`.

### 2.16 Live tracker (`openLoadTracker` :3750; popup from "🛰 Track live")
- "Connecting to the live feed…", map via `lbLeaflet` :3738 (Leaflet), "💬 Chat with dispatch", "🔓 Carrier packet".
- Polling `partnerTrackLoad` (no realtime channel is used anywhere in `app.js`). Details **(unsure)**.

### 2.17 Facility portal (`facilityDash` :5565; F only)
- Tiles: "Today" (appointments), "Upcoming" (scheduled), "Checked in" (on site now).
- Form head "New dock appointment": Direction (Inbound, Outbound), Start, End (both datetime-local), Dock ("Dock / door"),
  Carrier ("Carrier name"), Reference ("Reference / PO"), Notes ("Notes (optional)"); button "Schedule appointment".
- List with row buttons "✓ Check in" and "✓ Complete"; card "This week".
- Calls: `partnerAppointments(100)`, `partnerCreateAppointment`, `partnerSetAppointmentStatus`.

---

## 3. Across the whole portal

- **Toasts:** `pToast(msg, { kind })` :318. The browser `alert()` is shadowed into a toast (:317), so every `alert('…')` in the code
  is a toast in the portal. Kinds seen: `ok`, `error`.
- **Popups:** the portal's own `openModal` :186 (not the shared `openDrawer`). Centred, sticky header, scroll-locked with `lockPage`
  / `unlockPage`; back-button layers use `pushLayer` / `popLayer` from `backnav.js`. (CLAUDE.md §8 wants `openDrawer`; this app
  does not follow that.)
- **Formatting helpers:** `money`, `kv`, `stars`, `kpiCard`, `icon` live in `app.js`; `h()` is the DOM builder; `mount(root, node)`.
  Print documents through `openPrintable`.
- **Loading text:** "Loading…" / "Loading…" appears in every list card; `lb-state lb-loading` blocks in tables.
- **Demo / training isolation:** nothing in `app.js` mentions `is_demo` or `play.*` accounts (searched, not found). Isolation is
  server-side inside the RPCs (**unsure**).
- **Contact line:** the portal never prints a phone number itself. WhatsApp support comes from `waSupport.js` via
  `lb_contact_channel`; the only address shown is hello@loadboot.com in `broker-trust.js`.
- **Permissions and kind rules:**
  - Brokers: Agents & team tab; Requests shows book requests plus shipper requests; trust tiers from `partner_trust_status`;
    rate-card terms are a floor.
  - Shippers: no Agents tab; Requests shows book requests only; two-lane UI (Brokers tab, Verification) only with `shipper_stage`;
    rate-card terms are defaults; cargo value required; no LoadBoot billing.
  - Agents (`isMyOrgAgent()`): slim workspace; every post names its source.
  - Facility: separate small UI.
- **Storage:** bucket `org-logos` (public, `getPublicUrl`); documents through `uploadDocument` and `signedDocumentUrl`
  (`shared/storage.js`).
- **Realtime:** none. Polling: trust block 5 s / 20 s, tab badges 120 s, live tracker poll (interval **unsure**), a 1 s countdown tick at :3302.
- **localStorage keys:** `lb_last_portal`, `lb_device_key`, `lb_ref`, `lb_pl_draft`, `lb:billing`, `lb:rated:<trip_id>`,
  `lb_tour.partner.v1`.
- **Service worker / install:** `registerAppSW`, `initInstallPrompt`, `initBackNav`, `initTelemetry`.
- **Push:** `enablePush`, `disablePush`, `isPushEnabled`, `pushSupported`, `ensurePushHealthy`, `setAppBadge`.

---

## 4. Size

- Screens in section 2: 17 (2.1 to 2.17), plus 3 pre-portal screens (0.1 to 0.3). Of the 17, 2.6 and the S half of 2.12 are shipper-only,
  2.9 and 2.15 broker-only, 2.17 facility-only.
- Multi-step wizards: 2 (Post a load, 5 steps; broker Documents wizard, 4 steps), plus the shipper Verification page (7 sections).
- Forms (counted from this file): sign in/create, role chooser, 2FA, load edit, change request, cancel load, reschedule, offer rate,
  W-9, agreement sign, post-load wizard, 14 shipper verification item forms, facility location, appointment, account, API key create,
  referral, rating, claim review, invoice payment. About 35 in all (approximate).
- Distinct RPC wrappers with a named server function, found by grep of `app/shared/api.js` against calls in the five partner
  files: **103**. Two more wrappers do not map to a single `rpc('…')` line: `fmcsaVerify` (api.js :1487) and `isFlagEnabled` (api.js :55).
  The `shipperPostLoad` wrapper (`cc_shipper_post_load`) exists in `api.js`; whether any partner file calls it is **unsure**.
- Auth calls (not RPC): `signUp`, `signInWithPassword`, `signOut`, `resetPassword`, `updateEmail`, `mfaListFactors`, `mfaEnrollTotp`,
  `mfaVerify`, `mfaUnenroll`, `mfaRequired`, `signOutEverywhere`, `getSession`, `getUser`, `onAuthChange`.
- Server function names behind the 103 wrappers: acceptAgreement `cc_accept_agreement`, bookRequestCarrierPacket
  `cc_book_request_carrier_packet`, bookRequestsQueue `cc_book_requests_queue`, brokerClaimShipment `cc_broker_claim_shipment`,
  brokerQuoteShipment `cc_broker_quote_shipment`, brokerShipmentInbox `cc_broker_shipment_inbox`, brokerTenderShipment
  `cc_broker_tender_shipment`, cancelAccountDeletion `cancel_account_deletion`, ccLoadStops `cc_load_stops`, claimEscalate
  `cc_claim_escalate`, claimPendingReferral `claim_pending_referral`, claimReferral `cc_claim_referral`, createApiKey
  `cc_create_api_key`, currentAgreement `cc_current_agreement`, decideBookRequest `cc_decide_book_request`, deviceSeen `device_seen`,
  getPaymentInstructions `cc_get_payment_instructions`, isMyOrgAgent `is_my_org_agent`, laneRate `cc_lane_rate`, listApiKeys
  `cc_list_api_keys`, loadChecklist `cc_load_checklist`, loadPickupStatus `cc_load_pickup_status`, marketRpm `cc_market_rpm`,
  myAccountDeletionStatus `my_account_deletion_status`, myApprovedPartners `cc_my_approved_partners`, myDevices `my_devices`,
  myOnboardingPacket `cc_my_onboarding_packet`, myRating `cc_my_rating`, myReferral `cc_my_referral`, onboardingSubmitItem
  `cc_onboarding_submit_item`, partnerAgentDecide `partner_agent_decide`, partnerAgentDeclare `partner_agent_declare`,
  partnerAgentInvite `partner_agent_invite`, partnerAgentInviteRevoke `partner_agent_invite_revoke`, partnerAgentParentRemove
  `partner_agent_parent_remove`, partnerAgentParentResend `partner_agent_parent_resend`, partnerAgentsList `partner_agents_list`,
  partnerAppointments `cc_partner_appointments`, partnerBrokerScreen `partner_broker_screen`, partnerCancelLoad
  `cc_partner_cancel_load`, partnerCarrierCapacity `cc_partner_carrier_capacity`, partnerCarrierDirectory
  `cc_partner_carrier_directory`, partnerCarrierPacket `cc_partner_carrier_packet`, partnerCarrierReviews
  `cc_partner_carrier_reviews`, partnerChecklistSubmit `cc_partner_checklist_submit`, partnerClaims `cc_partner_claims`,
  partnerCreateAppointment `cc_partner_create_appointment`, partnerEligibleCarriers `cc_partner_eligible_carriers`,
  partnerEligibleDetail `cc_partner_eligible_detail`, partnerExtendOffer `cc_partner_extend_offer`, partnerGetProfile
  `cc_partner_get_profile`, partnerIdentityCompanyRequest `partner_identity_company_request`, partnerIdentityResend
  `partner_identity_resend`, partnerLoadCancellations `cc_partner_load_cancellations`, partnerLoadChangeRequest
  `partner_load_change_request`, partnerLoadFull `cc_partner_load_full`, partnerMarkAllNotificationsRead
  `cc_partner_mark_all_notifications_read`, partnerMarkNotificationRead `cc_partner_mark_notification_read`, partnerMyInvoices
  `cc_partner_my_invoices`, partnerMyLoads `cc_partner_my_loads`, partnerMyShipments `cc_partner_my_shipments`,
  partnerNotifications `cc_partner_notifications`, partnerOfferSend `cc_partner_offer_send`, partnerOfferWithdraw
  `cc_partner_offer_withdraw`, partnerOverview `cc_partner_overview`, partnerRateableTrips `cc_partner_rateable_trips`,
  partnerRegister `cc_partner_register`, partnerReviewClaim `cc_partner_review_claim`, partnerSetAppointmentStatus
  `cc_partner_set_appointment_status`, partnerShipperCompanyEmail `partner_shipper_company_email`, partnerShipperStatus
  `partner_shipper_status`, partnerShipperVerify `partner_shipper_verify`, partnerSubmitInvoicePayment
  `cc_partner_submit_invoice_payment`, partnerSubmitLoad `cc_partner_submit_load`, partnerTrackLoad `cc_partner_track_load`,
  partnerTrustStatus `partner_trust_status`, partnerUpdateLoad `partner_update_load`, partnerUpdatePickup `cc_partner_update_pickup`,
  partnerUpdateProfile `cc_partner_update_profile`, partnerVerifyCall `partner_verify_call`, partnerVerifyCode
  `partner_verify_code`, payDueItems `pay_due_items`, payInstructions `pay_instructions`, payMarkSent `pay_mark_sent`,
  payTripMarkSent `pay_trip_mark_sent`, rateCounterparty `cc_rate_counterparty`, rateStandards `cc_rate_standards`,
  requestAccountDeletion `request_account_deletion`, requestPacketCopies `cc_request_packet_copies`, revokeApiKey
  `cc_revoke_api_key`, shipperAgreement `cc_shipper_agreement`, shipperAgreementCopy `cc_shipper_agreement_copy`,
  shipperAgreementSign `cc_shipper_agreement_sign`, shipperBrokers `cc_shipper_brokers`, shipperCodeVerify
  `cc_shipper_code_verify`, shipperFacilities `cc_shipper_facilities`, shipperFacilityArchive `cc_shipper_facility_archive`,
  shipperFacilitySave `cc_shipper_facility_save`, shipperItemSave `cc_shipper_item_save`, shipperMyShipments
  `cc_shipper_my_shipments`, shipperOnboarding `cc_shipper_onboarding`, shipperPhoneCodeSend `cc_shipper_phone_code_send`,
  shipperPostLoad `cc_shipper_post_load`.
  Argument names are in `app/shared/api.js` next to each wrapper (for example `shipperItemSave(key, data, confirm)` sends
  `p_key`, `p_data`, `p_confirm`; `shipperAgreementSign` sends `p_kind`, `p_version`, `p_body_sha256`, `p_signer_name`,
  `p_signer_title`, `p_consent`; `shipperAgreementCopy` sends `p_kind`, `p_version`, `p_org`; `shipperFacilitySave` sends `p`;
  `shipperFacilityArchive` sends `p_id`; `shipperCodeVerify` sends `p_code`; `partnerShipperCompanyEmail` sends `p_email`).
  The other wrappers' argument names were **not** copied into this file (**unsure**; read `api.js` before building).

---

## 5. Not verified yet

Everything below was not read line by line; each is also marked **(unsure)** above.

1. `shipper-onboarding.js` and `shipper-trust.js` bodies: only the form tables (FORMS, SECTIONS, picklists), the import lines, the RPC
   call sites and a label grep were read. The facility-location form fields, document upload rows, the hero and lane card text,
   the Brokers page empty state, and `ACK_TEXT` full wording are not recorded.
2. `commodities.js`, `tour-content.js` (tour step text), and `shared/faq.js` (`PARTNER_FAQ`).
3. `broker-trust.js` lines 1-160 (including the `TIER_LABEL` names) and the exact flow order of the cards.
4. `app.js` :3640-3740 (offer picker body) and the agent slim workspace :5415+.
5. The Account card's full field list, the notification toggle on/off labels, the "sign out of all devices" label, and the
   cancel-deletion label.
6. The post-load wizard's field-level labels for steps 3 and 4 (billing fields `doc_bn`, `doc_be`, `doc_bp`, cargo value for
   shippers, brokerage picker), the duplicate-confirm button full label, and the full "FMCSA has no record…" text.
7. Dashboard Activity rows, tab badge sources, and the Market Rates widget contents.
8. Which RPC the shipper two-lane flow uses to post a load (`cc_partner_submit_load` versus `cc_shipper_post_load`).
9. Argument names for the broker, claims, loads, offers, invoices and trust RPCs (only the shipper wrappers were read).
10. Demo/store-review isolation: not visible in the client code; assumed to be enforced inside the RPCs.
11. The nav label for the `account` page, the live tracker poll interval and its exact panels, and the terms line on the sign-in
    screen.
12. CSS, shared modules (`session.js`, `storage.js`, `push.js`, `ux.js`, `backnav.js`, `connectivity.js`), and `index.html`
    behaviour in a real browser were not run.
