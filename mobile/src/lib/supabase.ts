import 'react-native-url-polyfill/auto';

import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

import { ENV } from './env';

// Session storage: the phone's encrypted keystore (Android Keystore / iOS Keychain).
// One SecureStore value is limited to about 2 KB and a Supabase session is larger,
// so the value is split across numbered keys.
const CHUNK = 1800;
const keyOf = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_');
// iPhone: a keychain value is saved "readable only while the phone is unlocked" unless told otherwise. A running trip
// posts the truck's location with the phone locked in a pocket, and every request reads the session from here - so a
// locked iPhone sent nothing (7 Dec 2026: fixes stopped the moment the phone was locked). AFTER_FIRST_UNLOCK keeps the
// value readable from the first unlock after a restart; it stays encrypted and never leaves this phone. Android ignores it.
const OPEN = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };
// A session saved before this change still carries the old rule: write it once more, the first time it is read.
let resaved = Platform.OS !== 'ios';

const secureStorage = {
  async getItem(key: string) {
    const k = keyOf(key);
    const n = Number(await SecureStore.getItemAsync(`${k}.n`));
    if (!n) return null;
    const parts: string[] = [];
    for (let i = 0; i < n; i++) {
      const p = await SecureStore.getItemAsync(`${k}.${i}`);
      if (p == null) return null;
      parts.push(p);
    }
    if (!resaved) {
      resaved = true;
      try {
        for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${k}.${i}`, parts[i], OPEN);
        await SecureStore.setItemAsync(`${k}.n`, String(n), OPEN);
      } catch {
        // Still readable while unlocked; the next sign-in or token refresh saves it the new way.
      }
    }
    return parts.join('');
  },
  async setItem(key: string, value: string) {
    const k = keyOf(key);
    const old = Number(await SecureStore.getItemAsync(`${k}.n`)) || 0;
    const n = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < n; i++) {
      await SecureStore.setItemAsync(`${k}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK), OPEN);
    }
    await SecureStore.setItemAsync(`${k}.n`, String(n), OPEN);
    for (let i = n; i < old; i++) await SecureStore.deleteItemAsync(`${k}.${i}`);
  },
  async removeItem(key: string) {
    const k = keyOf(key);
    const n = Number(await SecureStore.getItemAsync(`${k}.n`)) || 0;
    for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${k}.${i}`);
    await SecureStore.deleteItemAsync(`${k}.n`);
  },
};

export const supabase = createClient(ENV.supabaseUrl, ENV.supabaseKey, {
  auth: {
    // Web is only used for a quick look in a browser during development.
    storage: Platform.OS === 'web' ? undefined : secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  // Same header the web portal sends (app/shared/supabaseClient.js): the server reads the
  // portal name so a person who owns both a carrier and a broker org gets the carrier side here.
  global: { headers: { 'x-lb-app': 'carrier/native' } },
});

// Refresh tokens only while the app is on screen.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
