# Dispatcher portal — copy checklist (before native work)

Owner's order, 12 Dec 2026: bring the web DISPATCHER portal into the Expo app 100% — every screen, state, button,
word, rule and RPC. Dispatcher track only (not the referral-partner track, not Partner, not Command Center).

Source of truth: the web code at commit `eec7459`. `/app/agent/` (`app/agent/index.html`) loads `app/carrier/app.js`
with `window.__LB_AGENT = 1`; the agent code there is the auth screen's agent branches (`:780-1000`), `boot` (`:10108-10163`)
and `agentPortal` (`:1054-2510`, with `renderDispatcherHome` `:1274-1745`). The working surface is
`app/agent/dispatcher-workspace.js` (1614 lines), plus `choose-carrier.js`, `carrier-fill.js`, `dispatcher-gaps.js`,
`dispatcher-reapply.js`, `skills-test.js`, `portal-hold.js`, `tour-content.js`, `agent-theme.css` and the `app/shared/`
modules they import. Line refs: `:N` = `app/carrier/app.js` unless the section says otherwise; `cf:` carrier-fill.js,
`dm:` shared/dmail.js, `dl:` shared/dialer.js, `tc:` shared/thread-chat.js.

How this file was written: the code was read in five parts, each part line by line; a label, field or RPC name appears
only if it was read. Anything not read line by line is marked **(unsure)** and listed in that section's "Not verified".
Button labels are quoted exactly; emoji and arrows inside a quote are part of the label as shipped.
The old Play Store Android app was NOT checked (it is said to wrap the web portal; not verified).

**Ticking:** every build item is `- [ ]`. A later session ticks it `- [x]` when the native screen does it and it was
compared with the web in `mobile/tools/compare` (mode `disp…`). Where the native looks better on purpose, the difference
goes in `mobile/DISPATCHER-WEB-DIFFS.md`.

