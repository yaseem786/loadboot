// The signed-in carrier (or driver): who they are, which menu they get, and the few live
// numbers the shell shows everywhere. A native copy of the top of appView() in
// app/carrier/app.js (:2576) — same server calls, same decisions.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { nativeApplicationVersion } from 'expo-application';
import * as Device from 'expo-device';
import * as Location from 'expo-location';
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { alertToast, toast } from '@/components/toast';

import { useAuth } from './auth';
import { pingDevice } from './device';
import { rememberRole } from './portal';
import { hydrate, peekRpc, rpcCached } from './rcache';
import { supabase } from './supabase';
import { onTripIntent, tripIntent } from './trip-intent';

/** Another screen saved the dispatch preferences: the copy kept for the availability switch must be read again before it is written back. */
let prefsDirty = false;
export const markPrefsDirty = () => {
  prefsDirty = true;
};

export async function rpc<T = any>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args ?? {});
  // the server's own refusal codes (LB001…) travel with the error, like the web's rpc()
  if (error) throw Object.assign(new Error(error.message), { code: error.code, hint: error.hint });
  return data as T;
}

export type NavItem = [id: string, label: string, icon: string];

// NAV in app.js :2568
const OWNER_NAV: NavItem[] = [
  ['dashboard', 'Dashboard', 'dash'], ['health', 'Account Health', 'shield'], ['loads', 'Load Board', 'loads'], ['trips', 'My Loads', 'trips'],
  ['dispatcher', 'Dispatcher', 'handshake'], ['profile', 'My Profile', 'idcard'], ['fleet', 'Fleet', 'truck'], ['finance', 'Finance', 'finance'], ['documents', 'Documents', 'docs'],
  ['rates', 'Market Rates', 'tag'],
  ['notifications', 'Alerts', 'bell'],
  ['support', 'Support', 'support'], ['safety', 'Safety', 'sos'], ['account', 'Account', 'user'],
];
const EXTRA_TITLES: Record<string, string> = { notifications: 'Notifications', onboarding: 'Onboarding', settings: 'Settings', reinstate: 'Account reinstatement' };

// driverNav() in driver-mode.js :28 — built from the permissions the owner gave this driver
function driverNav(perms: string[]): NavItem[] {
  const p = new Set(perms);
  const has = (...k: string[]) => k.some((x) => p.has(x));
  const nav: NavItem[] = [['dashboard', 'Today', 'dash'], ['trips', 'My loads', 'trips']];
  if (has('loads.view_board')) nav.push(['loads', 'Load board', 'loads']);
  if (has('fleet.view', 'fleet.maintenance', 'fleet.edit_trucks')) nav.push(['fleet', 'Fleet', 'truck']);
  if (has('docs.view_status')) nav.push(['documents', 'Documents', 'docs']);
  if (has('finance.view_earnings', 'finance.add_expenses', 'finance.view_settlements')) nav.push(['finance', 'Earnings', 'finance']);
  if (has('loads.see_rates')) nav.push(['rates', 'Market rates', 'finance']);
  nav.push(['notifications', 'Alerts', 'bell'], ['safety', 'Safety', 'sos'], ['support', 'Support', 'support'], ['account', 'Me', 'user']);
  return nav;
}

export type Overview = {
  carrier?: string; compliance_ok?: boolean; org_id?: string; onboarding_stage?: string; trips_active?: number;
  account_status?: string; pause_scope?: string; pause_reason?: string;
  poa_required?: { factor?: string } | null;
  appeal_open?: { status?: string; kind?: string; staff_note?: string; at?: string } | null;
  driver_mode?: boolean;
};
export type DriverCtx = {
  role: string; carrier?: string; org_id?: string; perms?: string[]; membership_status?: string; fleet_driver?: unknown; email?: string;
  invite?: { carrier?: string; token?: string } | null;
};

type Phase =
  | { k: 'loading' }
  | { k: 'ready' }
  | { k: 'unlinked'; ctx: DriverCtx }
  | { k: 'blocked'; ctx: DriverCtx }
  | { k: 'notcarrier' }
  | { k: 'error' };

