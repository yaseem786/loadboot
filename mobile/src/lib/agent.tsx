// The signed-in Agent Portal's data and navigation — a native copy of the top of agentPortal() in
// app/carrier/app.js (:1054-1131) and go() (:2340). Same server calls, same track rules.
// Reads go through rcache, so a revisit draws at once from the kept answers and refreshes behind them.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { readTrack } from './agent-portal';
import { rpc } from './carrier';
import { pingDevice } from './device';
import { hydrate, peekRpc, rpcCached } from './rcache';

export type AgentFeed = {
  has_code?: boolean;
  opted_in?: boolean;
  has_dispatcher?: boolean;
  intent?: string | null;
  name?: string | null;
  code?: string | null;
  kpis?: { referred?: number; carriers?: number } & Record<string, unknown>;
  totals?: { accrued?: number } & Record<string, unknown>;
} & Record<string, unknown>;
export type ObProfile = {
  status?: string | null;
  full_name?: string | null;
  phone?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  created_at?: string | null;
} & Record<string, unknown>;
export type AgNavItem = [id: string, label: string, icon: string];
export type Notif = { id: string; read_at?: string | null; created_at?: string; template_key?: string | null; payload?: { title?: string; body?: string } | null };

// AGNAV_ALL (:1108) — icons are the native Icon names
const AGNAV_ALL: AgNavItem[] = [
  ['dashboard', 'Dashboard', 'dash'],
  ['referral', 'Referral (1%)', 'zap'],
  ['chain', 'My Referrals', 'users'],
  ['earnings', 'Earnings', 'finance'],
  ['payouts', 'Payouts', 'wallet'],
  ['verify', 'Verification', 'shield'],
  ['settings', 'Settings', 'cog'],
];
// MOBTABS (:1124)
const MOB_OPTED: AgNavItem[] = [
  ['dashboard', 'Home', 'dash'],
  ['chain', 'Referrals', 'users'],
  ['earnings', 'Earnings', 'finance'],
  ['payouts', 'Payouts', 'wallet'],
  ['verify', 'Verify', 'shield'],
];
const MOB_DISP: AgNavItem[] = [
  ['dashboard', 'Home', 'dash'],
  ['settings', 'Settings', 'cog'],
];

type Phase = { k: 'loading' } | { k: 'none' } | { k: 'ready' };
type Ctx = {
  phase: Phase;
  feed: AgentFeed;
  ob: ObProfile | null;
  obStatus: string;
  isVerified: boolean;
  optedIn: boolean;
  hasDisp: boolean;
  refOnly: boolean;
  noTrack: boolean;
  trackLabel: string;
  nav: AgNavItem[];
  tabbar: AgNavItem[];
  tab: string;
  title: string;
  go: (id: string) => void;
  notifs: Notif[] | null;
  unread: number;
  loadBell: () => Promise<void>;
  reloadFeed: () => Promise<void>;
  restart: () => void;
};
const AgentCtx = createContext<Ctx | null>(null);
export const useAgent = () => use(AgentCtx)!;

const asFeed = (v: unknown): AgentFeed => (v && typeof v === 'object' ? (v as AgentFeed) : {});

/** the first answer to show: the kept copy when there is one (decided once, outside render) */
function firstPhase(): { phase: Phase; feed: AgentFeed; ob: ObProfile | null } {
  const f = peekRpc<AgentFeed>('agent_feed');
  if (!f) return { phase: { k: 'loading' }, feed: {}, ob: null };
  const o = peekRpc<{ profile?: ObProfile }>('agent_onboarding_status');
  return { phase: f.has_code ? { k: 'ready' } : { k: 'none' }, feed: asFeed(f), ob: (o && o.profile) || null };
}

