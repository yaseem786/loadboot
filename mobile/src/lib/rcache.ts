// Read cache for server reads, so screens open already filled instead of "Loading…" and cards don't pop in one by one.
//  * rpcCached(name, args)  — the network read (two callers asking at once share one request); the answer is kept.
//  * peekRpc(name, args)    — the last answer, synchronously (undefined when there is none yet): a screen's first frame.
//  * warm([...])            — fetch a whole screen's reads together, so the screen can reveal all of it in one go.
// Answers are kept in memory and on the phone (AsyncStorage) for the signed-in user only: a different sign-in, or a
// sign-out, wipes them. Only READS go through here — never a save.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { rpc } from '@/lib/carrier';
import { supabase } from '@/lib/supabase';

type Entry = { v: unknown; at: number };
const mem = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const DISK = 'lb:rc:v1:';
let owner: string | null = null;
let hydrated: Promise<void> | null = null;
let writeTimer: ReturnType<typeof setTimeout> | null = null;

export const rkey = (name: string, args?: Record<string, unknown>) => name + (args && Object.keys(args).length ? JSON.stringify(args) : '');

function persistSoon() {
  if (!owner) return;
  const who = owner;
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = setTimeout(() => {
    const out: Record<string, Entry> = {};
    mem.forEach((e, k) => (out[k] = e));
    AsyncStorage.setItem(DISK + who, JSON.stringify(out)).catch(() => {});
  }, 800);
}

/** load the phone's copy for whoever is signed in (once); a different user starts empty */
export function hydrate(): Promise<void> {
  if (hydrated) return hydrated;
  hydrated = (async () => {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user.id || null;
    // (answers that came in before this first look belong to the user signed in now — a sign-out already wiped the last one's)
    if (owner && uid !== owner) mem.clear();
    owner = uid;
    if (!uid) return;
    try {
      const raw = await AsyncStorage.getItem(DISK + uid);
      if (raw && owner === uid) {
        const got = JSON.parse(raw) as Record<string, Entry>;
        for (const k of Object.keys(got)) if (!mem.has(k)) mem.set(k, got[k]);
      }
    } catch {}
  })();
  return hydrated;
}

/** forget everything (sign-out, or another user signed in) — memory and the phone's copy */
export function clearRcache() {
  const was = owner;
  mem.clear();
  inflight.clear();
  owner = null;
  hydrated = null;
  if (writeTimer) clearTimeout(writeTimer);
  if (was) AsyncStorage.removeItem(DISK + was).catch(() => {});
}

supabase.auth.onAuthStateChange((ev, session) => {
  const uid = session?.user.id || null;
  if (ev === 'SIGNED_OUT' || (uid && owner && uid !== owner)) clearRcache();
});

export function peekRpc<T = any>(name: string, args?: Record<string, unknown>): T | undefined {
  const e = mem.get(rkey(name, args));
  return e ? (e.v as T) : undefined;
}

export function rpcCached<T = any>(name: string, args?: Record<string, unknown>): Promise<T> {
  const k = rkey(name, args);
  const going = inflight.get(k);
  if (going) return going as Promise<T>;
  const p = rpc<T>(name, args).then(
    (v) => {
      inflight.delete(k);
      mem.set(k, { v, at: Date.now() });
      persistSoon();
      return v;
    },
    (e) => {
      inflight.delete(k);
      throw e;
    },
  );
  inflight.set(k, p);
  return p;
}

/** keep a screen's own shaped answer (not a single RPC) with the same per-user lifetime as the RPC answers */
export function keepLocal(key: string, v: unknown) {
  mem.set('local:' + key, { v, at: Date.now() });
  persistSoon();
}
export const peekLocal = <T = any>(key: string) => mem.get('local:' + key)?.v as T | undefined;

/** fetch a screen's reads together; resolves when all have answered (errors are swallowed — each card handles its own) */
export function warm(reads: [name: string, args?: Record<string, unknown>][]) {
  return Promise.all(reads.map(([n, a]) => rpcCached(n, a).catch(() => undefined)));
}

/** true when every read already has an answer (a screen can then draw at once and refresh quietly) */
export const allCached = (reads: [name: string, args?: Record<string, unknown>][]) => reads.every(([n, a]) => mem.has(rkey(n, a)));

/** the kept answer at once when there is one (and a quiet refresh behind it), else the network read */
export function rpcFast<T = any>(name: string, args?: Record<string, unknown>): Promise<T> {
  const k = rkey(name, args);
  const e = mem.get(k);
  if (!e) return rpcCached<T>(name, args);
  rpcCached(name, args).catch(() => {});
  return Promise.resolve(e.v as T);
}
