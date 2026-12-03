// Push registration for the native app (Android / Firebase Cloud Messaging).
//
// The web saves a browser subscription with cc_save_push_subscription; the iOS shell saves its Apple
// token in the SAME table as endpoint 'apns:<token>' (app/shared/push.js). The native Android app does
// the same with 'fcm:<token>' (p256dh / auth = 'fcm'); push-worker and push-send pick the transport by
// that prefix. No table or RPC change.
//
// Needs a build that contains google-services.json (app.config.js adds it when the file is present).
// Without it getDevicePushTokenAsync() throws, which is swallowed here: the app works, pushes do not.
// iPhone is not registered yet (the dev bundle id is not the APNs topic the server sends to).
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase } from './supabase';

const PREFIX = 'fcm:';
const KEY = 'lb_fcm_endpoint';
export const PUSH_CHANNEL = 'default';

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
    p_p256dh: 'fcm',
    p_auth: 'fcm',
    p_label: 'Android app',
    p_ua: 'LoadBoot native · Android ' + String(Platform.Version),
  });
  if (error) throw new Error(error.message);
  const old = await AsyncStorage.getItem(KEY);
  if (old && old !== endpoint) await supabase.rpc('cc_revoke_push_subscription', { p_endpoint: old }).then(() => {}, () => {});
  await AsyncStorage.setItem(KEY, endpoint);
}

let rollSub: { remove: () => void } | null = null;

/** Save this phone's token for the signed-in user. Quiet no-op without permission or Firebase. */
export async function registerPush(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    await ensurePushChannel();
    const pm = await Notifications.getPermissionsAsync();
    if (!pm.granted) return false;
    const t = await Notifications.getDevicePushTokenAsync();
    if (!t || typeof t.data !== 'string' || !t.data) return false;
    await save(t.data);
    // Firebase can replace the token at any time; the old one then goes dead with no error anywhere.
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
