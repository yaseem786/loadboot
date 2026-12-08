// Push registration for the native app (Android = Firebase Cloud Messaging, iPhone = Apple APNs).
//
// The web saves a browser subscription with cc_save_push_subscription; the old iOS shell saves its Apple
// token in the SAME table as endpoint 'apns:<token>' (p256dh / auth = 'apns', app/shared/push.js). The
// native app does the same: Android 'fcm:<token>' (p256dh / auth = 'fcm'), iPhone 'apns:<token>'.
// push-worker and push-send pick the transport by that prefix. No table or RPC change.
//
// Android needs a build that contains google-services.json (app.config.js adds it when the file is present).
// iPhone needs the push entitlement in the build (aps-environment, app.json) and, on the server, the
// APNS_* secrets with APNS_BUNDLE_ID = this app's bundle id (dev build: com.loadboot.app.dev, APNS_ENV=sandbox).
// Without them getDevicePushTokenAsync() throws or Apple refuses the send: swallowed, the app works, pushes do not.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';

import { ENV } from './env';
import { supabase } from './supabase';

const IOS = Platform.OS === 'ios';
const PREFIX = IOS ? 'apns:' : 'fcm:';
const MARK = IOS ? 'apns' : 'fcm'; // p256dh / auth, as app/shared/push.js and push-worker expect
// An Android build that carries modules/lb-push draws a push itself — chat style, LoadBoot logo on the left — and
// says so with p256dh 'fcm2': push-worker then sends it data-only (supabase/functions/_shared/fcm.ts). An older
// build (no module, even when it runs this JS from Metro) keeps 'fcm' and the plain payload, so no push goes missing.
const CHAT = !IOS && Platform.OS === 'android' && requireOptionalNativeModule('LbPush') != null;
export const KEYMARK = CHAT ? 'fcm2' : MARK;
export const ENDPOINT_KEY = 'lb_fcm_endpoint'; // name kept: an Android phone that already saved its token keeps finding it
const KEY = ENDPOINT_KEY;
export const PUSH_CHANNEL = 'default';
/** Phones that can receive LoadBoot pushes (web: pushSupported()). */
export const PUSH_OK = Platform.OS === 'android' || IOS;

// A push that arrives while the app is open still shows as a banner (web: the service worker shows it).
if (Platform.OS !== 'web')
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });

/** Android 13 only shows its permission question once a channel exists — call before asking. */
export async function ensurePushChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(PUSH_CHANNEL, {
    name: 'LoadBoot',
    importance: AndroidImportance.MAX,
    lightColor: '#FC5305',
  });
}

async function save(token: string): Promise<void> {
  const endpoint = PREFIX + token;
  const { error } = await supabase.rpc('cc_save_push_subscription', {
    p_endpoint: endpoint,
    p_p256dh: KEYMARK,
    p_auth: MARK,
    p_label: IOS ? 'iPhone app' : 'Android app',
    p_ua: 'LoadBoot native · ' + (IOS ? 'iOS ' : 'Android ') + String(Platform.Version),
  });
  if (error) throw new Error(error.message);
  const old = await AsyncStorage.getItem(KEY);
  if (old && old !== endpoint) await supabase.rpc('cc_revoke_push_subscription', { p_endpoint: old }).then(() => {}, () => {});
  await AsyncStorage.setItem(KEY, endpoint);
}

let rollSub: { remove: () => void } | null = null;

/** Save this phone's token for the signed-in user. Quiet no-op without permission, Firebase or the Apple entitlement. */
export async function registerPush(): Promise<boolean> {
  if (!PUSH_OK) return false;
  try {
    await ensurePushChannel();
    const pm = await Notifications.getPermissionsAsync();
    if (!pm.granted) return false;
    const t = await Notifications.getDevicePushTokenAsync();
    if (!t || typeof t.data !== 'string' || !t.data) return false;
    await save(t.data);
    // Firebase / Apple can replace the token at any time; the old one then goes dead with no error anywhere.
    if (!rollSub)
      rollSub = Notifications.addPushTokenListener((n) => {
        if (n && typeof n.data === 'string' && n.data) save(n.data).catch(() => {});
      });
    return true;
  } catch (e) {
    console.warn('[push] not registered', (e as Error)?.message || e);
    return false;
  }
}

