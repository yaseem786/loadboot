# Native app — the order of work (Android + iPhone)

Set 3 Dec 2026. The owner's words: both an Android and an iPhone app, native like InDrive / Uber; everything comes from
the existing app; one portal at a time is copied 100%, then he goes through that portal A to Z once, then the next
portal. He left the order to Claude ("ab khud bna lo tarteeb"). He has an iPhone and a paid Apple Developer account.

One codebase (Expo, `mobile/`) builds both apps. A screen is written once; the iPhone gets it in the same build.

## The order

**Step 1 — iPhone setup (next session, once).** Before more screens, so iPhone-only problems show up now and not after
30 screens.
- In the repo: iOS build profiles in `eas.json` (staging, like the Android ones); in `app.json` the iPhone permission
  texts (location while using + always, camera, photos) and background location + notifications. Check every option
  against the Expo docs, not from memory.
- On his laptop, one step at a time: `eas device:create` (registers his iPhone), then the iOS dev build. Apple sign-in
  and 2FA are his; Claude prepares the exact commands and values only.
- Push on iPhone needs an Apple push key (APNs) — made through EAS credentials, with him.
- Done when: the LoadBoot Dev app opens on his iPhone, signs in to staging, and the screens built so far work there.
- Repo part done 3 Dec 2026 (checked against the installed SDK 58 plugin code and `npx expo config --type introspect`):
  `eas.json` development + preview have `ios.simulator: false` (real iPhone, ad hoc, staging env); Info.plist gets
  LoadBoot texts for location (when in use, always, precise), camera, photo library (pick + save), Face ID key removed
  (unused), `UIBackgroundModes` = location + fetch, `aps-environment` entitlement (push capability is switched on at
  Apple by `eas build` from it), `ITSAppUsesNonExemptEncryption = false` (HTTPS only).
- Push decision: at `eas build`'s "Set up Push Notifications?" answer **No** for now. Our server talks to APNs itself
  (`push-worker` / `push-send`, secrets `APNS_*`), so it needs the .p8 file, and Apple lets that file be downloaded only
  once — a key EAS generates stays inside EAS. Later sub-step, with him: create the key at developer.apple.com → Keys,
  keep the .p8, give it to EAS ("Use an existing push key") and to staging secrets (`APNS_BUNDLE_ID=com.loadboot.app.dev`,
  `APNS_ENV=sandbox` — a development build is signed with the development APNs entitlement), then add the iPhone branch
  in `src/lib/push.ts` (`apns:<token>`). JS only; no rebuild.

**Step 2 — finish the carrier portal (3 roles), Android and iPhone together.** In this order:
1. Carrier owner: 2.15 Market Rates → 2.16 Support → 2.17 Safety → 2.18 Alerts → 0.5 Set a new password →
   0.9 driver invite → the open small items (boot spinner, push tap opens the item, Fleet driver page, Finance buttons,
   nested-button warning) → run every carrier-owner screen against staging with the real login.
2. Driver: 2.19 driver-mode screens (Today, Me, Earnings, Documents, Fleet read-only) + what the server narrows.
   **Done 4 Dec 2026** in the preview (+ heartbeat and the live permission channel); not yet on a phone — see the checklist.
3. "I own & drive": the same screens with the owner-operator login; fix what differs. **4 Dec 2026:** the web has no
   separate screens for it (owner portal + role card + "I'm driving this load myself", all native); left: walk it on a phone.
