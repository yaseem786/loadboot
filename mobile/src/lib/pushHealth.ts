// Phone health + "does this phone need the closed-app card?" (bl_comm_0632, migrations/bl_comm_0632_push_receipts.sql).
//
// On every app open (and when it comes back to the front, at most every 10 minutes) the app:
//   1. sends receipts the phone kept while it had no network (LbPush.flushReceipts, Android build with modules/lb-push v3+);
//   2. calls public.cc_app_device_checkin(install_id, info): maker / model / Android version / app version, notifications
//      allowed, background-restricted, standby bucket, battery optimisation — read natively (LbReceipt.health) with no
//      permission. The server answers with this phone's state:
//        needs_fix   true when a push FCM accepted 15+ min ago never arrived and none has arrived with the app closed since
//                    ('missed'), or Android reports LoadBoot as background-restricted ('restricted') / standby bucket
//                    RESTRICTED ('bucket'). Only builds that send receipts (LbPush v3, p256dh 'fcm2') can be 'missed'.
//        test        the last "Send me a test" push: sent / received / received with the app closed.
// The Auto-start card (src/screens/dash/autostart.tsx) shows only while needs_fix is true, and closes itself once a push
// reaches the phone with the app closed.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { nativeApplicationVersion, nativeBuildVersion } from 'expo-application';
import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';

import { ENDPOINT_KEY, KEYMARK } from './push';
import { supabase } from './supabase';

type LbPushNative = {
  version?: () => number;
  installId?: () => string | null;
  health?: () => string;
  flushReceipts?: () => Promise<number>;
  openAutoStart?: () => string;
  openAppDetails?: () => boolean;
  openBatterySettings?: () => boolean;
};
export const LB_PUSH = Platform.OS === 'android' ? requireOptionalNativeModule<LbPushNative>('LbPush') : null;

export type PushState = {
  needs_fix?: boolean;
  reason?: 'missed' | 'restricted' | 'bucket' | null;
  missed?: number;
  missed_7d?: number;
  last_miss_at?: string | null;
  last_receipt_at?: string | null;
  last_closed_receipt_at?: string | null;
  can_ack?: boolean;
  test?: { sent_at?: string | null; received_at?: string | null; closed?: boolean } | null;
};
export type PhoneHealth = {
  maker?: string;
  brand?: string;
  model?: string;
  sdk?: number;
  os_version?: string;
  notif?: boolean;
  channel_importance?: number;
  bg_restricted?: boolean;
  bucket?: number;
  battery_unrestricted?: boolean;
  power_save?: boolean;
};

const INSTALL_KEY = 'lb_install_id';
const uuid4 = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

let installCache: string | null = null;
/** One id per install. Android builds with the module keep it natively (the push receipt sends the same id). */
export async function installId(): Promise<string> {
  if (installCache) return installCache;
  let id: string | null = null;
  try {
    id = LB_PUSH?.installId?.() || null;
  } catch {}
  if (!id) {
    id = await AsyncStorage.getItem(INSTALL_KEY);
    if (!id) {
      id = uuid4();
      await AsyncStorage.setItem(INSTALL_KEY, id);
    }
  }
  installCache = id;
  return id;
}

/** What Android says about LoadBoot on this phone right now (empty on iPhone / older builds). */
export function phoneHealth(): PhoneHealth {
  try {
    const raw = LB_PUSH?.health?.();
    return raw ? (JSON.parse(raw) as PhoneHealth) : {};
  } catch {
    return {};
  }
}

let last: PushState | null = null;
let lastAt = 0;
const subs = new Set<(s: PushState | null) => void>();
/** The last answer of cc_app_device_checkin, and every later one. */
export function onPushState(fn: (s: PushState | null) => void): () => void {
  subs.add(fn);
  fn(last);
  return () => {
    subs.delete(fn);
  };
}
export const pushState = () => last;

let running: Promise<PushState | null> | null = null;
/** Report this phone and get its state back. Quiet: never throws, never blocks the app. */
export function checkin(force = false): Promise<PushState | null> {
  if (Platform.OS === 'web') return Promise.resolve(null);
  if (!force && last && Date.now() - lastAt < 10 * 60e3) return Promise.resolve(last);
  if (running) return running;
  running = (async () => {
    try {
      try {
        await LB_PUSH?.flushReceipts?.();
      } catch {}
      const h = phoneHealth();
      let notif = h.notif;
      if (notif == null) {
        try {
          notif = (await Notifications.getPermissionsAsync()).granted;
        } catch {}
      }
      const c = (Platform.constants || {}) as { Manufacturer?: string; Brand?: string; Model?: string };
      let nativeVersion = 0;
      try {
        nativeVersion = LB_PUSH?.version?.() || 0;
      } catch {}
      const info = {
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        maker: h.maker || c.Manufacturer || (Platform.OS === 'ios' ? 'apple' : ''),
        brand: h.brand || c.Brand || '',
        model: h.model || c.Model || '',
        sdk: h.sdk ?? (Platform.OS === 'android' ? Number(Platform.Version) : undefined),
        os_version: h.os_version || String(Platform.Version),
        app_version: [nativeApplicationVersion, nativeBuildVersion].filter(Boolean).join(' · '),
        native_version: nativeVersion,
        keymark: KEYMARK,
        endpoint: (await AsyncStorage.getItem(ENDPOINT_KEY)) || undefined,
        notif,
        channel_importance: h.channel_importance,
        bg_restricted: h.bg_restricted,
        bucket: h.bucket,
        battery_unrestricted: h.battery_unrestricted,
        power_save: h.power_save,
      };
      const { data, error } = await supabase.rpc('cc_app_device_checkin', { p_install: await installId(), p_info: info });
      if (error) throw new Error(error.message);
      last = (data || {}) as PushState;
      lastAt = Date.now();
      subs.forEach((f) => f(last));
      return last;
    } catch (e) {
      console.warn('[push health] checkin', (e as Error)?.message || e);
      return last;
    } finally {
      running = null;
    }
  })();
  return running;
}

let appSub: { remove: () => void } | null = null;
/** Signed in: check in now and whenever the app comes back to the front (throttled to 10 minutes). */
export function startPushHealth(): () => void {
  checkin(true);
  appSub?.remove();
  appSub = AppState.addEventListener('change', (s) => {
    if (s === 'active') checkin();
  });
  return () => {
    appSub?.remove();
    appSub = null;
    last = null;
    lastAt = 0;
  };
}