Rules that hold on every screen (from the web code):
- [x] Every time shown is US Eastern (`ET` helpers in dispatcher-workspace.js `:100-135`) unless a section says the web uses the device zone. — native: workspace times use the ET helpers (lib/agent-ws ET, ws-kit DateField); date-only lines in status / settings keep the web's own format.
- [x] No alert / confirm / prompt — sheets only (the web's `modal` / `ask` / `confirmBox`, section 3.8). Native: `Sheet` in `cpx.tsx`.
- [x] The server decides what a dispatcher sees (`dispatcher_workspace_feed`); the app never widens it.
- [x] Contact lines come from `lb_contact_channel()`; the Riley number (469) 253-7575 is never shown.

---

## Progress

- 12 Dec 2026: checklist written (commit 4c71fa7). Section 0.4-0.8 drawn in `src/screens/agent/auth.tsx` (route `agent-auth`),
  Launch tile opens it, the signed-in route picks the Agent Portal by the remembered portal (`lib/agent-portal.ts`).
  12 Dec (later): packages installed with the owner's yes; `npx tsc --noEmit` and eslint on the changed files are clean.
  Not yet compared with the web in the preview (needs a `disp` mode in tools/compare).
- 12 Dec (later): 0.12-0.15 built (`screens/agent/gates.tsx`, `phone-verify.tsx`, `lib/agent-gates.ts`, `lib/agent-dial.ts`),
  mounted over the placeholder portal; 0.10 is the shared native `app/mfa.tsx` (same words and calls). Compare mode `agauth`
  added (`STEPS=./steps-ag.mjs node web.mjs agauth <off|on>` / `node nat.mjs agauth <off|on>`).
- 12 Dec (later): section 1 (shell) and 0.11 (boot extras) built: `lib/agent.tsx` (data, track flags, nav, bell, device ping),
  `screens/agent/shell.tsx` (top bar, bell sheet, tab bar, drawer), `settings.tsx`, `track-chooser.tsx` (chooser + "No carrier
  account"), `kit.tsx`; `portal.tsx` composes them. Dashboard is a placeholder until section 2. 1.11 tour waits for section 2-5 targets.
- 13 Dec: section 2 built: `lib/agent-disp.ts`, `screens/agent/disp-home.tsx` (state machine), `disp-apply.tsx` (form + 2.2a),
  `disp-gate.tsx` (re-apply gate), `disp-status.tsx` (ID card, banners, status, rejected, re-apply, carriers, rules), `disp-edu.tsx`,
  `disp-test.tsx` (skills test), `disp-choose.tsx` (fleet book). Mounted as the Dashboard in `portal.tsx`. 2.9's workspace items wait
  for sections 3-5 (a "Your workspace" card stands in). 2.6's "test module failed to load" card has no native case (nothing is lazy-loaded).
  **A tick means: built and checked line by line against the web code.** The screenshot compare is still owed: this cloud
  copy cannot download a browser, so the light/dark screenshots run on the owner's machine (listed in the A-to-Z walk).
- 13 Dec (later): section 3 built: `lib/agent-ws.ts` (feed, queue, time helpers, preference tiles), `screens/agent/ws.tsx`
  (workspace frame, tabs, deep links, trial feedback, drawer, More sheet, clock), `ws-kit.tsx`, `ws-today.tsx`, `ws-trucks.tsx`,
  `ws-fill.tsx` (the carrier work sheet from `carrier-fill.js`); the phone header, bottom bar and training strip come from the
  workspace through `WsChromeCtx` (`shell.tsx`, `portal.tsx`). Mounted under the ID and status cards in `disp-home.tsx`.
  Open in section 3: the softphone (dialer, owner decision), realtime hints (`dispatchLiveJoin`), the Email tab (needs a
  native package, owner decision); `cityST`, `readRateCon` and `stars` land with sections 4-5. Tabs of sections 4-5 show a
  "open it on the website for now" card until built.
- 13 Dec (later): section 4 built: `screens/agent/ws-bookings.tsx` (Bookings tab, booking sheet, edit, stops editor, trip panel,
  Log a booking with the RC reader), `ws-brokers.tsx` (Brokers, broker sheet, Money), `ws-messages.tsx` (Messages, full screen);
  `lib/agent-ws.ts` gained the booking, broker and trip RPCs, `readRateCon`, `cityST`, `estimateMiles`, `docUrl`. Open in section 4:
  4.9 (the shared chat, re-checked in the walk-through), 4.10 live hints (not built), 4.11 (lands with the Board).
- 13 Dec (later): section 5.1-5.3 and 4.11 built: `screens/agent/ws-board.tsx` (Board: your posts, board lists, details,
  matches, Post the truck, Post a load with the broker screen), `ws-more.tsx` (My KPIs, Packet); `lib/agent-ws.ts` gained the board
  RPCs and `postMissing` / `postSeenLine`; `ws-kit.tsx` gained `DateField`. 5.4 is `ws-fill.tsx` from section 3 (ticks owed after
  the walk-through re-check). Open: 5.5 mailbox and 5.6 dialer (new native packages, owner decision), the realtime send after a post.

## Contents and build order

| # | Section | Build order |
|---|---------|-------------|
| 0 | Before the portal — launch tile, track chooser, sign in / create account, confirm email, forgot password, recovery, 2FA, boot order, portal hold, phone gate | 1 |
| 1 | Shell — data before the shell, track flags, nav (Dashboard + Settings for a pure dispatcher), bell, drawer, Settings, theme, sign-out, tour | 2 |
| 2 | The journey — application form (+WhatsApp verify), re-apply gate, ID card, screening / suspended / rejected, skills test, choose your carrier, trial / verified / active → workspace | 3 |
| 3 | Workspace A — frame, clock, tab bar, deep links, trial feedback, sheets, Today + work queue, Trucks (carrier card, preferences, drivers, truck card) | 4 |
| 4 | Workspace B — Bookings, booking detail, edit + stops, trip panel, Log a booking (rate-con reader), Brokers, Money, Messages (shared chat), live hints | 5 |
| 5 | Workspace C — Board (post a load for the carrier), My KPIs, Packet, carrier work sheet (Trucks overlay), company mailbox, dialer | 6 (mailbox + dialer last, see decisions) |

Native pieces to reuse before drawing anything new: `CpBtn`, `FormSec`, `Pill`, `Row`, `Select`, `ChipGrid`, `Sheet`
(`cp.tsx` / `cpx.tsx`), `thread-chat.tsx`, `training-banner.tsx`, `tour.tsx`, `skeleton.tsx`, `toast.tsx`, `lib/dial-codes.ts`,
`lib/us-geo.ts`, `lib/rcache.ts`. New code: `mobile/src/screens/agent/`, `mobile/src/lib/agent*.ts`.

## Decisions for the owner (found while reading; nothing is built around them yet)

- **Referral-program parts a pure dispatcher sees on the web** (12 Dec) — DECIDED 13 Dec: keep them, as on the web: the drawer's three numbers (Referred, Carriers,
  Clearing → My Referrals / Earnings), Settings rows "Agent code" and "Referral link", the "Open Verification Center" button
  (goes to the referral Verification Center) and "My signed documents" (agent agreement, tax form, program rules). The native
  app shows them the same way as the web; the referral pages those buttons open show a "use the website for now" card.
  Decide: keep them for dispatchers, or hide them on both web and app.

1. **Dialer (section 5.6).** DECIDED 13 Dec: build it (owner: "as in the web and the old app"); one package, react-native-webview. The web softphone is Telnyx WebRTC (`@telnyx/webrtc` 2.27.10, vendored in
   `app/shared/vendor/telnyx-webrtc.js`) plus browser-only APIs. The Expo app has no WebRTC package. A native dialer needs a
   new native package (Telnyx React Native SDK or react-native-webrtc) → new APK, not an OTA. Until he says yes: native shows
   the dispatcher's `tel:` links through the phone's own dialer, and the dialer dock is not drawn.
2. **Company mailbox (section 5.5).** DECIDED 13 Dec: built with react-native-webview. Inbound HTML mail needs a script-less WebView; `react-native-webview` is not installed
   (new native package). Until he says yes: list, read as plain text, compose and reply can be built; HTML bodies show as text.
3. **"Estimate" miles bug (section 4.5).** The web's Estimate button passes typed text to `roadMiles`, which needs
   `[lat,lng]`, so on the web it always shows the "Could not estimate" toast. Copy the bug, or geocode first (then the web
   gets the same fix later)? Native default until he decides: same as the web.
4. **Skills test questions** come from the server (`dispatcher_test_my`), not the web code — nothing to copy by hand; the
   native screen draws whatever the server sends.


---

# Dispatcher portal — copy checklist, Section A (0 "Before the portal" + 1 "Shell")

Source: `/app/agent/index.html` loads `app/carrier/app.js` with `window.__LB_AGENT = 1` (index.html :26, :57).
`app.js` line numbers are written `:N`. Other files are named. Scope: DISPATCHER track only.
A label/RPC appears only if read in code; anything else is **(unsure)** and listed at the end.
Wrapper → RPC names are from `app/shared/api.js`; auth calls are Supabase auth in `app/shared/session.js` (not `rpc`).

---

## 0. Before the portal

| # | Step | Source | Notes |
|---|------|--------|-------|
| 1 | Splash "Agent Portal" | `app/agent/index.html` :35-55 | Dark radial bg, logo icon + wordmark animation, caption "Agent Portal", sliding blue bar. |
| 2 | Boot | `boot` :10114 | `#…type=recovery` → `recoveryScreen`; no session → `authScreen`. |
| 3 | Track chooser / sign in / create account | `authScreen` :727 | One screen: chooser step, then form (two modes). |
| 4 | Two-factor gate | `renderMfaGate` :10089 | Only if `mfaRequired()` returns a factor id. |
| 5 | Portal shell | `agentPortal` :1054 | Started without await (:10141). |
| 6 | Portal hold overlay | `checkPortalHold` (`app/agent/portal-hold.js`) | Runs after 5 is started; full-screen lock. |
| 7 | Phone gate | `checkPhoneGate` (`app/shared/ui/dispatcherPhoneVerify.js`) | Only if 6 returned false. Banner or lock. |

### 0.1 Splash + boot watchdog (`index.html` :35-55, `app.js` :10149-10161)
- [x] Splash caption "Agent Portal" (uppercase styling, letter-spaced); logo `/logo-icon-dark.png` + `/logo-text-dark.png`; progress bar. — native: the app's own start screen, then the portal skeleton (DIFFS 0.1)
- [x] `<noscript>` text "The agent portal requires JavaScript." (web only; note). — native: n/a (web only)
- [x] Watchdog: still on splash after 20 000 ms → card text "This is taking longer than usual. Our server may be busy — your account is fine." + button "Try again" (reloads). A late boot simply replaces it. — native: `portal.tsx` Loading, same text and "Try again" (re-runs the start-up reads)

### 0.2 URL / storage capture before anything renders (:146-148)
- [x] `?ref=CODE` → strip non-alphanumerics, uppercase → `localStorage.lb_ref`. — native: n/a, no URL in the app (DIFFS 0.2)
- [x] `?join=dispatcher` or `?join=referral` → `localStorage.lb_join` (:147). `?join=both` is NOT stored here, although `_agFresh` (:807) matches `dispatcher|referral|both`. — native: n/a, no URL in the app (DIFFS 0.2)
- [x] `?ack=X` → `sessionStorage.lb_disp_ack = X`; if no hash, hash set to `#dispatcher` (:148). (`#dispatcher` is not an agent nav id → falls back to `dashboard`, :1115.) Consumer of `lb_disp_ack` is inside renderDispatcherHome **(unsure — other section)**. — native: n/a, no URL in the app (DIFFS 0.2)
- [x] Theme key `localStorage.lb_theme_agent`, default `'off'` (light) (:154-155); see 1.9. — native: one app theme `lb_theme` (DIFFS 1.9)

### 0.3 Password recovery (`recoveryScreen` :707) — when URL hash contains `type=recovery`
- [x] Brand row: logo + label "Dispatcher" (:720). — native: shared `app/reset.tsx`; the label reads "Dispatcher" when the remembered portal is the agent one
- [x] Title "Set a new password"; sub "You followed a reset link — choose a new password for your account."
- [x] Fields (password): placeholder `New password (min 8 characters)`, placeholder `Repeat new password`.
- [x] Button "Set new password"; busy "Saving…".
- [x] Errors: "Password must be at least 8 characters." / "Passwords do not match." / server message / "Could not update password."
- [x] Call: `updatePassword(newPassword)` (session.js :171, Supabase auth). Success: hash cleared, `boot()`.

### 0.4 Auth screen layout (`authScreen` :727, mount :975-985)
- [x] Top link "All portals" (back arrow icon) → `/app/?choose=1`.
- [x] Brand row: logo (`/logo-full.png` light / `/logo-full-dark.png` dark) + small orange label `descr` (:808): "Referral Partner" if `lb_join==='referral'`, "Dispatcher" if `'dispatcher'`, else "Partner portal". After picking a track (:883): "Referral Partner" / "Dispatcher · Partner" (both) / "Dispatcher". Label is hidden (visibility) while the chooser is showing (:870).
- [x] Two steps in one card: `chooser` and `formWrap`; `showStep` (:870) shows the chooser when `roleChosen` is false, else the form.
- [x] `roleChosen` initial = `!!localStorage.lb_join` (:814). So a returning device skips the chooser.
- [x] Left/desktop brand panel = `AGENT_BRAND` (0.9). — native: not drawn (phone layout, see DISPATCHER-WEB-DIFFS.md).

### 0.5 Track chooser (`paintRoles` :871, `AGROLES` :865, `setRole` :879)
- [x] Title "Welcome to LoadBoot"; sub "What brings you here? One account — you can add the other track any time."
- [x] Three cards (title — subtitle), each with icon tile and "›" chevron:
  - [x] `dispatcher`: "Work as a Dispatcher" — "Book loads for US carriers under LoadBoot — commission trial, then a written package. Own load-board access required." (blue tint, monitor icon)
  - [x] `referral`: "Earn 1% as a Referral Partner" — "Share your link. Every carrier, broker or shipper you bring in pays you 1% of every delivered load — for as long as they move freight." (orange tint, bolt icon) — the card shows; the referral flow itself is out of scope.
  - [x] `both`: "Do both — Dispatch & refer" — "Apply as a dispatcher AND get your personal 1% referral link — two ways to earn, one login." (green tint, plus-in-circle icon)
- [x] No sign-in link on the chooser (:876 comment: no sign-in until a track is chosen). No "Last time" tag for agents (:874, carrier only).
- [x] Tap a card (`setRole` :879-884): `AGINTENT = k`; `localStorage.lb_join = k`; label updated; **form opens in CREATE-ACCOUNT mode** (`setMode(true)`); focus goes to the "Your name" field.
- [x] Form has button "‹ Change track" (:816) at the top → back to chooser (`roleChosen=false`, :953).

### 0.6 Sign in / create account form (:817-824, :842-856, :950-951)
Copy table `AG_COPY` (:818), index = `lb_join` value; `[create title, create sub, sign-in sub]`:
- [x] `dispatcher`: "Apply as a LoadBoot Dispatcher" / "Create your account, then apply to dispatch for US carriers — commission trial first, then a written package." / "Sign in to your dispatcher portal — your application, assigned carriers and loads."
- [x] `both`: "Join as a Dispatcher + Referral Partner" / "Create your account — apply to dispatch for US carriers AND get your personal 1% referral link. Both on one login." / "Sign in to your LoadBoot partner portal — dispatching and referrals on one account."
- [x] `referral` (not dispatcher track; listed for completeness): "Join as a Referral Partner" / "Create your account and get your personal link — earn 1% of every delivered load from the carriers, brokers and shippers you bring in. Forever." / "Sign in to your Referral Partner portal — your link, referrals and earnings."
- [x] `''` (no track): "Create your account" / "Pick a track above first." / "Sign in to your LoadBoot partner portal — dispatchers and referral partners."

Sign-in mode (`setMode(false)`):
- [x] Title "Welcome back"; sub = AG_COPY[track][2]; main button "Sign in".
- [x] Label "Email", input placeholder `you@company.com` (type email).
- [x] Label "Password", input placeholder `Password`; eye button (aria-label "Show password") toggles visibility, glyph 👁 / 🙈 (:731).
- [x] Toggle line: "New here? " + link "Create your account" (:854-855).
- [x] Link "Forgot password?" (0.8).
- [x] Footer: "Staff member? " + link "Open the Command Center →" (`/app/command-center/`) (:951).

Create mode (`setMode(true)`) adds the `extra` block (:751):
- [x] Title/sub = AG_COPY[track][0] / [1]; main button "Create account".
- [x] Label "Agency / company (optional)", placeholder `Company / carrier name`.
- [x] Label "Your name", placeholder `Your full name`.
- [x] Label "Mobile number": country `<select>` (width 112px) built from `CC_LIST`, option text = dial code + two spaces + first token of the country label (the flag), default `+1` (:735-736); input placeholder `Mobile number` (type tel).
- [x] Unticked optional checkbox + text: "Optional — tick to agree to receive text messages from LoadBoot at the mobile number above about your loads and account (dispatch updates, check calls, paperwork requests). Consent is not a condition of creating an account or of purchasing anything. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. See our " + link "Terms" (`/terms.html#s11`) + " and " + link "Privacy Policy" (`/privacy.html#sms`) + "." (:754)
- [x] Toggle line: "Already have an account? " + link "Sign in".
- [x] System back while in create mode returns to sign-in mode (`pushLayer`/`popLayer`, :840-846).

Mode on first paint (:990): create mode if `location.hash === '#signup'` (hash then stripped, :991) OR (`?join=` present AND `lb_join` set); otherwise sign-in mode.

Phone join rule `joinPhone` (:739-745):
- [x] Typed starts with `+` or `00` → use typed digits as full international number. US/CA (`+1`) with 11 digits starting 1 → drop the leading 1. Else `'+' + code digits + typed digits`.

Validation (`btn.onclick` :891-897), in order:
- [x] "Enter your email and password."
- [x] "Enter your name." (create)
- [x] (company is NOT required for agents — :895 is carrier only)
- [x] "Enter a valid mobile number." (create; fewer than 7 digits)
- [x] No client-side password-length check in this function.
- [x] Busy labels: "Creating…" / "Signing in…".

Create account call (:899):
- [x] `signUp(email, password, meta)` (session.js :121 → `supabase.auth.signUp`). Meta passed for agents: `company`, `name`, `phone` (joined E.164), `sms_consent` (bool), `sms_consent_at` (ISO or null), `sms_consent_source: 'carrier_portal_signup_checkbox'`, `role: 'agent'`, `intent: <lb_join or null>`, `ref: <localStorage.lb_ref or null>`.
- [x] What `signUp` actually stores in user metadata (session.js :126-139): `company`, `name`, `partner_kind` (''), `phone`, `role`; the three `sms_consent*` keys only when the box is ticked; `intent` and `ref` only when non-empty.
- [x] Existing email (identities array empty, :904): flips to sign-in mode, message "That email already has a LoadBoot account. Sign in below — or tap “Forgot password?” if you do not remember it."
- [x] No session returned (:911): flips to sign-in mode and shows the confirm-email card (0.7) with `fresh: true`, resend held 60 s.
- [x] Session returned: `boot()`.

Sign-in call (:917):
- [x] `signInWithPassword(email, password)` (session.js :105) raced against a 30 000 ms timer; success → `boot()`.
- [x] Error containing "not confirmed" → confirm-email card with `fresh: false`, wait 0 (:921).
- [x] Network/slow error (empty, `{}`, timeout, failed to fetch, 502/503/504, gateway…): "We could not reach LoadBoot just now. Your password was not rejected — please wait a minute and try again."
- [x] Any other error: raw server message.

### 0.7 Confirm-email card (`paintConf` :764, `setConf` :780, `sendAgain` :789)
- [x] Replaces the error line while shown. Eyebrow "ACCOUNT CREATED" (fresh) or "ONE STEP LEFT"; title "Confirm your email to sign in".
- [x] Body: "We sent a confirmation link to " + **email** + ". Open that email and tap the link, then sign in here."
- [x] Three tick lines: "Check your inbox — and the Spam or Junk folder." / "The email comes from LoadBoot. It can take a minute or two." / "Open the link, then come back to this page and sign in."
- [x] Note line: "✓ Sent again to <email>" (after resend) or the error text.
- [x] Button "Send confirmation link again"; busy "Sending…"; hold "Send again in N s" (1 s countdown, 60 s after each send).
- [x] Line: "Wrong address? " + link "Create the account again" + " with the right one." (link → create mode).
- [x] Resend call: `supabase.auth.resend({ type: 'signup', email: lowercased })` (:762).
- [x] Resend errors: rate-limit style → "We just sent one. Give it a minute to arrive, then you can send another." (hold 60 s); other → "We could not send it just now. Check your connection and try again." (no hold).

### 0.8 Forgot password (:826-834)
- [x] Link "Forgot password?".
- [x] No email typed: "Enter your email above first, then tap Forgot password."
- [x] Success (green): "✓ Reset link sent to <email> — check your inbox (and spam)."
- [x] Failure: server message or "Could not send reset link."
- [x] Call: `resetPassword(email)` (session.js :166 → `resetPasswordForEmail`, redirect to current origin+path).

### 0.9 Brand panel `AGENT_BRAND` (:927-949) — marketing art beside the card
- [x] Diagram of three circles 🏢 — ⚡ — 🚛 with caption "your carrier · LoadBoot dispatcher · verified brokers". — native: not drawn (phone layout, see DISPATCHER-WEB-DIFFS.md).
- [x] Headline (3 lines): "Dispatch for US carriers." / "The software does the ops." / "Earn a salary + bonus." (last line green). — native: not drawn (phone layout, see DISPATCHER-WEB-DIFFS.md).
- [x] Mock card 1: "🚛 Ironhide Freight" + "— your carrier", chip "assigned ✓", line "booked: Dallas, TX → Atlanta, GA · $2,850". — native: not drawn (phone layout, see DISPATCHER-WEB-DIFFS.md).
- [x] Mock card 2: "📦 6 trucks loaded" + "— on-time 98%", chip "booked ★", line "delivered · GPS-verified POD". — native: not drawn (phone layout, see DISPATCHER-WEB-DIFFS.md).
- [x] Mock toast: "💰 salary + per-truck + performance bonus". — native: not drawn (phone layout, see DISPATCHER-WEB-DIFFS.md).
- [x] Steps row: "1 Create your account" › "2 Apply as a dispatcher" › "3 Get hired & assigned". — native: not drawn (phone layout, see DISPATCHER-WEB-DIFFS.md).
- [x] Line: "Salaried · per-truck · performance bonus · or refer & earn 1%". — native: not drawn (phone layout, see DISPATCHER-WEB-DIFFS.md).
- [x] Footer line: "The Operating System for Trucking". — native: not drawn (phone layout, see DISPATCHER-WEB-DIFFS.md).

### 0.10 Two-factor gate (`renderMfaGate` :10089)
- [x] Title "🔐 Two-factor check"; sub "This account is protected with 2FA. Enter the code from your authenticator app."
- [x] Field: placeholder `6-digit code`, numeric, maxlength 6, one-time-code autofill; auto-focus.
- [x] Button "Verify"; busy "Verifying…"; Enter submits.
- [x] Errors: "Enter the 6-digit code from your authenticator app." / server message / "Wrong code — try again." (field cleared, refocused).
- [x] Button "Use a different account" → `signOut()` + reload.
- [x] Calls: `mfaRequired()` (session.js :86 — returns verified TOTP factor id when AAL2 is needed), `mfaVerify(factorId, code)` (session.js :71 — challenge + verify). Success: haptic, `boot()`.

### 0.11 Boot order for a signed-in agent (`boot` :10114-10143)
1. [x] Hash has `type=recovery` → 0.3, stop. — native: the shared reset link handling (`_layout.tsx` → `reset.tsx`)
2. [x] `getSession()`; none → 0.4, stop.
3. [x] `watchAuth()` (:10086): after a real sign-out (had a session, now none) the page reloads.
4. [x] `smsConsentSelfSync()` → `rpc('sms_consent_self_sync')` (silent).
5. [x] `import('./sms-optin.js').maybeAskSmsOptIn()` — not branched on agent; contents not read **(unsure)**. — native: the shared `SmsOptIn` card
6. [x] `mountOfflineBanner()`, `initInstallPrompt()`, `ensurePushHealthy('Carrier portal')` (label is literally 'Carrier portal' for agents too). — native: push health runs (`startPushHealth`); offline banner and install prompt are browser-only
7. [x] Device ping: key `localStorage.lb_device_key` (`'dev-' + random + time`), `deviceSeen(key, label, userAgent)` → `rpc('device_seen', {p_key,p_label,p_ua})`; label = "Android" / "iPhone/iPad" / "Computer" + " · " + "Chrome" / "Safari" / "Browser". Repeats every 120 000 ms while visible and on visibility change. — native: the shared `pingDevice()` (its own phone key and label)
8. [x] Ticket outbox flush: `localStorage.lb_ticket_outbox` items sent with `pocketRaiseIssue(s,b)` → `rpc('cc_pocket_raise_issue')`; when all sent, toast "Your queued support ticket was sent." / "Your queued support tickets were sent." Also on `online` event.
9. [x] `showWhatsNew([...])` — same five carrier lines for agents (no agent branch): "Saved loads (★) + filters that remember themselves on the Load Board", "Pull down on any page to refresh", "Scan paper PODs with your camera — straight to upload", "New Help Center with instant answers in Support", "Unread badges on Alerts and your app icon". Display rules of `showWhatsNew` **(unsure)**. — native: the shared `WhatsNew` sheet (`driver={false}`)
10. [x] `mfaRequired()` → 0.10, stop.
11. [x] `getUser()`.
12. [x] `agentPortal(user)` (not awaited) → then `checkPortalHold()`; if it returns false → `checkPhoneGate()` (:10141). Errors swallowed.

### 0.12 Portal hold overlay (`checkPortalHold`, `app/agent/portal-hold.js` :14-48)
- [x] Call: `dispatcherMyStatus()` → `rpc('dispatcher_my_status')`. Show only when `profile.portal_hold_at` is set. On RPC error: no overlay.
- [x] Call: `getContactChannel()` → `rpc('lb_contact_channel')`; uses `.one.url` / `.one.display`; fallback `https://wa.me/18153651168`, "+1 (815) 365-1168".
- [x] Full-screen modal (z-index above everything, page scroll locked, no close button), navy card with orange border. Two variants by `profile.status === 'resigned'`.
- On hold (not resigned):
  - [x] Chip "⚠ Portal access on hold"
  - [x] Title "Your dispatcher portal is on hold"
  - [x] Text "LoadBoot has paused your access to this portal while we review an issue with you."
  - [x] Box heading "Reason"; body = `profile.portal_hold_reason` or "Contact LoadBoot for details."
  - [x] Text "To regain access, message LoadBoot on WhatsApp. Please do not contact your carrier or brokers about this."
  - [x] Button "💬 Message LoadBoot on WhatsApp" → WhatsApp URL + `text=` "Hi LoadBoot, this is <full_name or 'a dispatcher'>. My dispatcher portal is on hold and I would like to regain access." (new tab)
  - [x] Line "📞💬 Call or WhatsApp · <display number>"
  - [x] Link-button "Access restored? Reload" (reloads)
- Resigned:
  - [x] Chip "Account closed · Resigned"
  - [x] Title "Your dispatcher access is closed"
  - [x] Text "You resigned from your LoadBoot dispatcher role, so your carrier, phone line, mailbox and tools are no longer available."
  - [x] Same "Reason" box.
  - [x] Text "To rejoin LoadBoot as a dispatcher, email hello@loadboot.com and our team will review your request. Please do not contact your former carrier or its brokers."
  - [x] Button "✉ Email hello@loadboot.com" → `mailto:hello@loadboot.com?subject=Rejoin LoadBoot as a dispatcher — <full_name>`
  - [x] No phone line, no reload link.

### 0.13 Phone gate (`checkPhoneGate`, `app/shared/ui/dispatcherPhoneVerify.js` :126-165)
- [x] Call: `dispatcherPhoneStatus(null)` → `rpc('dispatcher_phone_status', {p_phone: null})`. Show only when `enforce && !verified && existing`. Error → nothing.
- [x] `must_verify` true → full-screen lock (modal, no dismiss). Else a bottom banner card (above the tab bar, `bottom:84px`), skipped when `sessionStorage['lb.phoneGate.later'] === '1'`.
- [x] Title: lock "Verify your WhatsApp number to continue"; banner "Please verify your WhatsApp number".
- [x] Text, lock: "LoadBoot now requires every dispatcher to verify the WhatsApp number on their profile. It takes one minute. Your carriers, line and mailbox are not affected."
- [x] Text, banner: "LoadBoot now requires every dispatcher to verify the WhatsApp number on their profile." + (if `deadline`) " You have N day(s) left before the portal asks for it at sign-in." ("day" when N is 1, else "days"; N = ceil of days to deadline, min 0).
- [x] Line "Number on your profile: <phone_on_file or 'none'>".
- [x] If `needs_plus`: amber line "This number has no country code. Choose your country code below, then check the number."
- [x] Country-code select + phone input (tel, aria-label "Your WhatsApp number with country code"), prefilled from `phone_on_file` via `dialPicker(...).set()`.
- [x] Verify box (0.14) fed with the joined number; on verified the overlay is removed.
- [x] Changing the input or select calls `box.phoneChanged()` (re-reads status for the new number).
- [x] Footer text "A different number than the one on your profile? Verify it here, then tell LoadBoot on WhatsApp so your profile is updated."
- [x] Banner only: link-button "Later" → sets `sessionStorage['lb.phoneGate.later']='1'`, removes the banner.

### 0.14 Phone verify box (`phoneVerifyBox`, same file :28-120) — also used in the application form (other section)
- [x] Status: `dispatcherPhoneStatus(phone)` → `rpc('dispatcher_phone_status', {p_phone})`. Fields used: `enabled`, `verified`, `verified_phone`, `enforce`, `call_enabled`. `enabled` false → box hidden entirely.
- [x] Verified state (green box): "✓ WhatsApp number verified" + " · <verified_phone>"; sub "If you change the number above, you will be asked to verify the new one."
- [x] Unverified heading: "Required: verify this number on WhatsApp" when `enforce`, else "verify this number on WhatsApp".
- Step idle:
  - [x] Text "We send a 6-digit code to this number on WhatsApp. It must be YOUR number: choose your country code from the list, then type the number."
  - [x] or, if a different number was verified before: "You verified <verified_phone> before. The number above is different, so it needs its own code."
  - [x] Button "💬 Verify on WhatsApp" (WhatsApp green); busy "Sending…"; cooldown "Send again in N s" (from server `next_send_at`, 1 s tick).
- Step code:
  - [x] Text (WhatsApp): "We sent a 6-digit code on WhatsApp to <to or 'your number'>. Enter it here (it lasts 10 minutes)."
  - [x] Text (call): "We are calling <to or 'your number'> now. A voice reads a 6-digit code — enter it here (it lasts 10 minutes)."
  - [x] Code input: placeholder `••••••`, numeric, max 6, one-time-code, aria-label "6-digit verification code"; digits only; auto-submits at 6 digits; typed value and focus survive the 1 s redraw.
  - [x] Busy line "Checking…".
  - [x] Link "No message? Send a new code" / cooldown "No message? You can send a new code in N s".
  - [x] If `call_enabled`: link "📞 Call me instead — a voice reads the code" / cooldown "📞 Call me instead (in N s)".
  - [x] Link "Wrong number? Change it above, then verify again" (back to idle).
- [x] Send (WhatsApp): `dispatcherPhoneSend(phone)` → edge function `dispatcher-phone-otp` body `{phone}` (api.js :539). Wrapper failure text: "Could not send the code right now. Please try again in a minute."
- [x] Send (call): `dispatcherPhoneCall(phone)` → `rpc('dispatcher_phone_call', {p_phone})`.
- [x] Check: `dispatcherPhoneCode(code)` → `rpc('dispatcher_phone_code', {p_code})`.
- [x] Response shape used: `{ok, why, next_send_at, already, to}`. `already` → refresh + `onVerified`.
- [x] Errors (red): server `why`, else "Could not send the code." / "That code did not work." (input cleared, refocused); thrown call → "Could not reach LoadBoot. Check your connection and try again."
- [x] Returns `{ el, refresh, phoneChanged, isVerified, required }`.

### 0.15 Dial codes (`app/shared/ui/dialCodes.js`)
- [x] Exports: `CC_LIST` (array of `[flag + country label, '+code']`, :4-11 — copy the list as is), `joinDial(code, typed)`, `splitDial(full)`, `dialForCountry(name)`, `dialPicker(input, opts)`.
- [x] `joinDial`: typed starting `+`/`00` wins; no code chosen → as typed; drops a repeated country code (when ≥9 digits remain and ≥11 total); strips leading trunk 0 except Italy (+39).
- [x] `dialPicker`: select with first option "Country code" (empty value) then `'+code' + two spaces + label`; aria-label "Country code"; returns `{el, sel, value(), hasCode(), set(full), suggest(country)}`.
- [x] Used by: signup select (:735, `CC_LIST` only, own `joinPhone`), phone gate (0.13). Individual country rows were not checked one by one **(unsure of exact count)**.

---

## 1. Shell (`agentPortal` :1054)

### 1.1 Data loaded before the shell is drawn (:1055-1108)
1. [x] If `localStorage.lb_ref`: `agentClaimUpline(code)` → `rpc('agent_claim_upline', {p_code})`, then remove `lb_ref` (errors ignored).
2. [x] `agentFeed()` → `rpc('agent_feed')` → `feed` (object; `{}` on failure).
3. [x] `myReferral()` → `rpc('cc_my_referral')` (result `r0` not used in the lines read).
4. [x] `!feed.has_code` → `notCarrier()` (:2548) and stop: card title "No carrier account", sub "This sign-in isn’t linked to a carrier. Contact your dispatcher if you think this is an error.", button "Sign out" (busy "Signing out…"). Referral add-on inside it is flag-gated and referral-only; rest of `notCarrier` after :2575 not read **(unsure)**.
5. [x] `agentOnboardingStatus()` → `rpc('agent_onboarding_status')` → `ob.profile`; `obStatus = profile.status || 'draft'`; `isVerified = obStatus === 'approved'`.
6. [x] Intent lock (:1094-1101) — only when `feed.intent` is empty: `pick = localStorage.lb_join` (must be dispatcher/referral/both); forced to `'both'` if (`has_dispatcher && opted_in`) or (pick dispatcher && opted_in) or (pick referral && has_dispatcher); if pick: `agentSetIntent(pick)` → `rpc('agent_set_intent', {p_intent})`, then re-read `agentFeed()` and merge.

### 1.2 Track flags (:1102-1107)
- [x] `optedIn = !!feed.opted_in`; `hasDisp = !!feed.has_dispatcher`; `intent9 = feed.intent || ''`.
- [x] `refOnly = optedIn && !hasDisp && intent not dispatcher/both` → referral-only account (out of scope).
- [x] `noTrack = !optedIn && !hasDisp && !intent`.
- [x] `trackLabel9`: "Referral Partner" (refOnly) / "Partner portal" (noTrack) / "Dispatcher · Partner" (optedIn) / "Dispatcher".
- [x] **Hide rule:** tabs `referral`, `chain`, `earnings`, `payouts`, `verify` exist only when `feed.opted_in` (:1112). A pure dispatcher has only `dashboard` and `settings`.

### 1.3 Navigation (:1111-1131)
- [x] `AGNAV_ALL` (id, label, icon): `dashboard` "Dashboard" (dash) · `referral` "Referral (1%)" (zap) · `chain` "My Referrals" (users) · `earnings` "Earnings" (finance) · `payouts` "Payouts" (wallet) · `verify` "Verification" (shield) · `settings` "Settings" (cog).
- [x] Dispatcher (not opted in) sidebar `AGNAV`: "Dashboard", "Settings" only.
- [x] Phone bottom bar `MOBTABS` for dispatcher: "Home" (dashboard), "Settings". (Opted-in: "Home", "Referrals", "Earnings", "Payouts", "Verify" — note: no Settings tab there; Settings via drawer.)
- [x] Start tab = URL hash without `#`, default `dashboard`; `#tab/<rest>` → tab = first part, `window.__lbDeepEnt = {tab, id: rest}` (:1114); a tab not in `AGNAV` → `dashboard` (:1115). — native: no URL, always starts on Dashboard (see DISPATCHER-WEB-DIFFS.md)
- [x] No `hashchange` listener inside `agentPortal` (none found in :1054-2510).
- [x] `go(id)` (:2340): set tab; `history.replaceState` to `#id` unless hash is already `#id` or `#id/…`; toggle `active` on sidebar + bottom links; header title = nav label (fallback "Dashboard"); **re-fetch `agentFeed()` on every tab change**, then `render()`; `agHelp.onRoute(tab)`.
- [x] `go()` does not check that the id is in `AGNAV` — buttons that call `go('verify')`, `go('chain')`, `go('earnings')` still fire for a pure dispatcher (see 1.6, 1.7). What then renders **(unsure)**.
- [x] Android/system back (`initBackNav`, :2348): not on dashboard → go dashboard; on dashboard → exit.

### 1.4 Shell layout (:2459-2485)
- [x] Sidebar: `brandLogo({dark:true, sub:'Dispatcher'})` (sub "Partner" only for refOnly); nav links; foot: name (`feed.name` or track label), email, button "Sign out" (`signOut()` + reload). — native: phone layout, no sidebar; its name, email and Sign out live in the drawer (see DISPATCHER-WEB-DIFFS.md)
- [x] Top bar left: burger button (aria-label "Menu") → drawer (1.7); page title (`h1`, starts "Dashboard").
- [x] Top bar right: theme toggle button (1.9), notification bell (1.6).
- [x] Content area, then phone bottom tab bar.
- [x] `mountSideRail(shell, { key: 'dispatcher' })` (:2487) — collapsible rail behaviour not read **(unsure)**. — native: not drawn (desktop rail)
- [x] No pull-to-refresh / chat widget / WhatsApp button is mounted in the shell lines read (tour tip text says "Pull down to refresh" — source of that behaviour **unsure**).

### 1.5 Dashboard branch (`render` :1764-1769)
- [x] `refOnly` → `renderReferralHome` (:1747, module `../agent/referral-home.js`; out of scope). Its load-failure card: title "Referral home unavailable", text "Could not open the referral home. Reload the page; if it persists, write to hello@loadboot.com."
- [x] `noTrack` → `renderTrackChooser` (below).
- [x] otherwise → `renderDispatcherHome(content)` (:1274) — **mounted here for every dispatcher / both account on the `dashboard` tab; covered by another section.**
- [x] For a "both" account the `referral` tab also mounts the referral home on top (:1771-1772; referral track, skipped).

Track chooser inside the portal (`renderTrackChooser` :1753) — only when no track is recorded:
- [x] Title "Welcome — pick your track"; sub "One account, two ways to work with LoadBoot. Choose one now; you can add the other any time from your dashboard."
- [x] Card 🧑‍✈️ "Work as a Dispatcher" — "Book loads for US carriers under LoadBoot. Commission trial first, then a written package. Own load-board access required." — button "Start my application →" → `agentSetIntent('dispatcher')` → reload.
- [x] Card ⚡ "Earn 1% as a Referral Partner" — "Share your personal link. Every carrier, broker or shipper you bring in pays you 1% of every delivered load — for as long as they move freight." — ghost button "Activate my referral link →" → `agentReferralOptIn()` (`rpc('agent_referral_opt_in')`), hash `#dashboard`, reload.
- [x] Card 🤝 "Do both" — "Apply as a dispatcher and activate your 1% referral link on the same account — two ways to earn." — ghost button "Start both →" → `agentSetIntent('both')` → reload.
- [x] Buttons disable on tap; errors ignored; page always reloads.

### 1.6 Notification bell (:2349-2377)
- [x] Icon button (title "Notifications") with badge: hidden at 0, shows count, "9+" above 9 (unread = no `read_at`).
- [x] Panel (dropdown, max-height 380px scroll; closes on outside click): header "Notifications" (bell icon) + button "Mark all read". — native: opens as a Sheet (see DISPATCHER-WEB-DIFFS.md)
- [x] Row: title = `payload.title` || `template_key` || "Update"; body = `payload.body` cut to 160 chars; time = "Jul 18, 6:16 AM" style (`fmtWhen9` :1063, year only if not current year). Unread rows have a blue tint.
- [x] Tap a row → mark read, reload list (no navigation).
- [x] Empty: "Nothing yet — commissions, chain joins, payout and verification updates land here."
- [x] Calls: `pocketNotifications(30)` → `rpc('cc_pocket_notifications', {p_limit: 30})`; `pocketMarkNotificationRead(id)` → `rpc('cc_pocket_mark_notification_read', {p_id})`; `pocketMarkAllNotificationsRead()` → `rpc('cc_pocket_mark_all_notifications_read')`.
- [x] Loaded at mount and every 60 000 ms; reloaded on open.

### 1.7 Phone drawer (`openAgDrawer` :2426)
- [x] Head (tap → Settings): avatar = first letter of `feed.name` (default "A"); name (`feed.name` or track label); status line for dispatcher: "✓ Dispatcher" when `isVerified` else "Application pending" (noTrack: "Pick your track"; refOnly: "✓ Verified partner" / "Verification pending"); email; "›".
- [x] Stats row (three buttons, shown to everyone): "Referred" (`kpis.referred`) → `chain`; "Carriers" (`kpis.carriers`) → `chain`; "Clearing" (`$totals.accrued`, 2 decimals) → `earnings`. For a pure dispatcher these targets are hidden tabs (see 1.3) **(unsure what shows)**.
- [x] Items = `AGNAV` (dispatcher: "Dashboard", "Settings"), active one highlighted.
- [x] Foot: "Sign out" (`signOut()` + reload); line "loadboot.com · The Operating System for Trucking".
- [x] Scrim tap closes; 220 ms slide animation.

### 1.8 Settings tab (:2296-2337) — visible to dispatchers
- [x] Card "🌗 Appearance": row "Theme" / "Light is the default. System follows your device. Saved on this device." + segmented control "Light" | "Dark" | "System" (1.9).
- [x] Card "👤 Account" (label — value, "—" when empty): "Name" (`profile.full_name` or `feed.name`), "Email", "Agent code" (`feed.code`), "Referral link" (`loadboot.com/?ref=<code>`), "Phone", "Location" (city, state, country), "Agent since" (profile `created_at` date). These referral-flavoured rows are NOT hidden for dispatchers.
- [x] Card "🛡 Verification & payout account": status pill from `obStatus` — "✅ Verified" (approved) / "⏳ Under review" (under_review) / "✋ Info needed" (info_needed) / "✕ Not approved" (rejected) / "📝 Not submitted" (draft, default); button "View / update details" (verified) or "Open Verification Center" → `go('verify')`; text "Your payout method, bank details, tax form and verification documents all live in the Verification Center. Any change to bank details goes through a quick review so payouts stay safe."
- [x] Card "📄 My signed documents": buttons "⬇ Agent Agreement (signed PDF)" (`agreementPdf9` :1155), "⬇ Tax form (signed PDF)" (`taxPdf9` :1140), "Program rules & policies" (docs icon; `rulesModal9` :1168). All three are referral-program documents generated client-side with `openPrintable`/`openModal`; their full text is at :1140-1206 (copy from source; not re-typed here).
- [x] Card "🔒 Security": button "Send password-reset email" → `resetPassword(user.email)`; success label "✓ Reset link sent to your email"; failure label "Could not send — try again later". Button "Sign out". Text "We never ask for your password by email or phone. Payout bank changes always require re-verification."
- [x] Card "💬 Support": "Program or account questions: hello@loadboot.com — or message the review team any time from the Verification Center thread. Full program details: loadboot.com/agents.html"

### 1.9 Theme (:150-185)
- [x] Modes `'off'` (light, default), `'on'` (dark), `'system'`; stored in `localStorage.lb_theme_agent`. — native: one shared app setting (`lb_theme`), see DISPATCHER-WEB-DIFFS.md
- [x] `applyTheme`: sets `html[data-lbtheme]` = `dark`/`light`; enables `carrier-dark.css` only in dark; `theme-color` meta `#0F172A` (dark) / `#10223B` (light); follows OS changes when mode is `system`. — native: colours come from theme/cp.ts; no meta tag on a phone
- [x] Top-bar button: glyph 🌙 in light (title "Switch to dark mode"), ☀️ in dark (title "Switch to light mode"); tap flips between `'on'` and `'off'`.
- [x] Settings segmented control "Light" / "Dark" / "System".

### 1.10 Sign-out points
- [x] Sidebar foot "Sign out" (:2465), drawer foot "Sign out" (:2450), Settings → Security "Sign out" (:2327). All: `signOut()` then `location.reload()`.

### 1.11 Guided tour + "?" help (:2493-2509, `app/agent/tour-content.js`)
- [x] Not started when `noTrack`. Role: `'dispatcher'` (not opted in), `'both'` (opted in + dispatcher), `'referral'` (refOnly). — native: mounted when a track is chosen and not referral-only
- [x] `createTour({ key: 'agent', version: 1, role, flows, screens, navigate, currentRoute })`; progress in `localStorage` `lb_tour.agent.v1` (per code comment :2493; engine `../shared/ui/tour.js` not read **(unsure)**). — native: `TourView` (components/tour.tsx) with `lib/agent-tour.ts`, progress in AsyncStorage `lb_tour.agent.v1`
- [x] `mountHelp(tour, { supportRoute: '#settings', navigate })` → floating "?" (`.lbt-help`); `autoStart()` 500 ms after mount. — native: "?" button with Replay / How this screen works / tips / "Contact support ›" → Settings; no Live chat row
- [x] Tour navigation goes through `go()`; unknown routes → dashboard.
- Dispatcher flow, in order (title — text — target). All body stops are `optional` (skipped when the target is not on screen):
  - [x] Welcome (hero): "Welcome to the dispatcher portal" — "This is where you apply, track your status and, once you are on a carrier, run the whole day: loads, trucks, bookings and messages." / "Two minutes and you will know your way around. Skip any time." — meta "2 minutes · skip any time".
  - [x] `disp.apply` (chapter "Your application") → `[data-tour="disp-apply"]`: "Start here: your application" — "Tell us how you find loads today, which boards you have your own access to, and the loads you have booked yourself. Honest answers move fastest; the team reads every one." — tip "You can save and come back. Nothing is sent until you press **Submit**."
  - [x] `disp.status` ("Where you stand") → `[data-tour="disp-status"]`: "Your status, always current" — "Screening, skills test, working trial, verified, active. This card says exactly where you are and what happens next. When the team leaves a note, it appears here first."
  - [x] `disp.steps` ("Where you stand") → `[data-tour="disp-steps"]`: "The path, step by step" — "Each stage lights up as you pass it. Most people go from screening to a working trial in days, not weeks."
  - [x] `dw.tabs` ("Your workspace") → `[data-tour="dw-tabs"]`, `.dw-tabs`: "Your dispatch workspace" — "**Today** for the work queue, **Board** for loads that fit your carrier, **Trucks**, **Bookings**, **Messages** and your carrier **Packet**. Everything you need to keep a truck moving, on one screen." — tip "On a phone the bottom bar becomes these tabs."
  - [x] `dw.kpis` ("Your workspace") → `[data-tour="dw-kpis"]`, `.dw-kpis`: "Your numbers at a glance" — "Loads moving, rate confirmations you are waiting on, gross for the week, average rate per mile and your commission so far. Open the portal and you know your day in five seconds."
  - [x] `dw.queue` ("Your workspace") → `[data-tour="dw-queue"]`, `.dw-q`: "The work queue tells you what is next" — "Empty truck tomorrow, a rate con still missing, a check call due. Hot items float to the top. Tap one and you land where the work is." — tip "Clear the queue and the trucks are covered, the paperwork is in and nothing is late."
  - [x] `disp.rules` ("The rules") → `[data-tour="disp-rules"]`: "Six rules that keep you legal" — "Book under the carrier’s own authority, stay inside your assigned scope, go through brokers, never touch freight money, never re-broker, never book before you have a truck. Read them once; they protect you and the carrier."
  - [x] `disp.academy` ("Learn the craft") → `[data-tour="disp-academy"]`: "Dispatcher Academy" — "Short lessons on rates, brokers, rate confirmations and check calls. Built from what our best dispatchers do every day. Free, and worth an hour before your first trial load."
  - [x] `alerts` ("Staying in the loop") → `.cp-top-right .cp-bell` (the bell): "We tap you on the shoulder" — "A status change, a message from the team, a commission or a payout update: it shows up here, and by email."
  - [x] `help` ("Stuck?") → `.lbt-help` (the "?" button): "This button is always here" — "Tap **?** on any screen for a short guide to that screen, quick tips, or to replay this tour. Support is one tap further."
  - [x] Done (hero): "You are set" — "Pick where to start:" — actions "My dashboard" (`#dashboard`), "Settings" (`#settings`).
- [ ] "both" flow = welcome "Welcome: dispatcher and partner" (text: "One login, two ways to earn. The dashboard is your dispatcher home; the **Referral** tab is your 1% program with its own money and people." / "Three minutes and you will know both. Skip any time."; meta "3 minutes · skip any time") + the same dispatcher stops + referral stops (out of scope) + alerts + help + done ("You are set"; actions "My dashboard", "My referral link", "Get verified"). — *native: not built (referral stops are out of scope); a "both" agent gets the dispatcher flow (DIFFS 1.11).*
- [x] Help-panel tips per screen (`SCREENS`), dispatcher-visible ones:
  - [x] `dashboard` "Dashboard": "Your status card says exactly what happens next." / "Once you are on a carrier, the workspace tabs live here." / "Pull down to refresh."
  - [x] `settings` "Settings": "Your signed agreement and tax form are downloadable here." / "Reset your password from Security." / "We never ask for your password by email or phone."
- [x] `data-tour` hooks the dispatcher home must expose: `disp-apply`, `disp-status`, `disp-steps`, `disp-rules`, `disp-academy`, `dw-tabs`, `dw-kpis`, `dw-queue` (set in other sections' code, e.g. :1740-1741). — native: all present; `dw-tabs` = the workspace bottom bar, `dw-kpis` = the Today tiles, bell = `ag-bell`

### 1.12 Visual rules (`app/agent/agent-theme.css`, 121 lines; base tokens in `app/shared/theme.css`)
- [x] Everything is scoped to `html[data-lbtheme="light"|"dark"]`; light maps the `--lbc-x-*` helper tokens (ink, ok, gold, danger, warn, link, panel, line, field, hero) onto the shared `--lbc-*` tokens; violet `#6D28D9`.
- [x] Light: page `--lbc-bg #F5F7FA`, cards white `#FFFFFF` with border `#E3E8EF` + shadow, text `#10223B`, link `#0868C9`, accent `#0883F7`, warn/orange `#FC5305`; top bar white 92% opacity. — native: top bar keeps the shared cp.ts value (carrier theme, not changed); see DIFFS.
- [x] Sidebar (and the phone drawer `.dw-dr`) stays navy in both themes: `--lbc-rail-bg #10223B` → `#0D1C33` gradient.
- [x] Dark: body navy gradient (`#0d1c34` base, blue + faint orange radial glows), cards `#131f36 → #101a2e`, headings `#eaf1fb`, muted `#8ea2c3`, inputs `#0c1628`, active tab `#3b9dff`. — native: no radial glows; see DIFFS.
- [x] Dispatcher workspace `.dw` and choose-a-carrier sheet `.cyc` get their own variable sets remapped in light (:45-80). — native: the workspace reads the same light/dark tokens through useWx().

---

### 0–1 — Not verified

- `app/carrier/sms-optin.js` (`maybeAskSmsOptIn`) — runs for agents at boot; not read.
- `showWhatsNew`, `mountOfflineBanner`, `initInstallPrompt`, `ensurePushHealthy` — behaviour/words not read.
- `notCarrier` after :2575 (referral dashboard add-on) — not read; only the dead-end card was.
- `mountSideRail`, `brandLogo`, `initBackNav`, `openModal`, `openPrintable`, `lbToast` — helpers not read.
- Tour engine `app/shared/ui/tour.js` (button labels such as Next/Skip, storage key format, help-panel chrome) — not read; key `lb_tour.agent.v1` is from a code comment.
- What renders when a pure dispatcher lands on a hidden tab via `go('verify'|'chain'|'earnings')` (Settings button, drawer stats) — `render()` branches for those tabs were not read.
- Who consumes `sessionStorage.lb_disp_ack` and `window.__lbDeepEnt` on the agent side (:231-265 not read).
- Full text of `taxPdf9`, `agreementPdf9`, `rulesModal9` (:1140-1206) was read but not re-typed; copy from source. `banner9`, `inviteModal9`, `linkCard`, `chainRows`, `loadRows`, `pairModal9` (:1207-1267, :2379-2424) are referral-track helpers and were skipped; `pairModal9` has no caller in the file.
- `CC_LIST` rows: list structure read, individual countries not checked (lines are long and were cut at 600 chars).
- `dispatcher_phone_status` / `dispatcher-phone-otp` server responses: only the fields the client reads are listed.
- Server-side meaning of sign-up metadata (`handle_new_user`) — only the client keys were read.
- Pull-to-refresh in the agent shell: mentioned in tour tips, no mount found in :1054-2510.

---

## 2. The dispatcher journey: application → skills test → hold / re-apply → trial / verified / active

Source read line by line: `app/carrier/app.js` :1054-1099 (helpers), :1274-1745 (`renderDispatcherHome`), `app/agent/dispatcher-reapply.js` (95 lines),
`app/agent/dispatcher-gaps.js` (243), `app/agent/skills-test.js` (405), `app/agent/choose-carrier.js` (514), `app/shared/ui/dispatcherPhoneVerify.js` (165),
`app/shared/storage.js` :1-41, the wrappers in `app/shared/api.js` :434-701. `app.js` lines are written `:N`. Colours/CSS are not listed (copy from source).
RPC notation: `wrapper(args)` → `rpc('name', {arg names})`.

### 2.0 Shared helpers (inside `agentPortal` :1054)
- [x] `money9(v)` :1061 — `'$' + Number(v||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})` → "$1,234.50". Not used inside `renderDispatcherHome` (0 uses in :1274-1745).
- [x] `fmtWhen9(v)` :1063 — `toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})`, adds `year:'numeric'` only when not the current year; invalid date → `''`. e.g. "Jul 18, 6:16 AM". Not used in :1274-1745.
- [x] `lbShrink9(file)` :1067 — image shrink before upload: passes through unchanged if not `image/*` or `size < 1 200 000` bytes; else draws to canvas, longest side max 1800 px, `toBlob('image/jpeg', 0.82)`; uses result only if smaller, renamed `<name without ext>.jpg`; any error → original file. PDFs pass through. **Not called by the application form or idVerifyCard** (only at :2035/:2041, outside this section) — dispatcher CV/ID uploads go to storage unshrunk.
- [x] `uploadDocument(file, kind)` `shared/storage.js:25` — bucket `documents`, path `{user.id}/{kind}/{Date.now()}-{8 random base36}-{safeName}` (`safeName` = non `[A-Za-z0-9._-]` → `_`, max 80 chars), `upsert:false`, contentType = file.type or `application/octet-stream`. Returns `{path, fileName, contentType, size}`. Errors: "No file selected." / "File is larger than 25 MB." / "Please sign in again." / storage message or "Upload failed."; on RLS error and `rpc('my_uploads_frozen')` true: "Uploads are paused while an account-deletion request is open for this account. Cancel the request from your account settings to upload again, or contact support."
- [x] `agCard(title, kids, tour)` :1136 = card with `<h3>` title; `tourTag(el, name)` :1135 sets `data-tour`. Tour names used here: `disp-apply`, `disp-steps`, `disp-status`, `disp-rules`, `disp-academy`.
- [x] Routing into this screen (`render` :1766): tab `dashboard` → `renderReferralHome` if `refOnly`, `renderTrackChooser` if `noTrack`, else `renderDispatcherHome(content)`. (`refOnly = optedIn && !hasDisp && intent not dispatcher/both`; `noTrack = !optedIn && !hasDisp && !intent` :1108-1109.) localStorage read before: `lb_ref` (claimed via `agentClaimUpline`, then removed), `lb_join` (track pick) :1056,1096.

### 2.1 `renderDispatcherHome` — load + state order (`app/carrier/app.js:1274`)
- [x] Shows "Loading…" (`cp-muted`), then `dispatcherMyStatus()` → `rpc('dispatcher_my_status', {})`; result `d` = `{profile, assignments[], salary}`; failure is swallowed (`d=null` → application form).
- [x] State machine, in code order (`prof = d.profile`):
  1. [ ] `!prof` **or** `prof.status === 'applied'` → application form (2.2). Re-application variant when `status==='applied' && reapply_count > 0` (2.3).
  2. [ ] `prof.status === 'skills_test'` → idVerifyCard + choose-carrier (if server says eligible/pending) else skills test (2.6).
  3. [ ] `prof.status` in `trial | verified | active` → idVerifyCard + status card + carrier chooser slot + dispatcher workspace (2.9).
  4. [ ] Everything else (`screening`, `suspended`, `rejected`, unknown) → card stack (2.5 / 2.7).
- [x] Status pill text `stMsg` :1278 (colour, label):
  - `applied` "📝 Draft — finish and submit to apply" (also the fallback for unknown statuses)
  - `screening` "⏳ In screening — the team is reviewing your application"
  - `skills_test` "📝 Skills test — check your email / messages"
  - `trial` "🚀 Working trial in progress — your workspace is open below"
  - `verified` "✅ Verified — you’ll be assigned a carrier soon"
  - `active` "✅ Active dispatcher"
  - `suspended` "⏸ Suspended — contact the team"
  - `rejected` "✕ Not approved at this time"
- [x] `REJ_LABEL` :1290 (reject-reason code → chip text): `no_own_board` "How you find loads + loads booked yourself", `board_unknown` "How you find loads yourself", `no_booking_proof` "Loads booked independently", `experience` "US dispatch experience", `english` "English for broker calls", `availability` "Hours / US overlap", `no_cv` "CV / résumé", `no_id` "Government photo ID", `inconsistent` "Contradictory answers", `other` "See the note above".

#### Reusable educational blocks (:1301-1341)
- [x] `dHero`: kicker "LOADBOOT DISPATCH ACADEMY"; title "Your salaried dispatch career starts here"; sub "Dispatch for US carriers on a real salary — base + per-truck + performance bonus. Learn the craft below while your application is reviewed."; pills "💵 Salary + bonus", "🚚 Dedicated carrier", "🌍 Remote worldwide", "📈 Grows with your book".
- [x] `dSteps(status)` card "🧭 Your path to a salaried seat"; order `['screening','skills_test','trial','verified','active']`, `idx = indexOf(status)`; 5 pills (done → "✓ " prefix + green, else "N. "):
  1. "Apply" — "Submit your detailed application + CV." (done when idx ≥ 0)
  2. "Screening" — "We review experience, English and load-board skill." (idx ≥ 1)
  3. "Skills test" — "A short test + mock broker call." (idx ≥ 2)
  4. "Paid trial" — "Real loads, real coaching." (idx ≥ 3)
  5. "Hired & assigned" — "Get your carrier + SOP — salary starts." (idx ≥ 4)
- [x] `dSalary` card "💵 Your salary package": "Base salary" — "A fixed monthly base that starts the day a carrier is assigned to you."; "Per-active-truck" — "Extra for every truck you keep loaded — your pay grows as your book grows (5–8 → 10–15 trucks)."; "Performance bonus" — "Paid monthly on your KPIs: utilization, on-time, gross/truck, retention."; footer "Exact figures for your tier are in your written offer and scale with your book and results."
- [x] `dWhat` card "📋 What the job actually is": "Hunt and book loads for your assigned carriers · negotiate rates to their minimum · keep every truck loaded with low deadhead · manage pickups, docs, HOS and detention · communicate daily with your carrier and the Command Center · hit your KPIs. One carrier at a time, booked under their authority."
- [x] `dAcademy` card "🎓 Dispatcher Academy — learn the craft"; intro "Tap each lesson. Knowing these cold is what separates a hired dispatcher from an applicant."; 6 collapsible lessons (icon, title, body; chevron "▾"):
  - "🔎" "Load boards 101 (DAT & Truckstop)" — "You book on the CARRIER’s own DAT/Truckstop seat under their MC. Learn to filter by lane, equipment and rate-per-mile, spot ghost/duplicate postings, verify the broker’s MC and authority, and read a rate confirmation before you commit a truck."
  - "⚖️" "FMCSA & Hours-of-Service (HOS)" — "A driver has 11 driving / 14 on-duty hours and a 70-hour/8-day limit. Never book a load the driver legally can’t finish on time. Know the 30-minute break and the 34-hour reset — it protects the carrier and your on-time score."
  - "💬" "Rate negotiation" — "Know the carrier’s cost per mile and minimum. Anchor high, cite the lane’s market rate, bundle detention/TONU terms in writing, and never haul below cost. A confident, informed dispatcher wins better rates."
  - "🗺️" "US geography & lanes" — "Learn the strong outbound markets, backhaul-poor regions and produce seasons. Plan reloads off the drop point to cut deadhead — high utilization is the metric that pays you and the carrier."
  - "🛡️" "Compliance — you are the carrier’s agent" — "You dispatch as a bona fide agent (FMCSA 88 FR 39368): book under the carrier’s authority, source each load for one assigned carrier (no allocation), never touch freight money, never re-broker. This keeps you — and LoadBoot — legal."
  - "📄" "Paperwork that pays" — "Rate confirmation → BOL → POD. Capture detention and TONU with timestamps. Clean, on-time documents are how the carrier gets paid fast — and how you keep the account."

### 2.2 Application form (state 1) (`renderDispatcherHome` :1343-1564)
Page order: `dHero` (or the re-application gate panel, 2.3) → form card (`disp-apply`) → `dSteps(null)` (`disp-steps`, nothing done) → `dSalary` → `dWhat` → `dAcademy`.
- [x] Card title "🧑‍✈️ Apply to become a LoadBoot Dispatcher"; intro "This is a SALARIED role dispatching for assigned US carriers — base + per-active-truck + performance bonus, starting when a carrier is assigned. Strict screening (skills test + paid trial) before hiring. Fill each section below."
- [x] Three collapsible sections (`<details>`, chevron "▾"); section 1 open by default, 2 and 3 closed.

**Section "1 · About you"**
- [x] "Full name *" — placeholder `Full name`.
- [x] "Country *" — placeholder `Country` (free text) — same row as City.
- [x] City: label "City" (becomes "City *" when country matches `/pakistan/i`), input placeholder `City`. Pakistan: a select appears, first option "Choose your city *", then 64 cities (list `PK_CITIES9` :1425, Lahore … Bannu — copy the array), last option value `__other` "Other city (type it)"; text input hidden unless `__other` (placeholder then `Type your city`); typed city matching a list entry (case-insensitive) is normalised to it.
- [x] Pakistan only — on-site card: title "🏢 LoadBoot Lahore office — on-site dispatcher roles"; text "We are building an on-site dispatch team in Lahore: you work from our office, with the team lead beside you. Would you be available to work on-site? Your answer does not affect a remote application."; select: "Choose one *" / `yes` "Yes — I can work on-site at the Lahore office" / `relocate` "Yes — I would relocate to Lahore for it" / `no` "No — remote only".
- [x] "Phone / WhatsApp * (choose your country code, then type the number)" — `dialPicker` (`shared/ui/dialCodes.js:46`): country-code select (first option "Country code", options "`+NN  Country`" from `CC_LIST`, aria-label "Country code") + tel input placeholder `Number without the country code`. `value()` = joined E.164; `hasCode()` = `/^\+[1-9]/`; changing Country auto-suggests the code if none chosen.
- [x] WhatsApp verification box under the phone (2.2a).
- [x] "Government ID *" select: "Type of ID…" / `national_id` "National ID card (CNIC / NIN / Aadhaar / PhilSys …)" / `passport` "Passport" / `driver_licence` "Driver’s licence".
- [x] "ID number *" — placeholder `ID number, exactly as printed`.
- [x] Note: "One application per person. Your ID number and phone are checked against earlier applications — a new e-mail address does not start a new record. The number is kept private and never shown to carriers."
- [x] "Timezone" — placeholder `Your timezone (e.g. PKT / GMT+5)`.
- [x] "Hours available per week *" select: "Hours available / week *" / `20-30` "20–30" / `30-40` "30–40" / `40-50` "40–50" / `50+` "50+".
- [x] Checkbox "I can overlap with US business hours".

**Section "2 · Experience & skills"**
- [x] "Years of US dispatch experience" — number, placeholder `Years of US dispatch experience`.
- [x] "Most trucks managed at once" — number, placeholder `Trucks you’ve managed (most at once)`.
- [x] "Your load-board access *" select: "How do you get load-board access today? *" / `own_paid` "My OWN paid subscription, in my name (DAT / Truckstop / 123Loadboard…)" / `employer` "Through an employer’s or a carrier’s login — I can log in and book myself" / `none_willing` "None right now — I will buy my own subscription before a trial starts" / `none` "None — I would need LoadBoot to provide access" / `learning` "I have not sourced loads yet — still learning".
  - [x] When value is `own_paid` or `employer`: show "Which board(s) can you log into and book on? *" with checkboxes "DAT", "Truckstop", "123Loadboard", "Other board". Any other value hides it and unticks them.
  - [x] When a value is chosen and it is not `own_paid`/`employer`: warning note "This role requires working load-board access from week one and loads you find and book yourself. The subscription does not have to be in your name — an employer’s or a carrier’s login is fine — but you must be able to log in today. Applications with no board access are not being moved forward right now. If that changes, pick one of the first two options — otherwise you can still submit and we will keep your details." + checkbox "I understand and want to submit anyway".
- [x] "How do you find loads yourself? Tick every route you actually use *" checkboxes: "Load board (DAT / Truckstop / 123Loadboard / Relay)", "Facebook or WhatsApp freight groups", "Brokers I already know (my own network)", "Direct shipper contacts", "Broker e-mail blasts", "Not yet — I have not sourced a load myself" (exclusive: ticking it unticks the others; ticking any other unticks it).
- [x] "Load boards you can operate" checkboxes: "DAT", "Truckstop", "Amazon Relay", "Newtrul", "123Loadboard", "Other".
- [x] "Existing freight network (brokers/shippers)" textarea, placeholder `Existing freight network — brokers/shippers you already work with (names or "none")`.
- [x] "Equipment you know" checkboxes: "Dry Van", "Reefer", "Flatbed", "Step Deck", "Power Only", "Hotshot", "Box Truck", "Cargo Van", "Sprinter Van".
- [x] "English level *" select: "English level *" / `fluent` "Fluent" / `professional` "Professional" / `conversational` "Conversational" / `basic` "Basic".
- [x] "Rate negotiation" select: "Rate negotiation" / `expert` "Expert" / `good` "Good" / `basic` "Basic".
- [x] "FMCSA / HOS knowledge" select: "FMCSA / HOS rules" / Expert / Good / Basic (same values).
- [x] "US geography / lanes" select: "US geography / lanes" / Expert / Good / Basic.
- [x] "Tools you know" — placeholder `Tools you know (TMS, ELD, etc.)`.

**Section "3 · References, pay & documents"**
- [x] "References" textarea, placeholder `References — name + contact (one per line)`.
- [x] "How should we pay your salary? *" select: "How to pay your salary *" / `payoneer` "Payoneer" / `wise` "Wise" / `bank` "Local bank" / `other` "Other".
- [x] "Why should we hire you?" textarea, placeholder `Why should we hire you? Carriers/lanes you’ve run, brokers you know, results.`
- [x] "LinkedIn / résumé link" — placeholder `LinkedIn or résumé link`.
- [x] "Upload your CV / résumé *" — file input, accept `.pdf,.jpg,.jpeg,.png`, kind `dispatcher_cv`.
- [x] "Government ID (optional — speeds up hiring)" — file input, same accept, kind `dispatcher_id`.
- [x] Upload status line (both, `mkUpload` :1392): idle "PDF, JPG or PNG · up to 15 MB"; if already on file "✓ <name> — already on file (upload again to replace)"; during "Uploading…"; MIME not pdf/jpeg/png → "Upload failed — Choose a PDF, JPG or PNG file. Save Word documents as PDF first."; size 0 or > 15 MB → "Upload failed — Choose a file between 1 byte and 15 MB."; other failure "Upload failed — <message | try again>".
  - [x] CV (and ID when no profile row exists yet): after `uploadDocument` → amber "✓ <fileName> — attached, not yet saved. Submit the form to store it." (path kept in memory `docState`, sent with submit).
  - [x] ID when a profile exists: `dispatcherSubmitId(path, fileName)` → `rpc('dispatcher_submit_id', {p_path, p_name})`; `r.error` shown as failure; success green "✓ <fileName> — saved to your profile."
- [x] Submit button: "Submit application" (re-apply: "Submit my re-application"); busy "Submitting…"; on error restored to "Submit application" (even in re-apply mode).
- [x] Error line (`cp-err`) above the button. Validation order (first failing wins). A missing required field → "Required (*): <x>." and its section is opened, scrolled to centre and focused. `<x>` in order:
  1. "your full name"
  2. "your country"
  3. "your city (required for applicants in Pakistan)" (Pakistan only)
  4. "whether you can work on-site at our Lahore office" (Pakistan only)
  5. "your phone / WhatsApp number" (fewer than 6 digits)
  6. "your country code (choose it from the list next to your number)"
  7. "the WhatsApp code for your number (tap “Verify on WhatsApp” under the phone field)" (only when server `enforce` and not verified)
  8. "the type of your government ID"
  9. "your government ID number" (fewer than 5 alphanumerics)
  10. "hours available per week"
  11. "your English level"
  12. "how you get load-board access today"
  13. "how you want to be paid"
- [x] Then: re-application gate `check()` message (2.3) → "Please tick which load board(s) you can log into." (board ok but none ticked) → "Section 2: tick how you find loads yourself." → "Please confirm the load-board notice (section 2) before submitting." (warning visible, ack unticked) → "Please upload your CV / résumé before submitting."
- [x] Submit call: `dispatcherApply(payload, true)` → `rpc('dispatcher_apply', {p, p_submit})`. `payload` keys: `full_name, phone (E.164), country, city, english_level, years_exp (or null), load_boards[], refs[] (lines), id_type, id_number, skills{}`. `skills` keys: `onsite_lahore (Pakistan only else null), availability_hours, timezone, us_hours_overlap, trucks_handled, equipment[], negotiation, fmcsa_hos, us_geography, tools, can_source_loads, own_board_access[], board_status, board_ack, sourcing_channels[], network_desc, payout_pref, note, linkedin, cv_doc, cv_name, id_doc, id_name` (+ `reapply_gap` when gated). Derived legacy fields: `can_source_loads` = `yes_independent` (own_paid/employer) | `learning` | `yes_with_board`; `own_board_access` = ticked boards + " (own login)" / " (employer login)", or `['No own access']`.
- [x] `r.error` → shown in the error line. Success → `go('dashboard')` (screen re-renders into state 4 "screening").
- [x] Prefill from an existing profile (`prefill9` :1452): `full_name, phone, country, city, english_level, years_exp, load_boards, refs` and `skills.{onsite_lahore, trucks_handled, timezone, availability_hours, negotiation, fmcsa_hos, us_geography, tools, network_desc, payout_pref, note, linkedin, us_hours_overlap, board_status, equipment, sourcing_channels, own_board_access, cv_doc/cv_name, id_doc/id_name}`. `id_type`/`id_number` are not prefilled.

#### 2.2a WhatsApp phone verification box (`phoneVerifyBox`, `app/shared/ui/dispatcherPhoneVerify.js:26`)
- [x] On mount and when phone/country code changes: `dispatcherPhoneStatus(phone)` → `rpc('dispatcher_phone_status', {p_phone})`; fields used: `enabled, verified, verified_phone, enforce, call_enabled`. Box is hidden entirely when `!enabled`.
- [x] Verified: "✓ WhatsApp number verified · <verified_phone>" + "If you change the number above, you will be asked to verify the new one."
- [x] Not verified: heading "verify this number on WhatsApp", prefixed "Required: " when `enforce`.
  - [x] Idle text: "We send a 6-digit code to this number on WhatsApp. It must be YOUR number: choose your country code from the list, then type the number." — or, if another number was verified before: "You verified <verified_phone> before. The number above is different, so it needs its own code."
  - [x] Button "💬 Verify on WhatsApp"; busy "Sending…"; cooldown "Send again in N s" (from server `next_send_at`, redrawn every 1 s).
  - [x] Send: `dispatcherPhoneSend(phone)` → edge function `dispatcher-phone-otp` body `{phone}` (not an rpc); returns `{ok, why, to, already, next_send_at}`. Errors: `why`, or "Could not send the code right now. Please try again in a minute.", "Could not reach LoadBoot. Check your connection and try again.", "Could not send the code."
  - [x] Code step: "We sent a 6-digit code on WhatsApp to <to | your number>. Enter it here (it lasts 10 minutes)." (voice: "We are calling <to | your number> now. A voice reads a 6-digit code — enter it here (it lasts 10 minutes)."); input numeric, maxLength 6, placeholder `••••••`, aria-label "6-digit verification code"; auto-submits at 6 digits: `dispatcherPhoneCode(code)` → `rpc('dispatcher_phone_code', {p_code})`; "Checking…"; failure `why` or "That code did not work." (input cleared).
  - [x] Links: "No message? Send a new code" / "No message? You can send a new code in N s"; if `call_enabled`: "📞 Call me instead — a voice reads the code" / "📞 Call me instead (in N s)" → `dispatcherPhoneCall(phone)` → `rpc('dispatcher_phone_call', {p_phone})`; "Wrong number? Change it above, then verify again".
- [x] (Same file, `checkPhoneGate` :126 — portal-wide banner/lock for existing dispatchers, called from boot :10141, sessionStorage key `lb.phoneGate.later`='1'. Texts read but belongs to the shell section; listed in Not verified as out of this section's scope.)

### 2.3 Re-application mode (`reapplying9` :1470 + `reapplyGate`, `app/agent/dispatcher-gaps.js:71`)
- [x] Condition: `prof.status === 'applied' && Number(prof.reapply_count) > 0`. Card title "🧑‍✈️ Your re-application"; intro "Your previous answers are already filled in below — update what has changed, close the points at the top, then submit. Re-application N of 3." (N = `reapply_count`, default 1).
- [x] Gate panel replaces `dHero` at the top (if the module fails to load or there are no codes → `dHero`, no gate). It re-evaluates on every `input`/`change` of the page.
- [x] Codes: `prof.reject_reasons` filtered to known codes ("explicit"); if none, derived from the closed application (`deriveReasons` :45, max 3, in this order): not sourcing → `board_unknown` (legacy file: no `sourcing_channels` and no `board_status`, and `can_source_loads !== 'learning'`) else `no_own_board`; `english_level` basic/conversational → `english`; `years_exp < 1` → `experience`; no `skills.id_doc` → `no_id`; no `skills.cv_doc` → `no_cv`; `availability_hours === '20-30'` or no `us_hours_overlap` → `availability`. "Sourcing ok" = `sourcing_channels` non-empty with no entry starting "Not yet", else `board_status` own_paid/employer or an `own_board_access` entry matching "(own|employer) login".
- [x] Dedupe: both `no_own_board` + `board_unknown` → drop `board_unknown`; either present → drop `no_booking_proof`.
- [x] Panel: kicker "RE-APPLICATION · CLOSE THESE BEFORE YOU SUBMIT"; title "Why your last application was closed" (explicit) / "What is most likely holding your application back" (derived); text explicit: "These are the exact reasons the team closed your last application. Submit stays locked until each one is closed — the same answers as last time will not be reviewed again." / derived: "Your file does not carry a coded reason, so this is read from the answers on your closed application. Close each one before you submit — the same answers as last time will not be reviewed again."; if `review_note`: "Note from the team: <note>".
- [x] One row per code: chip "!" (orange) → "✓" (green) when its test passes; counter "N OF M CLOSED" → "✓ ALL CLEAR — YOU CAN SUBMIT".
- [x] Rows (title / text / extra inputs / pass rule / fail message shown in the form error line; failing row scrolls into view):
  - [x] `board_unknown` — "How you find loads — and two you booked yourself" / "When you applied, our form only asked whether you had a load board in your OWN name, so there was no way to tell us how you really source. Tick every route you actually use in section 2, say where exactly, and name two loads you booked." / inputs A+B below.
  - [x] `no_own_board` — same title / "It does not have to be a load board in your own name. An employer’s or a carrier’s login, Facebook or WhatsApp freight groups, brokers you already know, direct shippers — any route counts, as long as you find the load and book it yourself." / inputs A+B.
    - Input A text, placeholder `Where exactly — the board, group or brokers, and the login or handle you use there`; input B textarea, placeholder `Two loads you booked yourself — lane, broker, month and the rate for each.`
    - Pass: section-2 sourcing ticked and not "Not yet…", A ≥ 6 chars, B ≥ 60 chars. Fail (in order): "Section 2: tick how you find loads yourself — a board, freight groups, brokers you know, direct shippers." / "Say where exactly — which board, group or brokers, and the login or handle you use there." / "Describe two loads you sourced and booked yourself — lane, broker, month and rate."
  - [x] `no_booking_proof` — "Loads you booked yourself" / "Name two real loads you sourced and booked on your own — lane, broker, month and rate." / input B; pass B ≥ 60; fail "Describe two loads you booked yourself (at least a couple of lines)."
  - [x] `experience` — "US dispatch experience on the record" / "Fill years of US dispatch experience and the most trucks you have run, and use “Why should we hire you?” to name the carriers, lanes and results." / pass years ≥ 1, trucks ≥ 1, "Why should we hire you?" ≥ 200 chars; fail "Enter your years of US dispatch experience (section 2)." / "Enter the most trucks you have managed at once (section 2)." / "Section 3: “Why should we hire you?” needs real detail — carriers, lanes, brokers, results."
  - [x] `english` — "English for broker calls" / "Your English level must be Professional or Fluent, and a recorded spoken broker role-play is part of the next round." / checkbox "I agree to a recorded spoken broker role-play before any trial." / pass level fluent|professional + ticked; fail "Tick the spoken role-play agreement above." / "Section 2: English level must be Professional or Fluent for this role."
  - [x] `availability` — "Hours and US overlap" / "This seat needs 40+ hours a week and real overlap with US business hours." / pass hours `40-50`|`50+` + overlap ticked; fail "Section 1: confirm you can overlap with US business hours." / "Section 1: hours available per week must be 40–50 or 50+."
  - [x] `no_cv` — "A readable CV / résumé" / "Upload your CV again in section 3 — PDF or DOC, and make sure it opens." / pass CV attached; fail "Section 3: upload your CV / résumé."
  - [x] `no_id` — "Government photo ID" / "Upload a passport, national ID or driver’s licence in section 3. It is required this time, not optional." / pass ID attached; fail "Section 3: upload a government photo ID."
  - [x] `inconsistent` — "Answers that agree with each other" / "Your last application contradicted itself. Re-read every answer before you submit." / checkbox "I have re-read every answer and each one is accurate and current." / pass ticked + load-board access answered; fail "Section 2: answer the load-board access question." / "Confirm you have re-read your answers."
  - [x] `other` — "Answer the team’s note" / "The note on your closed application is above. Say what has changed since." / textarea placeholder `What has changed since your last application? Answer the note above directly.` / pass ≥ 120 chars; fail "Write a proper answer to the team’s note (a few sentences)."
- [x] On submit `skills.reapply_gap` = `{codes, explicit, board_access, channels, booking_proof, english_ack, accurate_ack, reply, closed_at (ISO now)}`.
- [x] `REASONS` catalog (staff wording, shared with CC; not shown to the dispatcher) and `noteContradictsBoardRule` / `BOARD_RULE` are CC-side helpers — not needed in the dispatcher app.

### 2.4 `idVerifyCard` — government ID after submission (:1595-1643)
Rendered first (top) in every non-form state. Two looks:
- [x] **No ID on file** (`!prof.skills.id_doc`, orange): kicker "ACTION NEEDED — IDENTITY VERIFICATION"; title "Upload a government ID to continue" — or, when status in trial/verified/active, "Upload a government ID before your first carrier hand-over"; text "Every LoadBoot dispatcher is verified before a carrier account is handed over — you will hold that carrier’s authority documents and speak to brokers in their name. We check that the name and country on your application match your ID." + (only when not trial/verified/active) " Applications without a verified ID are not moved to the skills test."; status line "Passport, national ID or driver’s licence · PDF or photo · up to 25 MB. Stored privately — only LoadBoot staff can open it."
- [x] **ID on file** (calm): kicker "IDENTITY DOCUMENT — ON FILE"; title "Your government ID is on file"; text "Wrong file, unreadable, expired, or LoadBoot asked for a new one? Upload a different file below — the new upload replaces the current one."; sub-label "Upload a different file"; status line "On file: <id_name | your ID>, uploaded <D Mon YYYY (en-US, from skills.id_uploaded_at)>. Choosing a new file replaces it · PDF or photo · up to 25 MB · stored privately."
- [x] File input accept `.pdf,.jpg,.jpeg,.png` (no client MIME/size check beyond `uploadDocument`'s 25 MB). On pick: input disabled, "Uploading…" → `uploadDocument(file,'dispatcher_id')` → `dispatcherSubmitId(path, fileName)` (`dispatcher_submit_id`, `{p_path,p_name}`). Success: "✓ <fileName> received." (or "✓ <fileName> received — it replaces the previous file.") + " Verification usually completes within one business day." (input stays disabled). Failure: "Upload failed — <message | please try again>." and input re-enabled.
- [x] Phone fold: only when no ID on file **and** status in trial/verified/active **and** viewport ≤ 900 px → card is collapsed inside a one-line summary "⚠ Government ID still needed — tap to upload ▾".

### 2.5 Waiting / hold states — `screening`, `suspended`, unknown (:1566-1745)
Card order for `screening`: idVerifyCard → `dSteps('screening')` → waitBanner → referralUpsell → status card → [assigned-carrier cards if any] → compliance rules → academy. For `suspended`/unknown: idVerifyCard → status card → [assigned carriers] → compliance rules → academy (no steps, no banners).
- [x] waitBanner (status `screening` or `skills_test`; in practice only reached for `screening`): "✅ Application received — you’re on the candidate list" / "Your dispatcher application is submitted and saved on LoadBoot’s dispatcher candidate list. Whenever LoadBoot hires, we select directly from this list — you don’t need to do anything else. If you’re shortlisted, we’ll reach out by email or phone for the next step (skills test → paid trial). Keep your phone reachable."
- [x] referralUpsell (status `screening | skills_test | trial`; in practice only shown for `screening`): kicker "WHILE YOU WAIT — START EARNING TODAY"; title "Your trucking network is worth 1% of every load — forever"; text "You clearly know trucking — that network is money. Refer carriers or brokers with your personal link: every load they run on LoadBoot pays you 1% of gross, for as long as they keep running. No cap, no cost to them, paid monthly. Many of our dispatcher candidates earn from referrals before their first shift."
  - [x] Button "🚀 Activate my referral link →": if already opted in → `go('referral')`; else busy "Activating…" → `agentReferralOptIn()` → `rpc('agent_referral_opt_in', {})` → hash `#referral` + full reload; on failure label "Try again".
  - [x] Button "See how earnings work" → `go('earnings')`.
- [x] Status card "🧑‍✈️ Your dispatcher status" (`disp-status`): pill = `stMsg[status]`; if `review_note`: "Note from the team: <note>"; if `base_salary`: "Salary terms: base <currency|PKR> <base_salary> + <currency|PKR> <per_truck|0> per active truck + performance bonus." (numbers `toLocaleString()`).
- [x] Assigned carriers card (only if `d.assignments` with status ≠ `ended` exist; read-only fallback): "🚚 Your assigned carriers (N)"; per row: carrier name (fallback "Carrier"), pill "<trucks|0> trucks · <status>"; SOP lines when present: "⚖️ Your scope: <scope_value> — only source loads that fit this scope.", "Lanes: …", "Min rate/mile: …", "Equipment: …", "Home-time: …", "Rules: …"; if no lanes/rules/scope: "SOP will appear here once the Command Center sets it." Then if `d.salary`: card "💵 Latest salary" — "<currency|PKR> <total> · <active_trucks|0> trucks · <status>".
- [x] Else-branch card "🚚 Assigned carriers" — "No carrier assigned yet — you’ll be notified the moment the Command Center assigns one." exists for `active`/`verified` but those statuses return earlier into the workspace, so it is unreachable in practice **(unsure whether to port)**.
- [x] Compliance card (all except `rejected`, `disp-rules`) "⚖️ Compliance rules — never break these":
  - "✓ Book every load under the CARRIER’s own authority (rate con names the carrier, not you or LoadBoot)."
  - "✓ Source loads only within your assigned SCOPE for each carrier — never take a load two of your carriers could both haul."
  - "✓ Go through a broker for freight — never solicit shippers directly."
  - "✕ Never touch or route freight money — the broker pays the carrier/factor; LoadBoot bills its fee to the carrier."
  - "✕ Never re-broker or re-assign a booked load to another carrier."
  - "✕ Never accept a load first and then hunt for a truck."
  - footer "These keep you a bona fide agent of the carrier (FMCSA 88 FR 39368), not an unlicensed broker. Questions: hello@loadboot.com"
- [x] `dAcademy` last (`disp-academy`).

### 2.6 `skills_test` state (:1671-1694)
- [x] Mounts idVerifyCard + a host showing "Opening your test…".
- [x] First tries `mountChooseCarrier(host, {testTab})` (2.8). If it returns `true` (server: eligible or pending choice) the chooser owns the screen with two tabs "Choose your carrier" / "Your test result" (the second lazily mounts the skills test). Otherwise → `mountSkillsTest(host)` (2.6a).
- [x] If the test module fails to load: idVerifyCard + status card + card "📝 Skills test": "Your test could not be opened here (<message | load error>). Refresh the page, or clear the app cache and sign in again — your answers are saved on our side."

#### 2.6a Skills test (`mountSkillsTest`, `app/agent/skills-test.js:385`)
**No question text, options or answer key exist in the client** — all come from the server (`d.questions`). Clock, single attempt and scoring are server-side; the client countdown is cosmetic.
- [x] Entry: "Opening your test…" → `dispatcherTestMy()` → `rpc('dispatcher_test_my', {})`. Error → "Could not open the test (<error | unknown error>). Pull to refresh and try again." Branch on `d.state`: `invited` → briefing; `in_progress` → live; `submitted`|`scored` → receipt; anything else (`expired`, none) → dead.
- [x] Server fields used: `state, minutes, question_count, sections[] ({label} or string), start_by, remaining (seconds), questions[] {id, kind (mcq|number|short|long), options[{k,text}], answer, prompt, context, hint, section, domain, max_points, suggested_minutes}, result, result_at, score, max_score, submitted_at`.
- [x] Formats: `mmss` = MM:SS; `whenET` = en-US, America/New_York, "Mon D, h:mm AM" + " ET"; `timeLeft(start_by)` = "N days" when ≥ 48 h (floor(h/24)) else "N hours".

**Briefing (`briefing` :76, state `invited`)**
- [x] Hero: kicker "LOADBOOT DISPATCH"; title "Your dispatcher skills test"; sub "<question_count | —> questions about real dispatch situations — the last step before a paid trial on a live carrier account."
- [x] Three fact tiles: "<minutes> minutes" — "The clock starts when you press Start and runs on our server — closing this tab does not pause it."; "<n> questions" — "<sections joined ' · '>." (fallback "rate maths, broker vetting, hours of service, paperwork, negotiation, market, equipment."); "One attempt" — "Answers save as you type. Move between questions freely until you submit."
- [x] "What this test is" rules (icon, bold, text):
  - "⏱" "<minutes> minutes, one sitting." — "There is no pause button. Give yourself a clear block of time."
  - "#" "Some questions are arithmetic." — "Use a calculator — we expect you to. Show the numbers you used, not just the answer."
  - "⇄" "Your questions are drawn from a larger bank." — "Two candidates do not get the same test, so comparing notes does not help."
  - "✎" "Your own words." — "Pasting is off on the written questions and we can see it. Everyone who passes also does a short live broker-call role-play — an answer you cannot defend out loud counts for nothing."
  - "✓" "There is no trick." — "This is the work: read a rate con, run the math, spot the risk, write the e-mail. If you do this job well you will do well here. If you do not know something, write “I don’t know” — an honest gap costs far less than an answer you cannot defend."
- [x] If `start_by`: orange note "You can take the test any time in the next <timeLeft> — the invitation closes <whenET>. You do not have to wait: start today if you are ready. If it lapses, ask us for a new one."
- [x] Button "Start the test"; busy "Starting…"; `dispatcherTestStart()` → `rpc('dispatcher_test_start', {})`; `r.error` shown under the button (fallback "could not start"); success → reload entry.

**Live test (`live` :171, state `in_progress`)**
- [x] Sticky top bar: "Dispatcher skills test" + save state ("All answers saved" initially; then "Saving…" / "✓ All answers saved") + section strip (one label per section = `q.section`, grouped by `q.domain || q.section`; one segment per question: blue = current, green = answered, grey = not) + timer box "TIME LEFT" MM:SS.
- [x] Timer: deadline = now + `remaining`×1000 (absolute, re-anchored from the server's `remaining` after every save and on return to the tab); ticks every 1 s; ≤ 300 s → turns red; at 0 → auto-submit (no confirm).
- [x] One question at a time. Card: pills "Question N of M", kind label ("Multiple choice" | "Arithmetic — show your numbers" | "Short answer" | "Written answer"), "<max_points> pts", "~<suggested_minutes> min" (if set), "⏱ MM:SS on this question" (live, 1 s); prompt (pre-wrap); context panel tagged "READ THIS FIRST" (if `q.context`, monospace); hint (if `q.hint` and not mcq).
- [x] MCQ: one full-width button per option (key badge + text); tap selects, saves immediately.
- [x] Other kinds: textarea (min-height long 190 / short 110 / else 80 px); placeholder `Give the numbers and show your working…` (number) or `Your answer, in your own words…`; helper under it: number "Numbers are scored automatically with a tolerance — write the values clearly (e.g. $2.13/mi, $752.23)."; long "A strong answer here is usually 120–250 words. Specific beats long."; short "Two or three precise sentences are enough."; per-answer status "Unsaved" / "Saved" / "Not saved — retrying".
- [x] Paste: counted on every kind; **blocked** on `short` and `long` with note "Pasting is off on written questions — we want your words, not a search result. The paste was counted."; allowed on `number`.
- [x] Card footer: "← Back" (disabled on Q1), "⚑ Flag for review" ↔ "⚑ Flagged" (local only, not saved), "Next question →"; on the last question "Review & submit".
- [x] Navigator card: kicker "QUESTIONS", legend "green = answered · orange = flagged"; numbered square buttons (current blue, flagged orange border, answered green); text "Move between questions freely. Everything saves as you type — if your connection drops, you come back to exactly where you were."
- [x] Bottom card: "Check your answers before you submit. Once submitted the test is closed and cannot be reopened." + button "Submit my test".
- [x] Opens on the first unanswered question (answers prefilled from `q.answer`).
- [x] Save: `dispatcherTestSave(qid, answer, seconds, paste)` → `rpc('dispatcher_test_save', {p_question, p_answer, p_seconds, p_paste})`; fired on blur, on leaving a question, on MCQ tap, every 20 000 ms for dirty answers, and when the tab becomes visible again. Error with `state` `expired`/`submitted` → reload entry; other error → mark dirty, retry on next flush. Seconds = accumulated focus time (+1 s per MCQ tap).
- [x] Tab visibility: hidden → `blur += 1`, start away timer; visible → add away seconds, flush, `dispatcherTestMy()`; if state ≠ `in_progress` reload, else re-anchor clock.
- [x] Leaving the page while not submitted: flush + native "leave site?" prompt (`beforeunload`). All timers stop when the screen is removed.
- [x] Manual submit → confirm dialog: title "Are you sure you want to submit your test?"; body "You have answered X of N questions. Unanswered questions score zero. " (or "All N questions are answered. ") + "Once you submit, the test is closed: nothing can be changed and it cannot be reopened. If you pressed Submit by mistake, go back — your answers are saved and the clock keeps running."; buttons "No, go back to my answers" / "Yes, submit my test"; Esc or outside tap = no.
- [x] Submit: flush all, then `dispatcherTestSubmit(integrity)` → `rpc('dispatcher_test_submit', {p_integrity})` with `{blur, away_seconds, auto_submitted, pastes (sum), ua (first 180 chars), tz}`; errors swallowed; then reload entry.

**Receipt (`receipt` :111, states `submitted` / `scored`)**
- [x] Not passed/not yet released: hero kicker "LOADBOOT DISPATCH", title "Test submitted", sub "Thank you — your answers are with us."; pill "✓ Submitted"; "submitted <whenET(submitted_at)>".
- [x] Passed (`d.result === 'pass'`): hero kicker "LOADBOOT DISPATCH · RESULT", title "You passed the skills test", sub "Your written test is approved on <whenET(result_at)>. Welcome to the next step." (" on …" only if `result_at`); pill "✓ Passed".
- [x] Score (only when `d.score != null`): ring with `<score>` and "/ <max_score|100>", filled to pct = round(score / (max_score|100) × 100); line "Your score: S of M points (P%). Every answer was read by a person, not a machine." If passed and no score: "Your score will appear here once it is released."
- [x] "What happens next" — not passed: "1. We read every answer ourselves — this is not machine-marked." / "2. If it looks right, you negotiate one real load with us — we play the broker." / "3. After that comes the paid trial on a live carrier account." / "You will hear from us by e-mail. Nothing else is needed from you right now."
- [x] "What happens next" — passed: "1. Open the Choose your carrier tab — every carrier open for a dedicated dispatcher is there with its full fleet book: equipment, trucks, floor, radius, the age of the authority. Names and contacts come after LoadBoot confirms." / "2. Read and accept the contact rules, then choose. LoadBoot confirms it and your paid trial begins on that live account: 10 working days, commission on every load you deliver." / "Nothing else is needed from you — the tab is one tap away, at the top of this page."

**Dead (`dead` :159)**
- [x] `state === 'expired'`: title "This test has expired", sub "The time ran out, or the invitation lapsed before it was started."; card "If something went wrong — power cut, connection dropped — reply to the e-mail we sent you and ask for another attempt. We can issue one. Tests are not re-opened simply because the time ran out."
- [x] Otherwise: title "No test assigned yet", sub "Your application is with us. When it moves to the skills test, the test appears here and we e-mail you." (kicker "LOADBOOT DISPATCH" both).

### 2.7 `rejected` state + re-apply card (:1646-1668, `app/agent/dispatcher-reapply.js`)
Card order: idVerifyCard → rejection panel → re-apply card → [assigned-carrier cards if any] → academy. (No compliance card, no steps, no banners.)
- [x] Rejection panel (`rejPanel9`): kicker "LOADBOOT DISPATCH · APPLICATION STATUS"; title "Not approved at this time"; text "Your account stays open and every answer you gave is saved. This is not the end of the road — close the points below, then apply again."; if `review_note`: box "NOTE FROM THE TEAM" + note (pre-wrap); if `reject_reasons[]`: "WHAT TO CLOSE BEFORE YOU APPLY AGAIN" + chips (`REJ_LABEL[code]`, unknown code shown raw).
- [x] Re-apply card (`reapplyCard`): initial kicker "RE-APPLY", title "Apply again", "Checking when you can re-apply…"; then `dispatcherReapply(true)` → `rpc('dispatcher_reapply', {p_check: true})`; server returns `{ok, reason, available_at, max, remaining, error}`. Eligibility (14-day cooldown, max 3) is decided by the server only.
  - [x] Error: red "We could not check your re-application status just now. Please refresh in a moment." + button "Try again".
  - [x] `reason === 'not_rejected'`: card hidden.
  - [x] `reason === 'limit'`: kicker "RE-APPLY · CLOSED"; title "You have used all your re-applications"; "All <max|3> re-applications for this role have been used. If your situation has changed materially — your own load-board account, US carriers you have dispatched — write to hello@loadboot.com and we will take another look."
  - [x] `reason === 'cooldown'`: kicker "RE-APPLY · OPENS <DATE UPPERCASE>" (date = locale long: month name, day, year); title "You can apply again in N day(s)" (N = ceil days until `available_at`, min 1); text "Your account and every answer you gave are kept. On <date> this card turns into a button and your application reopens pre-filled."; progress bar over 14 days (done = 14 − N) with "N DAY(S) LEFT" and the date; box "USE THE TIME FOR THIS": "Close the points named above. The load board does not have to be in your own name, and you do not need a board at all — an employer’s or a carrier’s login, Facebook or WhatsApp freight groups, brokers you already work with, or direct shippers all count. What we need is two loads you found and booked yourself: the lane, the broker, the month and the rate."
  - [x] Eligible (anything else): green; kicker "RE-APPLY · OPEN NOW"; title "You can apply again"; text "Your previous answers are saved. We reopen your application as a draft with everything filled in — update what has changed, close the points above, and submit it for a fresh review."; pills "✓ Answers kept" and "N re-application(s) left after this" (N = max(0, (remaining|1) − 1)); button "Update my application & re-apply →"; busy "Opening your application…"; `dispatcherReapply(false)` → `{p_check:false}`; `res.ok` → full page reload (profile is now `applied` with `reapply_count` > 0 → 2.3); `res.reason` other than `conflict` → repaint that state; else error "That did not go through. Please try again."

### 2.8 Choose your carrier (`mountChooseCarrier`, `app/agent/choose-carrier.js:423`)
Mounted (a) in `skills_test` once the pass is released (with tabs), (b) above the workspace in `trial`/`verified` when there is no non-ended assignment. Not mounted for `active`.
- [x] Load in parallel: `dispatcherCarrierOptions()` → `rpc('dispatcher_carrier_options', {})` and `dispatcherCapacity()` → `rpc('dispatcher_capacity', {})` (capacity failure ignored). If options errors, or `!eligible && !pending` → paints nothing, returns `false` (caller falls back).
- [x] Options fields used: `eligible, pending{created_at, match_kind, note, book}, carriers[] (book objects), available_count, exact_count, score, max_score, passed_at, dispatcher.equipment[], conduct_terms{title, rules[], consequence, version, accepted_version, accepted_at}, history[] {status, carrier, created_at, decision_note}`. Book: `org{id,label,name,summary,home_base,approved_at}, held, match_kind, match_common[], match_missing[], gaps[], flags[], timeline[{at,label}], authority{…}, prefs{…}, ops{…}, fleet{count, trucks[]}`.
- [x] Tabs (only when `opts.testTab`): "Choose your carrier" (truck icon, default) / "Your test result" (clipboard icon; lazy; failure text "Could not open the test result.").
- [x] Hero (`hero` :362): kicker "LOADBOOT DISPATCH · CARRIER FLEET BOOK"; KPI tiles "Carriers open" (`available_count`), "Exact match" (`exact_count`) — both hidden while a choice is pending; "Your test" "S / M" (if score); "Your equipment (from your application)" chips, or chip "none listed — every carrier will show as outside your equipment".
- [x] Capacity card (`capacityCard` :347) "How many carriers can you dispatch for?": step "Trial · <trial_max_carriers> carrier" — "The one you choose here. Ten working days, paid on every load you deliver. No second carrier during the trial." (highlighted when `cap.status` trial/skills_test); "After the trial · up to <max_carriers> carriers / <max_trucks> trucks" — "Added by LoadBoot, not chosen here — once you have <proof_loads> delivered loads on your current carrier and no carrier report against you." (highlighted verified/active); "Any carrier report open or upheld · 0" — "No new carrier until it is resolved. An upheld report is a permanent block."; when status ≠ skills_test: "You now: N carrier(s) · N truck(s) · N delivered load(s) · N report · allowed now: N" (" · N report" only when > 0).

**State A — pending choice (`o.pending`)**
- [x] Hero title "Your carrier choice is with LoadBoot"; sub "You chose a carrier. LoadBoot confirms it, sets your trial terms and opens your workspace — you get an e-mail the moment it is done."
- [x] Pending card: "✓ YOUR CHOICE IS WITH LOADBOOT · <DATE TIME ET, UPPERCASE>"; carrier label; summary; match pill; KPI tiles; badges; "Your note: <note>" (if any); steps: "1" "LoadBoot reviews your choice — usually within one working day. Other candidates may choose the same carrier; LoadBoot decides who is assigned and tells you either way." / "2" "On acceptance your paid trial starts: you get the trial terms e-mail and this carrier’s full operating brief (truck, driver, rules, authority)." / "3" "Read the brief completely, then introduce yourself in the carrier’s WhatsApp group. Never contact the carrier before that."
- [x] Buttons "📖 Open the fleet book" (opens book without a choose button) and "Withdraw choice" → confirm dialog: title "Withdraw this choice?", body "The carrier is released for other candidates and you can pick another one. LoadBoot is told.", buttons "Cancel" / "Withdraw" (danger) → `dispatcherWithdrawChoice()` → `rpc('dispatcher_withdraw_choice', {})`; error → toast(error); success toast "Choice withdrawn — pick another carrier" + reload.
- [x] Then capacity card, then history.

**State B — no carrier open (no carrier with `held` false)**
- [x] Hero title "No carrier is open right now"; sub "You passed the skills test — this tab is where you choose the carrier you will dispatch for. Every approved carrier has a dedicated dispatcher at the moment. LoadBoot onboards carriers every week; we e-mail you the moment one opens, and it appears here."
- [x] Info banner "ℹ️" **"Nothing is needed from you. "** "Keep this inbox checked. When a carrier opens you will see its full fleet book here — truck, preferences, authority, lanes — and choose it in one tap."
- [x] Held carriers (if any) still listed as cards; then history. (No capacity card here.)

**State C — carriers open**
- [x] Hero title "Choose your carrier"; sub "You passed the skills test on <Mon D, YYYY>. These carriers are approved by LoadBoot and waiting for a dedicated dispatcher. Read each fleet book — every truck, every preference, every constraint, the age of each authority — then choose the one you will dispatch for. LoadBoot confirms it and your paid trial starts." (" on <date>" only when `passed_at`).
- [x] Banner, exact matches > 0 (not held): "✅" **"N carrier matches your profile exactly"** / **"N carriers match your profile exactly"** + " — it is listed first. Every piece of equipment it runs is one you told us you can manage." / "… they are … they run …".
- [x] Banner, no exact: "⚠️" **"No exact match with your profile"** " — but you can still choose from the following available carriers. The ones closest to your equipment are listed first. If you pick one outside your stated equipment, tell LoadBoot in the note why you can handle it."
- [x] Banner "🚫" **"Contact rules apply from the moment you choose. "** "Every contact with a carrier goes through LoadBoot channels only — the carrier’s LoadBoot WhatsApp group, your LoadBoot line, your LoadBoot mailbox. Carriers are told to report anything else; a confirmed report is a same-day suspension and a permanent block. " + toggle link "Read the rules ▼" (or "You accepted these rules — read again ▼" when accepted version = current version) ↔ "Hide the rules ▲"; expands the rules block (below) with a second "Hide the rules ▲" link.
- [x] Rules block (`termsBlock`): heading "🚫 <terms.title | Contact rules>"; numbered list `terms.rules[]` (**server text — not in client**); footer `terms.consequence` or "Confirmed off-platform contact = same-day suspension, permanent block, no re-application."
- [x] Capacity card → carrier grid (1 column; 2 columns ≥ 820 px) → footer "Dispatcher copy · confidential. Carrier names, contacts, MC/DOT and documents are issued after LoadBoot confirms your choice, not here." → history.

**Carrier card (`carrierCard` :396)**
- [x] "CARRIER NN" (2-digit index), label (`org.label || org.name || 'Carrier'`), summary, match pill: `exact` "EXACT MATCH", `partial` "PARTIAL MATCH", `related` "RELATED CLASS", `unknown` "EQUIPMENT NOT ON FILE", `none` "OUTSIDE YOUR EQUIPMENT". Exact + not held → green border.
- [x] Held (`b.held`): dimmed; pill "Not available yet"; line "LoadBoot has paused this carrier for new dispatchers. It opens again when the carrier is ready — you can read its fleet book meanwhile."; choose button disabled "Not available yet".
- [x] For partial/related/none: "You know: a, b. " + "Also runs: c, d."
- [x] KPI tiles (`kpiTiles` :171, value "NULL" in red when missing): "Payload" (first truck `payload_lbs` or prefs `max_weight_lbs`, "N lb"); "Deck · <Trailer type>" or "Trailer / box length" (`trailer_len_ft` "N ft" or cargo length "F ft I in"); "Rate floor" + " · <min_rpm_basis>" ("$N.NN/mi"); "Radius" + " · N deadhead" ("N mi").
- [x] Badges (`badges` :185): "APPROVED <DATE>", "AUTHORITY <AGE LABEL>" + " · NEW" / " · ESTABLISHED", "CDL" / "NON-CDL", "OUT OF SERVICE", "TWIC", "N TO CONFIRM", "NO TRUCK ON FILE".
- [x] Gaps line "⚠ <first gap> (+N more in the book)".
- [x] Buttons "📖 Fleet book" and "Choose this carrier".

**Fleet book sheet (`openBook` :200)** — bottom sheet (centered dialog ≥ 760 px), close "×" / Esc / outside tap.
- [x] Header "CARRIER NN · FLEET BOOK", label, summary, match pill + badges; KPI strip; `flags[]` as orange notes.
- [x] Section "Account" (rows; missing value prints "NULL — ask"): "Who drives" ("Owner drives" | "Owner + employed driver" | "Employed driver(s)" | "N driver(s) per FMCSA — ask who is on this truck"); "Home base"; "FMCSA (<last checked date>)" — "Authority since <date> · <age> · <status> · N power unit(s) · N driver(s) · N CDL · not out of service | OUT OF SERVICE · rating X | no safety rating yet"; "Operation"; "Cargo (FMCSA)"; "MCS-150 mileage" "N (year)"; "Broker authority" "Also on this entity — ask about it"; "Loads booked" "N" or "0 — LoadBoot was hiring the dispatcher"; "Drivers on file".
- [x] Section "Preferences (portal, updated <date>)": "Rate floor" ("$X/mi · <basis> miles · target $Y/mi"), "Haul" (haul types · "round trips only" | "round trips preferred" · "radius N mi" · "deadhead ≤ N mi"), "Load size" ("Full or partial" | value · "max N lb"), "Services", "Lanes", "Avoid", "Weekends" ("OK" | "No — home every weekend"), "Home time", "Likes", "Dislikes", "Boards" ("DAT + Truckstop", "(interested)" suffix, or "Not on DAT or Truckstop"), "Weekly cost" ("$N incl. driver pay" | "excl. driver pay"), "Hazmat" Yes/No, "Team" "Yes", "DAT seat" ("Allowed" | "Not allowed" | "Allowed — seat has a cost"), "Notes", "Equipment note".
- [x] One section per truck "Truck · unit <unit_no | n>": "Power unit / truck", "Equipment", "Payload", "Cargo space" ("N″ L × N″ W × N″ H · N pallet positions"), "Deck height", "Doors", "Domiciled", "Home time", "Truck floor", "Inspection valid to", "Last posted", "Spec note", "Capacity note"; gear chips (`truckChips` :153; true → green, false → red "no <label>"): "Dock-high", "Liftgate N lb", "Pallet jack", "Ramps", "E-track", "Load bars", "Straps", "Tarps", "Chains", "Blankets", "TWIC", "TSA/STA", "Bonded", "Hazmat placarded", "Team", "Temp: <mode> min–max°F".
- [x] No trucks: section "Truck" — "No truck on the portal record yet. Call one is a data call: unit(s), year/make, box or deck length, payload, liftgate, dock-high, pallet jack, who drives, floor rate, empty location — then it gets entered before anything is posted."
- [x] Section "Confirm on the first call" (if gaps): "NULL is empty in the portal — it is not zero and not "no"." + numbered gaps.
- [x] Section "Timeline": date + label per item.
- [x] Section "How to win this carrier": "1" "Day 1 — intro + confirm. Ten-minute call: truck, empty location, availability, floor, the constraints above. Fix anything wrong in the portal the same hour." / "2" "Day 1 — post the exact equipment under the carrier’s authority, with your U.S. number. No rounding." / "3" "Day 2–3 — show the market: 2–3 real options a day in the WhatsApp group with rate, miles, RPM, commodity, weight, both windows." / "4" "Day 2–4 — book one good load at or above the floor, inside the constraints, RC in the carrier’s name before the truck moves. Then a second."
- [x] Footer: button "Choose <label | this carrier>" (absent for held/pending) + "The carrier’s name, contact details, MC/DOT, driver names and documents are issued after LoadBoot confirms your choice — not before. Dispatcher copy · confidential."

**Choose dialog (`confirmChoose` :292)**
- [x] Kicker "CHOOSE YOUR CARRIER"; title = carrier label ("This carrier" fallback); text "This sends your choice to LoadBoot. Other candidates may choose the same carrier — LoadBoot decides who is assigned and tells everyone. You can withdraw it until LoadBoot decides. Once confirmed your paid trial starts and you receive the full operating brief."
- [x] If match is not exact: note "<Match label sentence-cased, e.g. Partial match> — this carrier runs a / b, which you did not list in your application. Say in the note why you can handle it." (or just "<label>." when nothing missing).
- [x] Note textarea, placeholder `Optional — one line for LoadBoot. E.g. “Ran hotshots out of Ohio for two years; know the Cincinnati building-material lanes.”`
- [x] Terms not yet accepted for the current version: full rules block + checkbox "I have read the contact rules and accept them. I understand a confirmed report means a permanent block."; confirm button disabled until ticked. Already accepted: "✓ Contact rules accepted <date> — every contact with the carrier goes through LoadBoot channels only; anything else is a permanent block."
- [x] Buttons "Not yet" / "Yes — choose <label | this carrier>".
- [x] On confirm: if terms needed → `dispatcherAcceptConductTerms()` → `rpc('dispatcher_accept_conduct_terms', {})` (returns `accepted_at, version`; error → toast, stop). Then `dispatcherChooseCarrier(org.id, note|null)` → `rpc('dispatcher_choose_carrier', {p_org, p_note})`. Error → toast(error); reload list when the error matches `/no longer|taken/i` or `r.code === 'terms_required'`. Success → toast "✓ Your choice is with LoadBoot" + reload.
- [x] Toast: `window.lbToast` if present, else a bottom toast for 3200 ms.
- [x] History card (`historyBlock` :412, only `declined`/`withdrawn` entries): "EARLIER CHOICES"; per row "<carrier | Carrier> · <date> · LoadBoot asked you to choose another" or "… · withdrawn by you" + " — “<decision_note>”".

### 2.9 `trial` / `verified` / `active` (:1696-1711)
- [x] Layout: idVerifyCard → status card (2.5, with pill for the status and salary terms line) → chooser slot → workspace host showing "Opening your workspace…".
- [x] Chooser slot: `mountChooseCarrier(slot, {})` (no tabs) only when there is no assignment with status ≠ `ended` **and** status ≠ `active`; failures ignored.
- [x] Workspace: `import('../agent/dispatcher-workspace.js')` → `mountDispatcherWorkspace(wsHost, {})` (documented in its own section).
- [x] Workspace load failure: card "Workspace unavailable" — "Could not open the dispatcher workspace (<message | load error>). Pull to refresh, or clear the app cache and sign in again." — native: ws.tsx Unavailable card on a failed first load, plus a boundary if a tab throws while drawing.
- [x] No `dSteps`, compliance, academy, waitBanner or referralUpsell are rendered in these states (function returns before them), although `dSteps`/upsell conditions name `trial`/`verified`.

### Storage keys touched in this section
- [x] localStorage `lb_ref` (read+removed at portal start), `lb_join` (track pick, read). sessionStorage `lb.phoneGate.later` (phone gate "Later"). None of the five dispatcher modules write local/session storage; application drafts are **not** saved locally (only `dispatcher_apply` on submit, always with `p_submit: true`).

### 2 — Not verified
- `dispatcher-workspace.js` (mounted in 2.9) — not read here.
- `checkPhoneGate` (portal-wide WhatsApp banner/lock, `dispatcherPhoneVerify.js:126`) and `portal-hold.js` (`checkPortalHold`, boot :10141) — the "hold" overlay itself was not read; `checkPhoneGate` texts were read but not itemised (titles: "Verify your WhatsApp number to continue" / "Please verify your WhatsApp number", button "Later").
- Server return shapes are inferred only from the fields the client reads; no SQL was read (`dispatcher_my_status`, `dispatcher_test_my`, `dispatcher_carrier_options`, `dispatcher_capacity`, `dispatcher_reapply`, `dispatcher_phone_status`). Exact `state` value for "no test" in `dispatcher_test_my` is unknown (client treats anything not invited/in_progress/submitted/scored as dead; only `expired` is named).
- Skills-test questions, options, sections and scoring, and the contact-rules text (`conduct_terms.rules/title/consequence`) live on the server — not in the web code.
- Whether `dispatcher_apply` returns a status other than `screening` after submit (client just re-renders).
- `CC_LIST` country-code list and `joinDial/splitDial/dialForCountry` (`dialCodes.js` :1-45) — not read.
- `PK_CITIES9` (64 entries, :1425) read but not reproduced here; copy from source.
- Icons `layers`, `truck`, `clipboard` (`shared/ui/icons.js`) and `lockPage/unlockPage` (`scrollLock.js`) — not read.
- `renderTrackChooser` / `renderReferralHome` (:1748-1762) read but belong to the track/referral section.
- The unreachable "🚚 Assigned carriers — No carrier assigned yet…" card and the `trial`-status referral upsell / steps: present in code, never rendered given the early returns.

---

## 3. Workspace A — frame, Today, Trucks

Source: `app/agent/dispatcher-workspace.js` (1614 lines; this section covers :1-975 and the tail :1609-1611),
`app/shared/ui/prefs-card.js` (252), `app/shared/training-banner.js` (55), `app/shared/dispatcher-rules.js` (24).
RPC names from `app/shared/api.js`. Line refs `:N` are in `dispatcher-workspace.js` unless a file is named.
Everything below was read line by line except where marked **(unsure)**.

Three standing rules (file header :1-14):
- [x] Every time shown is US Eastern (`America/New_York`) with the suffix " ET"; inputs typed by the dispatcher are ET and converted to UTC ISO before sending.
- [x] No alert/confirm/prompt anywhere: only sheets (`modal`, `ask`, `confirmBox`) and toasts.
- [x] The client never decides what a dispatcher may see: every list comes from `dispatcher_workspace_feed` (assignment-scoped server-side).

### 3.0 Imports and module helpers (:15-135)
- Imports from `shared/api.js` (:15-22): `dispatcherWorkspaceFeed, dispatcherSetAvailability, dispatcherLogBooking, dispatcherBookingUpdate, dispatcherBookingEvent, dispatcherBookingTimeline, dispatcherBrokerUpsert, dispatcherBrokerDelete, dispatcherThreadList, dispatcherThreadSend, dispatcherThreadMarkRead, dispatcherBoard, dispatcherLoadDetail, dispatcherRequestBook, dispatcherPostTruck, dispatcherUpdatePosting, dispatcherPostingMatches, dispatcherMyKpis, dispatcherTrip, dispatcherTripAction, dispatcherTrialFeedback, sessionDemoState, dispatcherPostLoad, dispatcherUpdateLoad, dispatcherWithdrawLoad, dispatcherMyPosts, dispatcherBrokerScreen, fmcsaVerify`; `dmailBootstrap` is imported dynamically (:653).
- Other imports: `setTrainingBanner, trainingBannerHeight` (training-banner.js); `BALL_LABEL, introLastText` (dispatcher-rules.js); `threadChat, chatFullScreen, chatFullScreenButton` (thread-chat.js); `uploadDocument, signedDocumentUrl` (storage.js); `el, mount, clear` (ui/dom.js); `lockPage, unlockPage` (ui/scrollLock.js); `roadMiles` (usGeo.js); `postMissing, postSeenLine` (dispatcher-post-quality.js); `icon` (ui/icons.js); `dispatchLiveJoin` (dispatch-live.js); `mountDispatcherMail` (dmail.js); `mountDialer` (dialer.js); `prefsCard` (ui/prefs-card.js); `mountCarrierFill` (./carrier-fill.js).
- [x] `cityST(v)` :32 — normalises to "City, ST". Strips trailing `USA|US|United States|Canada|CAN`, a US ZIP (`12345` / `12345-6789`) and a Canadian postal code; needs `^(.+?)[ ,]+([A-Za-z]{2})\.?$`; state must be in `DISP_STATES` (50 states + DC, PR + 13 Canadian provinces, :31); city must match `^\p{L}[\p{L} .'-]{1,39}$`; an all-lower or all-upper city is title-cased. Returns `null` when invalid. (Used by later sections, not in this one.)
- [x] `ic(name,size)` :63 — line icon, default 18 px. Local extras (`XP` :49): `plus, home, rocket, star, scale, chart, paperclip, edit, fileCheck, navigation, copy, globe`; every other name comes from the shared icon set.
- [x] `readRateCon(file)` :68 — advisory RC reader, returns `null` on ANY failure and never blocks. Limits: file ≤ 8 MB; mime one of `application/pdf, image/jpeg, image/png, image/webp` (missing type is treated as pdf). Call: `POST <supabaseUrl>/functions/v1/rc-parse`, headers `Content-Type: application/json`, `apikey: <anon key>`, `Authorization: Bearer <session access_token>`, body `{ mime, data_b64 }`, 60 000 ms abort. Result used only when `j.ok`. Not an `rpc`.
- [x] `stars(n)` :88 — five `star` icons (12 px), the first n at full opacity, the rest .25; title "n/5".
- [x] Formatters :91-95: `money` → "$" + en-US number (2 decimals only when not whole); `num` → en-US number or "—"; `yn` → "Yes" / "No" / "—"; `inches` → `v"` or "—"; `ftin` → `f' i"` or "—".
- [x] Time helpers :98-123: `ET='America/New_York'`, `PKT='Asia/Karachi'`.
  - `partsIn(d,tz)` → numeric `{year,month,day,hour,minute,second}` in that zone (h23; hour 24 → 0).
  - `dtET(v)` → `YYYY-MM-DDTHH:MM` in ET (value for date-time inputs).
  - `fromET(s)` → takes `YYYY-MM-DDTHH:MM` typed as ET, returns UTC ISO; two-pass offset correction for DST; `null` on empty / no match.
  - `dateET(d)` → `YYYY-MM-DD` in ET.
  - `when(v)` → e.g. "Dec 12, 3:05 PM ET" (`month short, day, hour, minute`); "—" when empty.
  - `whenDay(v)` → same with short weekday first; "—" when empty.
  - `clock(tz)` → "Sat 3:05 PM" (weekday short, hour, minute).
  - `ago(v)` → "just now" (<1 min) / "N min ago" (<60) / "N h ago" (<48 h) / "N d ago".
  - `sixAmET()` → epoch ms of 06:00 ET today.
  - `dwDay(s)` :134 → "Dec 12" in the DEVICE locale/zone (`toLocaleDateString(undefined,…)`), a bare date is read at 12:00; "?" when empty. (The one helper that is not forced to ET.)
- [x] `STATUS` labels :125 (status → pill text): `pending_rc` "Awaiting RC" (gold) · `rc_received` "RC in — awaiting LoadBoot approval" (link blue) · `approved` "Approved — dispatch the driver" (green) · `dispatched` "Dispatched" (green) · `picked_up` "Picked up · in transit" (green) · `delivered` "Delivered" · `invoiced` "Invoiced" · `paid` "Paid" (pale green) · `cancelled` "Cancelled" (grey) · `rejected` "Not approved" (red). Unknown status prints the raw value.
- [x] Status groups: `OPEN = pending_rc, rc_received, approved, dispatched, picked_up`; `MOVING = approved, dispatched, picked_up`; `DONE = delivered, invoiced, paid, cancelled, rejected`.

### 3.1 Visual rules (`CSS` :137-384, summary)
- Dark premium theme, font Manrope; brand blue `#0883F7`/`#4EA6F9`, orange `#FC5305` for hot/badges; cards = translucent panel, 1 px line, radius 18 (16 on phone).
- Buttons: primary blue gradient; `ghost` outline; `warn` orange gradient; `accent` soft orange; `sm` small; disabled at 50 % opacity. Phone min heights 44 (40 for `sm`), inputs 46 px / 16 px font.
- Tabs: pill row; active = blue gradient; count badge = orange pill. Phone (≤760 px): one horizontally scrolling sticky row; hidden entirely when the bottom bar is active (≤900 px).
- KPI tiles: auto-fit grid ≥130 px; 3 columns on phone, 2 under 350 px.
- Field grid (`dw-grid`): label small caps + value, bottom rule; 2 columns on phone; on phone empty fields are hidden behind a fold button (C.2).
- Queue row: icon + bold title + muted sub; `hot` rows get a 3 px orange left border and orange icon.
- Notice boxes: `dw-warn` orange, `dw-ok` green, `dw-info` blue, `dw-err` red text (hidden when empty), `dw-avail` blue-tinted box.
- Chips: pill; a "no" chip is 45 % opacity with strike-through.
- Sheet (`dw-modal`): dark scrim; bottom sheet on phone (rounded top, grab handle, sticky title, slide-up 220 ms, max 92 % height, safe-area padding); centred dialog ≥720 px; widths 820 or 480 (`narrow`).
- Toast: bottom centre, green border; `bad` = red; on phone sits 84 px + safe area above the bottom.
- Tables become stacked labelled cards on phone (each cell shows its column header).
- Phone header: gradient bar, eyebrow "LOADBOOT · DISPATCH" above the title, 42 px round avatar with a green online dot. Bottom-bar badge: orange circle.
- Drawer: left panel 86 vw (max 340), slide 260 ms, blurred scrim; active item has a blue left marker.
- Clock row: on phone each clock is a small pill; the ET one is blue-tinted; the note is hidden.
- Reduced motion: no slide/scale animations.

### 3.2 Mount (`mountDispatcherWorkspace(host, opts)` :386)
- [x] Layout order: clock row, tab row, body.
- [x] Start tab: `opts.tab`, else `sessionStorage.dw_tab`, else `today`.
- [x] `mountDialer()` is called once on mount (softphone dock; shows nothing unless a line is assigned) **(dialer internals unsure)**.
- [x] Clock row (`paintClock` :416), repainted every 30 000 ms: `globe` icon + " US Eastern " + **clock(ET)** · "Pakistan " + **clock(PKT)** · note "All times in this workspace are ET — brokers, RCs and appointments use it." (note hidden on phone).
- [x] Phone fold button for empty fields in any field grid (`foldGrids` :398): closed label "+ N field not on file" / "+ N fields not on file", open label "Hide empty fields".
- [x] Phone accordion on every truck card above the spec grid (`foldSpecs` :405): `truck` icon + " Truck specs & equipment" with a chevron; closed by default; hides the spec grid and the chips.
- [x] The shell's "Your dispatcher status" card above the workspace folds to its header on phone; tap toggles (`:414`).
- [x] Table cells get their column header as a label on phone (`labelTables` :397).
- [x] On unmount (:419): hide the training banner, restore the shell chrome, stop the clock timer and the thread poll, leave the live channel, remove the hash listener.
- [x] Realtime (`dispatchLiveJoin` :424): joins with `{ role:'dispatcher', name, tab }`; an event of type `approved`, `rejected`, `message` or `status_change` calls `load()`. Hints only; the feed stays the source of truth. `name` is set from `feed.profile.name || full_name` after each load. `dwLive.setTab(tab)` on every tab change. **(dispatch-live.js internals unsure)**
- [x] Boot tail (:1609-1611): `await load()`, then `dwReadHash()`. Returns `{ reload, setTab, open: dwGo, live }`.
- [x] `sessionDemoState()` → `rpc('cc_session_demo_state', { p_org: null })` once at mount; `demo_orgs` array = training carriers (drives C.5 and the "TRAINING — NOT REAL" pill).
- [x] `dmailBootstrap(null)` → `rpc('dmail_bootstrap', { p_account: null })` once at mount; Email tab is on when `enabled` or `reason === 'paused'`; unread = `counts.inbox`.

### 3.3 Data (`load` :526, accessors :532-548)
- [x] `load()` → `dispatcherWorkspaceFeed()` = `rpc('dispatcher_workspace_feed', {})`. On throw: `feed = { error: e.message || 'Could not load your workspace.' }`. Then `render()`.
- [x] Before the feed arrives or on error, the body is one card: title "Dispatcher workspace", text = the error or "Loading…"; the tab row is empty.
- Feed fields read in this section: `now`, `profile{ name, full_name, status, trial_end, commission_pct }`, `kpi{ active, awaiting_rc, awaiting_approval, approved, gross_7d, avg_rpm }`, `commission{ pending, approved }`, `rules{ availability_gate_mode, text, intro_script, call_rule_mode }`, `assignments[]`, `bookings[]`.
- Assignment fields: `id, carrier_org_id, carrier{…}, sop{…}, prefs{…}, drivers[], trucks[], documents[], availability{ assigned, fresh, blocked, last_label, trucks, chip }, intro_call_at, intro_last{ result, at, tries }, flagged_at, flag_stats{ attempts, days }, ack_state, carrier_ack_at, last_message{ role, body }, unread`.
- [x] `A()` = `feed.assignments || []`; `B()` = `feed.bookings || []`.
- [x] `trucksAll()` = every truck of every assignment, each carrying its assignment as `_a`.
- [x] `activeFor(truckId)` = bookings with that `truck_id` and a status in `OPEN`.
- [x] `minFor(t)` = `t.effective_min_rpm` → else `t.min_rpm` → else `t._a.carrier.min_rpm` → else null.
- [x] `rulesMode()` = `feed.rules.availability_gate_mode || 'warn'`; `gated(a)` = `a.availability.blocked`; `GATE_MSG` = "Carrier has not posted availability — nothing to work until they do." (used by later sections).

### 3.4 Tab bar (`render` :658, `TABS` :662)
- [x] Tabs in order — id, label, icon, badge count:
  1. `today` "Today" — `clipboard` — number of hot queue items
  2. `board` "Board" — `search` — none
  3. `trucks` "Trucks" — `truck` — none
  4. `bookings` "Bookings" — `package` — `kpi.awaiting_rc + kpi.approved`
  5. `brokers` "Brokers" — `phone` — none
  6. `money` "Money" — `dollar` — none
  7. `messages` "Messages" — `chat` — sum of `assignment.unread`
  8. `email` "Email" — `mail` — mailbox unread — **only when a mailbox is assigned (C.2)**
  9. `packet` "Packet" — `paperclip` — none
  10. `kpis` "My KPIs" — `chart` — none
- [x] A badge shows only when its count is non-zero (accessibility label "N items").
- [x] `setTab(id)` :678 — saves `sessionStorage.dw_tab`, tells the live channel, renders, scrolls to top on phone.
- [x] Leaving Messages stops the thread poll. The Email view is one persistent instance and is not re-attached by a feed refresh (:667); a change in mail unread re-renders only when another tab is open (:647).
- [x] `focusOrg` (training-banner focus) is cleared on every tab except Board and Messages.
- [x] `vEmail` :644 — mounts `mountDispatcherMail(host, { onUnread })` once; destroyed on unmount **(dmail.js contents unsure)**.

### 3.5 Training banner (`syncTrain` :536; `training-banner.js`)
- [x] Shown when the carrier in focus (`focusOrg`, or the only assignment's `carrier_org_id`) is in `demo_orgs`.
- [x] Title "TRAINING ACCOUNT — nothing here is real"; sub "<carrier name> is a practice carrier — calls, SMS, WhatsApp and emails to it are switched off" (carrier name fallback "This carrier").
- [x] Strip: sticky at the very top, navy `#10223B` background, orange `#FC5305` text and 2 px bottom border, orange dot, uppercase 800 weight, min height 30; sub line in light text, not uppercase, hidden under 560 px width. The page header moves down by the strip's height.
- [x] `setTrainingBanner(false)` hides it; `trainingBannerHeight()` = its height or 0 (used for the sticky tab row offset).

### 3.6 Deep links (`dwGo` :442, `dwReadHash` :473)
- [x] Hash scheme: `#dashboard/<tab>[/<target>]` or bare `#<tab>[/<target>]`; anything after `?` is ignored; parts are URI-decoded. The first part that is a tab or alias wins; the rest is the target. After handling, the hash is replaced with `#dashboard` (so Back works and targets never re-fire). Read once after the first load and on every `hashchange`.
- [x] Tab ids: `today, board, trucks, bookings, brokers, money, messages, email, packet, kpis`.
- [x] Aliases: `queue, home` → today · `loads, search, post, postload` → board · `fleet, truck, availability` → trucks · `booking, rc` → bookings · `thread, chat, message` → messages · `commission, pay` → money · `docs, documents, packet` → packet · `broker` → brokers · `kpi` → kpis.
- [x] Targets:
  - `#bookings/<id>` opens that booking; `#bookings/new` (also `log`, `add`) opens the Log-booking form.
  - `#messages/<assignmentId>` opens that thread.
  - `#board/<assignmentId>` opens the board for that assignment; `#board/post` (also `new`, `postload`) opens "Post a load".
  - `#brokers/new` (also `add`) opens the new-broker form.
  - `#trucks/<id>` scrolls to and flashes that truck card; `#trucks/<id>/availability` or `#availability/<id>` also opens the availability editor.
  - `#today`, `#money`, `#packet`, `#kpis` just open the tab.
- [x] Unknown tab → ignored (returns false). Unknown id → the tab still opens, nothing else happens.
- [x] `dwFlash(node)` :465 — smooth-scroll to the card and draw a 2 px `#0883F7` outline (offset 3 px) for 3 500 ms.
- [x] `dwGo` also saves `sessionStorage.dw_tab` and resets any earlier pending target.
- [x] Trial links: any hash containing `trial` → `#trial/help`, `#trial/feedback`, `#trial/mood/<smooth|mixed|stuck>`; hash is replaced with `#dashboard` and `trialAsk` runs (C.7).

### 3.7 Trial feedback (`trialAsk(kind, mood)` :495)
- Server call: `dispatcherTrialFeedback(kind, mood, note)` = `rpc('disp_trial_feedback', { p_kind, p_mood, p_note })` (mood/note null when absent).
- [x] Mood (`smooth` / `mixed` / `stuck`): sent at once as `('mood', mood, null)`. No sheet for smooth/mixed.
- [x] Mood `stuck`, after the save succeeds: sheet title "What is blocking you?"; text "Optional. A line or two helps the coordinator call you with the answer ready."; field "What happened" (textarea, 4 rows, placeholder "e.g. The carrier has not answered about the truck length since Tuesday."); buttons "Skip" and "Send". A non-empty note is sent as `('help', null, note)`.
- [x] Help: sheet title "I need help"; text "Tell us what is in the way. A LoadBoot coordinator reads this the same day, usually within the hour during US business hours."; field "What do you need help with? *" (textarea, 5 rows, required, placeholder "e.g. I cannot reach the carrier, the dialer drops calls, I am not sure about a rate…"); buttons "Cancel" and "Send". Sends `('help', null, note)`.
- [x] Feedback: sheet title "Send feedback"; text "What is working, what is not, what would make your day easier. It goes straight to LoadBoot."; field "Your feedback *" (textarea, 5 rows, required, no placeholder); buttons "Cancel" and "Send". Sends `('feedback', null, note)`.
- [x] Success toasts: help → "Sent. A LoadBoot coordinator will get back to you today." · feedback → "Thanks. Your feedback reached LoadBoot." · mood stuck → "Got it. LoadBoot will call you today." · other mood → "Thanks. Noted for today."
- [x] Failure toast (red): server `error`, or the thrown message, else "Could not send. Try again, or use Messages."

### 3.8 Sheets and toasts (`modal` :551, `toast` :562, `ask` :577, `confirmBox` :596)
- [x] `modal(title, content, { narrow, sticky, onClose })`: title row with a close button (`x` icon, 16 px, label "Close"); closes on scrim tap unless `sticky`, and on Escape; locks page scroll; focuses the first input / primary button; returns focus on close.
- [x] `toast(msg, bad)`: 3 500 ms; `bad` (red) stays 6 000 ms.
- [x] `ask({ title, text, fields, ok, cancel, danger })` → values object or `null`. Narrow sheet. Field types: `select` (options `[value,label]`), `textarea` (rows default 3), else a text input of the given type. Label gets " *" when required. Buttons: cancel label default "Cancel" (ghost), ok label default "OK" (orange `warn` style when `danger`). Validation: first empty required field → "<label> is required." and focus it. Closing the sheet any other way resolves `null`.
- [x] `confirmBox(title, text, ok, danger)` = `ask` with no fields → true / false.

### 3.9 Availability chip (`availabilityChip(a)` :567)
- [x] Shown only when `a.availability.assigned`.
- [x] Intro text: with `a.intro_call_at` → "Intro call done <dwDay> · from here the portal, call only if urgent"; else "Intro call pending" + (" (<introLastText>) — call again" when `a.intro_last`, otherwise " — the one call you make") + ": show them where to post availability and why".
- [x] `introLastText(l)` (`dispatcher-rules.js` :19): "last try <Mon D>, <h:mm AM> ET: <result>" + " · N tries" when tries > 1. Result words: `connected` "connected" · `short` "picked up, ended in seconds" · `voicemail` "voicemail" · `no_answer` "no answer" · `busy` "line busy" · `declined` "declined" · `bad_number` "number not reachable". Empty when no result.
- [x] Fresh (`availability.fresh`): green box "✓ Availability posted by the carrier <last_label> · N truck(s) · " + intro text (muted).
- [x] Not fresh: orange box when `blocked`, blue box otherwise: bold "⏳ <availability.chip or 'Waiting for availability'>" + " — " + (blocked: "nothing to post or book until the carrier posts it (the board is hidden on their side too)." / else: "post only what fits a posted truck.") + " Do not call about it — the portal reminds them. " + intro text (muted).

### 3.10 Phone chrome (:677-770)
- [x] `isPhone()` = viewport ≤ 900 px.
- [x] Bottom bar (`paintChrome` :739) replaces the shell's bar: "Today", "Board", centre action, "Bookings", "More". Each item uses its tab's icon (21 px) and badge; badge text "9+" above 9.
- [x] Centre action: round button, `plus` icon (24 px), label "Log", accessibility label "Log a booking"; short haptic (8 ms); opens `#bookings/new` (`dwGo('bookings','new')`).
- [x] "More" item: icon `more`; badge = sum of the badges of every tab not in the bar; shown active when the open tab is not Today/Board/Bookings.
- [x] More sheet (`openMore` :728), title "More", narrow: heading "Workspace" + one row per remaining tab (icon, label, count badge, "›"); heading "Your account" + one row per shell bar link except Home/Dashboard (icon `user`, the link's own text). Tapping a row closes the sheet first.
- [x] Header: title = open tab's label on phone (fallback "Today"), with the eyebrow "LOADBOOT · DISPATCH"; restored to the shell title on wider screens and on unmount.
- [x] Avatar button in the header (label "Open menu"): up to two initials of `profile.full_name` (fallback "D"); opens the drawer. The shell's burger button also opens the drawer on phone.
- [x] Drawer (`openDrawer` :686), accessibility label "Menu":
  - close button (`x`, label "Close menu"); closes on scrim tap and Escape.
  - Head: initials avatar, name (`profile.full_name` or "Dispatcher"), role pill "Dispatcher" + " · <profile.status>" when set.
  - Three stats: "Loads moving" = `kpi.active` · "Awaiting RC" = `kpi.awaiting_rc` · "Commission pending" = money(`commission.pending + commission.approved`). Missing counts show "—".
  - Section "Workspace": every tab (icon, label, badge; the open one highlighted).
  - Section "Your account": the shell's side-nav links after the first; icon by label: contains "setting" → `cog`, "verif" → `shield`, "earn"/"payout" → `dollar`, else `user`. Labels come from the shell **(not read)**.
  - Footer: "Sign out" (`logout` icon) when the shell has a sign-out control; line "loadboot.com · The Operating System for Trucking".
- [x] `restoreChrome` :717 — puts back the shell bar, title and header; removes avatar and drawer.

### 3.11 KPI tiles (`kpis` :772)
- [x] Six tiles, in order: "Loads moving" = `kpi.active` · "Awaiting RC" = `kpi.awaiting_rc` · "Awaiting approval" = `kpi.awaiting_approval` · "Gross · 7 days" = money(`kpi.gross_7d`) · "Avg $/mile" = "$" + `kpi.avg_rpm` to 2 decimals, or "—" · "Commission pending" = money(`commission.pending + commission.approved`). A null value shows "—".

### 3.12 Today tab (`vToday` :781)
- [x] Greeting card: "Good morning (ET), <first name>" before 12:00 ET / "Good afternoon (ET), …" before 18:00 ET / "Good evening (ET), …"; first name from `profile.full_name` (fallback "dispatcher"); green pill = `profile.status` in upper case.
- [x] Sub line: "N carrier(s) · N truck(s) · N load(s) moving" (singular without "s"; moving = bookings in `MOVING`).
- [x] KPI tiles (C.11).
- [x] Card "Work queue" with a small ghost button `refresh` icon + "Refresh" (calls `load()`).
- [x] Each queue row: icon (20 px), bold title, muted sub; hot rows styled orange; tap (or Enter/Space) → `dwGo(item.go, item.id)`.
- [x] Empty queue: green box "Nothing urgent. Trucks are covered, RCs are in, check calls are current."
- [x] Card "Rules of the road":
  - When `feed.rules.text` exists: orange box, bold "LoadBoot standing rules — every carrier", then `rules.text` one line per `\n`.
  - When `rules.intro_script` exists: bold "Intro call, in one breath: " + italic “<intro_script>”.
  - Last line: `rules.call_rule_mode === 'enforce'` → "The phone refuses a non-urgent carrier call after the intro." else → "The phone asks why before every carrier call; a non-urgent call after the intro is allowed for now but counted."
  - Six fixed lines:
    - "1. Every rate confirmation goes to LoadBoot first (attach it here). The driver does not move until the booking shows Approved."
    - "2. Below the carrier’s minimum rate? Log it anyway — it is flagged and LoadBoot decides. Never promise the broker before that."
    - "3. Check call every 4 hours while loaded: location + ETA. Log it under the booking."
    - "4. Book under the carrier’s MC only. Never touch freight money. Never re-broker. Never send bank details — the Packet has what brokers need."
    - "5. All carrier and driver communication stays in the WhatsApp group and the Messages thread. Driver calls are for emergencies only — post a summary in the group after."
    - "6. Something went wrong (detention, breakdown, refused freight)? Log an Exception — LoadBoot is alerted instantly."

### 3.13 Work queue rules (`queue` :599)
Built on the device from the feed. `now` = `feed.now` (server) or device time; `six` = 06:00 ET today. Hot items sort first; order is otherwise the order below. Each item: icon · title · sub · target.

Profile
- [x] Trial countdown — when `profile.trial_end` and days left ≥ 0 (counted to 23:59:59 of that date). Icon `rocket`; hot when ≤ 2 days. Title "Trial: N day(s) left (ends <trial_end>)". Sub "Commission <commission_pct or 0>% of gross on every load delivered during the trial. My KPIs shows what LoadBoot reviews." → `kpis`.

Per assignment
- [x] Unreachable carrier — when `a.flagged_at`. Icon `alert`. Title "<carrier name> is unreachable — we e-mailed them". Sub "They did not answer <flag_stats.attempts or 'your'> calls" + " over <flag_stats.days> days" (when set) + ". Keep one attempt a day from your LoadBoot line and log it. Loads and RCs are not held against you while they are unreachable, and these days are paused in your trial." → `messages/<assignment id>`.
- [x] Not confirmed — when `a.ack_state` (or, if absent, `carrier_ack_at ? 'confirmed' : 'pending'`) is `pending`. Icon `building`. Title "<carrier name> has not confirmed you yet". Sub "The owner got the intro e-mail and sees a card in their portal. Introduce yourself in Messages and in the WhatsApp group so they tap it today." → `messages/<assignment id>`.
- [x] Unread — when `a.last_message.role !== 'dispatcher'` and `a.unread > 0`. Icon `chat`, hot. Title "N unread from <carrier name>" (role `carrier`) or "N unread from LoadBoot". Sub = `last_message.body`. → `messages/<assignment id>`.

Per truck (label = "<carrier name> · Unit <unit_no or '?'> (<equipment or 'truck'>)"; `act` = that truck's bookings in `MOVING`)
- [x] Find a load — no moving booking and `availability.status` (default `empty`) is `empty`. Icon `search`, hot. Title "Find a load — <label>". Sub "Empty at <empty_location>" + " from <when(empty_at)>" (when set), or "Location not set — update availability"; plus " · home by <whenDay(must_be_home_by)>" when set. → `board/<assignment id>`.
- [x] Availability not set — `availability.updated_at` missing. Icon `pin`, hot. Title "Availability not set — <label>". Sub "Brokers ask "where is the truck and when is it empty?" — set it before you call anyone." → `trucks/<truck id>/availability`.
- [x] Daily line due — else when last update is before 06:00 ET today AND now is after 08:00 ET AND `updated_by_role !== 'eld'`. Icon `pin`, not hot. Title "Daily availability line is due — <label>". Sub "Last update <ago> by <updated_by_role or '?'>. Ask in the group ("Truck where? Empty since? Home by? Hours OK?") and put the answer in Trucks." → `trucks/<truck id>/availability`.
- [x] Home-time deadline — `must_be_home_by` is 0–48 h away. Icon `home`; hot under 24 h. Title "Home-time deadline in N h — <label>". Sub "Every load from here must land the truck at <home_location or 'home'> by <whenDay>." → `trucks/<truck id>`.
- [x] HOS low — `hos_drive_left_h` < 3 and a booking is moving. Icon `clock`, hot. Title "HOS: only N h drive left — <label>". Sub "Plan the next stop around a reset." + " (<hos_note>)" when set. → `trucks/<truck id>`.
- [x] Truck off — status `maintenance` or `off`. Icon `alert`. Title "Truck is MAINTENANCE — <label>" / "Truck is OFF — <label>". Sub "Do not book it. Check with the owner when it is back." → `trucks/<truck id>`.

Per booking (lane = "<origin> → <destination>"; all → `bookings/<booking id>`)
- [x] `pending_rc` — icon `doc`, hot. "Attach the rate confirmation — <lane>". Sub "LoadBoot cannot approve, and the driver cannot move, until the RC is on file."
- [x] `rc_received` — icon `clock`. "Waiting for LoadBoot approval — <lane>" + " (<ago(rc_received_at)>)" when set. Sub when `below_min`: "Below the carrier’s minimum rate — LoadBoot needs a reason to approve. Expect a question."; else "Usually minutes. Message LoadBoot if pickup is close."
- [x] `approved` — icon `truck`, hot. "Approved — dispatch the driver — <lane>". Sub "<carrier_ack>. " (when set) + "Post pickup details in the group, then mark Dispatched."
- [x] Pickup passed — status in `MOVING`, not `picked_up`, `pickup_at` before now. Icon `alert`, hot. "Pickup time passed — <lane>". Sub "Pickup was <when(pickup_at)>. Mark Picked up, or log an exception and tell the broker."
- [x] Check call due — status `dispatched` or `picked_up` and ≥ 4 h since `last_event_at` (else `updated_at`). Icon `phone`; hot at ≥ 8 h. "Check call due (N h since last update) — <lane>". Sub "Log location + ETA. Brokers expect an update every 4 hours."
- [x] Delivery passed — status `dispatched` or `picked_up` and `delivery_at` before now. Icon `alert`, hot. "Delivery time passed — <lane>". Sub "Mark delivered with the POD, or log an exception."
- [x] POD missing — status `delivered`, has `trip_id`, `pod_count` is 0. Icon `doc`. "POD missing — <lane>". Sub "Delivered but no POD photo on the trip. The carrier cannot invoice without it — ask the driver in the group."
- [x] Carrier problem — `carrier_ack` contains "PROBLEM" and status in `MOVING`. Icon `alert`, hot. "Carrier flagged a problem — <lane>". Sub = `carrier_ack`.

### 3.14 Trucks tab (`vTrucks` :811)
- [x] No trucks: one card titled "Trucks" with "Your carrier has no active truck on file yet — ask LoadBoot to add it." (has an assignment) or "No carrier assigned yet." (none).
- [x] Otherwise: one carrier card per assignment, then one truck card per truck.
- [x] `mountCarrierFill(root, A(), { reload: load, toast })` runs over the tab: in-place fill of empty fields and provenance pills on the grids tagged `profile`, `prefs`, `truck`, `avail` **(carrier-fill.js not read — unsure; must be covered by another section)**.

### 3.15 Carrier card (`carrierCard(a)` :821)
- [x] Header: `building` icon + carrier name (fallback "Carrier"). Pills: "ASSIGNED" (green); "TRAINING — NOT REAL" (orange on navy, only for a training carrier); "LIVE TO BROKERS" (green, `carrier.broker_visible`) or "NOT YET VISIBLE" (gold).
- [x] Field grid (empty value shows "—"): "MC" `mc` · "USDOT" `dot` · "Contact" `contact_name` · "Phone" `phone` (tap-to-call link, C.18) · "WhatsApp" `whatsapp` · "Email" `email` (full width) · "Home base" `home_base` · "Carrier min $/mi" "$x.xx" from `min_rpm` · "Max deadhead" "<max_deadhead> mi" · "Avoid states" (array joined ", ") · "Weekends" Yes/No/— from `weekend_ok` · "Factoring" "<factoring_company>" + " · <factoring_status>".
- [x] Red box, `alert` icon + " Contact rule — permanent block":
  - "Reach this carrier only through the LoadBoot WhatsApp group, your LoadBoot line and your LoadBoot mailbox. Never a personal phone, WhatsApp, e-mail or social account — yours or theirs. Never move the carrier, a driver, a broker or a load off LoadBoot."
  - (bold) "The carrier is told to report anything else. A confirmed report = same-day suspension, permanent block, no re-application."
  - "Carriers: one during the trial. After it, LoadBoot may add up to 3 carriers / 5 trucks once you have 3 delivered loads and no carrier report — you never add a carrier yourself."
- [x] Availability chip (C.9).
- [x] SOP box — only when any of `sop.scope_value, lanes, rules, min_rate, min_rate_note` is set. `scale` icon + " Your SOP for this carrier (set by LoadBoot)". Lines, each only when set: "Scope: <scope_value> — only source loads inside this scope." · "Lanes: <lanes>" · "Min rate/mile: **$x.xx**" + " — <min_rate_note>" · "Equipment: <equipment>" · "Home time: <home_time>" · "Rules: <rules>".
- [x] Preferences block (C.16), then drivers block (C.17).

### 3.16 Carrier preferences (`prefsBlock(pf)` :852; `prefsCard` in `prefs-card.js` :208)
- [x] Heading: `filter` icon + " Carrier preferences — set by the owner"; right side "updated <whenDay(prefs.updated_at)>" when set.
- [x] No prefs row at all: gold box, `alert` icon + " No preferences set by the carrier yet" and "Ask the owner for rate floor, lanes and home time in the thread — do not guess them." The tile grid is still printed below (all empty).
- [x] Tile grid — called as `prefsCard(pf, { bare: true, viewer: 'dispatcher', fillCompat: true })`: no card frame, no title, no Edit button, all 22 tiles always printed, empty value "—" (dashed, dimmed). 2 columns under 600 px, 1 under 380 px. Read-only: **prefs-card.js makes no server call**.
- [x] Tiles in order (label ← field → wording):
  1. "Rate floor" ← `min_rpm` → "$x.xx/mi" + " (<min_rpm_basis> miles)"; else `min_total_rate` → "$x.xx minimum"
  2. "Target rate" ← `target_rpm` → "$x.xx/mi"
  3. "Cost per mile" ← `cost_per_mile` → "$x.xx/mi"
  4. "Equipment" ← `preferred_equipment` (joined ", ")
  5. "Haul type" ← `haul_types`: `local` "Local (≤250 mi)" · `regional` "Regional (250–800 mi)" · `otr` "OTR (800+ mi)"
  6. "Home base" ← `home_base`
  7. "Operating radius" ← `operating_radius_miles` → "N mi"
  8. "Max deadhead" ← `max_deadhead_miles` → "N mi"
  9. "Preferred lanes" ← `preferred_lanes`
  10. "Avoid states" ← `avoid_states`
  11. "Home time" ← `home_time`: `daily` "Home daily" · `weekly` "Home weekly" · `biweekly` / `2_weeks` "Every 2 weeks" · `flexible` "Flexible" · `otr` "OTR — out as long as it pays" · `local` "Local — home every night" · `regional_daily` "Regional, home daily" · `weekends` "Home on weekends" (unknown value printed raw)
  12. "Round trips" ← `round_trip_pref`: `any` "One-way is fine" · `prefer` "Round trips preferred" · `only` "Round trips only"
  13. "Weekends" ← `weekend_ok` → Yes / No
  14. "Notice needed" ← `min_notice_hours` → "N h"
  15. "Trip length" ← `min_trip_miles`, `max_trip_miles` → "<min or 0> – <max or ∞> mi"
  16. "Max weight" ← `max_weight_lbs` → "N lb"
  17. "Load size" ← `load_size`: `full` "Full truckload" · `partial` "Partials" · `both` "Full or partial"
  18. "Hazmat" ← `hazmat` → Yes / No
  19. "Team drivers" ← `team_drivers` → Yes / No
  20. "Services" ← `services`
  21. "Likes" ← `facility_likes`
  22. "Avoids" ← `facility_dislikes`
- [x] Owner note: "Owner note: <prefs.notes>" under the grid (built once). Web prints it twice for the dispatcher (once by `prefsCard` :241, once by `prefsBlock` :875) — build it once and confirm with the owner.
- Not reachable from this call (no `sources`, `suggestions`, `onEdit` passed) but in the shared component: provenance line under a filled tile ("Carrier on <Mon D>" / "Dispatcher · <name> on <Mon D>" / "LoadBoot · <name> on <Mon D>"); pending suggestion box "<name or 'Dispatcher'> suggests: <old> → <new> — “<reason>”" (or "From your call with <name>: …" for source `call_ai`) with, for the dispatcher viewer, the line "Waiting for the carrier / LoadBoot to confirm" and no buttons. Whether `carrier-fill.js` adds these on the dispatcher screen is **(unsure)**.
- The shared component's carrier/staff paths ("Accept", "Keep mine"/"Reject", "Accepted ✓", "Kept yours", "Rejected", "Edit", "Set preferences", "Edit preferences", "+N more", fold card "n of m set", title "🎯 Dispatch preferences") belong to other portals; note that its error path uses a native `alert` (:152), which the dispatcher app must not copy.
- `prefsBlock` also builds an unused local `rows` list (:858-870, dead code) — do not port.

### 3.17 Drivers (`driversBlock(ds)` :879)
- [x] None: gold box, `alert` icon + " No driver on file" and "Brokers need a driver name and phone for every load — ask the owner to add one in Fleet."
- [x] Heading: `user` icon + " Drivers on file (N)".
- [x] Per driver, line 1: "<name or '?'>" + " · on <driving>" or " · not on a truck" + " · <status>" when status is not `active`.
- [x] Line 2: phone as tap-to-call (name "<driver name or 'Driver'> (driver)") or "no phone"; " · <email>" when set.
- [x] Line 3 (small): "CDL <license_state or '—'>" + " · exp <whenDay(license_exp)>" + expiry flag · " · medical <whenDay(medical_exp)>" + expiry flag · " · app installed" / " · app not installed" + " · GPS on" (when `location_on`) · " · seen <whenDay(last_seen_at)>".
- [x] Expiry flag: past → " · EXPIRED"; under 30 days → " · expires in N d"; otherwise nothing.

### 3.18 Small builders (:899-900)
- [x] `tel(number, { name, broker, booking })` — `phone` icon (13 px) + number; a `tel:` link carrying name / broker / booking ids, tooltip "Call with your LoadBoot phone". The dialer turns it into click-to-call **(dialer.js not read)**.
- [x] `f(label, value, cls)` — one grid field; an empty value prints "—" and is tagged empty (hidden behind the phone fold button).

### 3.19 Truck card (`truckCard(t)` :901)
- [x] Header: `truck` icon + " Unit <unit_no or '?'>" + " — <year make model> · <equipment>" (parts that exist). Pill: "N LOAD MOVING" / "N LOADS MOVING" (green) when a booking is in `MOVING`; else "N BOOKING PENDING" / "N BOOKINGS PENDING" (gold) for open bookings not yet moving; else the availability status in upper case (default "EMPTY") (gold).
- [x] Sub line: carrier name.
- [x] Spec grid (behind the "Truck specs & equipment" accordion on phone): "Payload" "N lb" · "Interior L × W × H" "<ft' in"> × <in"> × <in">" (from `cargo_len_in`, `cargo_width_in`, `cargo_height_in`) · "Deck height" `N"` · "GVWR" · "Pallet positions" · "Trailer" "<trailer_type> · <trailer_len_ft> ft" (row only when `trailer_type`) · "Domicile" city, state, zip · "Floor $/mile" "$x.xx" from `minFor` + " (SOP)" when `effective_min_rpm` differs from `min_rpm` · "Max radius" "N mi" · "Home time" · "Temp control" · "Inspection exp".
- [x] Equipment chips (only those the feed sends non-null; `check` icon when true, `x` icon + struck through when false): "Dock-high" `dock_high` · "Liftgate" (+ " N lb" from `liftgate_cap_lbs`) `liftgate` · "Pallet jack" `has_pallet_jack` · "Ramp" `has_ramp` · "Straps" `has_straps` · "Chains" `has_chains` · "Tarps" `has_tarps` · "E-track" `has_etrack` · "Load bars" `has_load_bars` · "Blankets" `has_blankets` · "Team" `team_driven` · "Hazmat" `hazmat_placarded`.
- [x] `spec_note` → orange box with `alert` icon. `capacity_note` → muted paragraph.
- [x] Availability box, read mode:
  - Heading: `pin` icon + " Availability · updated <ago> by <role>" (role `eld` printed "ELD") or " Availability · NOT SET".
  - Right side: when `rulesMode() === 'enforce'` → text "Carrier posts this — ask in the thread" (hint: "The carrier posts their own availability. Ask in the thread."), no button. Otherwise small button "Update" (has `updated_at`) or "Set availability" (hint: "A line you enter never counts as the carrier’s own post — ask them to post it in their portal").
  - Fields: "Status" (upper case, default EMPTY) · "Empty at" "<empty_location> <empty_zip>" · "Empty from" `when(empty_at)` · "Must be home by" "<whenDay> · <home_location>" · "Overnight weekdays" Yes/No/— · "Overnight weekends" Yes/No/— · "HOS drive left" "N h · <hos_note>" (or the note alone) · "Driver" name + " · " tap-to-call phone (name "<driver> (driver)") · "Last GPS" (only when `last_gps.lat`) "lat, lng · <ago>" to 3 decimals, opens `https://www.google.com/maps?q=<lat>,<lng>`.
  - `availability.note` as a muted line.
  - When `updated_by_role === 'carrier'` and a driver name is set: "The carrier set the driver — ask in the thread before changing it."
- [x] Availability box, edit mode — heading `pin` icon + " Update availability". Fields:
  - "Status" — select: EMPTY, LOADED, OFF, MAINTENANCE (values `empty, loaded, off, maintenance`)
  - "Empty at (City, ST)" · "ZIP" · "Empty from (ET)" (date-time) · "Must be home by (ET)" (date-time) · "Home location"
  - "HOS drive hours left (0–14)" — number, step 0.5, min 0, max 14
  - "Driver name" · "Driver phone"
  - checkbox "Overnight OK on weekdays" (on unless the stored value is false) · checkbox "Overnight OK on weekends" (on only when stored true)
  - "Note for LoadBoot / carrier" — textarea, 2 rows
  - Buttons "Save" and "Cancel" (Cancel returns to read mode).
- [x] Save: date-times converted with `fromET`; **only keys whose value changed are sent**; if nothing changed send `{ status }` alone (re-confirms today's line). No client-side validation. Button disabled while saving (no busy label).
  - Call: `dispatcherSetAvailability(truckId, p)` = `rpc('dispatcher_set_availability', { p_truck, p })`; `p` keys: `status, empty_location, empty_zip, empty_at, must_be_home_by, home_location, overnight_weekdays, overnight_weekends, hos_drive_left_h (number or null), driver_name, driver_phone, note`.
  - Result `error` → shown in red under the form, button re-enabled.
  - Success: live hint `availability_posted { truck }`; toast "Availability saved", or red toast "Saved — <warning>" when the result has `warning`; then `load()`.
- [x] Deep link / queue row for this truck: after 60 ms scroll + flash the card; with the availability action also open edit mode.
- [x] Bottom buttons: `plus` icon + "Log a booking for this truck" → Bookings tab + the Log-booking form pre-set to this truck (`openLogForm(t)`, defined in the Bookings section) · ghost `search` icon + "Find a load" → Board tab.

### 3.20 `dispatcher-rules.js` (other exports)
- `BALL_LABEL` (used on posted loads in a later section): `carrier` "Waiting on the carrier" · `dispatcher` "Your move" · `broker` "Waiting on the broker" · `loadboot` "Waiting on LoadBoot" · `driver` "Driver moving" · `done` "Done" · `closed` "Closed".
- `STANDING_RULES` — static copy for Command Center screens only; the workspace prints `feed.rules.text` from the server instead. Do not hard-code it in the app. Titles: "One intro call", "Never call for availability again", "Every carrier call has a reason", "Post only shortlisted loads", "Accepted means your move".

### Server calls in this section
| Wrapper | rpc | Arguments | Where |
|---|---|---|---|
| `dispatcherWorkspaceFeed()` | `dispatcher_workspace_feed` | `{}` | C.3, every reload |
| `dispatcherSetAvailability(truck, p)` | `dispatcher_set_availability` | `p_truck`, `p` | C.19 |
| `dispatcherTrialFeedback(kind, mood, note)` | `disp_trial_feedback` | `p_kind`, `p_mood`, `p_note` | C.7 |
| `sessionDemoState()` | `cc_session_demo_state` | `p_org` (null) | C.2 |
| `dmailBootstrap(null)` | `dmail_bootstrap` | `p_account` (null) | C.2 |
| `readRateCon(file)` | edge function `rc-parse` (not rpc) | `{ mime, data_b64 }` | C.0 |

Storage keys: `sessionStorage.dw_tab` (open tab). No `localStorage` key is used in the lines read.
Timers: clock 30 000 ms; toast 3 500 / 6 000 ms; flash 3 500 ms; RC reader timeout 60 000 ms. The feed itself has no polling timer in the lines read — it reloads on Refresh, after saves, and on live events.

### 3 — Not verified
- ~~`carrier-fill.js`~~ read in full and built (ws-fill.tsx): ask cells, in-place save, suggest on locked fields, provenance pills, guides 1-4, the posted box, the file strip.
- `dialer.js`, `dispatch-live.js`, `dmail.js`, `thread-chat.js`, `scrollLock.js`, `ui/icons.js`: only their call sites were read. Shared icon names (`clipboard, search, truck, package, phone, dollar, chat, mail, more, building, alert, pin, clock, doc, refresh, filter, user, check, x, cog, shield, logout`) are assumed to exist in the shared set.
- Labels of the shell's own links shown under "Your account" (drawer and More sheet) and the shell's "Your dispatcher status" card: they come from `carrier/app.js`, not read.
- The exact text of `feed.rules.text`, `rules.intro_script`, `availability.chip`, `availability.last_label`, `carrier_ack`, and every server `error` / `warning` string: written by the server.
- Whether suggestion boxes or provenance lines ever appear on the dispatcher's preference tiles (the call here passes none).
- `stopThreadPoll`, `openLogForm`, `openBooking`, and the views `vBoard, vBookings, vBrokers, vMoney, vMessages, vPacket, vKpis` (after :975) — only their names and call sites; other sections.
- `dwDay` uses the device locale and zone (intro-call date in C.9), which departs from the all-ET rule — confirm whether the app should force ET.
- The duplicated "Owner note" line (C.16) — confirm intended behaviour.

---

## 4. Workspace B — Bookings, booking detail, log a booking, Brokers, Money, Messages

Source: `app/agent/dispatcher-workspace.js` (`:N` = line in that file), `app/shared/thread-chat.js` (`tc:N`),
`app/shared/dispatch-live.js`, `app/shared/dispatcher-post-quality.js`, `app/shared/usGeo.js`, `app/shared/api.js` (`api:N`),
`app/shared/storage.js`. Everything below was read line by line unless marked **(unsure)**.

### 4.0 Shared pieces used by every screen here

- [x] **Sheet** `modal(title, content, o)` :551 — title row = title text + close button (ic('x'), aria "Close"). Tap on backdrop closes
  unless `o.sticky`; Escape closes; `o.narrow` = narrow box; `o.onClose` callback; page scroll locked behind; first input gets focus.
- [x] **Toast** `toast(msg, bad)` :562 — normal 3500 ms, bad (red) 6000 ms.
- [x] **Ask sheet** `ask(o)` :577 (replaces alert/confirm/prompt) — narrow sheet: title, optional text, fields (text / textarea rows 3 /
  select), label gets " *" when required. Buttons: `o.cancel` or "Cancel" (ghost), `o.ok` or "OK" (warn style when `danger`).
  Required-empty message: "<label> is required." Closing any way resolves null. `confirmBox(title,text,ok,danger)` :593 = ask without fields.
- [x] **Field cell** `f(k, v)` :900 — label + value; empty/null value shows "—".
- [x] **Phone link** `tel(n, d)` :899 — `tel:` link, ic('phone') + number, title "Call with your LoadBoot phone"; carries name / broker id / booking id for the dialer.
- [x] **Status pill** `pill` :135, labels `STATUS` :125: pending_rc "Awaiting RC" · rc_received "RC in — awaiting LoadBoot approval" ·
  approved "Approved — dispatch the driver" · dispatched "Dispatched" · picked_up "Picked up · in transit" · delivered "Delivered" ·
  invoiced "Invoiced" · paid "Paid" · cancelled "Cancelled" · rejected "Not approved". Unknown status shows the raw key.
- [x] Status groups :131-133: `OPEN` = pending_rc, rc_received, approved, dispatched, picked_up · `MOVING` = approved, dispatched,
  picked_up · `DONE` = delivered, invoiced, paid, cancelled, rejected.
- [x] **Time helpers** (all US Eastern, `America/New_York`): `when(v)` :118 = "Mon D, h:mm AM" + " ET" ("—" if empty);
  `whenDay(v)` :119 = same with short weekday; `dtET(v)` :107 = ISO → `YYYY-MM-DDTHH:MM` in ET (to prefill a date-time input);
  `fromET(s)` :109 = `YYYY-MM-DDTHH:MM` typed as ET → UTC ISO (two-pass offset, DST-safe; empty → null);
  `ago(v)` :121 "just now" / minutes… (tail not read **(unsure)**); `dwDay` :134 = "Mon D" in device locale, "?" if empty.
- [x] `money(v)` :91 = "$" + en-US number, 2 decimals only when not whole. `num(v)` :92 = en-US number, "—" if empty. `yn(v)` :93 = "Yes"/"No"/"—".
- [x] Data comes from the workspace feed: `feed.bookings`, `feed.brokers`, `feed.commission`, `feed.profile`, assignments `A()` (each with
  `trucks`, `carrier`, `unread`, `carrier_org_id`). `trucksAll()` :546 = all trucks of all assignments with `_a` = its assignment.
  `load()` = refetch feed + repaint (feed RPC is outside this section **(unsure)**).
- [x] Floor rate `minFor(t)` :548 = `t.effective_min_rpm` ?? `t.min_rpm` ?? `t._a.carrier.min_rpm` ?? null.
- [x] Deep links :446-451: `#bookings/<id>` opens that booking's detail sheet; `#bookings/new|log|add` opens Log a booking;
  `#brokers/new|add` opens Add broker; `#messages/<assignmentId>` opens that thread.
- [x] RPC shape: `rpc('name', args)` from `api.js`; a returned `{ error }` object is shown as the error text.

### 4.1 Bookings tab (`vBookings` :976)

- [x] Card title "Bookings"; right side: filter select + button ic('plus') "Log a booking" (opens D.5 with no truck).
- [x] Filter select (aria "Filter bookings"), options in order (value → label): `open` "Open" (default) · `` "All" · `pending_rc`
  "Awaiting RC" · `rc_received` "Awaiting approval" · `approved` "Approved" · `dispatched` "Dispatched" · `picked_up` "In transit" ·
  `delivered` "Delivered" · `cancelled` "Cancelled / rejected".
- [x] Filter rule: "" = all; `open` = status not in DONE; `cancelled` = cancelled or rejected; else exact status. Client-side only, no server call.
- [x] Empty states: filter Open → "No open bookings. Log one the moment a broker confirms."; any other → "No bookings here yet."
- [x] On mount: pending deep-link booking id → open its detail; `openAction === 'new-booking'` → open Log a booking.

#### Booking row (`bookingRow` :993)
- [x] Whole row is a button (opens D.2). Line 1: "<origin> → <destination>" + status pill.
- [x] Line 2 (muted, joined with " · "): broker · money(gross) · "$<rpm>/mi" (only if miles > 0) · "<miles> mi" · "PU <when(pickup_at)>" ·
  "Unit <unit_no or ?>" (if truck found) · "LoadBoot board" (if `source === 'loadboot'`) · "below floor" (bold warn colour, if `below_min`) ·
  "<n> stops" (if `stops.length > 2`).
- [x] Rate per mile = `gross / miles`, 2 decimals, only when `miles > 0`.

### 4.2 Booking detail sheet (`showBooking` :1009)

- [x] Sheet title "<origin> → <destination>".
- [x] Top row: status pill; "Below the carrier’s floor rate" (if `below_min`); chip "LoadBoot board" (if `source === 'loadboot'`).
- [x] `decision_note` banner: "LoadBoot: <decision_note>" (warn style when status rejected, else info).
- [x] `carrier_ack` banner: the text as is (warn style if it contains "PROBLEM", else ok).
- [x] Field grid, labels in order: "Truck" ("Unit <unit_no or ?> · <equipment>") · "Broker" ("<broker> · MC <broker_mc>") · "Rep"
  (rep name · phone link · email) · "Gross" · "$/mile" ("$x.xx") · "Miles" · "Deadhead" · "Pickup" (whenDay) · "Delivery" (whenDay) ·
  "Commodity" · "Weight" ("<n> lb") · "Equipment" · "RC #" · "Logged" (when created_at) · "Approved" (only if `approved_at`) ·
  "Trip" (only if `trip_status`: status with first "_" → space, + " · POD ×<pod_count>" if any).
- [x] "Stops" block (if `stops` non-empty): one line each "<n>. <KIND> · <location> · <whenDay(at)> — <note>".
- [x] Button ic('doc') "Open RC · <rc_doc_name or 'file'>" (if `rc_doc_path`) → `signedDocumentUrl(path, 600)` (storage bucket
  `documents`, signed URL 600 s) → open in a new window.
- [x] Notes text (pre-wrapped), if any.
- [x] Inputs (only when status not in DONE): "Note" (placeholder `note (optional)`), "Location" (placeholder `location (City, ST)`),
  "ETA (ET)" (date-time).
- [x] Error line under the inputs (server error or the validation texts below). Every successful action: close sheet, toast, `load()`.
- [x] **RC box** (status pending_rc or rc_received): heading ic('doc') " Attach the rate confirmation" or, if an RC exists,
  " Replace rate confirmation"; fields "File (PDF / photo)" (accept `.pdf,image/*`), "RC number" (placeholder `RC / load number`,
  prefilled `rc_number`).
  - [x] Button "Upload RC": no file → "Choose the RC file first."; `uploadDocument(file, 'rate_confirmation')` → bucket `documents`,
    path `<uid>/rate_confirmation/<Date.now()>-<rand>-<safe file name>`, max 25 MB ("File is larger than 25 MB."); then
    `dispatcherBookingUpdate(id, { rc_doc_path, rc_doc_name, rc_number })` = `rpc('dispatcher_booking_update', { p_id, p })`; on success
    live hint `rc_uploaded { booking, lane: "<origin> → <destination>" }`; toast "RC sent to LoadBoot for approval". Button disabled while running.
  - [x] Button ic('edit') "Edit booking" → closes the sheet, opens D.3.
- [x] status approved: button ic('truck') "Driver dispatched" → `dispatcher_booking_update` p `{ status:'dispatched', note }` → toast
  "Marked dispatched — truck shows LOADED".
- [x] status dispatched: button ic('package') "Picked up / loaded" → p `{ status:'picked_up', note, location }` → toast "Picked up".
- [x] status picked_up: button ic('fileCheck') "Delivered" → p `{ status:'delivered', note, location }` → toast
  "Delivered — truck is EMPTY at <destination>".
- [x] status in MOVING:
  - [x] ic('phone') "Log check call" → `dispatcherBookingEvent(id, 'check_call', note || 'Check call', location || null, fromET(eta))` =
    `rpc('dispatcher_booking_event', { p_booking, p_kind, p_note, p_location, p_eta })`; live hint `check_call { booking }`; toast "Check call logged".
  - [x] ic('alert') "Exception" (warn) → note empty: "Describe the exception in the note."; else event kind `exception` (note, location, eta null);
    toast "Exception logged — LoadBoot alerted".
  - [x] ic('copy') "Copy dispatch message" → copies D.2.1 text; toast "Dispatch message copied — paste it in the WhatsApp group";
    if the clipboard fails, a narrow sheet "Dispatch message" shows the text.
- [x] status not in DONE: "Cancel booking" (red text).
  - [x] If status picked_up: no sheet, error line "The freight is on the truck — only LoadBoot can cancel now. Log an Exception and message LoadBoot."
  - [x] Else ask sheet: title "Cancel this booking?"; text "The broker, the carrier and LoadBoot are told. Cancelling an approved load counts
    against you in KPIs."; field "Reason *" (textarea, placeholder `e.g. broker cancelled — no freight ready; truck broke down; rate cut after booking`);
    buttons "Keep it" / "Cancel the booking" (danger). → p `{ status:'cancelled', note: reason }` → toast "Booking cancelled".
- [x] Always: ic('edit') "Add note" → note empty: "Write the note first."; event kind `note` (note, location, null) → toast "Note added".
- [x] Trip panel (D.4) when `trip_id` is set.
- [x] "Timeline" heading; loading text "Loading timeline…"; `dispatcherBookingTimeline(id)` = `rpc('dispatcher_booking_timeline', { p_booking })`.
  Each row: bold kind label (created "Logged" · rc "RC" · status "Status" · check_call "Check call" · note "Note" · exception "Exception" ·
  decision "LoadBoot" · eta "ETA"; other kinds raw) + " · <when(created_at)> · <by>"; second line "<note> — <location> — ETA <when(eta_at)>".
  Empty: "No events yet." Load failure: the error text.

#### D.2.1 Dispatch message text (`dispatchMessage` :999) — lines joined with newline
- [x] "LOAD — <origin> → <destination> · Unit <unit_no or ?>"
- [x] "Broker: <broker> (MC <broker_mc>) · <broker_phone>"
- [x] "Rate: <money(gross)> · <miles> mi · RC # <rc_number>"
- [x] One line per stop: "<n>. <KIND>: <location> · <whenDay(at)> · <note>". With no `stops`, two lines are built from origin/pickup_at
  (PICKUP) and destination/delivery_at (DELIVERY).
- [x] "Freight: <commodity> · <weight> lb" (if either) · "Notes: <notes>" (if any)
- [x] "Check calls: at pickup (BOL photo), in transit every 4 h, at delivery (POD photo) — in the group."

### 4.3 Edit booking sheet (`editBooking` :1056) and stops editor (`stopsEditor` :1072)

- [x] Title "Edit booking — <origin> → <destination>". Reached only from the RC box (status pending_rc / rc_received).
- [x] Intro: "Broker, origin and destination are fixed (cancel and re-log if those changed). Every edit is on the timeline and LoadBoot sees it."
- [x] Fields (prefilled, no placeholders): "Gross rate $" (number, step 0.01, min 0) · "Loaded miles" (number, min 0) · "Pickup (ET)" ·
  "Delivery (ET)" (date-time, prefilled via `dtET`) · "Commodity" · "Weight (lb)" (number) · "Rep" · "Rep phone" · "Rep email" · "RC number" ·
  "Stops (multi-stop loads)" (stops editor) · "Notes" (textarea, 3 rows).
- [x] Buttons "Save changes" (disabled while saving; no busy label) / "Cancel".
- [x] Save: `dispatcher_booking_update` p `{ gross, miles|null, pickup_at: fromET, delivery_at: fromET, commodity, weight_lbs|null, broker_rep,
  broker_phone, broker_email, rc_number, notes }` + `stops` only when the editor returns rows. Toast "Booking updated". Server recomputes the floor flag.
- [x] **Stops editor**: help text "Only for loads with more than one pickup or delivery. Leave empty for a simple A → B load."
  - [x] Row: kind select ("Pickup" / "Delivery", default Pickup) · location (placeholder `City, ST (or facility)`) · time (date-time, ET) ·
    remove button ic('x') (aria "Remove stop") · note (placeholder `appt / ref / note`, full width).
  - [x] Button ic('plus') "Add stop": when the list is empty it first adds a Pickup row (origin + pickup time) and a Delivery row
    (destination + delivery time) from the form, then one more Delivery row; otherwise adds one Delivery row.
  - [x] Value: rows with a location → `[{ kind, location, at: fromET, note? }]`; no rows → null (key `stops` not sent).

### 4.4 Trip panel (`tripPanel` :1086) — inside the booking sheet when `b.trip_id`

- [x] Loading "Loading trip…". Load: `dispatcherTrip(carrier_org_id, trip_id)` = `rpc('dispatcher_trip', { p_org, p_trip })` → `{ trip, stops,
  dwell, pods, accessorials, exceptions }`. Error: heading ic('navigation') " Trip" + error text.
- [x] Heading ic('navigation') " Trip · <STATUS upper, first _ → space>" + refresh button ic('refresh') (aria "Refresh trip").
- [x] Fields: "Driver" (name · phone link) · "Truck" (`truck_no`) · "Tracking" (`tracking_method`) · "Last location" (link to
  `https://www.google.com/maps?q=<lat>,<lng>`, text "<lat 3dp>, <lng 3dp> · <ago(last_loc_at)>") · "Pickup risk" · "POD"
  ("<n> file(s) · <pods[0].status>" or "not uploaded — ask the driver for the signed BOL photo").
- [x] Stops line: "<kind>: <location> · <when(scheduled_at)>" joined with "  →  ".
- [x] Per stop (pickup, delivery): chip "PICKUP" / "DELIVERY" + " · done" (departed) or " · on site since <when(arrived_at)>" (arrived, not departed).
  - [x] Not arrived: "Arrived at pickup" / "Arrived at delivery" → action `arrive` p `{ stop, free_minutes: 120 }` → toast
    "Arrival logged — detention clock starts after 2 h".
  - [x] On site: "Departed pickup" / "Departed delivery" → action `depart` p `{ stop, note }` → toast "Departure logged".
- [x] Field "Note" (placeholder `note / where is the truck`).
- [x] Buttons: ic('pin') "GPS-less check-in" → `checkin` `{ note: note || 'check-in' }` → "Check-in logged" · "Claim detention" → `accessorial`
  `{ kind:'detention', note }` → "Detention claim filed" · "Claim TONU" → kind `tonu` → "TONU claim filed" · "Claim layover" → kind `layover` →
  "Layover claim filed".
- [x] ic('alert') "Report issue" (warn) → ask sheet title "Report an issue"; "Type" select (default Breakdown): `breakdown` "Breakdown" ·
  `accident` "Accident" · `weather` "Weather" · `missed_appointment` "Missed appointment" · `other` "Other"; "What happened *" (textarea,
  prefilled from Note); buttons "Cancel" / "Report" (danger) → action `issue` `{ kind, note }` → toast "Issue reported — LoadBoot alerted".
- [x] All actions: `dispatcherTripAction(org, trip, action, p)` = `rpc('dispatcher_trip_action', { p_org, p_trip, p_action, p })`; error under
  the panel; on success toast + repaint the panel only (sheet stays open).
- [x] "Claims" list: "<kind> · <money(amount)> · <status> · broker <broker_status> — <evidence.calc>".
- [x] "Issues" list: "<kind> · <status> — <description> · <when(created_at)>".

### 4.5 Log a booking sheet (`openLogForm` :1128)

- [x] No truck in any assignment → no sheet; bad toast "No active truck on file yet — ask LoadBoot."
- [x] Title "Log a booking". Intro: "Log it the moment the broker confirms. Attach the RC first — the fields below fill themselves from it
  (verify every one). LoadBoot approves from the RC; the driver only moves after approval. All times are Eastern."
- [x] Fields in order (label → control, placeholder):
  - [x] "Truck" — select, option "<carrier name> · Unit <unit_no or ?> · <equipment>"; preselected when opened from a truck.
  - [x] "Rate confirmation (PDF / photo) — attach first, the form fills itself" — file, accept `.pdf,image/*`.
  - [x] "Broker *" (`e.g. TQL`; suggestions = names in `feed.brokers`) · "Broker MC" (`MC #`) · "Rep" (`rep name`) · "Rep phone" (`phone`) ·
    "Rep email" (`email`).
  - [x] "Origin *" (`City, ST`) · "Destination *" (`City, ST`) · "Pickup (ET) *" (date-time) · "Delivery (ET)" (date-time).
  - [x] "Loaded miles" (`loaded miles`, number min 0) + button "Estimate" · "Deadhead miles" (`deadhead miles`, number min 0) ·
    "Gross rate $ *" (`total $`, number min 0 step 0.01).
  - [x] "Commodity" (`commodity`) · "Weight (lb)" (`lbs`, number) · "Equipment as booked" (`equipment as booked (e.g. 26ft box, liftgate)`) ·
    "RC number" (`RC / load #`).
  - [x] "Stops (multi-stop loads only)" — stops editor (D.3), defaults from Origin/Destination/Pickup/Delivery.
  - [x] "Notes" — textarea 2 rows (`special instructions, appointment info, pallet count…`).
- [x] Broker quick-fill: picking a name that matches a broker-book entry (case-insensitive) fills MC, rep, phone, email only where empty.
- [x] "Estimate": `roadMiles(origin, destination)`; result → Loaded miles + recalc; no result → bad toast
  "Could not estimate — use "City, ST" for both." (see Not verified: on web this call always fails.)
- [x] **$/mile box** (`calc`, on input of miles / gross / deadhead and on truck change):
  - [x] Empty: "Enter miles + gross to see $/mile."
  - [x] `r = gross / miles` → "$<r 2dp> per loaded mile"; with a floor: r < floor → " — BELOW the floor of $<floor 2dp>. You can log it;
    LoadBoot needs a written reason to approve." (warn) else " — above the $<floor 2dp> floor" (ok); with deadhead > 0 add
    " · all-in $<gross / (miles + deadhead) 2dp>/mi". Floor = `minFor(selected truck)`.
- [x] **RC reader** (`readRateCon` :68), runs when a file is picked; advisory, never blocks:
  - [x] Skipped (returns null) if file > 8 MB, type not pdf/jpeg/png/webp, no session, any error, or 60 s timeout.
  - [x] Call: POST `<supabaseUrl>/functions/v1/rc-parse`, headers `apikey` (anon key) + `Authorization: Bearer <access token>`, JSON body
    `{ mime, data_b64 }` (base64 of the file). Used only when the reply has `ok`; reads `fields`, `confidence`, `warnings`.
  - [x] While reading: ic('search') " Reading the rate confirmation…". Failure: "Could not read this file automatically — fill in the fields by hand."
  - [x] Fills only empty inputs, from `fields`: broker, broker_mc, broker_rep, broker_phone, broker_email, origin, destination, miles, gross,
    commodity, weight_lbs, equipment, rc_number, pickup_at, delivery_at, notes. A time without a zone is taken as typed (ET); a time with a
    zone is converted to ET. Then recalc.
  - [x] Result box: ic('fileCheck') " Read from the RC (<confidence> confidence): <filled list or 'nothing new'>. Check every field against the
    document before saving. Times are taken as Eastern." Filled-list words: broker, MC, rep, phone, email, origin, destination, miles, gross,
    commodity, weight, equipment, RC #, pickup, delivery, notes. Style: ok when confidence is `high` and no mismatch, else warn.
  - [x] "Carrier named on the RC: <carrier_named> · MC <carrier_mc>" (if named).
  - [x] Mismatch (RC carrier name does not contain the first word of the truck's carrier name, or MC digits differ): "⚠ This RC does not look
    like it is made out to <carrier> (MC <mc>). A load booked under another MC cannot be approved — get the broker to re-issue it."
  - [x] "Multi-stop load: <n> stops — add them under Stops below." (if `fields.stops > 2`) · "Check: <warnings joined with ' · '>".
- [x] One-shot prefill from a posted load (`logPrefill`, set by "Log booking" on a post, :1337): broker, broker_mc, broker_rep, broker_phone,
  broker_email, origin, destination, miles, deadhead, rate → gross, commodity, weight_lbs, equipment, source_reference → RC number, notes,
  truck_id; pickup = `pickup_date` + time from `pickup_window` (else 08:00); delivery = `delivery_date` + time from `delivery_window` (else 17:00).
- [x] Buttons "Save booking" (disabled while saving; no busy label) / "Cancel".
- [x] Client validation (error line): "Pickup time is required — LoadBoot cannot approve a load without it." ·
  "Weight <n> lb is over the truck payload of <n> lb." (when truck `payload_lbs` is set and weight is above it). Broker / Origin /
  Destination / Gross are starred but not checked on the client — the server answers `{ error }`.
- [x] Save: optional `uploadDocument(file, 'rate_confirmation')` (path as in D.2), then `dispatcherLogBooking(p)` =
  `rpc('dispatcher_log_booking', { p })` with `p = { carrier_org_id, truck_id, broker, broker_mc, broker_rep, broker_phone, broker_email,
  origin, destination, pickup_at (fromET), delivery_at (fromET), miles|null, deadhead|null, gross, commodity, weight_lbs|null,
  equipment (typed or the truck's), rc_number, rc_doc_path, rc_doc_name, notes, source:'external', stops? }`.
- [x] After save: `r.availability_warning` → bad toast with that text; `r.error` → error line; else live hint `booking_created { booking: r.id }`,
  close, toast "Logged — RC sent to LoadBoot for approval" (when `r.status === 'rc_received'`) or "Logged — attach the RC as soon as you have it";
  `r.warnings` → bad toast "⚠ <joined with ' · '>"; `load()`; switch to the Bookings tab.

### 4.6 Brokers tab (`vBrokers` :1221) and broker sheet (`brokerForm` :1231)

- [x] Card title "Broker book (<count>)" + button ic('plus') "Add broker".
- [x] Sub text: "Your relationships are the asset. Log every rep you speak to — especially the ones who work with new authorities. This book is
  yours; LoadBoot only sees the brokers on bookings."
- [x] Sort: bookings count high → low, then broker name A → Z.
- [x] Columns: "Broker" (name + 5-star rating if set) · "MC" · "Rep" · "Contact" (phone link, email `mailto:` link) · "Lanes / equipment" ·
  "New MC ok?" (Yes / No / —) · "Loads · gross" ("<bookings> · <money(gross)>" or "—") · "Last" (`ago(last_contact_at)` + `last_outcome`) · actions.
- [x] Row actions: "Edit" → sheet; ic('x') (aria "Remove <broker>") → confirm sheet title "Remove <broker>?", text "Only the contact card is
  removed — bookings stay.", buttons "Cancel" / "Remove" (danger) → `dispatcherBrokerDelete(id)` = `rpc('dispatcher_broker_delete', { p_id })`
  → toast "Removed" → `load()`.
- [x] Empty: "No brokers yet. Every booking you log adds its broker here automatically — or add the ones you already know."
- [x] **Sheet** title "Add broker" / "Edit broker". Fields: "Broker *" (placeholder `company *`) · "MC" (`MC #`) · "Rep" · "Phone" · "Email" ·
  "Lanes" (`e.g. FL→GA, Southeast`) · "Equipment" (`e.g. box truck, hotshot`) · "Rating" select: "—", "1 / 5" … "5 / 5" ·
  "New authority?" select: `` "Unknown", `true` "Yes — works with new MCs", `false` "No — 90/180-day rule" ·
  "Last outcome" select: `` "—", `quoted` "Quoted", `booked` "Booked", `no capacity` "No capacity", `rate too low` "Rate too low",
  `setup pending` "Carrier setup pending", `no new MC` "Will not use new MC", `other` "Other" · "Notes" (textarea 2 rows).
- [x] Buttons "Save" / "Cancel". Validation: "Broker name is required."
- [x] Save: `dispatcherBrokerUpsert(p)` = `rpc('dispatcher_broker_upsert', { p })`, `p = { id, broker, mc, rep, phone, email, lanes, equipment,
  rating|null, new_authority_ok (null | 'true' | 'false'), last_outcome|null, note }` → toast "Saved" → `load()`.

### 4.7 Money tab (`vMoney` :1239) — read-only, no server call of its own

- [x] Four tiles (value, label): `money(commission.pending)` "Pending (delivered)" · `money(commission.approved)` "Approved · unpaid" ·
  `money(commission.paid)` "Paid" · "<commission_pct or 0>% of gross" "Your rate".
- [x] Card "How you get paid":
  - [x] "A commission line is created the moment you mark a load Delivered — <pct>% of the gross line-haul on that load, at the rate in force
    when LoadBoot approved it."
  - [x] "Pending → LoadBoot approves it once the broker is invoiced → Paid, with the real payout in <currency>, the exchange rate used and the
    transfer reference. Cancelled or rejected loads never earn." (" in <currency>" only when `profile.currency` is set)
  - [x] "Trial window: <dwDay(trial_start)> → <dwDay(trial_end)> (commission only during the trial)." (only when `profile.trial_end`)
- [x] Card "Commission ledger", columns "Load" (`lane` or `booking_id`) · "Gross" · "%" ("<pct>%") · "Commission" (bold) · "Status" · "Paid" · "When".
  - [x] Status pill: draft "PENDING" (gold) · approved "APPROVED" (blue) · paid "PAID" (green) · void "VOID" (grey); other = upper-case raw;
    `note` under it.
  - [x] "Paid" cell (only status paid, else "—"): "<paid_amount en-US> <paid_currency>" · "@ <fx_rate>" · "ref <payout_ref>".
  - [x] "When": `when(paid_at)` if paid, else `when(created_at)`.
  - [x] Empty: "Nothing yet — your first delivered load appears here."

### 4.8 Messages tab (`vMessages` :1261, `stopThreadPoll` :1260)

- [x] No assignment: card "Messages" + "No carrier assigned yet."
- [x] Thread shown first: deep-link assignment → else first assignment with `unread > 0` → else first assignment.
- [x] Card title ic('chat') " Thread with <carrier name or 'carrier'> + LoadBoot"; carrier select (aria "Carrier thread", only with more than
  one assignment; option "<carrier name or 'Carrier'> (<unread>)"); blue pill button "Full screen" (expand icon).
- [x] Chat options passed: `assignmentId`, theme light/dark from the portal, list height 52vh, placeholder "Message the carrier…",
  quick replies: "Where is the truck empty, and when?" · "I have a load for you — details coming" · "Please send the signed POD" ·
  "Rate con is with LoadBoot for approval" · "Call me when you can"; empty text "No messages yet. Introduce yourself — the carrier and
  LoadBoot both see this."; on sent → live hint `message { assignment }`; on loaded → that assignment's unread = 0.
- [x] Full screen: header name = carrier name (or "Carrier"), initials = first letters of the first two words (upper case), sub
  "You · the carrier · LoadBoot".
- [x] Leaving the tab (`render` :665) or the workspace: chat destroyed (poll stops, voice stops). Switching carrier destroys and reopens the chat.

### 4.9 Shared chat (`threadChat` tc:259, `chatFullScreen` tc:621, `chatFullScreenButton` tc:644)

> Native: the existing `components/thread-chat.tsx` (carrier port of thread-chat.js) is reused as is — shared component, not changed. Left unticked until the A-to-Z walk-through checks it line by line (voice note, translate, blocked states).


- [x] **Load**: `dispatcherThreadList(assignment, 200)` = `rpc('dispatcher_thread_list', { p_assignment, p_limit: 200 })` → `{ role, status, — native: the shared ThreadChat (components/thread-chat.tsx, the carrier's native copy of thread-chat.js) covers 4.9; not changed here.
  messages, participants }`. First paint "Loading messages…"; first-load failure shows the error or "Could not load messages."
- [x] **Poll**: every 20 000 ms (default `poll`; the workspace does not override it), only while the page is visible. Repaints only when the
  newest message id changed.
- [x] **Mark read**: after each load that brings a change → `rpc('dispatcher_thread_mark_read', { p_assignment })`.
- [x] Head strip: "In this thread:" + coloured dots: dispatcher name (blue #0883F7), carrier name (green #0E9F6E), "LoadBoot" (orange #FC5305);
  right "Everyone sees every message". Names from `participants.dispatcher` / `.carrier` (fallback "Dispatcher" / "Carrier").
- [x] Message list: day separators "Today" / "Yesterday" / "Wed, Dec 9" (+ year if another year), in ET; system messages centred with time;
  my bubbles right, others left; messages from the same sender within 5 min are grouped (no name, no zone).
  - [x] Name line (others, and staff always): "<name> · dispatcher" / "<name> · carrier" / staff name; fallback names "Carrier", "Dispatcher", "LoadBoot".
  - [x] Meta: "h:mm AM ET" (zone left off on grouped bubbles) + tick: " 🕓" sending · " ⚠" failed · " ✓" mine.
  - [x] Links, e-mails and US phone numbers in the text are tappable (https / mailto / tel).
  - [x] Reply quote on a bubble (sender name + first 160 chars); tap jumps to the original and flashes it.
  - [x] Under a bubble: "↩ Reply" (not on unsent messages, not when read-only); "🌐 Translate" (see below).
  - [x] Guard notes on a dispatcher's attachment: pending "🔎 Checking the attachment — the carrier sees it once it passes LoadBoot's conduct
    check." / blocked "⛔ Not delivered — this attachment broke LoadBoot's conduct rule (no personal contact details or off-platform deals).
    Logged for review."
  - [x] Failed send: "<error or 'Not sent.'>" + "Retry" + "Delete".
- [x] Empty list: the `emptyText` (plus `chips` buttons if given — the workspace gives none).
- [x] "↓ New messages" pill when a message arrives while scrolled up (within 80 px of the bottom counts as at bottom).
- [x] **Quick replies** row above the composer: tap puts the text in the box; hidden while the box has text.
- [x] **Reply bar**: "Replying to <name>: <first 120 chars or 'Attachment'>" + "×" (cancel); Escape also cancels.
- [x] **Composer** (left → right): attach button (clip icon, aria "Attach a photo or a PDF") · text box (aria "Message", auto-grows, max height
  134 px) · mic button (green, aria "Record a voice note") or send button (blue, aria "Send message"). Mic shows only when the box is
  empty and nothing is staged; otherwise Send. The department select "Reply as department" is for staff only — never for the dispatcher.
  - [x] Desktop hint "Enter to send · Shift+Enter for a new line" (hidden on touch; on touch Enter makes a new line and the button sends). — native: touch only, so no desktop hint (Enter adds a line).
  - [x] Limit 4000 chars: from 3500 on shows "<n> left"; over shows "<n> over the 4000 limit" (red) and Send is disabled.
  - [x] Draft kept per thread (`sessionStorage` key `tc-draft:<assignmentId>`).
- [x] **Attachments**: up to 4 per message, photos (`image/*`) and PDF; also by paste and drag-drop. Errors (shown in the hint line for 4.5 s):
  "At most 4 files in one message." · "Only photos and PDF files can be sent here." · "That file is larger than 12 MB."
  - [x] Photos ≥ 400 KB (jpeg/png/webp) are shrunk to max 1600 px JPEG quality 0.82 before upload.
  - [x] Staged strip: 64 px thumbnails ("PDF" tile for a PDF) each with a remove button.
  - [x] Upload on send: bucket `thread-media`, path `<assignmentId>/<uid>/<Date.now()>-<rand8>.<ext>`; upload errors
    "Only photos, PDF files and voice notes can be sent here." / "That file is larger than 12 MB." / "Please sign in again." / "Upload failed."
  - [x] Shown in bubbles: photo grid (tap = full-screen viewer with close button; "Photo unavailable" on failure), file chip
    "<name or 'Document'>" + "PDF · <size KB/MB>" (opens in a new window), voice note player. Signed URLs 3600 s, cached 50 min.
- [x] **Voice note**: tap mic → recorder strip: delete (trash, aria "Delete the recording") · blinking dot · clock "m:ss" · moving wave ·
  pause/resume (aria "Pause recording" / "Resume recording") · Send. While paused the part so far is playable. Max 180 s (auto-sends at the
  limit); under 0.7 s is dropped. Errors: "This browser cannot record a voice note. Try Chrome or Safari." · "Allow the microphone to record
  a voice note." Sent as attachment kind `audio` with `dur` and `wave` (wave measured by `voice-note.js` `measureWave` **(unsure — not read)**).
- [x] **Send**: optimistic bubble (state sending) → uploads → `dispatcherThreadSend(assignment, body, { replyTo, dept, attachments })` =
  `rpc('dispatcher_thread_send', { p_assignment, p_body, p_reply_to?, p_dept?, p_attachments? })`; `p_attachments` =
  `[{ path, name, dur, wave }]`. Then reload. A Retry reuses the uploaded paths.
  - [x] If the server error starts with "BLOCKED —" the wrapper also calls `rpc('contact_guard_report', { p_channel:'thread', p_body, p_target:
    assignment })` (silent) and the error text shows on the failed bubble.
- [x] **Read-only**: when thread `status` is not `active` (and viewer is not staff) the composer, quick replies and footer hide; bar text
  "This assignment is <status> — the thread is read-only."
- [x] **Translate** (only if `rpc('msg_lang_get', {})` succeeds; only on other people's text messages):
  - [x] "🌐 Translate" → first time opens the language sheet; busy "🌐 Translating…".
  - [x] Call: edge function `thread-translate`, body `{ message_id, lang }` → `{ ok, text, src, same }`. Failure text
    "Could not translate right now. Try again."
  - [x] Translated bubble: "🌐 Translated from <src>" + text + links "See original" / "Change language". Same language: "Already in <language>."
    + "Change language".
  - [x] Language sheet (`pickMsgLang` tc:226): title "Translate messages into", sub "Picked once, kept for your account. Change it any time.",
    radio rows (own name, English name): English · ਪੰਜਾਬੀ Punjabi · Roman Urdu "Urdu in English letters" · اردو Urdu · हिन्दी Hindi ·
    Español Spanish · Русский Russian · Українська Ukrainian · Oʻzbekcha Uzbek (codes en, pa, ur-Latn, ur, hi, es, ru, uk, uz); button
    "Translate" (from a message) — disabled until a row is picked; save `rpc('msg_lang_set', { p_lang })`; error fallback "Could not save. Try again."
- [x] **Full screen** (`chatFullScreen`): the same chat (draft kept, no reload) fills the screen; header: close button (aria
  "Close full screen") · round initials badge · name (fallback "Shared thread") · green dot + sub line; optional link buttons (the workspace
  passes none). The layer follows the visible viewport so the composer stays above the keyboard; list scrolls to the bottom on resize.
- [x] **Full screen button** (`chatFullScreenButton`): blue pill, expand icon + "Full screen".

### 4.10 Live hints (`dispatchLiveJoin`, dispatch-live.js)

> Native: built in `lib/agent-live.ts` (13 Dec), mounted by the workspace (ws.tsx); sends from Trucks, Bookings, Board and Messages.


- [x] Supabase Realtime channel `dispatch:live`, broadcast event `dispatch`, presence key = user id. Joined once at workspace mount (:426)
  with `{ role:'dispatcher', name:'', tab }`.
- [x] Presence payload on subscribe and on every tab switch (`setTab`): `{ role, name, tab, at }`.
- [x] `send(type, payload)` broadcasts `{ ...payload, type, from: <uid>, at }`; silently does nothing when the socket is down. Allowed types:
  rc_uploaded, availability_posted, check_call, message, status_change, booking_created, approved, rejected.
- [x] Sent from this section: `rc_uploaded { booking, lane }` · `check_call { booking }` · `booking_created { booking }` · `message { assignment }`.
- [x] Received: own echoes and unknown types ignored; on `approved`, `rejected`, `message`, `status_change` the workspace calls `load()` (:425).
  A hint is never data — always refetch. Polling stays as the fallback.
- [x] `leave()` on workspace unmount.

### 4.11 Post quality helpers (dispatcher-post-quality.js) — pure functions, used on the Board tab's "your posts"

> Native: built with the Board tab (section 5), which is the only place that uses them.


- [x] `postMissing(p)` → list of `{ label, level, why }`. "City, ST" test = `^[^,]{2,},\s*[A-Za-z]{2}\b`. Items, in order:
  - [x] high "Origin as "City, ST"" — why: "Origin reads "<origin or —>" — the carrier cannot place it on a map."
  - [x] high "Destination as "City, ST"" — "Destination reads "<destination or —>"."
  - [x] high "Loaded miles" (miles not > 0) — "No miles → no $/mile, and the carrier’s floor rate was not checked."
  - [x] high "Broker MC" (`details.broker_mc` empty) — "No MC → the broker was not screened on FMCSA."
  - [x] low "Broker phone / e-mail" (both empty) — "For the LoadBoot record and the RC — the carrier sees it only after accepting."
  - [x] low "Board load ID" (`source_reference` / `details.board_ref` empty) — "For the LoadBoot record — finds the load again on the board;
    the carrier sees it only after accepting."
  - [x] low, no why: "Pickup window" · "Delivery date" · "Commodity" · "Weight" · "ZIP / address" (origin or destination zip/full missing) ·
    "Note to the carrier".
- [x] `postSeenLine(p, fmt)` (workspace passes `ago`, and prefixes "👁 "):
  - [x] opened: "Opened by <opened_by> · <time>" + " · <n> opens, last <time>" when opens > 1
  - [x] on board: "On their board since <time> — not opened yet"
  - [x] notification read: "Notification read <time> — not opened yet"
  - [x] else "Not seen by the carrier yet"

### 4.12 Road miles (usGeo.js)

- [x] `milesBetween(a, b)` — a, b = `[lat, lng]`; haversine, R = 3959 mi, rounded.
- [x] `roadMiles(a, b)` = `round(milesBetween(a, b) × 1.15)` (`ROAD_FACTOR` 1.15); null when a point is missing.
- [x] `geo("City, ST")` → `[lat, lng]` from a built-in city table, falling back to the state centre; null when the text does not end in a
  2-letter state.

### 4 — Not verified

- **"Estimate" on web never works** (native: fixed — `estimateMiles` geocodes both "City, ST" with `geo()` first; logged in DIFFS, owner may want it reverted to match): `roadMiles(org.value, dst.value)` (:1188) passes the typed strings, but `roadMiles` needs `[lat, lng]`
  points — run in node it returns NaN for "Dallas, TX" → "Atlanta, GA" (828 with `geo()` applied), so the button always shows the
  "Could not estimate" toast. Decide: copy the bug 1:1, or geocode first with `geo()` in native.
- Code comment at :1258 says Messages "polls every 30 s"; the chat actually polls every 20 s (thread-chat default) — 20 s is what runs.
- The feed RPC and the shape of `feed.bookings / brokers / commission / profile` rows: only the keys used above were seen; the loader itself was not read.
- `ago()` full wording (only "just now" and the minutes branch start were read).
- `voice-note.js` (player look, `measureWave`) and `shared/ui/icons.js` (icon drawings for the ic('…') names) were not read.
- `safeName()` / `rand()` in `storage.js` and `explainUploadError` texts were not read; upload path pattern is from the template string only.
- Server replies: `rc-parse` response beyond `ok / fields / confidence / warnings`, and which statuses the server accepts for
  `dispatcher_booking_update`, were not checked on the server side.
- The `dialer.js` behaviour behind `tel()` links (click-to-call dock) was not read.
- `chips` option of the chat and the staff department select exist in the code but are not used by the dispatcher workspace.
- CSS values (sizes, colours) were skimmed, not checked one by one.

---

## 5. Workspace C — Board, My KPIs, Packet, carrier work sheet, mailbox, dialer

Sources: `app/agent/dispatcher-workspace.js` (`:N` = this file), `app/agent/carrier-fill.js` (`cf:N`), `app/shared/dmail.js` (`dm:N`),
`app/shared/dialer.js` (`dl:N`), `app/shared/api.js` (`api:N`). `A()` = the dispatcher's assignments; `feed` = workspace feed.
`ask()` `:577` = the sheet used for every prompt (title, text, fields, Cancel + ok button; required field error "<label> is required.");
`confirmBox` `:596` = `ask` without fields. Dates in forms are Eastern (`dateET`).

### 5.1 Board tab (`vBoard` :1289)

**Shell**
- [x] No assignment: card title "Load board", text "No carrier assigned yet."
- [x] Starting carrier = `openBoardId` assignment if set, else first; sets `focusOrg`.
- [x] Card title: ic('search') + " LoadBoot board — <carrier name>".
- [x] Carrier select (aria "Carrier", only when >1 assignment; option = carrier name or "Carrier"); change → repaint.
- [x] Icon button ic('refresh') aria "Refresh board" → `paint(true)` (forces refetch; otherwise `boardCache[assignment.id]`).
- [x] Button ic('plus') "Post a load" (when >1 carrier) / "Post a load for <carrier>" (fallback "the carrier") → `postLoadForm(cur,null)`. Disabled when `gated(cur)`.
- [x] Button ic('plus') "Post the truck" → `postForm(cur)`. Disabled when `gated(cur)`.
- [x] `gated(a)` :565 = `a.availability.blocked`; tooltip `GATE_MSG` :566 "Carrier has not posted availability — nothing to work until they do."
- [x] Availability chip (`availabilityChip` :567), only if `a.availability.assigned`:
  - fresh (ok): "✓ Availability posted by the carrier <last_label> · <trucks> truck(s) · " + intro text.
  - else (warn if blocked, info otherwise): bold "⏳ <chip|'Waiting for availability'>" + " — " + ("nothing to post or book until the carrier posts it (the board is hidden on their side too)." | "post only what fits a posted truck.") + " Do not call about it — the portal reminds them. " + intro text.
  - intro text: "Intro call done <day> · from here the portal, call only if urgent" | "Intro call pending" + (" (<introLastText>) — call again" | " — the one call you make") + ": show them where to post availability and why".
- [x] Help text: "Loads posted on LoadBoot by brokers and shippers, ranked for this carrier’s truck. Requesting a load sends the broker a 30-minute booking request under the carrier’s MC; when the broker accepts, the booking appears under Bookings automatically. Found a load on DAT, Truckstop or a broker call? “Post a load” puts it on the carrier’s LoadBoot board, tagged with your name — they tap “I’ll take it” and the booking opens for the RC."
- [x] Filter row, label "Filter:"; three inputs, client-side, re-filter on every keystroke: number placeholder "min $/mi" (step 0.05), number "max DH mi", text "equipment / text".
  - Filter rule: rpm = `loaded_rpm || rpm || rate/miles`; hide if below min; hide if `deadhead_miles` > max; text = substring match on the whole row JSON, case-insensitive.
- [x] Loading text "Loading the board…"; error → error box with server message.
- [x] Calls: `dispatcherBoard(org, 20)` → `rpc('dispatcher_board', {p_org, p_limit})`; returns `best{loads,assumptions,last_location_basis,skipped_ineligible}`, `available`, `requests`, `postings`.
- [x] If `openAction === 'post-load'` on entry → opens `postLoadForm` at once.

**Card "Loads you posted" (`paintPosts` :1313)** — above the board card
- [x] Call `dispatcherMyPosts(org, 30)` → `rpc('dispatcher_my_posts', {p_org, p_limit})`; shows first 12.
- [x] Title: ic('package') " Loads you posted for <carrier>" + " · N open" (N = status `available` and not `expired`). Header button ic('plus') "Post a load".
- [x] Row: "origin → destination"; pill "BELOW FLOOR" when `below_min` (tooltip `below_min_reason`); status pill: available "OPEN", carrier_accepted "ACCEPTED", booked "BOOKED", declined "DECLINED", expired "EXPIRED", withdrawn "WITHDRAWN", in_transit "MOVING", delivered "DELIVERED" (status shown as expired when `expired` && available).
- [x] Meta line joined " · ": money(rate), "$x.xx/mi" (`rpm`), "<miles> mi", equipment, "PU <day>", broker, "found on <board_label|board|—>", (available) "⏳ <Xh Ym left | Nm left | expired>" from `expires_at`, "posted <ago>".
- [x] Seen line "👁 " + `postSeenLine` (`dispatcher-post-quality.js` :48): "Opened[ by X] · <ago>[ · N opens, last <ago>]" | "On their board since <ago> — not opened yet" | "Notification read <ago> — not opened yet" | "Not seen by the carrier yet".
- [x] Stage line (when `stage.ball !== 'closed'`): "➜ <BALL_LABEL> · <stage.label>[ — <stage.dispatcher_next>]"; BALL_LABEL: carrier "Waiting on the carrier", dispatcher "Your move", broker "Waiting on the broker", loadboot "Waiting on LoadBoot", driver "Driver moving", done "Done", closed "Closed".
- [x] Missing line (`postMissing` :9): "⚠ Missing: <high labels>[ · also: <low labels>]" or "Could add: <low labels>". High: 'Origin as "City, ST"', 'Destination as "City, ST"', "Loaded miles", "Broker MC". Low: "Broker phone / e-mail", "Board load ID", "Pickup window", "Delivery date", "Commodity", "Weight", "ZIP / address", "Note to the carrier".
- [x] Staff alerts (last 2): "🔔 LoadBoot (<by|staff>, <ago>): <message>".
- [x] Declined: "Carrier declined: <reason>". Accepted: "Carrier said “I’ll take it” — get the rate confirmation from the broker and attach it to the booking." Withdrawn: "Withdrawn: <reason>".
- [x] Buttons: (available) ic('edit') "Edit" → `postLoadForm(cur, post)`; (available) "Withdraw"; (available) "Log booking" (tooltip "The carrier took it off-platform (phone/WhatsApp) — log the booking with the RC"; prefills the Bookings log form and switches tab); (has booking) ic('doc') "Attach the RC" when `booking.status==='pending_rc'` else "Open booking" → `dwGo('bookings', id)`; (expired/declined/withdrawn) "Post again" → form prefilled, new post.
- [x] Withdraw sheet: title "Withdraw this post?", text "<lane> comes off the carrier’s board. If they already opened it, they are told.", field "Reason (the carrier sees it)" (textarea, placeholder "e.g. broker covered it elsewhere"), ok "Withdraw" (danger). Call `dispatcherWithdrawLoad(load, reason)` → `rpc('dispatcher_withdraw_load', {p_load, p_reason})`. Toast "Withdrawn" + " — carrier notified" when `carrier_notified`.
- [x] Empty: "Nothing posted yet. Found a load on DAT, Truckstop, 123Loadboard, Direct Freight or a broker call? Post it here — it lands on the carrier’s LoadBoot board as “Posted by your dispatcher”, they tap “I’ll take it”, and the booking opens for the RC."

**Board lists (`paintRows` :1346)**
- [x] Assumptions line: "Ranking assumes target $<target_rpm>/mi, max deadhead <max_deadhead> mi · location basis: <last_location_basis|—>" + " · N loads hidden (not eligible for this truck)".
- [x] Heading "Best fit for this truck (<shown>[ of <total>])"; empty "Nothing passes your filter." / "Nothing scores for this truck right now."
- [x] Heading "All available (N)" (excludes ids already in best fit); empty "No other loads on the board."
- [x] Load row: lane; pill "FIT <score>/100" (green ≥70, gold ≥45, grey) or "DIRECT OFFER" (`direct_to_you`); meta " · ": equipment, money(rate) | "rate on request", "<miles> mi", "$x.xx/mi", "DH ~<n> mi", "all-in $<all_in_rpm>", "PU <pickup_date>", broker, commodity, weight; factor chips "<factor> <points>/<max>" (tooltip detail); "Req: <requirements>"; buttons "Request to book", "Details"; text "direct offer expired" when `direct_offer_expired`.
- [x] Request sheet: title "Request to book", text "<lane> — the broker gets a 30-minute booking request under <carrier>’s MC.", field "Note to the broker (optional)" (placeholder "e.g. can pick up today 14:00, liftgate on board"), ok "Send request". Call `dispatcherRequestBook(org, load, note)` → `rpc('dispatcher_request_book', {p_org, p_load, p_note})`. Toasts: `availability_warning` (as error), then "Request sent — the broker has <expires_in_minutes|30> minutes to respond."; then refetch.
- [x] Details sheet "Load details": loading "Loading…", error "Could not load."; call `dispatcherLoadDetail(org, load)` → `rpc('dispatcher_load_detail', {p_org, p_load})`. Fields: Rate (money + " · $x.xx/mi"), Miles, Equipment, Commodity, Weight, Pickup (date · window), Delivery (date · window), Scheduling, Reference, Posted by, Load size, Pallets, Tarps, Pickup loading, Delivery unloading, Pickup hours, Delivery hours, "Driver assist" = "REQUIRED", "Drivers" = "TEAM required"; instructions text; info "Exact addresses, pickup numbers and the executed RC are released the moment the broker accepts the request."; button "Request to book".
- [x] Heading "Booking requests (N)": row lane + status pill (PENDING/APPROVED/DECLINED/EXPIRED/CANCELLED) + "money · sent <when>[ · decided <when>][ · note]"; empty "No requests yet."
- [x] Heading "Truck postings (N)": title "[BACKHAUL · ][Unit N · ][delivers ]<origin> [zip] → <dest_pref|anywhere>"; pill "<STATUS> · N matches"; meta "<equipment a/b> · <from> → <to> · <radius> mi[ · min $x/mi][ · notes]".
  - Freshness line: paused "⏸ Carrier marked this truck NOT AVAILABLE — do not source for it." | fresh "● Confirmed by carrier <N>h ago|today · expires in <N>h|24h — work this truck" | expired "⚠ Expired — carrier has not confirmed in 24h. Do not source until they repost." | else "◐ Not confirmed in 24h — ask the carrier to confirm before you work it."
  - Buttons: "Matches" → `dispatcherPostingMatches(org, id)` → `rpc('dispatcher_posting_matches', {p_org, p_id})`; sheet "Matches — <origin>", rows lane + "money · mi · equipment · PU date · basis[ · GONE]" + "Request to book" when `still_available`; empty "No matches yet — the matcher runs as brokers post."
  - "Pause" / "Resume" → `dispatcherUpdatePosting(org, id, 'pause'|'resume')` → `rpc('dispatcher_update_posting', {p_org, p_id, p_action})`.
  - ic('x') aria "Delete posting": confirm "Delete this posting?" / "Brokers stop seeing the truck immediately." / "Delete" → action `'delete'`.
  - Empty: "No active posting. Post the truck so brokers can find it and the matcher can alert you."

**Sheet "Post the truck on LoadBoot" (`postForm` :1380)**
- [x] No truck: toast "No active truck on file for this carrier."
- [x] Intro: "Brokers searching LoadBoot see this truck; the matcher alerts you when a fitting load is posted. Auto-request is always OFF for dispatcher postings — you confirm every load. Dates are Eastern."
- [x] Fields: "Truck" (select "Unit <n> · <equipment>"), "Available at (City, ST) *" (placeholder "City, ST"; default `availability.empty_location` or domicile), "Destination preference" (placeholder "e.g. GA / Southeast / anywhere"), "From *" (date, default `empty_at` or today ET), "To *" (date, default `must_be_home_by` or today+5d), "Radius (mi)" (default `max_radius_miles` or 300), "Min $/mile" (step 0.05, default `minFor`), "Notes for brokers" (placeholder "e.g. liftgate + dock-high, no residential, home by Thursday"; prefilled from liftgate / dock-high / "home by <day>").
- [x] Changing the truck resets origin, radius, min rate.
- [x] `minFor` :548 = truck `effective_min_rpm` → truck `min_rpm` → carrier `min_rpm` → null.
- [x] Validation: "Where is the truck available?", '"To" is before "From".'
- [x] Buttons "Post truck", "Cancel". Call `dispatcherPostTruck(org, {truck_id, origin, dest_pref, available_from, available_to, radius_miles, min_rpm, notes})` → `rpc('dispatcher_post_truck', {p_org, p})`. Toast "Truck posted" or "Truck posted — <availability_warning>".

**Sheet "Post a load" (`postLoadForm` :1403)** — one page, sections in this order
- [x] Title: "Edit the posted load" (edit) | "Post a load" (several carriers) | "Post a load for <carrier>".
- [x] Section "Post for" (new post and >1 carrier only): toggle chips with ✓ — "All N carriers" (only when >2) + one per carrier; text "Pick one or more carriers. Each one gets its own separate post on its own board — no carrier sees another’s. A carrier whose fleet cannot haul the equipment, or whose floor is above the rate without a reason, is skipped and named."
- [x] Info: "One page — the truck is empty, so no wizard. The load appears on <carrier>’s LoadBoot board as “Posted by your dispatcher”, only to them. They tap “I’ll take it” or Decline; on yes, a booking opens under Bookings for the rate confirmation and LoadBoot approves from the RC as always. Dates are Eastern."
- [x] Section "Source": "Board *" select — "Where did you find it? *", "DAT", "Truckstop", "123Loadboard", "Direct Freight", "Broker direct (call / e-mail)", "Other" (values dat, truckstop, 123loadboard, direct_freight, broker_direct, other); "Board load ID / reference" (placeholder "board load ID / reference"); "Link" (url, placeholder "link to the posting (optional)"); note "🔒 For the LoadBoot record — the carrier sees the board load ID and link only after they accept."
- [x] Section "Broker": "Company *" (placeholder "company *", autocomplete from `feed.brokers`; picking a known broker fills empty MC/rep/phone/email), "MC # (screened on blur)" (placeholder "MC #"), "Rep" ("rep name"), "Phone" ("phone"), "Email" ("email"); note "🔒 The carrier sees the company and MC now; rep, phone and email only after they accept."
- [x] Broker screen (on MC blur, `screen` :1434): text ic('search') " Screening MC <mc> on FMCSA…"; calls in parallel `dispatcherBrokerScreen(mc)` → `rpc('dispatcher_broker_screen', {p_mc})` and `fmcsaVerify({mc})` → edge function `fmcsa-verify` (header `x-region: us-east-1`, body `{carrier_org, dot, mc}`, 25 s timeout).
  - Result line: "🚩 Broker authority NOT active — <status>. You can still post it; the carrier sees this flag." | "✓ Broker authority active" [+ " (carrier authority only — check this is really a broker)"] | "◐ Could not confirm the authority live (<status>) — call the broker and check the MC on FMCSA yourself."
  - Detail " · ": legal name, "USDOT <n>", "authority age <N months|N.N years>", "broker authority on file", "on LoadBoot: <name> (<tier>)" | "not a LoadBoot brokerage", "LoadBoot screening: <outcome> <ago>".
  - "Your book: <broker> · <rep> · last <outcome> <ago>" (also fills empty rep/phone/email).
  - Both sources empty: "FMCSA live read unavailable right now (insurance on file is not read here — the RC and the broker’s bond are checked by LoadBoot at approval)."
  - Sets `confidence` = low (flagged) / high (active) / medium; `broker_screen` object sent with the post. Active/flagged regexes as in code :1438-1439.
  - Edit with stored screen: "Broker screen from the original post: <authority>[ · legal name] — re-check by leaving the MC field."
- [x] Section "Lane": "Origin *" ("City, ST *"), "Origin ZIP / address" ("ZIP / full address"), "Destination *" ("City, ST *"), "Destination ZIP / address", "Pickup date *" (date), "Pickup window" ("e.g. 08:00-14:00 or FCFS"), "Delivery date" (date), "Delivery window" ("e.g. by 10:00"), "Loaded miles" ("loaded miles") + button "Estimate" (`roadMiles(origin, dest)` from `shared/usGeo.js`; failure toast 'Could not estimate — use "City, ST" for both.'), "Deadhead from the truck (auto)" ("deadhead miles"; auto = roadMiles(truck empty location or domicile → origin) when blank).
  - Leaving origin/destination auto-fills miles when blank.
- [x] Section "Freight": "Truck" (or "Truck (<carrier>)"; options "Any truck" + "Unit <n> · <equipment>"), "Equipment * (must be in the fleet)" (options = distinct fleet equipment; "No truck on file" when none; follows the chosen truck), "Commodity" ("commodity"), "Weight (lbs)" ("lbs"), "Dims L × W × H (in)" ("L in", "W in", "H in"), "Pieces / pallets" ("e.g. 4 pallets / 12 pieces"), "Load type" (Full / Partial), checkbox "Hazmat", "Reefer temp" ("°F (reefer only)"), "Special requirements" toggle chips: liftgate, pallet jack, team, TWIC, tarps, straps, chains, dock-high, residential, driver assist, lumper, hazmat endorsement.
- [x] Section "Money":
  - "Rate — gross line-haul $ *" (number, step 0.01, placeholder "gross line-haul $ *").
  - RPM box. Empty: "Enter miles + rate to see $/mile." Filled: "$<rate/miles> per loaded mile" + (deadhead > 0: " · $<rate/(miles+deadhead)>/mi all-in with <deadhead> mi deadhead") + (floor known: " — BELOW the floor of $<min>/mi: a written reason is required." | " — above the $<min> floor"). Floor = `minFor` of the chosen truck (else carrier).
  - Reason (shown only when below floor, or when the server answers `below_min`): "Below the carrier’s floor — written reason *", placeholder "Why post it anyway? (stored with the load — the carrier and LoadBoot see it)".
  - "Detention $/hr" ("$/hr"), "after (free hours)" ("free hrs"), "TONU $" ("$"), "Layover $/day" ("$/day"), "Lumper" (—, Reimbursed with receipt, Paid by broker, Paid by carrier, No lumper), "Payment terms" (—, Quick pay, Net 15, Net 30, Net 45, Net 60; values "quick pay", "net 15"…), "Quick pay" ("quick-pay terms, e.g. 3% / 2 days"), checkbox "Factoring OK".
- [x] Section "Notes to the carrier": "Notes" (placeholder "What the carrier should know — dock hours, why it fits, anything the broker said"), "Expires in" (30 minutes, 1 hour, 2 hours (default), 4 hours, 8 hours, 24 hours; values 0.5/1/2/4/8/24; edit adds first option "keep current expiry").
- [x] Validation, in order: "Pick the board you found this load on." / "Origin and destination are required." / "Origin must be City, ST — e.g. Dallas, TX." / "Destination must be City, ST — e.g. Houston, TX." / "Loaded miles are required (1–4,000) — tap Estimate if you do not have them." / "Broker company is required — the carrier has to know who pays." / "Pickup date is required." / "Rate is required." / "Equipment is required — add a truck to the carrier first." / (multi) "Pick at least one carrier."
  - `cityST` :32 normalises to "City, ST" (drops country/ZIP, checks state code, title-cases all-caps/all-lower).
- [x] Payload `p`: board, board_ref, source_reference, source_link, broker, broker_mc, broker_rep, broker_phone, broker_email, origin, origin_zip, destination, destination_zip, pickup_date, pickup_window, delivery_date, delivery_window, miles, deadhead, truck_id, equipment, commodity, weight_lbs, dims{l,w,h}, pieces, load_type, hazmat, temperature, requirements[], rate, accessorials{detention_per_hr, detention_free_hours, tonu, layover_per_day, lumper_policy, payment_terms, quick_pay, factoring_ok}, notes, confidence, broker_screen, below_min_reason, expiry_hours (only when chosen).
- [x] Submit button: "Save changes" (edit) | "Post to each selected carrier" (multi) | "Post to the carrier’s board"; plus "Cancel".
- [x] Edit: `dispatcherUpdateLoad(load, p)` → `rpc('dispatcher_update_load', {p_load, p})`; toast "Post updated — the carrier sees the new version".
- [x] New: one call per picked carrier, `dispatcherPostLoad(org, p)` → `rpc('dispatcher_post_load', {p_org, p})` (`truck_id` nulled for carriers other than the one the form opened on). `availability_warning` → error toast. After each success: realtime `dwLive.send('status_change', {load})`.
  - Success toast: "Posted — it is on <carrier>’s board now" [+ " (flagged below floor)"] | "Posted — N separate posts, one on each carrier’s board" [+ " (some flagged below floor)"].
  - Partial failure (multi): "Posted for <names>. Not posted — <carrier>: <error> · …"; single: server error. Failed carriers stay picked.

### 5.2 My KPIs tab (`vKpis` :1562)
- [x] Card title ic('chart') " My KPIs"; period select (aria "Period"): "Last 7 days", "Trial window (<start> → <end>)" (only when profile has `trial_start` and `trial_end`; value = days inclusive), "Last 30 days", "Last 90 days". Default = trial window when `profile.status==='trial'`, else 30.
- [x] Call `dispatcherMyKpis(days)` → `rpc('dispatcher_my_kpis', {p_days})`. Loading "Loading…"; error box on failure.
- [x] Tiles (label ← field; "—" when null; green/orange border by rule):
  - "Bookings" ← `bookings`
  - "Delivered" ← `delivered`
  - "Cancelled / rejected" ← `cancelled` (good = 0)
  - "Loads / week / truck" ← `loads_per_week_per_truck` (hint "target ≥ 3"; good ≥ 3)
  - "Gross booked" ← money(`gross`)
  - "Gross / truck / week" ← money(`gross_per_truck_week`)
  - "Avg $/mile" ← "$" + `avg_rpm` 2 dp
  - "Deadhead" ← `deadhead_pct` + "%" (hint "deadhead miles as a share of all miles — lower is better"; good ≤ 15)
  - "On-time delivery" ← `on_time_pct` + "%" (hint "delivered within 30 min of the appointment"; good ≥ 95)
  - "Check calls / load" ← `check_calls_per_load` (hint "logged check calls per dispatched load — target ≥ 2"; good ≥ 2)
  - "RC attached" ← `rc_attach_rate` + "%" (hint "bookings with a rate confirmation on file — target 100%"; good ≥ 100)
  - "RC turnaround" ← `rc_turnaround_h` + " h" (hint "hours from logging a booking to attaching its RC")
  - "Below-floor bookings" ← `below_min_share` + "%" (hint "share of bookings under the carrier’s floor rate")
  - "Brokers used" ← `brokers_used`
  - "Trucks" ← `trucks`
- [x] Footer lines: "These are the numbers LoadBoot looks at when the trial ends and when pay is reviewed. They are computed from what you log — so log everything." / "Good trial: ≥ 3 loads/week per truck, avg $/mile above the floor, 100% RC attached, ≥ 2 check calls per load, deadhead under 15%, 0 cancellations caused by dispatch."
- [x] All values are server-computed; no client formulas.

### 5.3 Packet tab (`vPacket` :1594)
- [x] No assignment: title "Carrier packet", "No carrier assigned yet."
- [x] One card per assigned carrier. Title ic('paperclip') " <carrier|Carrier> — broker setup packet"; button ic('copy') "Copy carrier details" → clipboard, toast "Carrier details copied".
- [x] Summary block (one per line): name, "MC <mc>", "USDOT <dot>", contact_name, phone, email, home_base, then "Factoring: <company> (NOA on file — pay the factor)" | "Direct pay — payment details come from LoadBoot, not from dispatch".
- [x] Text: "Approved documents on file. Open → download → attach to the broker’s carrier-setup email. Never edit them. Bank letters, voided checks and insurance changes are never yours to send — those requests go to LoadBoot."
- [x] Documents from `assignment.documents` (no extra call), order authority, insurance, w9, noa. Labels: "Operating authority (MC certificate)", "Certificate of insurance (COI)", "W-9", "Notice of assignment (factoring)". Row: label, "<file_name> · <when created_at>", button "Open" → `signedDocumentUrl(file_path, 600)` (`shared/storage.js` :137, Supabase storage signed URL **(unsure of bucket call details)**), opens the URL; on failure the button reads "No access — ask LoadBoot".
- [x] No docs: "No approved documents yet — ask LoadBoot to send you the packet."
- [x] Missing (NOA counted only when carrier has a factoring company): "Missing from the packet: <labels> — tell LoadBoot before a broker asks."

### 5.4 Carrier work sheet (`mountCarrierFill` cf:118) — decorates the Trucks tab

> Native: built in section 3 as `screens/agent/ws-fill.tsx`; ticked after the walk-through re-check.
Mounted at `:818` as `mountCarrierFill(root, A(), {reload: load, toast})`. It adds to existing cells; it is not a separate screen.
- [x] Per assignment: `dispatcherCarrierGaps(assignmentId)` → `rpc('dispatcher_carrier_gaps', {p_assignment})` → `{fields[], phone, whatsapp, contact_name, carrier_name, dispatcher_name, drivers[], postings[], track}`. Each field: `tbl` (profile|prefs|truck), `field`, `label`, `value`, `empty`, `locked`, `core`, `kind` (bool|textarea|number|money|list|text), `options`, `why`, `source{role, by_name, at}`, `truck_id`, `unit_no`.
- [x] Failure: small line ic('alert') " Carrier work sheet unavailable right now (<message>)."
- [x] Pending suggestions: `dispatcherFieldSuggestions(assignmentId)` → `rpc('dispatcher_field_suggestions', {p_assignment})`, rows with `status==='pending'`, keyed `tbl|field|truck_id`.
- [x] Progress strip under the carrier title: ic('clipboard') " Carrier file", progress bar (answered core fields / core fields), "<open> of <total> still to ask" | ic('check') " all <total> answered".
  - Number chips: "Owner[ · <contact>]" + number + ic('phone') " Call" (tel: link → dialer; tooltip "Call the owner from your LoadBoot line") + copy button (toast "Copied <n>" / "Could not copy"); if no phone but WhatsApp: "Owner WhatsApp" (tooltip "Call the owner’s WhatsApp number from your LoadBoot line"); per driver "Driver · <name>" (tooltip "No answer from the owner? Call the driver"); none: pill "No owner phone on file — it is the first open task below; until then message the owner from Texts → WhatsApp".
- [x] Guide block ① above the profile grid: bold "Introduce yourself, then confirm the file. " + script “Hi <contact|there>, this is <dispatcher|your dispatcher> with LoadBoot Dispatch — LoadBoot has appointed me your dedicated dispatcher effective today. Do you have five minutes so I can confirm what I have on file and start finding you loads?” + "Read the MC and USDOT back digit by digit. Anything marked [ask] below: ask it and type the answer while you are on the call. Locked values were set by the carrier or LoadBoot — if the owner says one is wrong, tell LoadBoot in the Messages thread, do not argue it on the call. No answer? Try the driver, then message the owner from Texts → WhatsApp in your dock (the LoadBoot line)."
- [x] Guide ② above preferences: bold "How the owner wants to run. " + "Floor first (“the lowest all-in rate per mile you will run?”), then the target, home base and home-time rule, lanes he likes, states he avoids, notice the driver needs, radius / deadhead, weekends. Every blank is a question; every answer goes straight into the field and is saved with your name."
- [x] Guide ③ above each unit grid: bold "Confirm unit <n>. " (or "this unit") + "Trailer type and length, payload, what is on board (straps, load bars, chains, tarps, pallet jack, liftgate), where it parks when empty. One unit at a time — brokers ask exactly these."
- [x] Guide ④ above each unit's availability box when no posting exists: bold "Where is the truck now, and when is it empty? " + "Nothing posted by the carrier or the driver yet. Ask on the call and set it below — this is your daily line (status, empty at / from, must be home by, HOS, driver). " + bold "Better: the carrier posts it themselves, then it lands here automatically and you never have to ask. Tell the owner exactly this: " + 4 numbered steps: (1) "Open the LoadBoot app (carrier portal) → tap the blue “Post” button at the bottom of any screen (also: Dashboard → Availability card, or Fleet → “+ Post availability”)." (2) "Pick the truck (if more than one) → “Where the truck is / frees up”: state, then city." (3) "“Available from → until”. Every post expires 24 h after it starts — confirm it every morning, or post the backhaul the moment you are booked." (4) "“Where I want to end up”: a state / city, or Anywhere → Post. Your dispatcher and brokers see it immediately." + track line: B "Track B — nothing posted in the last 7 days: call first (steps 1–3), present today’s loads, post the same day, first booking by day 4." | A "Track A — this carrier is active: day 1 send 2–3 genuine offers (Texts → WhatsApp on the LoadBoot line, or the Messages thread), daily for 3 days regardless of reply; call on day 3 or sooner if the owner engages."
- [x] Posted block (posting for that truck, else first posting without a truck): "<The driver|The carrier|name|LoadBoot> posted this availability[ (name)] — do not ask for it again. " + live: "Confirmed <ago> · live to brokers. Work from it; your daily line below only needs touching if something changes on a call." | stale: "Last confirmed <ago> — the post is older than 24 h, so it is not live to brokers. Ask the owner to confirm it (the “Still available” tap in the app) or confirm what changed on your call."; lock pill "Driver"/"Carrier"/"LoadBoot"; cells "Truck is / frees up", "Available", "Wants to end up" (default "Anywhere"), "Equipment", "Min $/mi", "Radius", "HOS left", "Note".
- [x] Label → field map (cf:53): profile MC→mc, USDOT→dot, Contact→contact_name, Phone→phone, WhatsApp→whatsapp. prefs: Rate floor→min_rpm, Target rate→target_rpm, Home base→home_base, Home time→home_time, Preferred lanes→preferred_lanes, Avoid states→avoid_states, Equipment→preferred_equipment, Haul type→haul_types, Load size→load_size, Operating radius→operating_radius_miles, Max deadhead→max_deadhead_miles, Max weight→max_weight_lbs, Hazmat→hazmat, Team drivers→team_drivers, Weekends→weekend_ok, Round trips→round_trip_pref, Notice needed→min_notice_hours, Services→services, Likes→facility_likes, Avoids→facility_dislikes. truck: Payload→payload_lbs, Pallet positions→pallet_positions, Trailer→trailer_type, Domicile→domicile_city, Max radius→max_radius_miles, Home time→home_time, Temp control→temp_control.
- [x] Legacy profile cells ("Home base", "Carrier min $/mi", "Max deadhead", "Avoid states", "Weekends", "Factoring"): removed when empty; otherwise lock pill "Carrier · signup".
- [x] Empty server fields not printed by the grid are appended as new cells, core first.
- [x] Cell states: — native: tooltips are shown on tap (toast) and as the accessibility hint.
  - **Open** (`empty`): dashed pill "ask"; hint "Ask: <why|label>"; input by kind — bool select "Yes / No?" / "Yes" / "No"; textarea placeholder "What the owner said…"; number/money (placeholder "$ per mile" for money, else label; step 0.01 / 1; min 0); list text "comma-separated · e.g. <2 options>"; text "e.g. <a> / <b>" or label; options as autocomplete. Button "Save" (busy "Saving…"). Empty value → toast "Type the answer first". Enter submits (not textarea).
  - **Yours** (`source.role==='dispatcher'`, not locked): pill "<by_name|You> · <Mon D>"; pen button (tooltip "Correct your own entry") → same editor prefilled, button "Update".
  - **Locked** (`locked`): pill with lock icon "Carrier" (tooltip "Entered by the carrier in their portal — read-only for you") or "LoadBoot" (tooltip "Set by the LoadBoot team — read-only for you"); then either pill "Suggested · pending" (tooltip "Waiting for the carrier / LoadBoot to confirm: <new_text>[ — reason]") or pen " suggest" (tooltip "Wrong on file? Suggest the correct value — the carrier (or LoadBoot) confirms it before it changes").
- [x] Save: `dispatcherCarrierFill(assignment, tbl, field, value, truck)` → `rpc('dispatcher_carrier_fill', {p_assignment, p_tbl, p_field, p_value, p_truck})`; returns `{value, source}`. Toast "<label>[ (unit n)] saved — LoadBoot sees it as added by you"; workspace reload 4 s later (debounced). Error fallback "save failed".
- [x] Suggest editor: line "On file: <value|—> (set by the <carrier|LoadBoot team>). Suggest the correct value:"; value input; reason input (max 300, placeholder "Why? e.g. Said on call <Mon D>: no weekends"); buttons "Send suggestion" (busy "Sending…"), "Cancel". Validation toasts "Type the suggested value first", "Say why — the carrier reads this line". Call `dispatcherFieldSuggest(assignment, tbl, field, value, reason, truck)` → `rpc('dispatcher_field_suggest', {p_assignment, p_tbl, p_field, p_value, p_reason, p_truck})`. Toast "Suggested — the carrier sees it on their Home screen and in Account; LoadBoot can confirm it too". Error fallback "could not send".
- [x] Value display: arrays joined ", "; booleans "Yes"/"No"; money "$0.00".

### 5.5 Company mailbox (`mountDispatcherMail` dm:195) — Email tab
> Native (13 Dec, after the owner said bring everything as on the web): `screens/agent/ws-mail*.tsx` + `lib/agent-mail.ts`; HTML mail and the editor in react-native-webview. Untested on a device.
Mounted once by `vEmail` `:644` with `onUnread(n)` (tab badge); the instance survives tab switches. The tab exists only once a mailbox is assigned (server decides). No login; the password stays server-side.
- [x] Boot: `dmailBootstrap(accountId|null)` → `rpc('dmail_bootstrap', {p_account})` → `{enabled, reason, account{id,address,display_name,signature_html,last_sync_at,sync_problem,assigned_name}, staff_view, can_delete, counts{inbox,drafts,spam}}`.
- [x] Off states (icon mail + title + text): no_mailbox "No mailbox assigned yet" / "LoadBoot will assign you a company email address. It appears here the moment it is assigned — nothing to set up on your side."; paused "Mailbox paused" / "LoadBoot staff have paused this mailbox. Message your coordinator if you need it back."; not_active "Mailbox not available" / "Your dispatcher account is not active right now."; error "Could not load your mailbox" / message or "Try again in a moment."; default "Mailbox not available".
- [x] Timers: `dmailPoll` every 20 000 ms (skipped while hidden) → `rpc('dmail_poll', {p_account})` → counts, last_sync_at, sync_problem, latest; new mail → toast "New email" + silent list reload. Server sync every 45 000 ms (visible only) and once at boot: `dmailAct({action:'sync', account})`.
- [x] `dmailAct(body)` api:1877 = edge function `dmail` (actions sync | verify | send | mark | move | delete | attachment; attachment is fetched raw and returns a file). Fallback error "The mail service is unreachable".
- [x] Rail: button ic('pen') "Compose"; folders Inbox, Starred, Sent, Drafts, Spam, Trash (Trash only when `can_delete`); counts on Inbox, Drafts, Spam; footer: address, display name, status dot + "Synced <just now|N min ago|N h ago|N d ago|never>" or "Reconnecting…".
- [x] Top bar: search (placeholder "Search mail", 350 ms debounce → reload with `q`); icon refresh "Check for new mail" (spins while syncing; failure toast "Mail server: <error|not reachable>").
- [x] Banners: staff view "Staff view of <address> · assigned to <name> | · not assigned — anything you do here happens in the dispatcher's real mailbox."; sync problem "The mail server is not answering right now. Your email is safe — this reconnects on its own. LoadBoot staff can see the problem."
- [x] List: `dmailList({account, folder, q, before, limit: 40})` → `rpc('dmail_list', {p})` → `{rows, counts, last_sync_at}`; "Load older" when 40 rows returned (`before` = last row date). 9 skeleton rows while loading.
  - Bar: select-all checkbox; folder name or "Search results"; right "N[+] conversation(s)". With a selection: "N selected" + icon actions "Discard drafts" (drafts), "Not spam" (spam) / "Move to inbox" (trash), "Delete forever" (trash/spam, can_delete), "Delete" (other folders, can_delete), "Report spam" (inbox), "Mark as read", "Mark as unread".
  - Groups: "Today", "Yesterday", "This week", "This month", "Older" (not in search).
  - Row: checkbox, star ("Add star"/"Remove star"), avatar letter (colour hashed from email), who ("Draft" + recipients | "To: <names|(no recipient)>" | last 3 sender names, own address shown as "me"), thread count, subject or "(no subject)", " — snippet", clip icon, date (time today; "Mon D" this year; else with 2-digit year), row actions (draft: "Discard draft"; trash/spam: "Move to inbox", "Delete forever"; else "Delete", "Mark as read"/"Mark as unread").
  - Empty states: inbox "Inbox zero" / "New email lands here within a minute of arriving."; starred "No starred email" / "Star the threads you need to come back to."; sent "Nothing sent yet" / "Email you send shows up here."; drafts "No drafts" / "Anything you start writing is saved here automatically."; spam "No spam" / "Good."; trash "Trash is empty" / "Deleted email stays here until it is deleted forever."; search "No results" / "Nothing matches “<q>”."
- [x] Actions (optimistic, then `dmailAct`; on failure toast + reload): move `{action:'move', ids, to}` toasts "Moved to Trash" / "Marked as spam" / "Moved to inbox" / "Restored"; `{action:'delete', ids}` "Deleted forever"; `{action:'mark', ids, seen}`; `{action:'mark', ids:[id], starred}`; drafts `dmailDraftDiscard(id)` → `rpc('dmail_draft_discard', {p_id})`, toast "Draft discarded". Generic failure "Something went wrong".
- [x] Thread: `dmailThread(account, thread, folder)` → `rpc('dmail_thread', {p_account, p_thread, p_folder})` (folder only for trash/spam) → `messages[]`; unseen messages are marked seen. A single-message draft row opens the composer instead.
  - Bar: "Back to list"; "Delete" (can_delete) or in trash/spam "Move to inbox" + "Delete forever"; "Report spam"; "Mark as unread" (also closes).
  - Subject heading; messages collapsed except the last; head: avatar, name ("me" for own), "<email>", "to <names>[, bcc: …]" when open else snippet, date (long when open), icons "Reply", "Forward".
  - Body: HTML mail renders isolated with no scripts and remote images blocked; bar "Images are hidden to protect your privacy." + "Show images"; plain mail as text, "(empty message)" when blank. On native this needs a WebView with JavaScript off and the same content policy.
  - Attachments: chip name + size (KB/MB), tap → `dmailAct({action:'attachment', account, id, idx})` → save file; error "Could not download that file".
  - Draft card in thread: "Draft" + snippet or "(empty)" + "Continue writing".
  - Buttons under the last message (not in trash/spam): "Reply", "Reply all" (only when to+cc > 1), "Forward".
- [x] Composer (`compose` dm:394), max 2 open (toast "Finish or close a draft first"):
  - Header title = subject or "New message"; controls "Send" (phone), "Minimise", "Full screen", "Save and close".
  - Fields: "To" (chips; links "Cc", "Bcc" reveal those rows), "Cc", "Bcc", subject (placeholder "Subject"), body (placeholder "Write your message…", paste as plain text).
  - Recipient suggestions after 2 characters, 200 ms debounce: `dmailContacts(account, q)` → `rpc('dmail_contacts', {p_account, p_q})`; Enter/Tab/comma/semicolon/space adds; invalid address chip shown as bad.
  - Toolbar: "Bold", "Italic", "Underline", "Bulleted list", "Numbered list", "Insert link", "Attach files"; main button "Send"; status text "Saving…" / "Draft saved" / "Draft not saved"; "Discard draft".
  - Insert link uses `window.prompt('Link address (https://…)')` and send-without-subject uses `window.confirm('Send this message without a subject?')` — **native must replace both with sheets** (accepts only http(s)/mailto links).
  - Signature box (when the account has one): lock + "Company signature — added automatically"; read-only, added by the server.
  - Quoted text toggle "••• Show quoted text" / "Hide quoted text" (open by default on forward). Reply header "On <date>, <name> <email> wrote:"; forward header "---------- Forwarded message ----------" with From / Date / Subject / To; quoted text capped at 20 000 chars. Subject prefixes "Re: " / "Fwd: " (existing prefixes stripped).
  - Reply-all: To = sender (or original To when replying to own mail), Cc = other To+Cc, own address removed.
  - Attachments: 15 MB total per email, toast "Attachments are limited to 15 MB per email"; sent as `{name, type, b64}`.
  - Autosave 1 800 ms after the last change: `dmailDraftSave({id, account, to, cc, bcc, subject, html, text, reply_to, mode})` → `rpc('dmail_draft_save', {p})` → `{id}`.
  - Send validation toasts: "Add at least one recipient"; "“<email>” is not a valid email address".
  - Send: draft saved, composer hidden, toast "Sending…" with "Undo" for 5 s; then `dmailAct({action:'send', account, to, cc, bcc, subject, html, draft_id, reply_to, forward_of, quote_html, attachments})`; toast "Message sent"; failure reopens composer, toast "Not sent — <message|try again>" (7 s).
  - Outgoing HTML is rebuilt from an allow-list (b, strong, i, em, u, br, p, div, ul, ol, li, blockquote, a, span; links only http(s)/mailto/tel).
- [x] Keyboard shortcuts (c, /, Esc/u, r, #) are desktop-only; no native equivalent needed.
- [x] Mail times use the device locale, not Eastern (`fmtDate` dm:151) — decide whether native follows the Eastern rule.

### 5.6 Dialer / softphone (`mountDialer` dl:233, `createDialer` dl:236)
> Native (13 Dec, owner yes): `screens/agent/dialer*.tsx` + `lib/agent-dialer*.ts`; the web's own Telnyx SDK runs in a hidden react-native-webview (generated `lib/agent-telnyx-sdk.ts`), all screens native. Untested on a device.
Mounted once at `:390` after the workspace mounts. A floating dock, not a tab. Global `window.LBDialer = {call(number, ctx), open(), refresh()}`; every `tel:` link in the portal is intercepted and dialled through it (ctx from `data-name`, `data-broker`, `data-booking`, `data-load`).

**Telephony technology (decides the native package)**
- [x] Voice = **Telnyx WebRTC**, library `@telnyx/webrtc` **v2.27.10**, vendored as a local file `app/shared/vendor/telnyx-webrtc.js` (272 KB, loaded with dynamic `import()` on first connect — not from a CDN). Class `SDK.TelnyxRTC({login_token})`; signalling to `wss://rtc.telnyx.com`.
- [x] Browser APIs it depends on: `RTCPeerConnection` / `getUserMedia` (inside the SDK), an `<audio id="lbd-remote">` element for remote sound, Web Audio oscillators for DTMF and ring tones (no sound files), `navigator.locks` (one live phone per browser; second tab shows "Active in another tab"), `navigator.wakeLock` (screen on during a call), `HTMLMediaElement.setSinkId` + `enumerateDevices` (speaker / mic choice), web push (`shared/push.js`) and `Notification` for incoming calls, `navigator.clipboard`, `localStorage` (`lbd_mic`), `sessionStorage` (`lbd_nopush`).
- [x] Consequence for React Native: the web SDK cannot run as-is. A native build needs the Telnyx React Native voice SDK (or `react-native-webrtc` under the JS SDK), plus native incoming-call handling (CallKit / ConnectionService with VoIP push) to replace web push, native audio routing for Speaker, and a keep-awake / proximity module. Package choice is **(unsure)** — nothing in the repo names one.
- [x] Login token: `dialerToken()` → edge function `telnyx-token` body `{}` → `{token}` (API key never reaches the client). After ready: `dialerClaimWaiting()` → `telnyx-token` body `{claim:true}` → `{claimed}` (picks up a caller still ringing after a push).
- [x] SDK events used: `telnyx.ready`, `telnyx.error`, `telnyx.socket.close`, `telnyx.socket.error`, `telnyx.notification` (`callUpdate`, `userMediaError`). Call methods: `client.newCall({destinationNumber, callerNumber, callerName:'LoadBoot', clientState, audio:true, video:false, micId})`, `answer`, `hangup`, `muteAudio`/`unmuteAudio`, `hold`/`unhold`, `dtmf`. Call states treated as live: new, trying, requesting, recovering, ringing, answering, early, active, held; ended on hangup/destroy/purge.
- [x] Reconnect: backoff 2 s × 2^n, max 30 s; also on `online` and when the app becomes visible. Heartbeat `dialerHeartbeat()` → `rpc('dialer_heartbeat', {})` every 60 000 ms while ready. Bootstrap + SMS threads + WhatsApp inbox refresh every 45 000 ms (visible, no call).
- [x] A second inbound call during a call is declined automatically (goes to voicemail).

**When it shows**
- [x] `dialerBootstrap()` → `rpc('dialer_bootstrap', {})` → `{enabled, reason, line{number, forward_number, wa_alert}, calls[], callbacks[], today{calls, connected, talk_sec, missed}, record_calls}`. Nothing is drawn when there is no bootstrap or `reason` is `off` / `not_active`.
- [x] Closed state = pill button (aria "Open phone"): top line = caller name/number during a call, else own number, else "Phone"; second line "Incoming call" / "On call" / "Calling…" / connection label / "No line yet"; badge = callbacks + unread texts (SMS + WhatsApp).
- [x] Connection labels: "Ready", "Connecting…", "Reconnecting…", "Not connected", "Active in another tab", "Idle", "Accept the Phone Terms to connect".

**Open panel**
- [x] Header: own number (or "LoadBoot Phone") + connection label (or "No line assigned"); icons "Copy my number" (toast "Number copied — give this to brokers and load boards."), "How to use the phone" (?), "Phone settings", "Minimise phone".
- [x] Notes: no line "Your dedicated LoadBoot number has not been assigned yet. LoadBoot staff assign it from the Command Center — you will be able to call as soon as it is set."; other tab "The phone is active in another tab. " + "Use it here"; alerts off "Turn on call alerts so a call reaches you when this tab is in the background. " + "Turn on" (toast "Call alerts are on." / error or "Could not turn on alerts."); connection error message; mic "Microphone blocked — allow it in the browser address bar, then try again."
- [x] Stats row (from `today`): "Calls", "Connected", "Talk" (`talk_sec` as Ns / N min / Nh Nm), "Missed".
- [x] Tabs: "Keypad", "Recent", "Texts", "Callbacks" (badges: callbacks count; unread SMS). No line: "No phone line yet."
- [x] View priority: Terms gate → Settings → "Why this call?" → live call → "From this call" → after-call wrap → guide → tabs.
- [x] Guide (`dialer-guide.js`, auto once per device, then the ? button) — content **(unsure, not read)**.

**Phone Terms gate (`vTerms` dl:344)**
- [x] `rpc('dialer_terms_status')` → `{ok, version, required, accepted, title, points[{t,b}], consent}`. Title default "LoadBoot Phone Terms"; "Version <n> · read once, then your line connects"; numbered points; checkbox text default "I have read and accept the LoadBoot Phone Terms."; button "Accept and connect my phone" (busy "Saving…").
- [x] Accept: `rpc('dialer_terms_accept', {p_version, p_device})` (device = user agent, 300 chars). Failure toast "Could not save your acceptance — try again."

**Keypad (`vKeypad` dl:660)**
- [x] Input placeholder "Enter or paste a number", formats as (xxx) xxx-xxxx; backspace "Delete last digit"; 12 keys with letters (2 ABC … 9 WXYZ, 0 +); each key plays its DTMF tone; button ic('phone') "Call" (enabled at ≥10 digits, not blocked, connection ready).
- [x] Lookup at ≥10 digits: `dialerLookup(number)` → `rpc('dialer_lookup', {p_number})` → `{match{contact_name, mc, new_authority_ok, kind}, count, last{outcome}, blocked, e164, carrier_call}`.
- [x] Match line: "Type or paste any number from DAT, 123Loadboard, an email…" / "Keep typing — 10 digits for a US number." / blocked message / "<name> · MC n · N call(s) · last: <outcome> · no new MCs" / "Called N× before · last: <outcome>" / "New number — you can save it to your broker book after the call."
- [x] Carrier tag: "Callback — no reason needed" | "Intro done · urgent reasons only" | "Your intro call[ · <last intro text>]".

**"Why this call?" (`vAsk` dl:636)** — before calling an assigned carrier unless `carrier_call.callback_ok`
- [x] Header "Why this call?" + "<carrier> · <number>"; rule text from server (`cc.rule`); reason list from server (`cc.reasons[{code, label, hint, urgent, allowed, offpolicy}]`); sub-labels "Done <Mon D>" (intro already done), "Refused after the intro — use the thread", "Outside the rule — allowed, but counted", "Urgent", or hint.
- [x] Note input (max 300): placeholder "What is urgent? (the carrier sees this in the thread)" or "Note (optional)". Buttons "Call" / "Call — urgent", "Cancel". Toast "Pick a reason for this call."
- [x] Reason goes into the call context as `reason`, `reason_note`. Server may also answer `code:'reason_required'` and re-open this sheet.

**Placing a call (`dial` dl:430)**
- [x] Guards (toasts): "Finish the current call first." / "The phone is not available on your account yet." / "The phone is active in another tab." / "Phone is still connecting — try again in a moment."
- [x] `dialerCallStart({to, source, contact_name, broker_contact_id, booking_id, load_id, reason, reason_note})` → `rpc('dialer_call_start', {p})` → `{id, to, from, client_state, contact_name, match}`; failure toast server error or "Could not start the call."; SDK failure "Could not place the call: <message>". Sources seen: keypad, click, history, callback, texts.
- [x] Progress reports: `dialerCallUpdate(id, {state, call_control_id, session_id, leg_id, cause, sip_code, by_me})` → `rpc('dialer_call_update', {p_id, p})` with state ringing / active / hangup.

**Live call (`vCall` dl:674)**
- [x] Avatar initial; name or number or "Unknown caller"; status "Incoming call" / "Calling…" / "Ringing…" / "On hold" / running timer m:ss; "REC" badge when `record_calls`; context "MC <n> · last load <lane> · last outcome <x>".
- [x] Incoming: buttons "Decline", "Answer"; ring tone; screen-reader text "Incoming call"; browser title flashes "📞 Incoming call…"; system notification "Incoming call — LoadBoot" with the number or "Unknown caller". Answer failure toast "Could not answer: <message>".
- [x] In call: "Mute"/"Unmute", "Keypad" (DTMF pad, replaces notes), "Hold"/"Resume", "Speaker"; notes label "Call notes (saved with the call)" placeholder "Rate, pickup, reference #, who you spoke to…"; "End call". Mute/Keypad/Hold disabled until connected.
- [x] Speaker toasts (web limits): "This browser does not let a web page switch the speaker. Use the phone’s volume keys, or a headset." / "Only one audio output is available on this device." / "Sound: <label>" / "Could not switch the speaker: <message>".

**After-call wrap (`vWrap` dl:702)** — after any answered call or any outbound call
- [x] Header name/number + "Talked m:ss" | "Not connected".
- [x] "How did it go?" chips (value → label): booked "Booked", quoted "Quoted", load gone "Load gone", rate too low "Rate too low", no new MC "No new MC", setup pending "Setup pending", voicemail left "Left voicemail", check call "Check call / driver update", no answer "No answer", wrong number "Wrong number", other "Other". Unanswered outbound preselects "no answer".
- [x] "Notes" (placeholder "Rate quoted, load details, next step…"); "Remind me to call back": "No", "15 min", "1 hour", "3 hours", "Tomorrow" (0/15/60/180/1440 min).
- [x] Unknown number only: checkbox "Save this number to my broker book" → inputs "Broker company *", "Rep name".
- [x] Buttons "Skip", "Save call". `dialerCallTag(id, {outcome, note, save_broker, broker, rep, callback_at})` → `rpc('dialer_call_tag', {p_id, p})`; toasts "Call saved" / server error / "Could not save the call note.". Skip with nothing entered sends nothing.
- [x] A carrier call saved with a note opens "From this call".

**"From this call" (`vCallFields` dl:546)** — field candidates from the call note + transcript
- [x] Calls: `dispatcherCallFieldsRequest(callId)` → `rpc('dispatcher_call_fields_request', {p_call})`; `dispatcherCallFields(callId)` → `rpc('dispatcher_call_fields', {p_call})` → `{job{status,error}, candidates[], has_note, has_transcript}`; re-polled every 3 000 ms while job is queued/running.
- [x] Buttons "‹ Back", "Suggest fields from this call" / "Read again"; heading "From this call".
- [x] Status text: "Asking the brain to read the call…" / "Loading…" / "Reading the note + transcript…" / "N candidate(s) — nothing is saved until you click" / "Nothing was said clearly enough — no candidates" / "Could not read the call (<status>: <error>)" / "Not read yet." Warning "No note and no transcript on this call yet — add a note (Save call) first."
- [x] Candidate row: checkbox (include in Save all), label [+ " (unit n)"], pill empty / locked / yours / final status, value, quote “…” [— note], where-line: "Empty on file → Save fills it in as you." | "On file: <x> (set by the carrier|LoadBoot team) → Save sends a suggestion; the carrier confirms it." | "On file: <x> (yours) → Save overwrites your entry."; buttons "Save", "Edit"/"Undo", "Skip"; bottom "Save all checked" when >1 open.
- [x] `dispatcherCallFieldApply(candidateId, action, value)` → `rpc('dispatcher_call_field_apply', {p_candidate, p_action, p_value})` (action save | skip). Toasts "<label> saved" / "<label> — suggested; the carrier confirms it" / "Skipped" / "Could not save."

**Recent (`vRecent` dl:732)**
- [x] `dialerHistory(80, null, q)` → `rpc('dialer_history', {p_limit, p_before, p_q})`; search placeholder "Search name, number or note" (350 ms). Empty "No calls yet. Your call log builds itself as you dial." / "No calls match that search."
- [x] Row: direction icon (missed / inbound / outbound), name or number, sub "number · ago · m:ss or status · “note”"; status words Missed, Voicemail, "Went to Riley", Busy, "No answer", Canceled, Failed; outcome pill or "Tag" button (answered, untagged → wrap sheet); "Fields" (carrier call, answered); play/pause recording; text icon; call icon.
- [x] Recording: `dialerRecordingBlob(callId)` → edge function `telnyx-recording` body `{call_id}` → MP3; one at a time; toast "Recording is not ready yet — try again in a minute."

**Callbacks (`vCallbacks` dl:1010)** — from `boot.callbacks`
- [x] Empty "Nothing waiting. Missed calls, voicemails and the reminders you set land here."
- [x] Row: name/number; scheduled → "Due now" | "Due <Mon D, h:mm> ET"; else "Missed call" / "Left a voicemail" / "Riley took the call" / "Riley promised a call back" + " · ago"; note; voicemail play; ✓ "Mark done"; button "Call back".
- [x] `dialerCallbackSet(id, 'done')` → `rpc('dialer_callback_set', {p_id, p_status})`.

**Texts tab (`vTexts` dl:958)** — two channels: "Texts" (SMS) and "WhatsApp", each with unread badge; "Full screen" / "Shrink"
- [x] SMS list: `dialerSmsThreads()` → `rpc('dialer_sms_threads', {})` → `{enabled, role, threads[], unassigned[], unread}`.
  - Not enabled note: "Text messaging switches on once LoadBoot’s carrier registration (10DLC) is approved. Texts people send you still arrive here."
  - Dispatcher note: "Texts from your carriers and their drivers land here. Brokers and unknown numbers go to Command Center, who can hand a conversation to you." (Staff role instead gets an input "Text a number (Command Center only)…"; toast "Enter a 10-digit US number.")
  - Sections "Your carriers · waiting · N" (rows with "Take it") and "Yours"; row: name/number, "You: " prefix, last text or "[picture]", ago, unread badge. Empty "No texts yet. Your carriers and their drivers reach you here, one thread each."
  - Take: `dialerSmsClaim(id)` → `rpc('dialer_sms_claim', {p_id})`; failure "Could not take that conversation."
- [x] SMS thread: `dialerSmsThread(number)` → `rpc('dialer_sms_thread', {p_number, p_before})` → `{thread{id, contact_name, owner_user_id, opted_out, broker_blocked}, messages[], match, compose{prefix, suffix, first}, opted_out}`; refresh every 8 000 ms while open.
  - Header: back, name + number (or "Text message"), call icon. Unowned: "Nobody has taken this carrier’s conversation yet. " + "Take it".
  - Bubbles: body or "[picture]", ago, status "Sending…" / "Sent" / "Delivered" / "Not sent — <error>"; quoted reply chip ("Original message not available" when missing); reply by double-tap, long-press menu ("↩ Reply", "Copy" → toast "Copied"/"Could not copy") or swipe right; reply strip "Replying to <who>". Empty "No messages yet." / "Loading…".
  - Blocks instead of composer: opted out "This number replied STOP. It cannot be texted until it sends START."; broker "Broker texting not enabled yet." + " Brokers can be texted once LoadBoot’s broker messaging campaign is approved. Call or email them for now."; no consent → consent sheet.
  - Quick texts (chips, truncated at 32 chars): "Hi, this is LoadBoot dispatch following up on our call." / "Please send the rate confirmation when you can. Thank you!" / "Can you share the pickup number and address?" / "Driver is on the way — I will send an ETA shortly." / "Delivered. Please confirm and send the signed POD. Thank you!"
  - Composer: placeholder "Write a text… (Shift+Enter = new line)", max 1000; send icon. Preview of the exact outgoing text: prefix "LoadBoot: " + body + suffix " Reply STOP to opt out." (prefix dropped if body starts with "LoadBoot"; suffix dropped if already present); meter "N segment(s) · len/cap (GSM-7, 160/153)" | "(Unicode, 70/67)" + " · first text to this number carries the full disclosure"; idle text "What goes out, word for word".
  - Send: `dialerSmsSend(to, body, {thread_id, reply_to})` → edge function `telnyx-sms` body `{to, body, thread_id, reply_to}`; failure "Could not send that text."
- [x] SMS consent sheet (`vConsent` dl:792): `dialerSmsConsentState(number)` → `rpc('dialer_sms_consent_state', {p:{number}})` → `{consented, script}`.
  - Loading "Checking whether this number agreed to texts…"
  - Text: bold "You cannot text this number yet." + " There is no record that they agreed to receive texts from LoadBoot. A number taken from a load board, a rate confirmation or an email signature is not permission — texting it can get the LoadBoot number blocked and the messaging campaign shut down."
  - Two choices: "They said yes on a call" (verbal) → "Read this out, word for word, and only continue if they say yes:" + server script; input "Which call? e.g. call with Dan, 21 Sep 3:10pm"; button "They said yes — let me text them". "Their greeting says to text" (published_cta) → "Only if their own recorded greeting, IVR or website tells people to text this number. Quote it exactly — "I think they said so" is not evidence."; input 'Quote it, e.g. "or text us at this number"'; button "Log this and let me text them". Busy "Saving…".
  - Validation toasts: "Say which call they agreed on." / "Quote what their greeting or site actually says."
  - Save: `dialerSmsConsentRecord({number, method, evidence, contact_name})` → `rpc('dialer_sms_consent_record', {p})`; failure "Could not record that."
  - Expandable "They did not pick up — what now?" with three texts: "A call is not a text, so there is nothing stopping you calling again or leaving a voicemail. Ask them to text YOU back on this line — the moment they do, that is their permission and this thread opens by itself." / voicemail script "Hi, this is LoadBoot dispatch calling about your load. You can call me back on this number, or if it is easier just text this same number and I will send you the details straight away. Thanks." / "Email works too — email is not covered by these rules. Texting a broker needs its own approved opt-in first."
- [x] WhatsApp channel lives in `app/shared/dialer-wa.js` (760 lines) — **(unsure, not read)**. Wrappers passed to it: `waInbox` `rpc('wa_inbox')`, `waThread` `rpc('wa_thread', {p_id, p_before})`, `waClaim` `rpc('wa_claim', {p_id})`, `waStart` `rpc('wa_start', {p_number, p_contact_name})`, `waSend`, `waMediaBlob`, `waUploadMedia` (last three are functions at api:1797-1842, targets **unsure**).

**Settings (`vSettings` dl:1062)**
- [x] "← Back to dialer"; "Microphone" select ("System default" + devices, saved in `lbd_mic`); tip "Use a headset. Laptop speakers echo and brokers hear it."
- [x] Call alerts: on "Call alerts are ON for this device — you get a notification for incoming and missed calls even when LoadBoot is closed."; off → button "Turn on call alerts on this device" (`enablePush('Dispatcher phone')`, toast "Call alerts are on for this device." / "Could not turn on alerts."); unsupported "This browser cannot show call alerts. On iPhone: Share → Add to Home Screen, then open LoadBoot from the icon."
- [x] "Ring my mobile when I do not answer here": input "US mobile, e.g. (214) 555-0123" + "Save" → `dialerForwardSet(number)` → `rpc('dialer_forward_set', {p_number})`; toasts "Unanswered calls will ring <n>." / "Mobile forwarding is off." / "Could not save that number."; help "US or Canada numbers only. Leave empty to turn it off — calls then go straight to the backup line / voicemail."
- [x] "WhatsApp call alerts": state line — "Incoming and missed calls are sent to your WhatsApp, even when you are signed out." / "WhatsApp call alerts are switched off for everyone right now." / "OFF — you get no WhatsApp message for calls." / "No WhatsApp number yet — add yours below (with the country code)." / "ON — <n> gets a message for every incoming call | gets a message when a call rings while you are not in LoadBoot, and one for every missed call (with Riley’s summary when she answered)."; input "WhatsApp with country code, e.g. +91 98765 43210" + "Save"; "Leave empty to use the phone on your profile. " + "Turn WhatsApp alerts off" / "Turn alerts back on". Call `dialerWaAlertSet(number, on)` → `rpc('dialer_wa_alert_set', {p_number, p_on})`; toasts "WhatsApp call alerts are off." / "Call alerts go to <n> on WhatsApp." / "Saved — but there is no usable number yet." / "Could not save that number."
- [x] "Reconnect phone", "Done".

**Other behaviour**
- [x] Leaving the page during a live call is blocked by a browser warning; the line is torn down on page hide and on sign-out.
- [x] While a call, wrap or "From this call" is open, `window.__lbBusy()` is true (silent app updates wait).
- [x] Hover tooltips (`TIPS` dl:1188) are desktop-only.

### 5.7 Not verified
- `signedDocumentUrl` internals (`shared/storage.js` :137) and `money` / `num` / `when` / `whenDay` / `dwDay` / `ago` formatters in the workspace — used, not read here.
- `roadMiles` / `ROAD_FACTOR` (`shared/usGeo.js`) — only the one-line wrapper was read.
- `introLastText` (`shared/dispatcher-rules.js`) — not read.
- `fmcsaVerify` response shape — only the fields the form reads are listed.
- `dmail.js` CSS (dm:45-142) and icon set (dm:15-44) — not read; layout breakpoints unknown.
- `dialer.js` CSS (dl:99-232) and SVG set — not read. `dialer-guide.js` (99 lines) and `dialer-wa.js` (760 lines) — not read; the WhatsApp channel and the in-phone guide need their own pass.
- `waSend`, `waMediaBlob`, `waUploadMedia` targets (api:1797-1842) — not read.
- Which React Native telephony package to use — not stated anywhere in the repo; `mobile/` has no Telnyx/WebRTC reference.
- Server field lists for `dispatcher_board`, `dispatcher_my_posts`, `dialer_bootstrap` are inferred from what the screens read, not from SQL.
- Whether the mobile `shared/push.js` path exists for call alerts — not checked.
