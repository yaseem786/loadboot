# Carrier portal: owner's A-to-Z walk (native app, Android + iPhone)

Made 6 Dec 2026 for NATIVE-PLAN Step 3. This is the ONE walk-through of the carrier portal: every screen, per role, with
which login. Walk it once on both phones, then send the list of what is wrong. The fixes are made before anything new.

## How to use it

- **Staging only.** Every login below is a staging test account. Nothing here touches prod or a real carrier.
- **Phones:** itel A60s (Android) and iPhone, both on the dev build, Metro running on the laptop
  (`npx expo start --dev-client --max-workers 1`). Tick **itel** / **iPhone** on each line as you go.
- **Reporting a fix:** number + what is wrong, e.g. `A4.3 iPhone: cancel penalty text cut off`. A screenshot helps.
  Only things that are WRONG or MISSING compared with the web app. No new ideas yet; keep those on a separate list for later.
- **Compare with the web:** if unsure, open the same screen on loadboot.com with a laptop or phone browser (staging logins
  do not work there; compare against your own prod view, read only).
- **"Do not press"** means the button opens, you check the screen, then you cancel. Pressing it would change the shared test
  account and the next step would break.
- **Already different on purpose** (do NOT report these): the list at the end, section Z.

## Logins (all staging, one shared password; you have it)

| Role | Login | What it is |
|---|---|---|
| Carrier owner | `carrier-owner@lb.test` | owner of TRUCKING ENTERPRISE INC, approved, has trucks, drivers, trips |
| Driver | `driver@lb.test` | driver "Marcus Reed" of the same carrier: what the owner assigns shows up here |
| I own & drive | `owner-driver@lb.test` | OWNER DRIVER TEST LLC, approved, no truck and no documents yet ("Action needed") |

Best order: Part A (owner) on the itel → Part B (driver) on the iPhone → Part D (both at once: owner on the itel, driver on
the iPhone) → Part C (I own & drive) → Part E (phone features) on both. Then swap the phones for A and B quickly
(same checks, the other phone).

Before starting (one-time, staging dashboard): Supabase staging → Auth → URL Configuration → Redirect URLs must have
`loadboot://**`. Without it A0.6 (forgot password), A0.5 (sign-up confirmation) and D3 (driver invite) open the wrong page.
I could not confirm from here whether it was added.

---

## Part A — Carrier owner (`carrier-owner@lb.test`)

### A0. Before the portal
1. Fresh app start (signed out): portal chooser — LoadBoot logo, Carrier / Partner / Agent cards, "Create an account", footer. ☐ itel ☐ iPhone
2. Carrier → role chooser: Carrier owner / Driver / I own & drive, "‹ Change role", "All portals", "Staff member? Open the Command Center →". ☐ itel ☐ iPhone
3. Sign in with a wrong password: the error line, nothing else happens. Eye icon shows / hides the password. ☐ itel ☐ iPhone
4. Sign in correctly: brand intro, then the Dashboard straight away (no spinning circle in between). ☐ itel ☐ iPhone
5. Sign up form (Carrier owner): Company, Your name, country code + Mobile, SMS checkbox, "Create account". Only create an account with an email you own; it really creates a staging account. Confirmation link in that email opens the app and signs in. ☐ itel ☐ iPhone
6. "Forgot password?" → email → link opens the app on "Set a new password" (too short / not matching errors, then save → portal). Do this with an email you own, not carrier-owner@lb.test (you would change the shared password). ☐ itel ☐ iPhone
7. Close the app fully and open it again: straight to the Dashboard (stays signed in, no spinner). ☐ itel ☐ iPhone
8. First sign-in on a phone: the SMS opt-in card ("Yes, text me" / "No, email only"); × hides it. ☐ itel ☐ iPhone

