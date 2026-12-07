# Carrier / driver portal — copy checklist for the native app

Made 2 Dec 2026 from the code in `app/carrier/` (main file `app.js`, plus its sibling modules).
This is the list the native app (`mobile/`) is copied against: every screen, every button.
Line numbers are `app/carrier/app.js` unless a file is named. Items marked **(unsure)** were not
read line by line and must be checked when that screen is copied. `app.js` 936-2468 is the agent
portal (served at `/app/agent/`) and is not in this list.

Native status (2 Dec 2026, after part 1): **done** = launch page, app icon, role chooser, sign in,
sign up, forgot password, the shell (top bar, drawer, bottom bar + Post button, Light/Dark switch,
Android back), the blocked/unlinked/no-carrier notices. **partly** = Dashboard (see 2.1), MFA (done 4 Dec 2026), My Loads
list, trip map + auto check-in. Everything else: not started — those tabs show a "still being moved"
note. Each screen was compared side by side with the web portal at 360 px in both themes.

Part 1 is now closed (4 Dec 2026): 0.5 Set a new password and 0.9 driver invite / "Join now" done; the customizable
bottom-bar shortcuts were already in Settings → Customize (2.10, `lb_tabs`, 4 + Post for an owner, 5 for a driver); the
boot order's two cards are `src/components/boot-sheets.tsx` — the one-time SMS opt-in (sms-optin.js: Yes / No recorded
with `sms_consent_set_self`, × snoozes 30 days; compared with the web in both themes and with a refused yes:
`node nat.mjs <sms|smserr> <off|on>` / `STEPS=./steps25.mjs node web.mjs …`) and What's new (whatsnew.js: never for a
driver, production builds only, once per phone, never on the first run — so it cannot show in the staging preview). The
native boot also never called `sms_consent_self_sync` (the signup SMS box was not filed into the consent registry); it
now does, once per sign-in, like app.js :9603. Added 3 Dec 2026: WhatsApp button + live chat in the top bar, guided tour + "?"
(only `content` and `dash-kpis` targets registered — the id list is `TOUR_TARGETS` in `src/lib/tour-content.ts`),
demo/training strip, toasts (`toast()` exists; most screens still call `Alert.alert`).
Later on 3 Dec (night): the tour targets that exist on built screens are registered — `dash-setup`, `loads-list`,
`loads-empty`, `loads-filters`, `loads-post`, `avail`, `tabbar-fab`, `top-bell`, `tabbar-notifications`, `tabbar-safety`,
`today` (`tourRefFor(id)` / `<CpCard tour="…">`; walk it with `node nat.mjs tour off`). `docs-list`, `fin-summary` and
`disp-hero` were registered with their screens (Documents, Finance, Dispatcher). `nav-*` (`a.cp-navlink`) needs nothing:
on the web it is the desktop sidebar only (`.cp-side` is `display:none` under 900 px and the phone drawer uses
`.cpx-d-item`), so at phone width the tour always lands on `top-bell` / `tabbar-*` — the native app does the same. Error and notice
alerts on the dashboard, NOA banner, prompts and the Online switch are toasts now; the `Alert.alert` calls that remain are
real yes/no questions (trip map, delete a posting, replace an approved document) and the launch page. The chat teaser no
longer draws over the "?" help panel.
Owner decisions for the native shell (3 Dec 2026) — these differ from the web ON PURPOSE, do not "fix" them back:
top bar = WhatsApp, theme, bell only (no avatar menu — Account / Documents / Sign out are in the drawer; no
Online/Offline pill or Compliant chip); live chat opens from the "?" help menu, not from its own button; money
banners (fees due, owed by brokers) get no ×; the Approved card, the COI banner and the availability buttons have a
native "premium" look (same words and rules as the web).

## 0. Before the portal (in order of what a person sees)

| # | Screen | Web source | Native |
|---|---|---|---|
| 0.1 | Portal chooser (Carrier / Partner / Agent, Create an account, footer) | `app/index.html`, `app/launch.js` | done |
| 0.2 | Role chooser: **Carrier owner / Driver / I own & drive** (remembered in `lb_role_hint`), "‹ Change role", "All portals", "Staff member? Open the Command Center →" | `authScreen` :705, roles :795 | done (`src/app/auth.tsx`) |
| 0.3 | Sign in: Email, Password (eye), "Sign in", "Forgot password?", 30 s timeout message | :705 | done |
| 0.4 | Sign up (not for Driver): Company, Your name, country code + Mobile, SMS-consent checkbox, "Create account" | :705 | done |
| 0.5 | Set a new password (recovery link) | `recoveryScreen` :688 | done (`src/app/reset.tsx`, 4 Dec 2026) — see the note under this table |
| 0.6 | Two-factor check (6-digit code, "Verify", "Use a different account") | `renderMfaGate` :9574 | done (`src/app/mfa.tsx`, 4 Dec 2026) — see the note under this table |
| 0.7 | Unlinked driver / not a carrier account (incl. Referral Partner variant) | :2469, :2484 | done, except the Referral Partner dashboard variant ("Join now" opens 0.9, 4 Dec 2026) |
| 0.8 | Driver blocked; Android install wall | driver-mode.js :43, :67 | done (install wall not needed in native) |
| 0.9 | Driver invite page (`?t=token`): name, email, password, "Create driver account & join" | driver-invite.html/.js | done (`src/app/invite.tsx`, 4 Dec 2026) — see the note under this table |

0.6 note (4 Dec 2026): rewritten as the web's plain .cp-auth-card (it was still the pre-copy "Enter your code" page): the
web's title, line, big centred code field, "Verify" / "Verifying…", the short-code line, the server's own refusal
("Invalid TOTP code entered") with the field cleared, "Use a different account". Compared in both themes with canned
answers (`node nat.mjs mfa <off|on>` / `STEPS=./steps26.mjs node web.mjs mfa <off|on>`; 123456 passes). Not copied on
purpose: the web also shows the live-chat bubble + "Stuck on something?" teaser on this gate; the native chat lives in
the portal only. Not yet tried with a real authenticator on staging.

