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

## Auto-start card (6 Dec 2026)

Because of the above, the dashboard (and the driver's Today screen) shows a one-time card on itel / Tecno / Infinix /
Xiaomi / Oppo / Vivo / Huawei-type phones once notifications are allowed: `src/screens/dash/autostart.tsx`.

- **Open Auto-start** → `LbPush.openAutoStart()`: tries the maker's own auto-start screen (list `CANDIDATES` in
  `LbPushModule.kt`, community-sourced component names, each try caught), else LoadBoot's App info page.
  Returns `oem:<component>` / `details` / `none`.
- **Send me a test** → `public.cc_push_test_me(30)` (`migrations/bl_comm_0630_push_test_me.sql`): one push to the
  caller's own devices 30 s later (one a minute), time to swipe the app away.
- **Done** hides it for good on that phone (AsyncStorage `lb_autostart_done`); × hides it for 14 days.
- The Transsion component (`com.transsion.phonemaster/com.cyin.himgr.autostart.AutoStartActivity`) is NOT yet
  confirmed on the itel: open Phone Master → Auto-start by hand, then run
  `adb shell dumpsys activity activities | findstr mResumedActivity` and put the component it shows first in the list.