### A1. Shell
1. Bottom bar: Dashboard, Load Board, My Loads, Fleet + the raised orange **Post** button; Alerts badge count. ☐ itel ☐ iPhone
2. ☰ drawer: photo, name, rating, email (tap → Account); stat strip (Active trips, Delivered · week, Revenue · week); every menu item in the web's order; "Action needed" pill on Documents when something is due; Notifications; Settings; Sign out; the Online switch line at the bottom. ☐ itel ☐ iPhone
3. Top bar: WhatsApp, Light/Dark, bell. "?" help → tour, live chat. ☐ itel ☐ iPhone
4. Android back: any tab → Dashboard → leaves the app. iPhone: swipe-back on pushed screens. ☐ itel ☐ iPhone
5. Dark theme on every screen you visit below at least once (switch in the top bar). ☐ itel ☐ iPhone

### A2. Dashboard
1. Active-trip hero (Booked / At pickup / On the road), countdown, "🗺 Open trip map", "▶ Start your trip". ☐ itel ☐ iPhone
2. Status hero for this account (approved / documents verified), the tiles (Active trips, Offers, Delivered, Revenue). ☐ itel ☐ iPhone
3. Banners that apply: NOA, COI-trucks, verify documents ("Hide for 2 days"), fees due, money owed (→ Finance › Money in). ☐ itel ☐ iPhone
4. Availability card: "+ Post availability", "✓ Still available today", "Truck moved — update", "+ Add truck", "+ Add driver". ☐ itel ☐ iPhone
5. Profile-strength card, break-even card, dispatcher card ("Open Dispatcher tab", "Message", "WhatsApp"). ☐ itel ☐ iPhone
6. Notifications card: rows like Alerts, swipe left marks read, "Fix it" goes to the right tab. ☐ itel ☐ iPhone
7. Pull down to refresh. ☐ itel ☐ iPhone

### A3. Post your truck (orange Post button)
1. Quick post: truck, state → city, Today / Tomorrow, "Post availability" → toast, card appears on Dashboard + Load Board. ☐ itel ☐ iPhone
2. "More details" full form: EMPTY / BOOKED, from → until, pickup miles, equipment, min $/mi, hours left, notes, "Auto-request matching loads". ☐ itel ☐ iPhone
3. Leave the form half filled, close it, reopen: "Picked up where you left off" + "Start fresh". ☐ itel ☐ iPhone
4. "🏢 Broker packet — what YOU get" preview. ☐ itel ☐ iPhone
5. Edit the posting (✎), "Repost", "+3 days", "Not available", delete (confirm). ☐ itel ☐ iPhone

### A4. Load Board
1. Tabs "📨 Requests" / "🌐 Available loads". Request card: countdown, "Accept · $rate", "Decline" with reason. ☐ itel ☐ iPhone
2. Filters: origin + radius, destination + radius, equipment, trailer, min $/mi, FTL/LTL, sort, Apply / Clear. ☐ itel ☐ iPhone
3. Chips: Trip Builder, "🔔 Alert me", "★ Saved", "📋 From my dispatcher". ☐ itel ☐ iPhone
4. Load card: badges, deadhead, "Pays ~N days", rate, profit; "Details" (Load overview, stops popup). ☐ itel ☐ iPhone
5. "Request to book" and "Propose rate" sheets: the gates (location, hazmat, equipment, shipper terms). Location gate: turn phone location off → the "turn on location" card. ☐ itel ☐ iPhone

### A5. My Loads (test trip `caa7e45c`, TEST-1, planned)
1. List, stepper (Booked → Dispatched → In transit → Delivered), countdowns, finished trips as slim rows. ☐ itel ☐ iPhone
2. "Assign driver / truck" popup. ☐ itel ☐ iPhone
3. "📁 Documents & tools": Dispatch sheet, Rate con + "Acknowledge RC", Delivery docs, History, Settlement; each PDF opens the phone's print / share sheet. ☐ itel ☐ iPhone
4. "📦 Dispatch pack", "📞 Contact" (shows +1 (815) 365-1168 Call or WhatsApp, never the 253-7575 number). ☐ itel ☐ iPhone
5. "Report issue", "🚨 Emergency" (8 kinds, photo from camera, new delivery time). ☐ itel ☐ iPhone
6. Pay claims panel (Detention, Layover, Lumper, …), proof upload from camera and from files. ☐ itel ☐ iPhone
7. "✕ Cancel load": reason + penalty preview. **Do not press the final cancel.** ☐ itel ☐ iPhone
8. "▶ Start your trip" → chooser (LoadBoot live map / Google Maps / other apps) → trip map: route, "🚛 I am on my way", "⛶ Full map", "▲ Re-center", "🗂 Trip details", 📄 and ⚠️ hand-offs back to My Loads. ☐ itel ☐ iPhone
9. Proof of delivery: "📷 Scan paper POD with camera", 2 pages → one PDF, upload, shows under the trip. ☐ itel ☐ iPhone
10. "⭐ Rate" the broker after delivery. ☐ itel ☐ iPhone