0.5 note (4 Dec 2026): "Forgot password?" in the app now asks Supabase to send the person back to `loadboot://reset`
(`RESET_URL` in `src/lib/auth.tsx`; the browser preview uses its own `/reset`). The page signs in with the link's one-time
session (`openRecovery`; while it is in use only this page can show), takes the new password twice (min 8, must match — the
web's words), saves it (`updateUser`) and opens the portal, or the MFA check first. An old/used link shows Supabase's sentence
+ "Back to sign in". Supabase sends a person only to addresses on Auth → URL Configuration → **Redirect URLs**; any other
address becomes the Site URL. Checked on staging 4 Dec 2026 with a fake token (no email sent): `loadboot://reset` is NOT on
staging's list (nor `https://loadboot.com/app/carrier/` — staging's Site URL is `http://localhost:3000`, so the app's reset
link was broken on staging before this too); `http://localhost:8081/reset` is. **Owner (staging only): add `loadboot://**` to Redirect URLs
(covers reset, the driver invite and the new-account confirmation).** Not for prod: there the links must be verified https
links (see NATIVE-PLAN "Store launch"). 4 Dec 2026, same session: the app's "Create account" also sent its confirmation link
to the Site URL (`localhost:3000` on staging), so a new carrier could not confirm in the app. Fixed: `signUp` now asks for
`loadboot://confirm` (`CONFIRM_URL`), and `src/app/confirm.tsx` signs in from that link and opens the portal (old link →
Supabase's sentence + Back to sign in). Preview: `node nat.mjs <confirm|confirmbad> off`. Staging's Site URL itself is left
alone: there is no staging website (`staging--loadboot.netlify.app` answers 404; loadboot.com uses prod), so nothing else
reads it. Preview: `node nat.mjs <reset|resetbad> <off|on>` vs
`STEPS=./steps22.mjs node web.mjs auth <off|on> '#access_token=x&type=recovery'` — same to the pixel, light + dark.

0.9 note (4 Dec 2026): `src/app/invite.tsx` is opened by "Join now" (unlinked driver with an open invite) and by
`loadboot://invite?t=<token>&c=<code>`. Same steps and words as driver-invite.js: peek through `driver-join` (not_found /
expired / replaced / used → the same titles, sign-in-only form when a newer invite is pending), fast path with the emailed
`c` code (`driver-join` creates the login pre-confirmed, then sign in), else `signUp` with `role: driver` + `invite_token`
whose confirmation link comes back to `loadboot://invite?t=…` (the page signs in with the link's session and joins),
"I already have an account — sign in", Resend confirmation, then `cc_accept_driver_invite(p_platform: android|ios)` and
"You're in — driving for …" → "Open LoadBoot →" (re-reads the role: `reloadCarrier()` in `src/lib/carrier.tsx`). Always
dark, like the web page. On purpose not copied: the web's "install the app / Add to Home Screen / Play Store / copy link /
WhatsApp to myself" steps after joining — they exist to get the driver INTO the app, and this is the app (the web's own
in-app branch shows only "Open LoadBoot →"). Limits now: the invite EMAIL still links to the web page (an https link opens
the app only with Android App Links / iOS universal links, which need the release app id + `assetlinks.json` /
`apple-app-site-association` on loadboot.com — a launch item), and the confirmation link needs `loadboot://**` on Supabase's
Redirect URLs (staging: not there on 4 Dec 2026 — nor is the web invite page; staging's Site URL is `http://localhost:3000`).
Preview: `node nat.mjs <inv|invold|invbad|invjoin> off` vs `STEPS=./steps23.mjs node web.mjs <inv|invold|invbad> off
'driver-invite.html?t=ab12cd34ef56ab12cd34ef56ab12cd34&c=c0ffee00c0ffee00'` — form, too-short password, replaced link
(sign-in only), invalid link match the web; invjoin walks notice → Join now → joined → driver Today.

Boot order after sign-in (:9579): SMS consent sync → SMS opt-in sheet ("Yes, text me" / "No, email
only") → offline banner → push health → device ping (2 min) → ticket outbox flush → What's-new
sheet → MFA gate → the app. Role is decided by `cc_my_driver_context()` (:2591): `driver` → driver
mode, `unlinked` → 0.7, otherwise owner via `cc_pocket_overview`.

## 1. Shell and navigation

- **Owner menu, in order:** Dashboard, Ratings, Load Board, My Loads, Dispatcher, My Profile, Fleet,
  Finance, Documents, Market Rates, Alerts, Support, Safety, Account (+ Settings, Onboarding,
  Account reinstatement, which are not in the menu). `NAV` :2568.
- **Driver menu** (driver-mode.js :28, by permission): Today, My loads, Alerts, Safety, Support, Me
  always; Load board, Fleet, Documents, Earnings, Market rates only with the matching permission.
- **Phone bottom bar** (:2640): owner = 4 shortcuts he can change (default Dashboard, Load Board,
  My Loads, Fleet) + raised centre **Post** button (opens quick post). Driver = 5 tabs, no Post.
  Badges: unread on Alerts, offers (refreshed every 120 s).
- **Drawer** (:2712): avatar + availability dot, carrier name, rating line, email; stat strip (Active
  trips, Delivered · week, Revenue · week); all menu items ("Action needed" pill on Documents);
  Notifications; Settings; Sign out; "Go online — start receiving loads" / "● Online — receiving
  load offers".
- **Top bar** (:2783): burger, title, Online/Offline pill, theme toggle, "Compliant" / "Action
  needed" chip, bell, avatar menu (Account & settings, Documents, Sign out). Driver mode hides the
  pill and chip.
- Deep links `#tab/<id>` and the `LB_DEEP` map (:231); Android back = any tab → Dashboard → exit.

## 2. Screens

### 2.1 Dashboard (`loadDashboard` :3729) — native: `src/screens/dashboard.tsx`
Done (3 Dec 2026): all 14 items + the driver "Today" page (`src/screens/today.tsx`); the sibling-module
cards are in `src/screens/dash/`. Checked in the browser preview against staging, light theme; phone and
dark theme still to check. Open inside them: push registration (code written 3 Dec 2026 — `src/lib/push.ts` saves the Android token as
`fcm:<token>`, `supabase/functions/_shared/fcm.ts` sends it; NOT live: needs the owner's Firebase project, `google-services.json`,
the `FCM_SERVICE_ACCOUNT` secret, a new build, and push-worker / push-send deployed — staging first; tapping a push only opens
the app, not the exact item; iPhone not registered), NOA upload never run end to end, city suggestions in the strength
sheets. Native-only: the "Approved" card is compact and has a × (owner request).
1. Active-trip hero ("ON THE ROAD — tracking live" / "At pickup" / "Booked — ready to start"),
   pickup countdown, "🗺 Open trip map", "▶ Start your trip" / "Continue trip".
2. "⭐ Rate this broker": stars, comment, "Submit rating", "Not now".
3. Status hero — one of: "Submit your profile to get loads" (Start/Resume onboarding), "Profile
   submitted — under review", "Approved — booking is unlocked", "N document(s) need your action"
   (Fix now), "Documents verified ✓", "Account paused" (Request reinstatement), "Plan of action
   required", "Reviewer replied", "Account access revoked".
4. Factoring NOA banner ("Upload NOA", "Open Documents").
5. COI-trucks banner (coi-trucks-banner.js): 5 actions + "Dismiss".
6. Banners: verify compliance documents ("Hide for 2 days"), dispatch fees due, money owed,
   phone-verify card (phone-verify.js: "Verify now", "Call me now", code, "Call again").
7. "N loads from your dispatcher … waiting" → "Open the board →".
8. Tiles: Active trips, Offers for you, Delivered this week, Revenue this week.
9. Availability card (availability.js): "+ Post availability", "✓ Still available today", "Truck
   moved — update", "Available again", "Booked — post backhaul", "+ Post another truck", "+ Add
   truck", "+ Add driver".
10. Account status strip; "Complete your setup" card.
11. "Your dispatcher suggests" ("Accept" / "Keep mine").
12. Profile-strength card (prefs-strength.js), break-even card (economics.js), dispatcher card
    (dispatcher-card.js: "Open Dispatcher tab", "Message", "WhatsApp").
13. "Turn on notifications" ("Enable"), "Share your location" ("Allow"), announcements.
14. Grid: Notifications, Active trips, Dispatch fees.

### 2.2 Post your truck (:4203-4524)
- Quick post: truck, state → city, Today / Tomorrow, "More details", "Post availability",
  "Booked? Post a backhaul →".
- Full form: EMPTY / BOOKED, truck, where it is, where I want to end up, from → until, pickup
  miles, equipment, min $/mi, drive hours left, notes, "Auto-request matching loads", VIN / COI
  gates, "Post availability" / "Save changes" / "Post backhaul".
- "🏢 Broker packet — what YOU get" preview.
- **Native state (3 Dec 2026, `src/screens/post-truck.tsx` + `src/lib/post-truck.ts`, city list in `src/data/us-places.ts`):**
  DONE — quick post, the full form (new / backhaul / edit / "Available again" / filled from the board filters), the
  state → city pickers, the fleet gate, the VIN + COI notes, the server refusals LB001–LB006, toasts. It opens over any
  screen (`openQuickPost()` / `openPostingForm()`), from: the bottom-bar Post button, the Dashboard availability card and
  COI banner, the Load Board (gate card, availability card, "+ Post availability", "Need a backhaul", ✎, "Available",
  "🔔 Alert me"). Matched to the web in the browser preview, both themes, with canned answers (`nat.mjs post`,
  `steps4.mjs`); NOT yet run against the real staging server or on the phone. Added later on 3 Dec: the 60-minute
  unfinished-form recovery ("Picked up where you left off" + "Start fresh"; kept on the phone under `lb:draft:avail:<id|new>`;
  `node nat.mjs draft off`) and the broker packet preview. Form telemetry (fpWatch / fpDone: cc_form_progress_ping / _done) added 6 Dec 2026 in `src/lib/form-progress.ts`, also for the driver and truck forms. ("Add them now" / "Add VIN" open the truck form since the night of 3 Dec.)

### 2.3 Load Board (`loadLoads` :4525)
- Gate cards: turn on location, set dispatch preferences, all trucks booked, complete your setup,
  "You can't see loads until you post your availability".
- Tabs "📨 Requests" / "🌐 Available loads".
- Request cards: countdown, protections, "🏢 Broker packet 🔒", "🔍 View full load details…",
  "Accept · $rate", "Decline" (reason).
- My truck postings: status, matches with "Request", "Repost" / "✓ Today", "+3 days", edit,
  "Available" / "Not available", delete.
- Filters: origin + radius, destination + radius, equipment, trailer length, min $/mi, FTL / LTL,
  sort (5 choices), "Apply", "Clear".
- Chips: "🔗 Trip Builder" (2-leg tours), "🔔 Alert me", "★ Saved", "📋 From my dispatcher (N)".
- Load card: save star, badges (HAZMAT, TEAM, DRIVER ASSIST, OVERSIZE, DIRECT REQUEST, EXPIRED,
  VIA), deadhead, feasibility chips, "Pays ~N days", rate card, profit; "Request to book",
  "Propose rate", "Details"; decision engine (score, net profit, per day, editable costs, "My usual
  expenses").
- Booking modals: location required, verify account, hazmat certificate, equipment required, not
  bookable, expired, can't deliver on time, shipper-terms signature, "🎯 Request to book",
  "Propose your rate".
- **Native state (3 Dec 2026, `src/screens/loads.tsx` + `components/cpx.tsx` + `lib/loadboard.ts`):**
  DONE and matched to web in the browser preview (both themes) — GPS banner, capacity nudge, both tabs,
  request cards (countdown, protections, Accept / Decline with reason / counter), truck posting cards
  (Repost, +3 days, Available / Not available, delete, matches + Request), filters (text match, trailer,
  size, min $/mi, min $, sort), Saved, Trip Builder, setup banner, load cards with every badge, lane
  rate, Request to book / Propose rate / Details sheets, the booking gates. Phone check pending.
  Added later on 3 Dec: the posting form (2.2), "🔔 Alert me", the availability status card.
  Added in the evening of 3 Dec (`src/screens/loads-extra.tsx`, `src/lib/us-geo.ts`): radius search ("Within 25–250 mi"
  on origin and destination, with the 📍 hint line; offline city table first, then Photon through the `geo` function),
  the broker packet preview, the stop-by-stop route popup, and a dispatcher-posted load ("Posted by your dispatcher <name>"
  badge, ⏳ countdown, "✅ I'll take it" / "Decline" with a required reason, the orange block in Load overview, the "seen"
  pings); the board's alerts are toasts now. Checked in the browser preview, light theme, canned answers
  (`node nat.mjs radius|dispost off`); not compared side by side with the web, not on staging or a phone.
  NOT COPIED ON PURPOSE: the decision engine (`buildAdvisor` :5227–5477). On the web it is defined but never called and
  its box is never put on the page, so no carrier sees it today — copying it would be a new feature. Owner to decide.
- "Load overview" modal (`showLoadDetail` :5587), stops modal.

### 2.4 My Loads (`loadTrips` :5747)
- "⏳ Booked — waiting for approval"; trip list; empty state.
- Per trip: stepper (Booked → Dispatched → In transit → Delivered), countdowns, late / cancelled /
  TONU cards; "▶ Start your trip" / "🗺 Live trip" (chooser: LoadBoot live map, Google Maps, Other
  map apps); "Confirm"; "Share location"; "🧭 Navigate"; "🛰 Live tracking"; "Report issue";
  "🚨 Emergency"; "Reloads"; "⭐ Rate"; "Proof of delivery"; "Assign driver/truck"; "✕ Cancel
  load" (reason, penalty preview); "✓ Mark delivered"; arrive / depart panel; pay claims panel
  (Detention, Layover, Lumper, Driver assist, Extra stop, TONU; "File claim"; proof upload);
  "🔍 Load details"; "📦 Dispatch pack"; "📞 Contact"; "📁 Documents & tools ▾" (Dispatch sheet,
  Rate con + "Acknowledge RC", Delivery docs, History, Settlement — each with PDF download).
- Modals: "🚨 Report an emergency" (8 categories, photo, new delivery time); "Assign driver /
  truck"; POD upload (file or "📷 Scan paper POD with camera", multi-page → PDF).
- **Native state (3 Dec 2026, `src/screens/trips.tsx` + `src/screens/trips/parts.tsx` + `src/lib/my-loads.ts`):**
  DONE — pending-approval card, trip list (finished trips after the first two as slim rows), empty state, stepper,
  countdown, late / cancelled / TONU blocks, every action button and the "Documents & tools" drawer, the panels
  (report issue, arrive / depart, pay claims with proof upload, reloads, rate, proof of delivery incl. camera scan →
  one PDF) and every popup (start chooser, cancel with penalty preview, emergency, assign driver / truck, dispatch
  pack, dispatch sheet, rate con + acknowledge, delivery docs, history, settlement, contact — number from
  `lb_contact_channel()`). PDFs go through the phone's print sheet (expo-print).
  Checked ONLY in the browser preview with canned answers, both themes (`node nat.mjs trips`), against the web
  (`steps5.mjs`). NOT YET: a run on real staging / a phone (uploads, camera, print sheet, GPS check-ins, live
  tracking need the dev build with expo-print / image-picker / document-picker); live tracking never asks for the location
  permission itself — it only runs where location is already allowed.
- **Trip map** (trip-map.js, full screen): route, turn steps, 800 m auto check-in; "🚛 I am on my
  way", "🚛 Loaded — leaving pickup", "🚛 Done here — leaving stop", "✓ Mark delivered", "📄 Upload
  POD", "🧭 Google Maps", "📱 Other apps", "⛶ Full map", "▲ Re-center", "🗂 Trip details"; confirm
  gates; dock-proof capture; test drive for training accounts.
  **Native (3 Dec 2026, later):** the map's hand-offs are wired like the web's `opts` (app.js :5860) through
  `src/lib/trip-intent.ts` — 📄 (top) opens "Documents & tools" on the trip's card, ⚠️ opens the emergency popup,
  "📄 Upload POD" (after delivery) opens the POD panel; the map closes, My Loads comes forward and scrolls to the card.
  "⛶ Full map" / "🗂 Trip details" folds the bottom sheet. Checked in the browser preview through
  `tools/compare/trip-map.stub.tsx` (`node nat.mjs tripmap off`); the real map screen itself only runs on a phone.

### 2.5 Fleet (`loadFleet` :6539)
- Capacity line, compliance alerts, "🎯 Fleet plan — optimized" (assign-optimizer.js), fleet
  optimization (90 days), ELD card (eld-connect.js: Samsara / Motive / Other, "Test & connect",
  webhook, token copy / rotate, "Disconnect").
- Drivers: "+ Add driver", "Edit", "Invite & set permissions"; driver-access.js panel (stats,
  "Invite all … by email", "Require the app on Android", "Manage access", "Documents (N to
  review)", copy link, WhatsApp, resend, revoke). Modals: invite, manage access, driver documents
  (approve / reject), add / edit driver **(exact phone/email labels unsure)**.
- Trucks: "+ Add truck", "Edit", driver-on-truck select. Add / edit truck form in 10 sections:
  the truck **(first section fields unsure)**, VIN & insurance (live VIN check, COI verdict),
  capacity, doors & deck, loading equipment, trailer, temperature, certifications & crew, where it
  runs, maintenance; "Save truck".
- "Services you offer" chips; "Service & maintenance" ("+ Log service", "Delete").
- **Native state (3 Dec 2026, night — `src/screens/fleet-forms.tsx` + `src/lib/fleet-forms.ts`):** only the two forms are
  built, not the Fleet page. "Add / Edit driver" (name, phone, email, licence # + state, licence and medical expiry, the
  FMCSA date checks) and "Add / Edit truck" (all 10 sections, required marks that change with the equipment, the red ring
  on missing fields, live COI match on leaving the VIN field, U.S. DOT VIN decode at Save, payload-vs-GVWR hint,
  posting-ready line, every server refusal LB001–LB004 / 22023 / 42501 and the plain-words database errors, next service /
  inspection dates). Both keep an unfinished form on the phone for 7 days. They open over any screen with
  `openDriverForm(d)` / `openTruckForm(t)`, from: the "add your truck and driver first" gate of the Post button, the
  availability card's "+ Add truck" / "+ Add driver", the Load Board's "+ Add a truck", and "Add them now" / "Add VIN" in
  the posting form (opens that truck for editing). The driver form's phone/email labels and the truck form's first section
  (listed under "Not verified yet") were read line by line for this. Matched to the web in the browser preview, both
  themes, canned answers (`STEPS=./steps6.mjs node web.mjs fleet off '#fleet'`, `node nat.mjs fleet off`). NOT yet: a real
  save on staging or a phone; the form telemetry. Note for the owner's review: on the web this form's rows touch each other
  and the three-across boxes cut their hints short ("Door openi…") — copied as it is.
- **Native state (3 Dec 2026, later — `src/screens/fleet.tsx`, `src/screens/fleet/access.tsx`, `src/screens/fleet/eld.tsx`):** the
  Fleet page itself is built for the owner login: FMCSA / maintenance banners + "Compliance alerts", "🎯 Fleet plan —
  optimized", fleet optimization (90 days), the ELD card (provider, steps, "Test & connect", webhook copy / rotate /
  disconnect, WhatsApp help), capacity line, Drivers with the driver-access panel (tiles, bulk invite, "Require the app on
  Android", invite + invite-ready with Copy / WhatsApp / Share, "Manage access" with pause / resume / remove, driver
  documents approve / reject), Trucks (Edit, loading chip, driver-on-truck select), "Services you offer", "Service &
  maintenance" with "+ Log service" / Delete. Matched to the web in the browser preview, both themes, canned answers
  (`STEPS=./steps7.mjs node web.mjs fleetpage off '#fleet'`, `node nat.mjs fleetpage off`). Two deliberate differences:
  the banners stay on screen together with the compliance card (on the web whichever answer lands last wipes the other),
  and truck / service rows have side padding (web text touches the edge). The web's `prompt()` for a reject reason is a
  small sheet here. Opened on real staging as `carrier-owner@lb.test` (3 Dec 2026, `live.mjs fleet`): banners, compliance alerts, fleet plan and optimization load with real data, no server error. NOT yet: a phone run; `#fleet/driver/<id>` deep links; the driver-mode Fleet page.

### 2.6 Finance (`loadFinance` :7500) — six sub-tabs
- 💰 Earnings: net profit, 5 KPIs, per-trip statement with "+ Add" lines, "⚙ Cost model".
- 📥 Money in: money owed & in flight ("Request payment", "Dispute non-payment", "View their
  receipt", "✓ I received it"), cash position, account statement (CSV / PDF), factoring (activate
  with NOA, remit-to details, release, per-broker switch), LoadBoot fee invoices (factoring packet,
  "Dispute", PDF, "Pay now", receipt upload).
- 📤 Costs: fuel card import (EFS / Comdata / WEX), expenses (8 categories), fees chart.
- 📒 Accounting: QuickBooks connect / "Sync now", "⬇ Export CSVs".
- 🧾 Taxes: tax centre, IFTA state miles.
- 👥 Payroll: add employee, "Mark paid", delete.
- Monthly P&L and per-trip P&L cards (:7671-7733): the web builds them but never puts them on the page
  (the Earnings hub replaced them) — so they are in no sub-tab, and are not copied.
- Under every sub-tab: "Your books live here too" guide (only while no QuickBooks / payroll / expenses),
  the factoring card, the LoadBoot fee invoices.
- **Native state (3 Dec 2026, late night — `src/screens/finance.tsx`, `src/screens/finance/earnings.tsx`,
  `money-in.tsx`, `books.tsx`, `src/lib/finance.ts`, shared blocks in `src/components/cpk.tsx`):** the whole
  page is copied — all six sub-tabs, the guide, factoring (activate, remit-to update, per-broker switch,
  release), fee invoices (PDF, factoring packet popup, Pay now → Stripe page or the remit-to panel with
  memo copy + receipt upload, dispute, "Show N older"). The dashboard's green "owed to you" banner opens
  Finance on 📥 Money in, as on the web. Tour stop `fin-summary` is wired.
  Checked: side by side with the web in the browser preview, light and dark (`node nat.mjs finance`,
  web twin `steps8.mjs`); all 36 server functions and their argument names read from the STAGING
  database and matched; and signed in as `carrier-owner@lb.test` on real staging (`live.mjs finance`),
  every sub-tab opened with no server error. Not checked: anything that
  needs a phone — file pickers (fuel CSV, payment receipt), CSV/PDF share sheets, the Stripe and
  QuickBooks hand-offs. Those go on the owner's A-to-Z list.
  Different from the web on purpose: (1) the web's cost-model box is squeezed beside the 7d/30d/90d
  buttons on a phone — native puts it under them, full width; (2) the six sub-tabs are one sliding strip
  with line icons (owner's ask, 3 Dec 2026), the web has two rows of emoji buttons; (3) invoice actions sit
  in two aligned columns with one-line labels; (3b) the web's `prompt()` for a
  dispute note is a bottom sheet; (4) date boxes are typed `yyyy-mm-dd` / the app's date field.
  QuickBooks connect sends the person to `https://loadboot.com/app/qbo.html`, same page the web uses.

### 2.7 Documents (`loadDocuments` :8454)
- Shared-file card; NOA reminder; "What LoadBoot needs from you" checklist (Upload / Resubmit /
  Change / Download; W-9 "Start your W-9"; Dispatch agreement "Sign"; Operating authority "Verify
  with FMCSA"); "📷 Scan to PDF"; "Upload an extra document"; "My uploads — review status"; COI
  holder guide (copy buttons); AI pre-check modals ("Wrong slot?", "Instant check found a
  problem").
- W-9 wizard, 5 steps (w9-form.js). Dispatch Service Agreement, 18 clauses + typed signature
  (dispatch-agreement.js).
- **Native state (3 Dec 2026 — `src/screens/documents.tsx`, `src/screens/documents/w9.tsx`, `agreement.tsx`,
  `src/lib/documents.ts`, `src/components/doc-gates.tsx`):** the whole page is copied — NOA reminder, Scan to PDF
  (camera pages → one PDF → share sheet), "What LoadBoot needs from you" (tone border, pill, Upload / Resubmit /
  Change / Download / Sign / Start your W-9, the Uploaded → In review → Approved tracker, the rejection reason),
  the factoring NOA requirement card, "Upload an extra document" (type list, required-format line, COI guide with
  the copy-message button, "Who can open this", duplicate guard), "My uploads" (folded), the Submit sheet, the
  FMCSA verify sheet (+ "Or upload authority letter"), the 5-step W-9 wizard (draft kept while the sheet is
  closed, address suggestions, server errors send you back to the right step, printable executed W-9) and the
  agreement (18 clauses, typed signature, printable executed copy). Every upload runs the web's gates: file-name
  hint, AI pre-check, "Wrong slot?" (move / keep / cancel), "already APPROVED — replace?", "Instant check found a
  problem" (fix first / upload anyway). The dashboard NOA banner now uses the same gates.
  Checked: side by side with the web in the browser preview, light and dark (`node nat.mjs docs`, web twin
  `steps9.mjs`); the 9 server functions + the `documents` columns read from the STAGING database and matched.
  Signed in as `carrier-owner@lb.test` on real staging (`live.mjs docs`): page and My uploads load with no server
  error (that account's W-9 and agreement are already approved, so the wizard and the signing sheet were only
  checked on canned data). Not checked: anything
  that needs a phone — file picker, camera, Scan to PDF share sheet, print/share of W-9 and agreement, the real
  AI pre-check and FMCSA calls. Those go on the owner's A-to-Z list.
  **New 6 Dec 2026 (owner's ask, web AND native):** after "Make PDF" the scan waits in a "✓ PDF ready" card with
  "Attach to my documents" (list "Where does this PDF go?": Needed now / Replace one on file / Another document — the
  W-9 and agreement are left out; the pick opens that row's own Submit dialog with the PDF already chosen, then lands
  on the row), "Attach to a trip (BOL / POD)" (active trips + delivered in 30 days; delivered → "Proof of delivery
  (POD)" through `cc_pocket_upload_pod`, the rest through `cc_pocket_upload_trip_doc` — the same two doors the trip
  card has), "Download PDF" / "Save PDF" and "Discard". Checked on canned data (`steps27.mjs`, `nat.mjs scan`:
  both destinations, the storage paths and the RPC bodies). **Passed on the itel 6 Dec 2026** (carrier-owner@lb.test,
  staging): 1-page scan → Factoring NOA row → `documents` type `noa`, In review; scan → trip 8a637edd (delivered) →
  "Proof of delivery (POD)" → `document_files` trip/`pod`, shown under the trip's Proof of delivery. Both test rows
  deleted afterwards (the two PDFs stay in the bucket — SQL may not delete storage objects). iPhone not yet.
  Seen on that upload: the staging AI pre-check answered `ai_status: error` (the file still went to manual review).
  Different from the web on purpose: (1) the web's Share-Target card ("share a file to LoadBoot") is a browser
  PWA feature — not copied; (2) the status pill sits top right of each requirement, the button under the name;
  (3) the tracker's "not yet" bar is light grey (the web means `#e2e8f0` but its theme variable paints it dark);
  (4) in dark mode the W-9 / agreement forms are drawn dark (the web shows white cards); (5) line icons on every
  button, no emoji.

### 2.8 Onboarding (`loadOnboarding` :9000) — six steps
Company & authority (FMCSA verify) → Operation & equipment → Factoring & payment → Dispatch
preferences → Documents → Review & submit. "← Back" / "Save & continue", draft autosave.
- **Native state (3 Dec 2026 — `src/screens/onboarding.tsx`, `src/screens/onboarding/docs-step.tsx`, `parts.tsx`,
  `src/lib/onboarding.ts`):** all six steps copied with the web's words, checks and server calls: step 1 FMCSA verify
  (result card, broker/OOS/inactive screen; run silently on Continue when skipped; a blocking verdict stops Continue),
  step 2 equipment chips, "Who drives?", hazmat (+ its 3-documents toast), weekends yes/no that can stay unanswered,
  step 3 factoring select (yes → factor remit-to box + NOA letter upload through the gates; interested → the
  recommendation note + the factor list), payout bank + legal owner, step 4 the required dispatch preferences + "How do
  you run?", step 5 the onboarding checklist (required first, COI holder box on an open COI row, Upload / Upload the
  corrected one / Update / Change / Start W-9 / Sign, rejection reason, hazmat warning), the manual upload (type, guide,
  who can open it, file) and the uploads list, step 6 review + Submit → "Submitted for review". Progress % =
  lbOnboardingPct (the dashboard now uses the same function). The dashboard's "Fix now", document gaps and an
  onboarding gap with a rejected document open the wizard on the Documents step (the web's `lb:onb:jump`).
  "Draft autosave": typed answers are kept in a module-level draft while the app is open (leaving the tab and coming
  back keeps them; cleared on submit) — the web keeps them only while the page stays open.
  Checked: side by side with the web in the browser preview, light and dark (`node nat.mjs onb`, web twin
  `steps10.mjs`), walking every step with Save & continue incl. two refused continues (remit-to missing, required
  documents missing) and the done card; the 9 server functions' argument names read from the STAGING database and
  matched. Real staging run (3 Dec 2026, `LB_PASS=… node live.mjs onb off` as carrier-owner@lb.test): real FMCSA
  verify, every step saved through the real RPCs, Submit → stage `submitted` + the welcome/ops emails queued + NOA
  `pending` — all as the web does. The account was restored from a snapshot afterwards (stage `approved`, NOA
  `verified`, the run's notifications and queued emails deleted); `live.mjs onb` needs that snapshot/restore every time.
  Not checked on a phone: file picker, NOA upload, the real AI pre-check — on the owner's A-to-Z list.
  Different from the web on purpose: line icons instead of emoji (ℹ️, 🏦, 💡, 📋, ✉, ⚠); a checklist row's pill sits
  top right with its button under the name (as on the Documents page); the stretched "Haul hazmat" chip centres its word.

### 2.9 Account (account-view.js)
Hero + metric strip; sections Profile, Verification, Business, Dispatch preferences (about 20
fields), Security (change email, reset password, "Sign out everywhere"), Notifications (7 toggles),
Payments & payouts ("Payout & bank details" form, auto-pay), Support, Legal & policies, Danger zone
("Request pause", "Request closure").
- **Native state (3 Dec 2026 — `src/screens/account.tsx`, `src/screens/account/{kit,prefs,payout}.tsx`,
  `src/lib/account.ts`):** all ten sections copied with the web's words and server calls (11 read RPCs in one load;
  `cc_set_dispatch_prefs` + `cc_set_dispatch_terms`, `cc_pocket_save_preferences`, `cc_set_my_payment_profile`,
  `cc_carrier_request_reverify`, `cc_pocket_field_suggestion_decide`, `cc_set_my_avatar`, `pay_autopay_disable` /
  `stripe-autopay`, `cc_request_account_action`). Hero with photo upload, metric strip, sticky section chips that
  scroll to each card and follow the scroll (a right-edge fade while more chips are off screen; on each open the row peeks once and a round › arrow shows on the side it slides to, fading away the moment the row is swiped or tapped), the dark dispatch-preferences card with dispatcher provenance and
  Accept / Keep mine, the ~20-field form, the "Payout & bank details" sheet (holder match + free ABA check), the
  auto-pay and danger-zone confirms, W-9 / agreement download or Sign.
  The way in: the top bar has no account button, so the drawer's top section (photo, name, rating, email, ›) opens
  Account; the drawer now shows the real profile photo when one is set.
  Checked: side by side with the web in the browser preview, light and dark (`node nat.mjs acct`, web twin
  `steps11.mjs`), incl. entering through the drawer head, the form open, the payout sheet and the auto-pay confirm;
  argument names read from the STAGING database. Not yet run against real staging.
  Different from the web on purpose: one premium duotone icon set (`src/components/glyph.tsx`) and one deep-navy icon
  tile on every card (red only for Danger zone) instead of the web's seven coloured tiles and emoji (🎯, 🚛, 📍, 💰, ⚙,
  💬, ✉, ⏳, ⏰, ✎); the avatar badge is a camera; Manrope in both themes; footer "Sign out" signs out this phone
  only while Security → "Sign out everywhere" is global; auto-pay opens Stripe in an in-app browser and reloads after;
  push shows "Not supported" off Android.
  Fixed on the owner's word (3 Dec 2026), web AND native, migration `bl_acct_0624` (staging, and PROD on 3 Dec 2026 with the owner's go-ahead — anon SECURITY DEFINER names unchanged, 36):
  Profile "Save changes" really saves contact name + phone (a new display name = the verified legal name goes through
  "Change a verified detail?" + re-verification); Business "Save" stores Entity type + Business address
  (`cc_set_my_business`, read back with `cc_my_business`) and now also SAVES a changed MC / USDOT / legal name before
  asking for re-verification (the web used to send only the request). Saves send every profile value back unchanged
  (`update_my_carrier_profile` writes all its columns). Checked in both twins (the RPC bodies printed) and against
  STAGING in a rolled-back transaction.
  Smooth loading (owner request, 3 Dec 2026): `src/lib/rcache.ts` keeps every read's last answer (memory + the
  phone, per signed-in user, wiped on sign-out) and `components/skeleton.tsx` gives placeholder cards + one FadeIn.
  Done on Dashboard (all 11 card reads fetched together, the page revealed in one piece; revisits and cold starts draw
  at once and refresh quietly), Account, Today, Load Board, My Loads, Fleet (9 card reads warmed together), Finance
  (invoices + Earnings 30d + payment profile; the cards' "Loading…" lines are placeholder lines now) and Documents
  (its shaped page kept via `keepLocal`). Checked with `SLOW=1 node tools/compare/nat.mjs tabs on`: first visit =
  placeholders then the whole page, revisit = filled in 150 ms. Boot spinner gone (6 Dec 2026): `CarrierProvider` draws the portal
  from the kept `cc_my_driver_context` + `cc_pocket_overview` (+ dispatch prefs) and replaces them with the fresh answers; only a
  "ready" portal is drawn from the phone's copy — unlinked / paused / not-a-carrier wait for the fresh answer, and a cold start
  with no network keeps the kept portal instead of the error page. The Online switch reads the saved preferences first if they
  have not arrived yet (never saves empty lanes over them). Checked: `SLOW=1 node nat.mjs <boot|bootdrv|bootsusp|bootoff> off`
  (owner, driver, driver paused meanwhile → Access paused, no network → kept Dashboard; no spinner in any). Still open: the
  smaller cards inside Settings/Health/Dispatcher when those tabs are built.
  Metric strip: four equal tiles, one-line value + label ("Rating", "Week net", money shortened to $12.4k).
  Every bottom sheet (`cpx` Sheet): the dim area and the sheet are siblings now, so the sheet scrolls wherever the
  finger lands; it slides up with a grab handle.

### 2.10 Settings (`loadSettings` :3507)
Theme (Light / Dark / System), push, Online / Offline, cost per mile, bottom-bar shortcuts, 2FA
set-up / turn off, "Sign out everywhere", "Download my data", devices, "🎁 Invite & earn", delete
account / cancel deletion.
**Native: done (3 Dec 2026)** — `src/screens/settings.tsx`, opened from the drawer (☰ → Settings; the top bar has no
account menu). Same nine cards, words and server calls; Account-page card look (navy icon tiles). On the owner's word
(premium, aligned, "inDrive/Uber"): the theme switch is one track with a sliding thumb, and the shortcut picker is a live
copy of the bottom bar + every tab as an equal tile in a 3-column grid (place number 1–4 on picked tiles), instead of the
web's wrapping chips. Shortcuts are saved in `lb_tabs` and the bar changes at once (`setTabs` in `lib/carrier.tsx`).
The phone now pings `device_seen` (start, every 2 min, on resume — `lib/device.ts`) so "Devices signed in" marks
"this device". 2FA: QR drawn from Supabase's SVG + "Copy the key" (the phone cannot scan its own screen). "Download my
data" goes to the share sheet; the referral link is copied / shared through the phone. Push card only on Android.
Checked: browser preview light + dark (`node nat.mjs sett <off|on>`, web twin `steps12.mjs`). Not yet run against real
staging (2FA enroll/verify and the deletion request need a real login).

### 2.11 Ratings (`loadHealth` :3249)
Tier banner, account health score, performance breakdown with fix buttons, "What to fix today",
trust profile, approved brokers, ratings summary, "Submit plan of action →", strikes list.
**Native: done (3 Dec 2026)** — `src/screens/ratings.tsx` (drawer → Ratings). Same twelve cards in the web's order, same
words, same six reads (kept answers + placeholders + one fade-in; the page stands on `cc_account_health`, the rest drop out
on error like the web). Owner look: Settings/Account cards with navy icon tiles, line icons for the web's emoji (new glyphs
star, medal, chart, bolt, wrench, users, info), four equal tiles, the gauge centred above its text; breakdown areas open on
tap. "Submit plan of action" keeps the context as `keepLocal('poa_ctx')` (the web's sessionStorage `lb:poa:ctx`) for 2.12.
Checked: browser preview light + dark (`node nat.mjs rate <off|on>`, web twin `steps13.mjs`, data shapes read from STAGING
for carrier-owner@lb.test in a rolled-back transaction). Not yet walked with a real staging login.

### 2.12 Account reinstatement (`loadReinstate` :2954)
Deadline, conversation thread, "What we need from you" with file slots, description, "Submit
request" / "Submit plan", history.
**Native: done (3 Dec 2026)** — `src/screens/reinstate.tsx` (dashboard's paused / demand cards, and Ratings → "Submit plan of
action"). Head card (reason, the dropped factors, the demand and "more info" boxes with the live deadline line), the status
tracker while a request is open, "What we need from you", the form (one option per requirement + "Other", the guide card,
file + camera, the same upload checks as Documents, attached list with Remove, description, the web's three submit checks)
and the issue-wise conversation (day separators, you/LoadBoot bubbles, attachments → Documents). The web's unused "Previous
requests" card (`void histCard`) is not copied. A quiet refresh does not wipe a half-typed answer.
Checked: browser preview (`node nat.mjs rein|poa off`, web twin `steps14.mjs`); staging rows read in a rolled-back transaction.
Not yet submitted against staging (it writes a real request + document).

### 2.13 Dispatcher (dispatcher-desk.js)
Progress steps, dispatcher card or wait cards, contact tiles, stats + call log, "What your
dispatcher needs from you", rules row, thread chat, "Pause bookings" / "Resume dispatcher",
"Request a change", "Report a contact" form.
**Native: done (3 Dec 2026)** — `src/screens/dispatcher.tsx` + `src/components/thread-chat.tsx` (owner logins only; drivers
never get the tab). Hero for every stage (not started / in review / info needed / rejected / approved countdown or the
delay card with the CC reason, note and ETA / assigned with badges) and the 5-step journey; the orange "stopping your
dispatcher" list with "Fix now →" links (or the green all-clear); contact tiles (WhatsApp always, call + mailbox once
released); "Protect yourself — one rule" + the report form; 5 stats; the shared thread (bubbles, day separators, ET
times, reply-to quotes that jump, Retry/Delete, 4000-char guard, kept draft, chips, read-only bar, 20 s poll, the
conduct-guard log); Pause / Resume + "Request a change"; setup card (rules, availability gate, readiness ring); call log;
the two explainer cards. Same words and server calls. Different on purpose: Settings card look (navy tiles, line icons
— new glyphs globe, play, pause, callin, callout, cal, handshake); the web's prompt() for a pause reason is an inline
box; the thread box follows the app theme (the web desk always draws it dark); `#availability` → Dashboard.
Checked: browser preview light + dark (`node nat.mjs disp|dispw <off|on>`, web twin `steps15.mjs`), data shapes read
from STAGING (carrier-owner@lb.test = approved + overdue; the training carrier's assigned desk + thread) in rolled-back
transactions. Not yet run with a real staging login; Pause / change request / report not sent on staging (they write
real rows and alert staff).

### 2.14 My Profile (profile-view.js)
"This is how brokers see you" card, FMCSA live panel, "📂 Full FMCSA profile", "⬇ Download full
report".
**Native: done (3 Dec 2026)** — `src/screens/profile.tsx` + `src/lib/profile.ts` (owner logins; a driver's My Profile is
driver-mode Me, 2.19). Photo (tap = avatar AND company logo, like the web: `cc_set_my_avatar` + `org-logos` + `cc_set_org_logo`),
name + status badge (paused / plan of action / ✓ VERIFIED / docs verified — approval pending / Not submitted / Under review),
DOT · MC · city, "This is how brokers see you", the 4 FMCSA numbers, Equipment, Lanes, "Your truck, as we have it on file"
(equipmentDetailCard, carrier wording, "We still need these from you"), the compact Dispatch preferences card (first 8 + "+N
more", Edit → Account; `PrefsCard compact`), Compliance chips (COI, W-9, Signed Agreement, FMCSA Authority, Factoring,
Banking / "in review"), then the 7-tab Full FMCSA profile read straight from data.transportation.gov (same datasets, queries
and arithmetic; kept on the phone trimmed, so a revisit opens filled). "⬇ Download full report" is NOT on the carrier page
on the web — it lives only in `renderFmcsaOnly` (Command Center), so it is not copied.
Different on purpose: Account card look (navy tiles, line icons — new glyphs eye, folder), FMCSA tables as phone rows,
the 7-tab strip slides with edge fades + round arrows (owner's ask, 3 Dec 2026 — the Finance tabs' pattern),
the 5 BASIC tiles wrap 3+2, the truck card follows the app theme (the web paints it with dark colours in light theme too,
so its text is white on white there).
Checked: browser preview light + dark (`node nat.mjs prof|profn <off|on>`, web twin `steps16.mjs`, canned FMCSA rows);
staging reads for carrier-owner@lb.test in a rolled-back transaction (shapes match; its `equipment_detail` is empty, so
no truck card); the live FMCSA API answers every query for its DOT (44 inspections, 44 violations, 6 crashes). Not yet run
with a real staging login; photo upload not sent on staging.

### 2.15 Market Rates (:2887)
Shared market widget + "⛽ Diesel prices" card.
Done 3 Dec 2026 (`src/screens/rates.tsx`): hero + lane form, lane card (audience carrier / shipper / broker / staff,
spread bar, 12-week trend, source), national snapshot tiles (tap = that equipment, scrolls up), diesel card. Checked in
the browser preview, light + dark, with staging's real answers canned (`node nat.mjs mkt`, web twin `steps17.mjs`).
Not yet on a phone or with a live staging login.

### 2.16 Support (`loadSupport` :8827)
Dispatch desk contacts, help-centre FAQ, "Raise an issue" (subject, body, attachments), "Your
tickets", "Reported trip issues".
Done 3 Dec 2026 (`src/screens/support.tsx`, `src/lib/support.ts`): desk (WhatsApp from `lb_contact_channel`, not the web's
typed number), searchable Help center, Raise an issue with attachments (to document review) and the offline outbox
(`lb_ticket_outbox`, sent on sign-in and when the connection returns), Your tickets, Reported trip issues. Checked in the
browser preview light + dark (`node nat.mjs sup`, web twin `steps18.mjs`). Not yet sent for real on staging or on a phone.
**7 Dec 2026 (driver login, rolled-back staging transaction):** `cc_pocket_my_issues` and `cc_pocket_raise_issue` refuse
`driver@lb.test` with "not a carrier account", so a driver's Support shows "Failed to load." under tickets and cannot send
one — the web (`app.js` :9012) did the same. Fixed for both by `migrations/bl_drv_0633_driver_support_tickets.sql` (owner's
request, staging 7 Dec 2026; prod after his yes). A driver sees only his own tickets. See `tools/rpc-check/README.md`.

### 2.17 Safety (`loadSafety` :9346)
"Call 911", "24/7 Dispatch support", "Report a problem on this trip" sheet (6 kinds, what you
need, note, photo), "My reports", emergency contacts, safety centre links.
Done 3 Dec 2026 (`src/screens/safety.tsx`): Call 911 + 24/7 Dispatch support, "Emergency on a trip?" card on the first
active trip, the report sheet (live location required, 6 kinds with their proof rules, what you need, note, proof via the
file/camera box uploaded to documents/other, send), My reports (newest 6, status pills), emergency contacts (call, remove
with confirm, add), Safety centre links. Checked in the browser preview light + dark (`node nat.mjs safe`, web twin
`steps19.mjs`) and on staging in rolled-back calls as carrier-owner@lb.test (trips, add contact, list, report, my reports)
and driver@lb.test (report). That staging check found `cc_report_trip_incident` broken since bl_drv_0344a (14 Sep 2026:
`assert_trip_mine(p_trip, uuid)` → 42703 on every call, so no carrier could send a trip emergency report from the web
Safety tab either; prod had 0 incident reports ever). Fixed by `bl_drv_0625` (one-line anchor patch): staging 3 Dec 2026, prod
the same night at the owner's word (prod anon SECDEF list unchanged: 36, same names; a rolled-back call with a made-up user
now gets past that line to 'no carrier context').
Not yet on a phone.

### 2.18 Alerts (`loadNotifications` :9462)
"Needs you" / "Unread", "✓ Mark all read", Today / Yesterday / Earlier, "Fix it" / "Open →", swipe
to mark read.
Done 3 Dec 2026 (`src/screens/alerts.tsx`): Needs you / Unread / All chips (the choice is kept for the visit), ✓ Mark all read,
repeats collapsed with ×n, Today / Yesterday / Earlier, the tone ring around the app icon + corner glyph, Fix it / Open / the
notification's own cta → its tab (lbNotifDest, now shared with the dashboard card), swipe left past 80 px to mark read.
Not like the web: the last answer is kept (instant revisit). Checked in the browser preview light + dark (`node nat.mjs alerts`, web twin `steps20.mjs`; the canned
server now remembers mark-read, so the swipe and Mark all read are seen working) and on staging in a rolled-back call as
carrier-owner@lb.test (60 rows → mark one → mark all → 0 unread). Not yet on a phone.

Deep links "#tab/target" (LB_DEEP + lbRunDeepLink :226) — done 3 Dec 2026 (`src/lib/deep.tsx`): a notification's url lands on
the card: Documents rows (insurance/coi, authority/mc, bank, w9 → opens the W-9, agreement → opens the agreement, …, checklist,
upload), Onboarding (opens the Documents step, same rows), Fleet (drivers / trucks cards, add-driver / add-truck → opens the form),
Dashboard + Load Board availability card, Account sections (chip lit too). Scroll to the middle, 2 px blue outline 3.5 s, "!" pressed
after 0.5 s, unclaimed links dropped after 8 s. Checked in the preview (`node nat.mjs deep <off|on>`): Documents COI row, Add truck
form, Account Payments. Onboarding targets not run in the preview.
Push taps — done 4 Dec 2026 (`onPushTap` in `src/lib/push.ts`, used in `src/app/index.tsx` Shell): a tapped phone notification
(also the one that started the app) opens the tab its FCM `url` names and the card for "#tab/target"; a tab this login does not
have lands on Alerts; no hash → Dashboard; the unread badge refreshes. Checked in the preview (`node nat.mjs pushtap off`, needs a
temporary hook — see README): #documents/w9, #account/security, unknown tab → Alerts, #trips. Android only (iPhone push is not
registered yet, see push.ts); not yet tapped on a real phone.
Documents tab "w9" / "agreement" (4 Dec 2026): the row is outlined always, but the sheet opens only while the row shows its
Start your W-9 / Sign button — same as the web, which now carries `data-lb="docbtn-w9"` / `docbtn-dispatch_agreement` on the
Documents tab too (app/carrier/app.js loadDocuments; before that a CC live-chat link `#documents/w9` only scrolled there).
"checklist" / "upload" land on the checklist card / extra upload card.

Dashboard Notifications card = the Alerts row (owner, 4 Dec 2026; web AND app): the web card drew text rows with "Mark read";
now both draw the Alerts row (web `lbNotifRow` + `lbNotifCollapse` in app/carrier/app.js, app `NotifRow` / `collapseNotifs` /
`goNotif` exported from `src/screens/alerts.tsx`): icon + tone ring + glyph, tone label, ×n, time, action button, "new", swipe left
to mark read (no "Mark read" button any more — tapping the row also marks it read). Both read `cc_pocket_notifications(20)` for the
card because `cc_carrier_dashboard.notifications.recent` has no template_key (no DB change). Preview checked light + dark, web and
app (`steps21.mjs`, `nat.mjs dashn`); Fix it → My Loads on both. Not yet on a phone.

### 2.19 Driver-mode screens (driver-mode.js)
Today, Me (phone, CDL + medical card upload), Earnings, Documents status (read-only), Fleet
(read-only). The other tabs are the owner screens, narrowed by the server.
**Native: done (4 Dec 2026)** — Today = `src/screens/today.tsx` (3 Dec); Me / Earnings / Documents / Fleet =
`src/screens/driver.tsx`, routed in `src/app/index.tsx` exactly like app.js :2869-2873 (a driver's account / settings /
profile tab = Me, finance = Earnings, documents, fleet). Same server calls and words: Me = name + "Driver at …", licence /
medical line, phone + Save phone (`cc_driver_update_my_profile`), My documents when `docs.upload_own` (`cc_driver_my_docs`,
status pills, Open = 5-minute link; Upload CDL / medical card with Expiry → `documents/{uid}/driver-docs/{kind}-…` +
`cc_driver_doc_upload`, PDF/JPG/PNG/WEBP ≤ 10 MB), App card, Account → Sign out. Earnings = Last 30 days (4 KPIs + up to 20
rows, `cc_driver_my_earnings(30)`), Fuel & road expenses note, Settlements (`cc_driver_my_settlements`), "not turned on" line —
each only with its permission. Documents = `cc_pocket_compliance` read-only rows. Fleet = `cc_pocket_trucks` (+ `cc_pocket_drivers`
with `team.view_drivers`).
Also from driver-mode.js, in `src/lib/carrier.tsx`: the heartbeat (`cc_driver_heartbeat` on start, every 60 s and on return while
the app is in front; platform, model, location allowed) and the live channel on `driver_access_events` (permissions changed →
toast + the context is read again, so the menu changes; paused / removed / resumed → read again — also lifts the "Access paused"
page by itself; document reviewed → toast + Me reloads its list). A tab the owner just took away lands on Today.
Different on purpose: the App card always shows the installed state ("Android · installed" / "iPhone · installed" + device
model) — the web's Play Store / Home-Screen / desktop branches are for a browser; upload buttons carry the line camera icon
(no 📷) and open a sheet "Take a photo" / "Choose a file (PDF or photo)" (what a phone's file box offers); the web draws the
My documents rows inside its `.cp-muted` loading box (centred and indented) — native draws them as normal rows; answers are
kept for an instant revisit and every page pulls to refresh.
"I own & drive" (`owner-driver@lb.test`): the web has no separate screens — it is the owner portal with the "I own & drive" role
card (sign-in label "Owner-operator") and "Me — I'm driving this load myself" in the assign form, both already native; staging's
`cc_my_driver_context` answers `owner` for that login (checked 4 Dec 2026).
Checked: browser preview light + dark against the web (`STEPS=./steps24.mjs node web.mjs drv <off|on> '#dashboard'`, `node nat.mjs
drv <off|on>`; `RPCLOG=1` also shows Save phone and a CDL upload going out with the right path, kind and expiry); staging reads
as driver@lb.test in a rolled-back transaction with the optional permissions granted (earnings, settlements, compliance,
trucks, drivers — shapes match the canned ones). Not yet with a real login on a phone; no upload or phone change sent on staging.
Tour fix (4 Dec 2026, web AND app): a driver with `loads.view_board` ("Driver + book loads") got the DISPATCHER tour —
"Welcome to the dispatch seat", "The fleet at a glance", "Post an empty truck", "Assign a driver and a truck", a stop on #fleet
("Add your trucks and drivers", a tab that driver does not have) and "Add a driver" — and no Safety / check-in / POD stops. Proven by
walking it in the web portal (`web.mjs drvbook`). Now every driver login gets the DRIVER flow (6 stops): `tourRole` in
app/carrier/app.js and `roleOf` in `src/components/tour.tsx`. The owner flow is unchanged (11 stops). The DISPATCHER flow stays in
tour-content (preview harness) but no carrier login uses it. The compare harness also set the tour as `{done:true}` (tour.js reads
`status`), so every web reference run started the tour; it now writes `{status:'done'}`.

## 3. Across the whole portal
- Gates: onboarding / compliance, paused account, availability gate, location to book, hazmat,
  equipment match, VIN on COI, shipper terms, driver permissions.
- Guided tour (tour-content.js): owner 11 stops, driver, dispatcher; floating "?" help.
- Notifications: in-app feed, bell badge, app-icon badge, toasts, push.
- Live updates: only `driver_access_events` (two channels); everything else is polling.
- Theme: Light / Dark / System, default light. Language: English only.
- Phone features: GPS (deadhead, booking, check-ins, tracking, safety, driver heartbeat), camera
  (emergency photo, POD scan, Scan to PDF, dock proof, driver documents), file upload (buckets
  `documents`, `org-logos`), share, clipboard, call / WhatsApp / map-app links, PDF printing.
- Also loaded: live-chat widget, WhatsApp support button, telemetry, form drafts.

## 4. Size
About 31 screens (17 menu/hash screens, 5 driver-mode views, 8 before-the-portal screens, the trip
map); Finance has 6 sub-tabs, Onboarding 6 steps, Account 10 sections. About 60 popups/forms plus
about 15 inline forms. About 220 server functions (counted by name matching — a few either way),
8 edge functions.

## 5. Not verified yet
- Driver form phone/email labels; first section of the truck form.
- Server calls inside `shared/market-widget.js`, `shared/thread-chat.js`, `shared/ui/chatWidget.js`,
  `shared/ui/prefs-card.js`, `shared/ui/carrierDetail.js`.
  **Checked 6 Dec 2026:** driver form labels match the web word for word ("Driver name *", "Phone", "Email", "License #",
  "State", "License expiry", "Medical expiry"); the truck form's first section ("The truck": Unit number, Plate,
  Equipment) matches, including the web's own `*` / `(optional)` relabelling. Every server call of the five shared files
  has its native twin: cc_lane_rate + get_public_market_rates (`screens/rates.tsx`), dispatcher_thread_list / _send /
  _mark_read + contact_guard_report (`components/thread-chat.tsx`), lc_* via liveChatCore.js (`lib/live-chat.ts`);
  prefs-card.js and carrierDetail.js make no server calls. `carrierNotesCard` is imported by the carrier profile but
  only the Command Center calls it, so it is not a gap.