type CarrierState = {
  phase: Phase;
  reload: () => void;
  ov: Overview;
  drv: DriverCtx | null;
  nav: NavItem[];
  tabbar: string[];
  tab: string;
  title: string;
  go: (id: string) => void;
  /** unread notifications (bell + Alerts badge) and open booking requests (Load Board badge) */
  unread: number;
  offers: number;
  refreshUnread: () => void;
  /** Online / Offline for new loads; null until the saved value has been read */
  online: boolean | null;
  toggleOnline: () => Promise<void>;
  /** Settings → Customize: how many bottom-bar shortcuts (4 beside the Post button; a driver's bar has 5) */
  tabMax: number;
  /** Settings → Customize: save the carrier's own shortcuts (`lb_tabs`, this phone) — the bar changes at once */
  setTabs: (ids: string[]) => void;
};

const Ctx = createContext<CarrierState | null>(null);

// The owner reviewed one of this driver's own documents (driver_access_events 'doc.reviewed'): the Me page reloads its list.
const docReviewed = new Set<() => void>();
export function onDriverDocReviewed(f: () => void) {
  docReviewed.add(f);
  return () => {
    docReviewed.delete(f);
  };
}

// Something outside the portal changed who this login is (the driver invite page just joined a carrier): read it again.
const reloaders = new Set<() => void>();
export function reloadCarrier() {
  reloaders.forEach((f) => f());
}