### A6. Fleet
1. Capacity line, compliance alerts, "🎯 Fleet plan — optimized", 90-day optimization. ☐ itel ☐ iPhone
2. ELD card: provider choice, steps, "Test & connect" (no real ELD needed; check the screens and the error line). ☐ itel ☐ iPhone
3. Drivers: "+ Add driver" form (name, phone, email, licence + state, licence and medical expiry; past date → error). ☐ itel ☐ iPhone
4. Driver access panel: invite (Copy / WhatsApp / Share), "Manage access" (pause / resume / remove: **do not remove Marcus Reed**), driver documents approve / reject. ☐ itel ☐ iPhone
5. Trucks: "+ Add truck", all 10 sections, VIN check on leaving the field, red ring on missing fields, "Save truck". Close half way and reopen: draft kept. ☐ itel ☐ iPhone
6. "Services you offer" chips; "Service & maintenance" → "+ Log service", Delete. ☐ itel ☐ iPhone

### A7. Finance (six tabs in one sliding strip)
1. 💰 Earnings: net profit, KPIs, trip statement, "+ Add" line, "⚙ Cost model", 7d/30d/90d. ☐ itel ☐ iPhone
2. 📥 Money in: owed & in flight, account statement CSV / PDF (share sheet), factoring card, LoadBoot fee invoices (PDF, factoring packet, "Pay now" opens Stripe, receipt upload, Dispute). **Do not pay.** ☐ itel ☐ iPhone
3. 📤 Costs: fuel card import (pick a CSV file), expenses (8 categories). ☐ itel ☐ iPhone
4. 📒 Accounting: QuickBooks "Connect" opens loadboot.com/app/qbo.html (do not finish), "⬇ Export CSVs". ☐ itel ☐ iPhone
5. 🧾 Taxes (tax centre, IFTA miles) and 👥 Payroll (add employee, "Mark paid", delete). ☐ itel ☐ iPhone

### A8. Documents
1. "What LoadBoot needs from you": status pills, Uploaded → In review → Approved tracker, rejection reason. ☐ itel ☐ iPhone
2. Upload / Resubmit from files and from the camera; the AI pre-check answer; "Wrong slot?" (move / keep / cancel); "Instant check found a problem". ☐ itel ☐ iPhone
3. "📷 Scan to PDF" → "✓ PDF ready" → "Attach to my documents" / "Attach to a trip (BOL / POD)" / "Save PDF" / "Discard". (Passed on the itel 6 Dec; iPhone still open.) ☐ itel ☐ iPhone
4. "Upload an extra document": type list, COI guide with copy buttons, "Who can open this". ☐ itel ☐ iPhone
5. W-9 and Dispatch agreement: already approved on this account, so "Download" opens the printable copy. ☐ itel ☐ iPhone
6. "Verify with FMCSA" sheet. ☐ itel ☐ iPhone

### A9. Onboarding (☰ or Dashboard "Fix now")
1. Six steps open with this account's saved answers; "← Back" / "Save & continue"; FMCSA verify on step 1. ☐ itel ☐ iPhone
2. Step 5 documents checklist and manual upload. ☐ itel ☐ iPhone
3. Step 6 review. **Do not press Submit** (it moves the approved test account back to review; if you want this tested, tell me and I run it with a snapshot + restore). ☐ itel ☐ iPhone

