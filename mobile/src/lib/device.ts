// This phone in Settings → Security → "Devices signed in". The web keeps a random key per browser (`lb_device_key`)
// and calls device_seen(key, label, ua) on start and every 2 minutes (app.js :9597); the app does the same, with the
// key kept on the phone, so the list can mark "— this device" / "current".
import AsyncStorage from '@react-native-async-storage/async-storage';
import { nativeApplicationVersion } from 'expo-application';
import { Platform } from 'react-native';

import { supabase } from './supabase';

const KEY = 'lb_device_key';
let key: string | null = null;

export async function deviceKey(): Promise<string> {
  if (key) return key;
  let k = await AsyncStorage.getItem(KEY).catch(() => null);
  if (!k) {
    k = 'dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    AsyncStorage.setItem(KEY, k).catch(() => {});
  }
  key = k;
  return k;
}

const LABEL = (Platform.OS === 'android' ? 'Android' : Platform.OS === 'ios' ? 'iPhone/iPad' : 'Computer') + ' · ' + (Platform.OS === 'web' ? 'Browser' : 'LoadBoot app');

/** device_seen — never throws; a failed ping just waits for the next one */
export async function pingDevice() {
  try {
    const k = await deviceKey();
    await supabase.rpc('device_seen', { p_key: k, p_label: LABEL, p_ua: 'LoadBoot app ' + (nativeApplicationVersion || '') + ' (' + Platform.OS + ' ' + String(Platform.Version) + ')' });
  } catch {}
}