export function AgentProvider({ children }: { children: ReactNode }) {
  const [first] = useState(firstPhase);
  const [phase, setPhase] = useState<Phase>(first.phase);
  const [feed, setFeed] = useState<AgentFeed>(first.feed);
  const [ob, setOb] = useState<ObProfile | null>(first.ob);
  const [tab, setTab] = useState('dashboard');
  const [boot, setBoot] = useState(0); // location.reload() on the web: run the start-up reads again
  const [notifs, setNotifs] = useState<Notif[] | null>(() => peekRpc<Notif[]>('cc_pocket_notifications', { p_limit: 30 }) ?? null);

  // :1055-1101 — feed, referral, onboarding status, then the one-time intent lock
  useEffect(() => {
    let live = true;
    (async () => {
      await hydrate();
      // :1055 — a referral code kept from a ?ref= link is claimed once, then forgotten (errors ignored)
      try {
        const ref = await AsyncStorage.getItem('lb_ref');
        if (ref) {
          await rpc('agent_claim_upline', { p_code: ref }).catch(() => {});
          await AsyncStorage.removeItem('lb_ref');
        }
      } catch {}
      let f: AgentFeed = {};
      try {
        f = asFeed(await rpcCached('agent_feed'));
      } catch {}
      rpcCached('cc_my_referral').catch(() => {}); // :1059 (answer not used by the dispatcher track)
      if (!f.has_code) {
        if (live) setPhase({ k: 'none' });
        return;
      }
      let o: ObProfile | null = null;
      try {
        const r = await rpcCached<{ profile?: ObProfile }>('agent_onboarding_status');
        o = (r && r.profile) || null;
      } catch {}
      if (!f.intent) {
        let pick: string = (await readTrack()) || '';
        if (pick !== 'dispatcher' && pick !== 'referral' && pick !== 'both') pick = '';
        if (f.has_dispatcher && f.opted_in) pick = 'both';
        else if (pick === 'dispatcher' && f.opted_in) pick = 'both';
        else if (pick === 'referral' && f.has_dispatcher) pick = 'both';
        if (pick) {
          try {
            await rpc('agent_set_intent', { p_intent: pick });
            f = { ...f, ...asFeed(await rpcCached('agent_feed')) };
          } catch {}
        }
      }
      if (!live) return;
      setFeed(f);
      setOb(o);
      setPhase({ k: 'ready' });
    })();
    return () => {
      live = false;
    };
  }, [boot]);

  const optedIn = !!feed.opted_in;
  const hasDisp = !!feed.has_dispatcher;
  const intent = feed.intent || '';
  const refOnly = optedIn && !hasDisp && intent !== 'dispatcher' && intent !== 'both';
  const noTrack = !optedIn && !hasDisp && !intent;
  const trackLabel = refOnly ? 'Referral Partner' : noTrack ? 'Partner portal' : optedIn ? 'Dispatcher · Partner' : 'Dispatcher';
  const nav = optedIn ? AGNAV_ALL : AGNAV_ALL.filter((n) => n[0] === 'dashboard' || n[0] === 'settings');
  const tabbar = optedIn ? MOB_OPTED : MOB_DISP;
  const obStatus = (ob && ob.status) || 'draft';
  const isVerified = obStatus === 'approved';
  const it = nav.find((n) => n[0] === tab);

  const reloadFeed = useCallback(async () => {
    try {
      const f = asFeed(await rpcCached('agent_feed'));
      if (Object.keys(f).length) setFeed(f);
    } catch {}
  }, []);
  // go() :2341 — the feed is read again on every tab change
  const go = useCallback(
    (id: string) => {
      setTab(id);
      reloadFeed();
    },
    [reloadFeed],
  );

  // the bell (:2361-2376): loaded at mount and every 60 s
  const loadBell = useCallback(async () => {
    let ns: Notif[] = [];
    try {
      ns = (await rpcCached<Notif[]>('cc_pocket_notifications', { p_limit: 30 })) || [];
    } catch {}
    setNotifs(ns);
  }, []);
  const ready = phase.k === 'ready';
  const bellRef = useRef(loadBell);
  useEffect(() => {
    if (!ready) return;
    const t = setInterval(() => bellRef.current(), 60000);
    Promise.resolve()
      .then(() => bellRef.current())
      .catch(() => {});
    return () => clearInterval(t);
  }, [ready]);

  // the device ping (boot :10124): now, every 2 minutes while open, and when the app comes back
  useEffect(() => {
    if (!ready) return;
    pingDevice();
    const t = setInterval(() => {
      if (AppState.currentState === 'active') pingDevice();
    }, 120000);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') pingDevice();
    });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [ready]);

  const unread = (notifs || []).filter((n) => !n.read_at).length;
  const value: Ctx = {
    phase,
    feed,
    ob,
    obStatus,
    isVerified,
    optedIn,
    hasDisp,
    refOnly,
    noTrack,
    trackLabel,
    nav,
    tabbar,
    tab,
    title: it ? it[1] : 'Dashboard',
    go,
    notifs,
    unread,
    loadBell,
    reloadFeed,
    restart: () => setBoot((b) => b + 1),
  };
  return <AgentCtx value={value}>{children}</AgentCtx>;
}

/** fmtWhen9 (:1063): "Jul 18, 6:16 AM", the year only when it is not this year */
export function fmtWhen(v?: string | null) {
  if (!v) return '';
  const d = new Date(v);
  if (isNaN(d.getTime())) return '';
  const o: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
  if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
  return d.toLocaleString(undefined, o);
}
/** money9 (:1061) */
export const money2 = (v: unknown) => '$' + Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