### A10. Account (☰ → tap your name at the top)
1. Hero + photo upload (camera and gallery), metric strip, section chips that slide and follow the scroll. ☐ itel ☐ iPhone
2. Profile "Save changes" (name + phone), Business "Save". ☐ itel ☐ iPhone
3. Dispatch preferences (~20 fields) edit + save. ☐ itel ☐ iPhone
4. Security: change email (do not finish), reset password link, "Sign out everywhere" (**do not press**). ☐ itel ☐ iPhone
5. Notifications (7 switches), Payments & payouts sheet (holder match, ABA check; do not save real bank numbers), auto-pay opens Stripe (do not finish). ☐ itel ☐ iPhone
6. Support, Legal, Danger zone "Request pause" / "Request closure" confirms open. **Do not send.** ☐ itel ☐ iPhone

### A11. Settings (☰ → Settings)
1. Theme Light / Dark / System (sliding switch). ☐ itel ☐ iPhone
2. Push card (on both phones now), Online / Offline, cost per mile. ☐ itel ☐ iPhone
3. Bottom-bar shortcuts: pick 4 → the bar changes at once; put them back. ☐ itel ☐ iPhone
4. 2FA set-up: "Copy the key" into an authenticator app, enter the code → on. Sign out and in again → the 6-digit check (A0). Then turn 2FA off again. ☐ itel ☐ iPhone
5. Devices signed in ("this device"), "Download my data" (share sheet), "🎁 Invite & earn" (copy / share). ☐ itel ☐ iPhone
6. Delete account: the screen opens. **Do not request.** ☐ itel ☐ iPhone

### A12. Ratings, My Profile, Dispatcher, Market Rates
1. Ratings: tier banner, health gauge, breakdown (tap opens), "What to fix today", strikes, "Submit plan of action →" opens reinstatement. ☐ itel ☐ iPhone
2. Account reinstatement page: what we need, file + camera, description. **Do not submit** (writes a real request to staff). ☐ itel ☐ iPhone
3. My Profile: photo, status badge, "This is how brokers see you", compliance chips, 7-tab FMCSA profile (slides). ☐ itel ☐ iPhone
4. Dispatcher: stage hero, 5 steps, contact tiles (WhatsApp), stats, thread chat (send one test message), "Pause bookings" / "Request a change" / "Report a contact" open. **Do not send those three** (they alert staff). ☐ itel ☐ iPhone
5. Market Rates: lane form, lane card, 12-week trend, national tiles, diesel card. ☐ itel ☐ iPhone

### A13. Alerts, Support, Safety
1. Alerts: Needs you / Unread / All, swipe left = read, "✓ Mark all read", "Fix it" lands on the exact row (blue outline). ☐ itel ☐ iPhone
2. Support: desk contacts (WhatsApp +1 (815) 365-1168), help centre search, "Raise an issue" with an attachment → appears under "Your tickets". Then airplane mode, raise one more → turn network back on → it sends by itself. ☐ itel ☐ iPhone
3. Safety: "Call 911" (opens the dialer, do not call), "24/7 Dispatch support", "Report a problem on this trip" (needs location; 6 kinds, photo) → "My reports"; emergency contacts add / remove. ☐ itel ☐ iPhone

---

## Part B — Driver (`driver@lb.test`, Marcus Reed)

1. Sign in with role "Driver": no Post button, 5 tabs; Today first. No Online pill, no Compliant chip. ☐ itel ☐ iPhone
2. Today: "Hi Marcus", "Driving for TRUCKING ENTERPRISE INC", the assigned trip card. ☐ itel ☐ iPhone
3. My loads: the trip (`af8118e5`), Start / Continue trip, trip map, "I am on my way", arrive / depart, POD scan. ☐ itel ☐ iPhone
4. Me: licence / medical line, phone + "Save phone", My documents → "Upload CDL" / medical card with expiry (camera + file). ☐ itel ☐ iPhone
5. Alerts, Safety (report on this trip), Support: same as A13, driver wording. ☐ itel ☐ iPhone
6. Earnings / Documents / Fleet / Load board / Market rates: hidden until the owner turns them on (Part D1). ☐ itel ☐ iPhone
7. "?" tour: the DRIVER tour (6 stops), not the dispatcher one. ☐ itel ☐ iPhone
8. Close the app and reopen: Today straight away, no spinner. ☐ itel ☐ iPhone

