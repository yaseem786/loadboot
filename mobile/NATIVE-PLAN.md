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

**Step 2 — finish the carrier portal (3 roles), Android and iPhone together.** In this order:
1. Carrier owner: 2.15 Market Rates → 2.16 Support → 2.17 Safety → 2.18 Alerts → 0.5 Set a new password →
   0.9 driver invite → the open small items (boot spinner, push tap opens the item, Fleet driver page, Finance buttons,
   nested-button warning) → run every carrier-owner screen against staging with the real login.
2. Driver: 2.19 driver-mode screens (Today, Me, Earnings, Documents, Fleet read-only) + what the server narrows.
3. "I own & drive": the same screens with the owner-operator login; fix what differs.
4. Background GPS, camera and notifications checked on both phones (itel A60s + iPhone).
Checklist: `CARRIER-PORTAL-CHECKLIST.md`. Each screen is checked on the browser preview while built; from Step 1 on, each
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