4. Background GPS, camera and notifications checked on both phones (itel A60s + iPhone).
   **4 Dec 2026, repo part:** iPhone push branch written (`src/lib/push.ts` saves `apns:<token>`, label "iPhone app";
   Settings + Account push rows now show on iPhone too; a tapped iPhone push reads `url` from `trigger.payload` — checked in the
   installed expo-notifications 58 source: a raw APNs push leaves `content.data` empty). Trip start refuses "Approximate" /
   Precise-off location (check-ins could never fire). iOS background GPS: expo-location 58 starts the task with "While using"
   permission (blue pill, `allowsBackgroundLocationUpdates`) — "Always" is not asked; whether it survives a swipe-away on the
   iPhone is what the phone test must show. Left, with the owner: (a) iPhone trip walk with the app in the background,
   (b) camera on both phones (6 Dec 2026: Scan to PDF builds the PDF on the itel; the owner then asked for the PDF to go
   straight into a document row or a trip — built on web + native the same day and passed on the itel, see the
   checklist's Documents entry; the iPhone camera run is still open), (c) Apple push key (.p8) → staging `APNS_*` secrets — **7 Dec 2026: key `LoadBoot APNs` made at developer.apple.com, the owner set all 5 on staging** (`APNS_BUNDLE_ID=com.loadboot.app.dev`, `APNS_ENV=sandbox`; the installed expo-notifications 58.1.10 plugin writes `aps-environment=development`, so sandbox is right). **Corrected 7 Dec 2026 (night), proven on the iPhone:** sandbox is WRONG for the EAS dev build - it is ad hoc signed, so its token belongs to Apple's production server. Test push 43/44 with `APNS_ENV=sandbox`: `apns BadDeviceToken` (token pruned); `push-worker` v15 on staging now writes Apple's reason on the receipt and gives BadDeviceToken one try on the other server → push 45 sent, log `[apns] delivered by the other server: production`. The `apns:` row is saved by Settings → Push notifications → Turn on (the app does not ask by itself). Left: owner confirms the banner + tap → Documents; `push-send` (staff broadcast) still tries one server only; prod worker not yet updated; staging `APNS_ENV` can be set to `production` to save the extra try. Not yet proven: no `apns:` row on staging yet — the iPhone (back 8 Dec) must sign in, Allow notifications, then a test push; a `[push] not registered …` line in Metro means the token failed. EAS was skipped (our server talks to APNs itself; my reading, not checked in the Expo docs, is that EAS's key only serves Expo's push service), (d) Firebase: the project and
   `mobile/google-services.json` exist (3 Dec); still to confirm: `FCM_SERVICE_ACCOUNT` on staging + an Android build made after 3 Dec, (e) push-worker / push-send deployed on staging.
   Staging test trip: `caa7e45c-8485-4ed0-a69b-1904ddaf7718` (TRUCKING ENTERPRISE INC, planned, TEST-1).
   **6 Dec 2026:** Android push works end to end on staging: push-worker/push-send are deployed (3 Dec), the itel's `fcm:` token
   (carrier-owner@lb.test) was saved on 3 Dec, and test push_outbox id 3 went out (`sent 1, failed 0`) and showed on the phone.
   Tapping it with Metro off opened the dev launcher (normal for a dev build). **Tap → Documents passed 6 Dec 2026** (itel, signed in,
   Metro on, app in background): push_outbox id 11, url `/app/carrier/#documents/bank_check`, sent 1/failed 0 → Documents opened on
   the Bank check row. Owner said yes (6 Dec) to a "tracking stopped" push: an active trip with no location for 10 minutes → the driver
   gets "open LoadBoot", and the dispatcher sees how long ago the last location came. **Built on staging 6 Dec 2026**
   (`migrations/bl_drv_0626_tracking_stall_push.sql`, cron `lb-tracking-stall` every 2 min, `app_private.cron_tracking_stall()`):
   phone-tracked trip (driver_app/owner_app, consent on, planned/dispatched/in_transit — 'planned' added after the owner's itel test: "I am on my way" leaves the trip planned until the pickup geofence), no location 10 min → push to the phone that
   went quiet ("LoadBoot: trip tracking stopped", opens My loads) + push and in-app notice to the carrier's other members
   ("Tracking stopped: <driver> — Last location N min ago", says "give them a call" if the driver has no push device). Once per
   gap (`trips.tracking_stall_at`); skips ELD/manual, gaps > 3 h, and trips whose phone left the receiver. 9 cases tested in a
   rolled-back block. **Phone test passed 6 Dec 2026** (itel, carrier-owner@lb.test, "I am on my way" then GPS off: push
   at 10 min, push_outbox id 9 sent 1/failed 0, tap opened My loads). Dispatcher side, same day: an 11-min gap was staged on Marcus Reed's trip
   `af8118e5` (driver@lb.test, no push device) → push_outbox id 10 "Tracking stopped: Marcus Reed … give them a call" sent
   1/failed 0 to carrier-owner@lb.test's itel + the in-app notice; the trip and its location row were put back afterwards. **On prod 6 Dec 2026 with his yes** (same file; function body equal
   to staging apart from comments; anon SECURITY DEFINER still 36, names unchanged). The 45-min `cron_tracking_blackout` (broker + staff) is unchanged.
**6 Dec 2026 (night): every notice pushes** — `migrations/bl_comm_0628_push_everywhere.sql` (staging + prod, owner's yes): every bell
notice and every email (not marketing / promo / staff) also goes to the person's phone; one push per event (3-min dedupe), the
person's push-off and `email_catalog.push_enabled` win, keys that push on their own are skipped (`push_auto_skip`). 5 test pushes
reached the itel. **Logo on each Android notification (6 Dec 2026, done on staging):** chat style like Claude's, LoadBoot logo on
the left. No Notifee: a local Expo module `mobile/modules/lb-push` (its README says how) draws a data-only FCM message
natively; `_shared/fcm.ts` sends data-only only to rows with `p256dh='fcm2'` (saved only by a build that has the module), every
other phone keeps the old `notification` payload. Dev build a06fde75 on the itel, staging: push_outbox 19 (open) and 20
(background) PASS; 21/22 (app swiped) did NOT arrive, and the A/B 24 (OLD payload, swiped) did not either → not our code:
itel HiOS blocks a swiped app from waking. After the owner set LoadBoot dev → Battery "No restrictions" / auto-start on, 25
(swiped) arrived with the logo. Transsion/Xiaomi-type phones will need that setting: the one-time **Auto-start card** (dashboard + driver Today, `src/screens/dash/autostart.tsx`, `lb-push` `openAutoStart()`, test button = `cc_push_test_me`, `bl_comm_0630` on staging 6 Dec 2026, prod not yet) is built; it needs a new EAS dev build and the itel test, the itel's Phone Master component was confirmed by the owner's `dumpsys` the same day. **Passed 7 Dec 2026 on the itel A60s (staging):** EAS dev build `4fb9621c` compiled LbPush v3 first time (no Kotlin error). On open the app checked in (`app_devices`: native_version 3, can_ack, battery unrestricted, bucket 5, needs_fix false — so no Auto-start card, as designed). App swiped away, `cc_push_test_me(0)` → push_outbox 42 sent 15:10:43 UTC via `fcm2`; receipt `received` 15:10:52 with `fg:false`, `shown:true`, logo shown once; tap opened the Dashboard and `opened` arrived 15:14:18. Not yet seen: a phone that misses a push (needs_fix → card), iPhone.
`push-worker` v6 + `push-send` v20 on staging; **prod 6 Dec 2026 with his yes: `push-worker` v9, `push-send` v24** (prod had no
`fcm:`/`apns:` rows, so nothing changed for web push; a kick returned `{ok:true,rows:0}`). Found while checking: prod `push_outbox`
holds only ids 1-10 (15-22 Oct 2026), all failed after 5 tries with no result, none ever sent; logs of that time are gone. A real
prod send to the owner's OWN account is still to do. **Found 6 Dec 2026 (night, read-only):** on prod no email has become a push since `bl_comm_0628` (15:39 UTC): `sys_email` calls `app_private.notif_url_for`, which exists only on staging (`bl_notif_0305` never ran on prod); the error is swallowed. 3 live emails to push-registered people after 15:39, `push_outbox` sequence still 10. Fixed on prod the same night with his yes: `migrations/bl_comm_0631_prod_notif_url_for.sql` (that one function only, definition md5 equal to staging, anon SECURITY DEFINER still 36, names unchanged). The first real email to a push-registered person after that shows whether prod's worker delivers. Prod also lacks 22 other staging-only functions (rest of `bl_notif_0305`, notif sweeps, outreach open tracking, …): a separate decision. `cc_push_drop_endpoint` does not exist on prod (prune is a no-op there). iPhone shows the app icon per
notification by itself. CC → Email catalog `push_enabled` switch: done (`bl_comm_0629`, staging + prod).
Checklist: `CARRIER-PORTAL-CHECKLIST.md`. Step 3 walk-through list: `A-TO-Z-CARRIER.md` (6 Dec 2026). Each screen is checked on the browser preview while built; from Step 1 on, each
finished block is also opened on the iPhone.

**Step 3 — owner's A-to-Z of the carrier portal.** Claude hands him one walk-through list (every screen, per role,
which login). He goes through it once on both phones. His list of fixes is done before anything new.

**Step 4 — the next portals, one at a time, same loop** (copy 100% → his A-to-Z → fixes):
Partner (brokers / shippers, `app/partner/`) → Agent (`app/agent/`) → Investor (`app/investor/`) → Developer
(`app/developer/`). The Command Center is not in the native app (owner, 2 Dec 2026).

**Store launch.** When to publish is his decision, at the earliest after Step 3. Then: Play Store (the native app
replaces the old wrapper app) and App Store (new; Apple review wants a demo login and a written reason for background
location). Decide then: the release ids. The test builds use `com.loadboot.app.dev`; the repo elsewhere names
`com.loadboot.app`. If that is the old Play wrapper's id, the native app must use it so existing installs update instead
of a second app appearing — check before the first store build.
- Email links into the app (reset password, driver invite, new-account confirmation): staging uses the custom scheme
  `loadboot://` (Redirect URLs `loadboot://**`). Any app can claim a custom scheme, so a link's sign-in token could reach
  another app on the phone — acceptable for staging test data, NOT for prod. For prod: Android App Links + iOS universal
  links on `https://loadboot.com/...` (`assetlinks.json` + `apple-app-site-association` with the release app id and signing
  certificate; `intentFilters` / `associatedDomains` in app.json), Redirect URLs listing those exact https paths, and
  `RESET_URL` / `CONFIRM_URL` / the invite link switched to them. Only the verified app can open a verified link.