## Part C — I own & drive (`owner-driver@lb.test`)

1. Sign in with role "I own & drive" (label "Owner-operator"): the owner portal, Dashboard says "Action needed". ☐ itel ☐ iPhone
2. Dashboard / Documents: the missing documents and the missing truck show; "+ Add truck" from the gate. ☐ itel ☐ iPhone
3. Post button with no truck → "add your truck and driver first" gate. ☐ itel ☐ iPhone
4. My Loads → its planned test trip → "Assign driver / truck" → "Me — I'm driving this load myself". ☐ itel ☐ iPhone
5. Start that trip → trip map → "I am on my way" (this account is owner AND driver on one phone). ☐ itel ☐ iPhone

## Part D — Owner and driver together (itel = owner, iPhone = driver)

1. Owner: Fleet → Marcus Reed → Manage access → turn on Earnings (or Documents) → driver phone shows a toast and the new tab within seconds, without reopening. Turn it off again → the tab goes, the driver lands on Today. ☐
2. Owner: pause Marcus → driver phone shows "Access paused" by itself. Resume → back to Today. ☐
3. Owner: invite a new driver to an email you own → email link → invite page in the app → "Create driver account & join" → "You're in" → Open LoadBoot. (Needs `loadboot://**`, see top.) ☐
4. Driver uploads a CDL (B4) → owner sees "Documents (1 to review)" in Fleet → approve → driver gets the toast and the list updates. ☐
5. Owner assigns the test trip to Marcus → it shows on the driver's Today / My loads. ☐
6. Driver starts the trip, then turns GPS off for 10+ minutes → driver phone: "LoadBoot: trip tracking stopped" push; owner phone: "Tracking stopped: Marcus Reed … Last location N min ago". (Passed on the itel 6 Dec as owner + driver on one phone; this checks it across two phones and on the iPhone.) ☐

## Part E — Phone features (both phones)

1. Background GPS: start a trip, lock the phone / switch to another app for 15 minutes while moving → the trip keeps getting locations (dispatcher side shows recent "last location"); iPhone shows the blue location pill. Swipe the app away on the iPhone and note whether tracking continues. ☐ itel ☐ iPhone
2. Camera everywhere it appears: POD scan, Scan to PDF, emergency photo, driver documents, profile photo. ☐ itel ☐ iPhone
3. Push: a push arrives with the app closed and in the background; tapping it opens the exact item (e.g. Documents → that row). iPhone needs the Apple .p8 key + staging `APNS_*` secrets first. ☐ itel ☐ iPhone
4. Calls / WhatsApp / maps links open the right app; share and print sheets open. ☐ itel ☐ iPhone
5. Airplane mode on the Dashboard: the offline line shows; turning the network back on refreshes by itself. ☐ itel ☐ iPhone

---

## Z. Different from the web on purpose (do not report these)

- Top bar: WhatsApp, theme, bell only. No avatar menu (Account / Documents / Sign out are in the drawer), no Online pill or Compliant chip. Live chat is under "?".
- Money banners (fees due, owed to you) have no ×. The Approved card, the COI banner and the availability buttons have the native "premium" look.
- Line icons instead of emoji on Account, Settings, Ratings, Dispatcher, Documents, Onboarding, My Profile; navy icon tiles.
- Finance and My Profile tabs are one sliding strip with arrows; Finance cost-model box sits full width under the 7d/30d/90d buttons.
- The web's small `prompt()` boxes (reject reason, dispute note, pause reason) are bottom sheets or inline boxes.
- Fleet banners stay together with the compliance card; truck / service rows have side padding.
- After joining as a driver there is no "install the app" step (you are already in the app).
- Not copied because the web never shows them: the Load Board decision engine, the Monthly / per-trip P&L cards, "Previous requests" on reinstatement, "Download full report" on My Profile (Command Center only), the web's "share a file to LoadBoot" card.
- Form drafts are kept longer than on the web (posting form 60 min, driver / truck forms 7 days, onboarding while the app is open).
- On the web the truck form's rows touch each other and the three-across boxes cut their hints ("Door openi…"). Copied as it is; say if you want it fixed on both.
