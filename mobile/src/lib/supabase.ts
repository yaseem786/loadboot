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
    return parts.join('');
  },
  async setItem(key: string, value: string) {
    const k = keyOf(key);
    const old = Number(await SecureStore.getItemAsync(`${k}.n`)) || 0;
    const n = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < n; i++) {
      await SecureStore.setItemAsync(`${k}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    }
    await SecureStore.setItemAsync(`${k}.n`, String(n));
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
