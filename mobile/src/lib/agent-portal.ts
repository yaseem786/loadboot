// Agent (dispatcher) portal — which portal the signed-in person opens, and the track picked on the agent sign-in page.
// The web keeps the track in localStorage `lb_join` (app/carrier/app.js :147, :879) and decides the portal by the URL
// path (/app/agent/ vs /app/carrier/). The native app has one signed-in route (`index`), so it reads the remembered
// portal (lib/portal.ts `lb_last_portal`) once at start and keeps it here, so the first frame never shows the wrong one.
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { lastPortal, rememberPortal, type Portal } from '@/lib/portal';

export type Track = 'dispatcher' | 'referral' | 'both';

let current: Portal | null | undefined;
const waiters = new Set<(p: Portal | null) => void>();

/** read the remembered portal once (called at app start, before the opening screen ends) */
export function primePortal() {
  if (current !== undefined) return;
  lastPortal().then((p) => {
    if (current === undefined) current = p;
    waiters.forEach((f) => f(current ?? null));
    waiters.clear();
  });
}

/** the portal the signed-in route should draw: undefined while it is still being read */
export function portalNow(): Portal | null | undefined {
  return current;
}

export function onPortalKnown(f: (p: Portal | null) => void) {
  if (current !== undefined) f(current);
  else waiters.add(f);
  return () => {
    waiters.delete(f);
  };
}

/** remember the portal for the next launch and use it right away (Launch tiles, agent sign-in) */
export function choosePortal(p: Portal) {
  current = p;
  rememberPortal(p);
}

const JOIN = 'lb_join';
const web = Platform.OS === 'web';

export async function readTrack(): Promise<Track | ''> {
  try {
    const v = web ? globalThis.localStorage?.getItem(JOIN) : await SecureStore.getItemAsync(JOIN);
    return v === 'dispatcher' || v === 'referral' || v === 'both' ? v : '';
  } catch {
    return '';
  }
}

export async function saveTrack(t: Track) {
  try {
    if (web) globalThis.localStorage?.setItem(JOIN, t);
    else await SecureStore.setItemAsync(JOIN, t);
  } catch {
    // the chooser shows again next time
  }
}

/** `AG_COPY` (app/carrier/app.js :818): [create title, create sub, sign-in sub] */
export const AG_COPY: Record<Track | '', [string, string, string]> = {
  dispatcher: [
    'Apply as a LoadBoot Dispatcher',
    'Create your account, then apply to dispatch for US carriers — commission trial first, then a written package.',
    'Sign in to your dispatcher portal — your application, assigned carriers and loads.',
  ],
  both: [
    'Join as a Dispatcher + Referral Partner',
    'Create your account — apply to dispatch for US carriers AND get your personal 1% referral link. Both on one login.',
    'Sign in to your LoadBoot partner portal — dispatching and referrals on one account.',
  ],
  referral: [
    'Join as a Referral Partner',
    'Create your account and get your personal link — earn 1% of every delivered load from the carriers, brokers and shippers you bring in. Forever.',
    'Sign in to your Referral Partner portal — your link, referrals and earnings.',
  ],
  '': ['Create your account', 'Pick a track above first.', 'Sign in to your LoadBoot partner portal — dispatchers and referral partners.'],
};

/** the label on first paint (:810) — 'both' is not named until a card is picked */
export function firstLabel(t: Track | '') {
  return t === 'referral' ? 'Referral Partner' : t === 'dispatcher' ? 'Dispatcher' : 'Partner portal';
}

/** the small orange label beside the logo after a pick (:883) */
export function trackLabel(t: Track | '') {
  return t === 'referral' ? 'Referral Partner' : t === 'both' ? 'Dispatcher · Partner' : t === 'dispatcher' ? 'Dispatcher' : 'Partner portal';
}

/** the remembered portal as React state (undefined for the few ms before it is read) */
export function usePortalKind() {
  const [k, setK] = useState<Portal | null | undefined>(portalNow());
  useEffect(() => onPortalKnown(setK), []);
  return k;
}
