# lb-push — LoadBoot logo on every Android push (6 Dec 2026)

Android only. A local Expo module (autolinked from `mobile/modules/`), no extra npm package.

- `LbMessagingService` takes FCM from expo-notifications (its service has `priority="-1"`, ours the default 0)
  and extends it, so tokens and every other message still go to expo.
- A **data-only** message with `lb_style = "chat"` is drawn natively by `LbChat`: MessagingStyle, sender
  "LoadBoot" with the logo (`res/drawable-nodpi/lb_push_avatar.png`, made from `assets/images/icon.png`),
  title in bold, text under it, a long-lived "LoadBoot" shortcut so Android 11+ treats it as a conversation.
  Works with the app closed: no JS starts.
- A tap uses expo-notifications' own response intent, so `onPushTap` in `src/lib/push.ts` opens the page
  from `trigger.remoteMessage.data.url` exactly as before.
- Never send `title` / `message` data keys to these phones: expo-notifications would draw them a second time.

Rollout without lost pushes: the JS saves the phone with `p256dh = 'fcm2'` only when this native module is in
the build (`requireOptionalNativeModule('LbPush')`). `push-worker` / `push-send` send data-only to `fcm2` rows
and the old `notification` payload to everything else (`supabase/functions/_shared/fcm.ts`).

Check on a phone after a new build: app closed, in the background, and open — one notification each time,
logo on the left, tap opens the right page.

Tested 6 Dec 2026 on the itel A60s (staging, push_outbox 19-25): open, background and swiped all show the logo once.
With the app swiped, the itel (HiOS) delivered NO push at all — old payload included — until LoadBoot dev → Battery
"No restrictions" / auto-start was allowed. That is the phone, not this module; such phones need that setting.

## Auto-start card (6 Dec 2026) — superseded by the next section

Because of the above, the dashboard (and the driver's Today screen) shows a one-time card on itel / Tecno / Infinix /
Xiaomi / Oppo / Vivo / Huawei-type phones once notifications are allowed: `src/screens/dash/autostart.tsx`.

- **Open Auto-start** → `LbPush.openAutoStart()`: tries the maker's own auto-start screen (list `CANDIDATES` in
  `LbPushModule.kt`, community-sourced component names, each try caught), else LoadBoot's App info page.
  Returns `oem:<component>` / `details` / `none`.
- **Send me a test** → `public.cc_push_test_me(30)` (`migrations/bl_comm_0630_push_test_me.sql`): one push to the
  caller's own devices 30 s later (one a minute), time to swipe the app away.
- **Done** hides it for good on that phone (AsyncStorage `lb_autostart_done`); × hides it for 14 days.
- The Transsion component (`com.transsion.phonemaster/com.cyin.himgr.autostart.AutoStartActivity`) was confirmed on
  the owner's itel A60s on 6 Dec 2026 (`dumpsys activity activities` → mResumedActivity on Phone Master → Auto-start).

## Receipts, phone health, card only when needed (bl_comm_0632, 6 Dec 2026) — needs a NEW native build

`LbPush.version()` is now **3**. Doc: `claude/PUSH-RECEIPTS-0632.md`.

- `LbReceipt.kt`: every LoadBoot push carries `lb_rk` (receipt key) + `lb_ack` (push-ack URL). `LbMessagingService` draws
  it, then posts `{k, e:"received", p:{fg, notif, bg_restricted, bucket, battery_unrestricted, install, ...}}`. No network →
  kept in SharedPreferences (max 50) and sent on the next push or at app open (`flushReceipts()`).
- Module functions: `installId()`, `health()` (JSON string), `flushReceipts()` (async), `openBatterySettings()`.
- JS: `src/lib/pushHealth.ts` checks in on every app open (`cc_app_device_checkin`); a tap posts `e:"opened"` (`src/lib/push.ts`).
- The card (`src/screens/dash/autostart.tsx`) shows only when the server says `needs_fix` (push missed with the app
  closed, background-restricted, or standby bucket 45), with per-maker steps from `src/screens/dash/oemSteps.ts`
  (dontkillmyapp.com, read 6 Dec 2026), and closes itself when a push arrives with the app closed.
- An older build (v2) sends no receipts, so it never gets `missed` and never sees the card.
- Not compiled here (no Android SDK in the cloud session): the first EAS build is the compile check.
- **Passed 7 Dec 2026 on the itel A60s (staging):** EAS dev build `4fb9621c` compiled LbPush v3 first time (no Kotlin error). On open the app checked in (`app_devices`: native_version 3, can_ack, battery unrestricted, bucket 5, needs_fix false — so no Auto-start card, as designed). App swiped away, `cc_push_test_me(0)` → push_outbox 42 sent 15:10:43 UTC via `fcm2`; receipt `received` 15:10:52 with `fg:false`, `shown:true`, logo shown once; tap opened the Dashboard and `opened` arrived 15:14:18. Not yet seen: a phone that misses a push (needs_fix → card), iPhone.
