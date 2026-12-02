// Which portal the person used last — the web keeps this in localStorage as
// `lb_last_portal` (app/launch.js) and jumps straight to it on the next launch.
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type Portal = 'carrier' | 'partner' | 'agent';

const KEY = 'lb_last_portal';
const web = Platform.OS === 'web';

export async function lastPortal(): Promise<Portal | null> {
  try {
    const v = web ? globalThis.localStorage?.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    return v === 'carrier' || v === 'partner' || v === 'agent' ? v : null;
  } catch {
    return null;
  }
}

export async function rememberPortal(p: Portal) {
  try {
    if (web) globalThis.localStorage?.setItem(KEY, p);
    else await SecureStore.setItemAsync(KEY, p);
  } catch {
    // not being able to remember only costs one extra tap next time
  }
}

// The role picked on the carrier sign-in page (Carrier owner / Driver / I own & drive) —
// the web's `lb_role_hint` (app/carrier/app.js :737). It marks that card "Last time".
export type Role = 'carrier' | 'driver' | 'oo';
const ROLE_KEY = 'lb_role_hint';

export async function lastRole(): Promise<Role | null> {
  try {
    const v = web ? globalThis.localStorage?.getItem(ROLE_KEY) : await SecureStore.getItemAsync(ROLE_KEY);
    return v === 'carrier' || v === 'driver' || v === 'oo' ? v : null;
  } catch {
    return null;
  }
}

export async function rememberRole(r: Role) {
  try {
    if (web) globalThis.localStorage?.setItem(ROLE_KEY, r);
    else await SecureStore.setItemAsync(ROLE_KEY, r);
  } catch {
    // only the "Last time" mark is lost
  }
}
