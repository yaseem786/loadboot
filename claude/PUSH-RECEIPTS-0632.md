# Push receipts, phone health, "card only when needed", FCM Data API — bl_comm_0632 (6 Dec 2026)

Handoff ask (owner, 6 Dec 2026): instead of showing the Auto-start card to everyone, build it "professional, for 1 crore users":
1. delivery receipt per device, 2. phone health per maker in Command Center, 3. card only when a push was missed or Android
stopped the app, with per-maker steps, closing itself when a test arrives, 4. FCM Data API in Command Center.
Owner's rule during the work: maker steps must be checked, not guessed.

## Status

| Piece | Staging | Prod (7 Dec 2026, owner said "prod pe rollout kar do") |
|---|---|---|
| Migration `migrations/bl_comm_0632_push_receipts.sql` | applied 6 Dec (+ 0632b–e) | applied 7 Dec as one migration `bl_comm_0632_push_receipts`; all 12 functions md5-identical to staging |
| `cc_push_test_me` (bl_comm_0630) | applied 6 Dec | applied 7 Dec |
| Edge `push-worker` (receipt key + analytics label) | v8 | v10 (prod v9 was the same base code) |
| Edge `push-ack` (verify_jwt off) | v1 | v1 — GET 405, bad body 400, unknown key 204 |
| Edge `fcm-data-pull` + cron `fcm-data-pull` 09:17 UTC | v2; pull works, 14 rows on 7 Dec (all empty: too few messages) | v1 — first answered "FCM_SERVICE_ACCOUNT not set"; owner added the secret 7 Dec, pull 09:20 UTC: 14 rows, no errors |
| Native (`mobile/modules/lb-push` v3) + JS | in `main` | EAS dev build `4fb9621c` (7 Dec 2026): itel receipt test passed |
| CC → CRM & outreach → **Push health** (`#/push-health`) | in `main` | in `main` |

Anon SECURITY DEFINER on prod after rollout: 36, same names (none of the new functions).

**Closed 7 Dec 2026 (owner added it):** the edge secret `FCM_SERVICE_ACCOUNT` is missing on prod (Supabase → Edge Functions → Secrets). Without
it prod sends NO push to the native Android app (push-worker answers "FCM not configured" per device) and fcm-data-pull
cannot read Google's numbers. The owner pastes the same Firebase service-account JSON as staging
(`firebase-adminsdk-fbsvc@loadboot-14e70`, which already has "Firebase Cloud Messaging API Viewer" since 7 Dec).

Google side (7 Dec 2026): FCM Data API enabled; role `roles/firebasecloudmessaging.viewer` ("Firebase Cloud Messaging
API Viewer") on `firebase-adminsdk-fbsvc@loadboot-14e70.iam.gserviceaccount.com`. "Firebase Cloud Messaging Viewer"
(`roles/firebasenotifications.viewer`) also carries `fcmdata.deliverydata.list` but Google marks it Deprecated.

## How it works

- `svc_push_claim` writes one `app_private.push_deliveries` row per (outbox row, device) with a random 32-hex `receipt_key`
  and hands it to push-worker (`subs[].rk`). A retry keeps the same key (`tries` counts).
- push-worker sends `lb_rk` + `lb_ack` in the FCM data (chat-style builds) and `fcm_options.analytics_label` (= notice key,
  `push_label(tag)`), and returns `subs[{rk, ok, status, reason}]` → `svc_push_done` sets `sent_at` or `failed_at` + Google's error.
- Phone: `LbMessagingService` → `LbReceipt.received` → POST push-ack → `svc_push_ack` (service_role only) sets `received_at`,
  `received_fg`, `shown`, phone state; updates `app_devices.last_receipt_at` / `last_closed_receipt_at` (fg = false).
- App open: `cc_app_device_checkin(install_id, info)` (authenticated) upserts `app_private.app_devices` and returns
  `push_device_state`: `needs_fix` / `reason` (`missed` | `restricted` | `bucket`) / `test`.
  - `missed` = fcm2 delivery accepted ≥ 15 min ago, no receipt, after the build could send receipts (`ack_since`), and after
    the last receipt that arrived with the app closed. A late receipt clears it.
- `cc_push_report(days)` (content.manage or settings.manage): totals, per maker, last 200 phones, FCM Data API days, last pull.

## Tested on staging (6 Dec 2026)

- Rollback transaction: checkin → push 20 min old with no receipt → `needs_fix: true, reason: missed`; receipt → cleared;
  test push received with app closed → `test.closed: true`.
- Live worker with a bogus FCM token for `driver@lb.test` (no phone touched): per-device row got
  `INVALID_ARGUMENT: The registration token is not a valid FCM registration token` (so Google parsed the message incl.
  `fcm_options` — inference; a real phone confirms it), retry kept the key (`tries 2`). push-ack: bad body 400, unknown key
  204, GET 405, real key → `received_at` set. Test rows deleted.
- `fcm-data-pull`: Google → `403 PERMISSION_DENIED Firebase Cloud Messaging Data API has not been used in project
  388409650423 before or it is disabled`. **Owner action:** Google Cloud console, project `loadboot-14e70` → APIs & Services →
  enable "Firebase Cloud Messaging Data API". If it then says the service account lacks permission, that account needs a
  role that can read it (not verified which; Google's page names only the cloud-platform scope).
- anon SECURITY DEFINER count on staging: 35 before and after; none of the new names is anon-executable.

## Facts checked (not recalled)

- FCM Data API: firebase.google.com/docs/cloud-messaging/understand-delivery + REST reference (7 days back, up to 5 days late,
  privacy threshold, label `^[a-zA-Z0-9-_.~%]{1,50}$`, 100 labels/day).
- Android APIs (developer.android.com): isBackgroundRestricted, getAppStandbyBucket (no permission for own package;
  buckets 10/20/30/40/45), isIgnoringBatteryOptimizations, areNotificationsEnabled, channel IMPORTANCE_NONE = 0.
  None of those pages says what FCM does for a force-stopped app; Google's FCM Data API reports it as `droppedAppForceStopped`.
- Maker steps: dontkillmyapp.com pages (samsung, xiaomi, oneplus, oppo, realme, vivo, huawei, motorola, google, tecno).
  itel / infinix / honor pages are 404 → Tecno page + the owner's itel A60s; Huawei page for Honor (said so on the card).