export function CarrierProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const [phase, setPhase] = useState<Phase>({ k: 'loading' });
  const [ov, setOv] = useState<Overview>({});
  const [drv, setDrv] = useState<DriverCtx | null>(null);
  const [tab, setTab] = useState('dashboard');
  const [unread, setUnread] = useState(0);
  const [offers, setOffers] = useState(0);
  const [online, setOnline] = useState<boolean | null>(null);
  const prefs = useRef<Record<string, any> | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const f = () => setAttempt((n) => n + 1);
    reloaders.add(f);
    return () => {
      reloaders.delete(f);
    };
  }, []);
  // bottom-bar shortcuts the carrier picked in Settings (tabPrefs() in app.js :2630; same key `lb_tabs`)
  const [tabsSaved, setTabsSaved] = useState<string[] | null>(null);
  useEffect(() => {
    AsyncStorage.getItem('lb_tabs').then((v) => {
      try {
        const a = JSON.parse(v || 'null');
        if (Array.isArray(a) && a.length) setTabsSaved(a.map(String));
      } catch {}
    }, () => {});
  }, []);
  // the trip map asked for something on a trip's card: bring My Loads forward (the card does the rest)
  useEffect(() => onTripIntent(() => { if (tripIntent()) setTab('trips'); }), []);

  useEffect(() => {
    let alive = true;
    // One answer → the portal's state. Unlinked / blocked / not-a-carrier are only ever shown from a fresh answer.
    const apply = (ctx: DriverCtx | null, ovr: { v: Overview | null; e: Error | null } | null): boolean => {
      if (ctx?.role === 'unlinked') {
        setPhase({ k: 'unlinked', ctx });
        return true;
      }
      const d = ctx?.role === 'driver' ? ctx : null;
      if (d) {
        rememberRole('driver');
        setDrv(d);
        if (d.membership_status === 'suspended' || !d.fleet_driver) {
          setPhase({ k: 'blocked', ctx: d });
          return true;
        }
        // a tab the owner just took away lands on Today, like the web's reload (app.js :2618)
        const dn = driverNav(d.perms || []);
        setTab((t) => (dn.some((n) => n[0] === t) || ['notifications', 'onboarding', 'settings', 'reinstate'].includes(t) ? t : 'dashboard'));
        setOv({ carrier: d.carrier, compliance_ok: true, driver_mode: true, org_id: d.org_id });
        setOnline(true);
        setPhase({ k: 'ready' });
        return true;
      }
      if (!ovr) return false;
      if (ovr.e) {
        setPhase(/carrier account/i.test(ovr.e.message) ? { k: 'notcarrier' } : { k: 'error' });
        return true;
      }
      setDrv(null);
      setOv(ovr.v || {});
      setPhase({ k: 'ready' });
      return false; // owner: the availability switch is read next
    };
    (async () => {
      // Cold start / revisit: the last kept answers of this signed-in user draw the portal at once (no boot spinner);
      // the fresh answers below replace them quietly. Only a "ready" portal is drawn from the phone's copy.
      await hydrate();
      if (!alive) return;
      const kCtx = peekRpc<DriverCtx>('cc_my_driver_context');
      const kOv = peekRpc<Overview>('cc_pocket_overview');
      const kPrefs = peekRpc<Record<string, any>>('cc_get_dispatch_prefs');
      const ownerKept = !!kCtx && kCtx.role !== 'driver' && kCtx.role !== 'unlinked' && !!kOv;
      const driverKept = kCtx?.role === 'driver' && kCtx.membership_status !== 'suspended' && !!kCtx.fleet_driver;
      const drewKept = ownerKept || driverKept;
      if (drewKept) {
        apply(kCtx!, ownerKept ? { v: kOv!, e: null } : null);
        if (ownerKept && kPrefs) setOnline(kPrefs.available !== false);
      } else setPhase({ k: 'loading' });

      // the overview request leaves together with the driver-context one (bl_perf_0415)
      const ovP = rpcCached<Overview>('cc_pocket_overview').then((v) => ({ v, e: null }), (e: Error) => ({ v: null, e }));
      let ctx: DriverCtx | null = null;
      let ctxFailed = false;
      try {
        ctx = await rpcCached<DriverCtx>('cc_my_driver_context');
      } catch {
        // an owner whose driver-context call failed still gets the owner portal, like the web
        ctxFailed = true;
      }
      if (!alive) return;
      if (ctx?.role === 'unlinked' || ctx?.role === 'driver') {
        apply(ctx, null);
        return;
      }
      // a driver drawn from the phone's copy whose fresh context did not come: keep the driver portal (no network ≠ owner)
      if (ctxFailed && driverKept) return;
      const r = await ovP;
      if (!alive) return;
      // drawn from the phone's copy and the network is down: keep what is on screen instead of the error page
      if (r.e && drewKept && !/carrier account/i.test(r.e.message)) return;
      if (apply(null, r)) return;
      // Availability is stored in the dispatch preferences; if they fail to load the switch stays alive.
      try {
        prefs.current = (await rpcCached('cc_get_dispatch_prefs')) || {};
      } catch {
        prefs.current = kPrefs || { available: true };
      }
      if (alive) setOnline(prefs.current!.available !== false);
    })();
    return () => {
      alive = false;
    };
  }, [session?.user.id, attempt]);

  const ready = phase.k === 'ready';
  const isDriver = !!drv;

  // Settings → Security lists the devices signed in: this phone says it is here now and every 2 minutes while the
  // app is open (devPing9 in app.js :9597, bl_ux_0486 — CC → Carrier 360 reads it as "live now").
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

  // Driver presence (startHeartbeat in driver-mode.js :86): cc_driver_heartbeat on start, every minute and on return while
  // the app is in front, so the owner's Fleet card shows "Joined · online" and whether location is allowed on this phone.
  useEffect(() => {
    if (!ready || !isDriver) return;
    const beat = async () => {
      if (AppState.currentState !== 'active') return;
      let locationOn: boolean | null = null;
      try {
        locationOn = (await Location.getForegroundPermissionsAsync()).granted;
      } catch {}
      try {
        await rpc('cc_driver_heartbeat', {
          p_platform: Platform.OS === 'android' || Platform.OS === 'ios' ? Platform.OS : 'web',
          p_standalone: Platform.OS !== 'web',
          p_device: { model: Device.modelName || null, ua: ('LoadBoot app ' + (nativeApplicationVersion || '') + ' (' + Platform.OS + ' ' + String(Platform.Version) + ')').slice(0, 160) },
          p_location_on: locationOn,
        });
      } catch {}
    };
    beat();
    const t = setInterval(beat, 60000);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') beat();
    });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [ready, isDriver]);

  // The owner's changes reach this phone live (subscribe() in driver-mode.js :103): permissions → toast + read the context
  // again (the menu changes); paused / removed / resumed → read it again (the blocked page or the portal); a reviewed
  // document → toast. Also while the "Access paused" page is up, so it lifts by itself (renderBlocked :82).
  const drvOrg = drv?.org_id || null;
  const meId = session?.user.id || null;
  useEffect(() => {
    if (!drvOrg || !meId || (phase.k !== 'ready' && phase.k !== 'blocked')) return;
    let ch: ReturnType<typeof supabase.channel> | null = null;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const again = (ms: number) => timers.push(setTimeout(() => setAttempt((n) => n + 1), ms));
    try {
      ch = supabase
        .channel('drv-me-' + drvOrg)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'driver_access_events', filter: 'org_id=eq.' + drvOrg }, (payload: any) => {
          const ev = payload && payload.new;
          if (!ev || ev.user_id !== meId) return;
          const q = ev.payload || {};
          if (ev.kind === 'grants.changed') {
            const on = (q.added || []).length, off = (q.removed || []).length;
            toast((on ? on + ' turned on' : '') + (on && off ? ' · ' : '') + (off ? off + ' turned off' : '') + ' — refreshing your app.', 'action', 'Your carrier updated your access');
            again(1200);
          } else if (ev.kind === 'driver.suspended' || ev.kind === 'driver.removed' || ev.kind === 'driver.active') {
            again(600);
          } else if (ev.kind === 'doc.reviewed') {
            toast((q.kind === 'cdl' ? 'CDL' : q.kind === 'medical' ? 'Medical card' : 'Document') + ' ' + q.status + (q.note ? ' — ' + q.note : ''), q.status === 'approved' ? 'success' : 'warning', 'Document reviewed');
            docReviewed.forEach((f) => f());
          }
        })
        .subscribe();
    } catch {}
    return () => {
      timers.forEach(clearTimeout);
      try {
        if (ch) supabase.removeChannel(ch);
      } catch {}
    };
  }, [drvOrg, meId, phase.k]);

  const refreshUnread = useCallback(() => {
    rpc<{ read_at?: string | null }[]>('cc_pocket_notifications', { p_limit: 50 })
      .then((ns) => setUnread((ns || []).filter((n) => !n.read_at).length))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!ready) return;
    refreshUnread();
    if (isDriver) return; // a driver never receives offers
    const offersNow = () =>
      rpc<{ status?: string; expiry_at?: string | null }[]>('cc_carrier_offers', { p_limit: 50 })
        .then((os) => {
          const now = Date.now();
          setOffers((os || []).filter((o) => (o.status === 'sent' || o.status === 'viewed') && (!o.expiry_at || new Date(o.expiry_at).getTime() > now)).length);
        })
        .catch(() => {}); // leave the badge as it is — never guess a number
    offersNow();
    const t = setInterval(offersNow, 120000);
    return () => clearInterval(t);
  }, [ready, isDriver, refreshUnread]);

  const toggleOnline = useCallback(async () => {
    // the portal can be on screen (drawn from the phone's copy) before the saved preferences arrive: read them first,
    // so the save below never writes empty lanes / equipment over what the carrier set
    if (!prefs.current || prefsDirty) {
      try {
        prefs.current = (prefsDirty ? await rpc('cc_get_dispatch_prefs') : await rpcCached('cc_get_dispatch_prefs')) || {};
        prefsDirty = false;
      } catch {
        return alertToast('Could not update availability.');
      }
    }
    const dp = prefs.current || { available: true };
    const next = !(dp.available !== false);
    try {
      await rpc('cc_set_dispatch_prefs', {
        p: {
          min_rpm: dp.min_rpm || null, preferred_equipment: dp.preferred_equipment || [], preferred_lanes: dp.preferred_lanes || [],
          home_base: dp.home_base || null, max_deadhead_miles: dp.max_deadhead_miles || null, notes: dp.notes || null, available: next,
        },
      });
      prefs.current = { ...dp, available: next };
      setOnline(next);
      rpcCached('cc_get_dispatch_prefs').catch(() => {}); // the kept copy follows, so the next cold start shows the new state
    } catch (e) {
      alertToast((e as Error)?.message || 'Could not update availability.');
    }
  }, []);

  const nav = drv ? driverNav(drv.perms || []) : OWNER_NAV;
  // bl_ui_0392: 4 shortcuts beside the raised Post button; a driver has no Post button, so 5
  const tabMax = drv ? 5 : 4;
  const picked = (tabsSaved || []).filter((id) => nav.some((n) => n[0] === id)).slice(0, tabMax);
  const tabbar = picked.length ? picked : drv ? ['dashboard', 'trips', 'notifications', 'safety', 'account'] : ['dashboard', 'loads', 'trips', 'fleet'];
  const item = nav.find((n) => n[0] === tab);

  const value: CarrierState = {
    phase,
    reload: () => setAttempt((n) => n + 1),
    ov,
    drv,
    nav,
    tabbar: tabbar.filter((id) => nav.some((n) => n[0] === id)),
    tab,
    title: item ? item[1] : EXTRA_TITLES[tab] || 'Dashboard',
    go: setTab,
    unread,
    offers,
    refreshUnread,
    online,
    toggleOnline,
    tabMax,
    setTabs: (ids: string[]) => {
      setTabsSaved(ids);
      AsyncStorage.setItem('lb_tabs', JSON.stringify(ids)).catch(() => {});
    },
  };
  return <Ctx value={value}>{children}</Ctx>;
}

export function useCarrier() {
  const c = use(Ctx);
  if (!c) throw new Error('useCarrier must be used inside <CarrierProvider>');
  return c;
}