/** Before sign-out: this phone must stop receiving the account's notifications. */
export async function unregisterPush(): Promise<void> {
  try {
    const ep = await AsyncStorage.getItem(KEY);
    if (rollSub) {
      rollSub.remove();
      rollSub = null;
    }
    if (!ep) return;
    await supabase.rpc('cc_revoke_push_subscription', { p_endpoint: ep });
    await AsyncStorage.removeItem(KEY);
  } catch {}
}

// ---------------------------------------------------------------- a tapped notification opens its page
// The web's service worker opens the push's url ("/app/carrier/#documents/w9") on a click; push-worker sends the same url
// to the phone as FCM data {url, tag} (supabase/functions/_shared/fcm.ts). Expo puts FCM data either in content.data or,
// for a plain Firebase message, under trigger.remoteMessage.data. To an iPhone, push-worker sends `url` beside `aps` at the
// top of the APNs payload; expo-notifications 58 leaves content.data empty for a raw APNs push (it reads userInfo.body) and
// hands the whole userInfo as trigger.payload — read all three.
// A chat-style Android push (modules/lb-push) is drawn natively but tapped through expo's own response intent, so it
// arrives here the same way, with trigger.remoteMessage.data.url.
function dataOf(r: Notifications.NotificationResponse | null, k: string): string | null {
  if (!r) return null;
  const req = r.notification.request;
  const d = (req.content.data || {}) as Record<string, unknown>;
  const tr = req.trigger as { remoteMessage?: { data?: Record<string, unknown> }; payload?: Record<string, unknown> } | null;
  const rm = (tr?.remoteMessage?.data || {}) as Record<string, unknown>;
  const ap = (tr?.payload || {}) as Record<string, unknown>;
  const u = d[k] ?? rm[k] ?? ap[k];
  return typeof u === 'string' && u ? u : null;
}
const urlOf = (r: Notifications.NotificationResponse | null) => dataOf(r, 'url');

/** bl_comm_0632: tell the server a push was tapped (push-ack edge function; no session needed, the key is the proof). */
function ackOpened(rk: string | null): void {
  if (!rk || !/^[0-9a-f]{32}$/.test(rk)) return;
  fetch(`${ENV.supabaseUrl}/functions/v1/push-ack`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ k: rk, e: 'opened', p: {} }),
  }).catch(() => {});
}

/** Calls `open(url)` for the notification that started the app (once) and for every tap while it runs. */
export function onPushTap(open: (url: string) => void): () => void {
  if (Platform.OS === 'web') return () => {};
  const seen = new Set<string>();
  const handle = (r: Notifications.NotificationResponse | null) => {
    const url = urlOf(r);
    if (!r || !url || seen.has(r.notification.request.identifier)) return;
    seen.add(r.notification.request.identifier);
    try {
      Notifications.clearLastNotificationResponse(); // a later start must not open it again
    } catch {}
    ackOpened(dataOf(r, 'lb_rk')); // bl_comm_0632: the push was tapped (receipt key from push-worker)
    open(url);
  };
  try {
    handle(Notifications.getLastNotificationResponse());
  } catch {}
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}

/** Where this phone stands on notifications: on, never asked ('ask'), or refused so the phone will not ask again ('blocked'). */
export type PushState = 'on' | 'ask' | 'blocked' | 'none';
export async function pushState(): Promise<PushState> {
  if (!PUSH_OK) return 'none';
  try {
    const pm = await Notifications.getPermissionsAsync();
    if (pm.granted || pm.ios?.status === IosAuthorizationStatus.PROVISIONAL) return 'on';
    // iPhone shows its question once only: after a "Don't Allow" the only way back is the phone's Settings
    return pm.status === 'denied' && (IOS || !pm.canAskAgain) ? 'blocked' : 'ask';
  } catch {
    return 'none';
  }
}

/** The phone's own question, then this phone's token saved. Call it from a button the user pressed. */
export async function askPush(): Promise<PushState> {
  try {
    await ensurePushChannel();
    const pm = await Notifications.requestPermissionsAsync();
    if (!pm.granted) return pushState();
    await registerPush();
    return 'on';
  } catch {
    return pushState();
  }
}
