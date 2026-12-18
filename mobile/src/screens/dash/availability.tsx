// Daily truck availability card — a native copy of renderAvailabilityCard() in
// app/carrier/availability.js (:37) as the Dashboard mounts it (app/carrier/app.js :4127-4141).
// Same five states, same words, same buttons. "✓ Still available today" is a real server call;
// the buttons that open the web's truck-posting form (not built natively yet) go to `onPost`.
import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, Text, View } from 'react-native';

import { CpBtn, RowS, RowT } from '@/components/cp';
import { tourRefFor } from '@/lib/tour-targets';
import { onFleetSaved, openDriverForm, openTruckForm, type FleetThen } from '@/lib/fleet-forms';
import { toast } from '@/components/toast';
import { notYet } from '@/components/shell';
import { onPosted, openPostingForm } from '@/lib/post-truck';
import { onboardingDone } from '@/lib/account';
import { rpc, useCarrier } from '@/lib/carrier';
import { DeepTarget } from '@/lib/deep';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { useCp, w } from '@/theme/cp';

export const AVAIL_RULE = 'Your dedicated LoadBoot dispatcher works your loads only while an availability post is confirmed within the last 24 hours. Posts expire daily — confirm every morning, or post the backhaul the moment you are booked.';

/** fleetGap() :14 */
export function fleetGap(status: any): string | null {
  const s = status || {};
  if (s.has_truck === false && s.has_driver === false) return 'truck and driver';
  if (s.has_truck === false) return 'truck';
  if (s.has_driver === false) return 'driver';
  return null;
}

/** agoText() :22 */
function agoText(hours: number | null | undefined) {
  if (hours == null) return '';
  if (hours < 1) return 'just now';
  if (hours < 24) return hours + 'h ago';
  const d = Math.floor(hours / 24);
  return d + ' day' + (d === 1 ? '' : 's') + ' ago';
}

// ---------------------------------------------------------------------------------------------
// bl_disp_0720 (owner plan 17 Dec 2026, preview approved "Plan bana do"): WHICH card, and when a ✕ is allowed.
// availPlan() is a line-for-line copy of availPlan() in app/carrier/availability.js — change both together.
//   hold → no ✕ · H1 setup → no ✕ · H4 confirm (24h+ unconfirmed or 20h+ old) → no ✕ · H7 on a load, no backhaul → ✕ per trip
//   H6 switched off → ✕ 7 days · H5 nothing posted → "Not working today" · HA insured TRUCK VINs not in Fleet → ✕ 7 days (bl_comp_0723)
//   H3 some trucks not posted → ✕ until tomorrow, per truck Post / Not today · H2 all posted → ✕ until the set changes
// H7, H6, HA and H2 are Dashboard only. A driver login never sees the card.
// ---------------------------------------------------------------------------------------------
export const AVAIL_DISMISS_KEY = 'lb:avail:x';
const DAY_MS = 86400000;
type Btn = { t: string; a: string; ghost?: boolean; primary?: boolean; truck?: string; vin?: string; keys?: string[]; until?: number };
export type AvailPlan = {
  kind: string; tone: 'green' | 'gold' | 'orange' | 'grey' | 'blue' | 'danger'; label: string; title: string; body: string;
  actions: Btn[]; rows?: { t: string; s?: string; d?: string; btns: Btn[] }[]; sub?: string; rule?: string;
  link?: { t: string; keys: string[]; until: number }; close?: { keys: string[]; until: number };
} | null;
export function availDayKey(now: number) { const d = new Date(now); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
export function availEndOfDay(now: number) { const d = new Date(now); d.setHours(24, 0, 0, 0); return d.getTime(); }
function shortDay(d: string) { try { return new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch { return ''; } }
function cityOf(dest: string) { return String(dest || '').split(',')[0].trim(); }

export function availPlan(s: any, at: any, dism: Record<string, number>, variant: string, now: number): AvailPlan {
  s = s || {}; dism = dism || {}; now = now || Date.now();
  const board = variant === 'board';
  const today = availDayKey(now);
  const off = (k: string) => Number(dism[k] || 0) > now;
  if (at && at.role === 'driver') return null;
  if (at && at.hold) {
    return { kind: 'hold', tone: 'danger', label: 'Account Health · on hold', title: at.hold.title || 'New bookings are on hold',
      body: 'New bookings are on hold, so your dispatcher is paused. Open Account Health to see why and what clears it. Loads already in transit go on.',
      actions: [{ t: 'Open Account Health', a: 'health' }] };
  }
  const gap = fleetGap(s);
  if (gap) {
    return { kind: 'setup', tone: 'orange', label: 'Setup needed', title: 'Post your availability — add your ' + gap + ' first',
      body: 'We post trucks, not accounts. Add at least one truck and one driver under Fleet, then post where the truck is today.',
      actions: [s.has_truck === false ? { t: '+ Add truck', a: 'add-truck' } : null,
                s.has_driver === false ? { t: '+ Add driver', a: 'add-driver', ghost: s.has_truck === false } : null].filter(Boolean) as Btn[] };
  }
  const trucks: any[] = at && Array.isArray(at.trucks) ? at.trucks : [];
  const live = Number(s.live || 0), fresh = Number(s.fresh || 0), paused = Number(s.paused || 0);
  const hrs: number | null | undefined = s.hours_since_confirm;
  const posted = trucks.filter((t) => t.posted);
  const oldest = posted.reduce((m, t) => Math.max(m, Number(t.confirmed_h || 0)), -1);
  if ((live > 0 && fresh === 0) || (fresh > 0 && (posted.length ? oldest >= 20 : hrs != null && hrs >= 20))) {
    const h4 = fresh > 0 ? (posted.length ? oldest : hrs) : hrs;
    return { kind: 'confirm', tone: 'gold', label: 'Confirm today',
      title: fresh > 0 ? 'Your post expires in ' + Math.max(1, 24 - Number(h4)) + 'h — still right?' : 'Your post is ' + (h4 != null ? h4 + ' hours' : 'a day') + ' old — still right?',
      body: fresh > 0 ? 'Confirm now so your dedicated dispatcher keeps working your loads. One tap if the truck is still there; update it if it moved.'
                      : 'Until you confirm, your dedicated dispatcher is paused on your loads. One tap if the truck is still there; update it if it moved.',
      actions: [{ t: '✓ Still available today', a: 'confirm' }, { t: 'Truck moved — update', a: 'post-empty', ghost: true }],
      rule: 'Posts expire 24 hours after you last confirm them.' };
  }
  if (!board) {
    const onLoad = trucks.find((t) => t.trip && !t.backhaul_posted && !off('h7:' + t.trip.id));
    if (onLoad) {
      const c = cityOf(onLoad.trip.destination);
      return { kind: 'backhaul', tone: 'blue', label: 'On a load' + (onLoad.unit_no ? ' · ' + onLoad.unit_no : ''),
        title: 'Delivering in ' + (onLoad.trip.destination || 'your drop city') + (onLoad.trip.delivery_date ? ' on ' + shortDay(onLoad.trip.delivery_date) : '') + '?',
        body: 'Post the backhaul now so your dispatcher can line up the load back before you unload. Empty miles cost you money.',
        actions: [{ t: 'Post backhaul' + (c ? ' from ' + c : ''), a: 'post-backhaul' }],
        close: { keys: ['h7:' + onLoad.trip.id], until: now + 60 * DAY_MS } };
    }
  }
  if (fresh === 0) {
    if (paused > 0 && live === 0) {
      if (board || off('h6')) return null;
      return { kind: 'off', tone: 'grey', label: 'You marked it not available', title: paused + ' truck' + (paused === 1 ? '' : 's') + ' switched off — dispatcher stopped',
        body: 'Nothing is being sourced for you right now, by your own choice. When the truck frees up, tap Available: everything you posted last time comes back, and you only enter today’s dates.',
        actions: [{ t: 'Available again', a: 'reactivate' }], close: { keys: ['h6'], until: now + 7 * DAY_MS } };
    }
    if (trucks.length && trucks.every((t) => t.trip)) return null; // every truck is on a load: H7 (or nothing) is the right card
    if (off('h5:' + today)) return null;
    return { kind: 'paused', tone: 'orange', label: 'Dispatcher paused', title: 'No availability posted today',
      body: 'Your dedicated dispatcher is not working your loads right now — we only source for trucks we know are free. Tell us where the truck is (30 seconds), or where it delivers if you are booked and need a backhaul.',
      actions: [{ t: '+ Post availability', a: 'post-empty' }, { t: 'Booked — need a backhaul', a: 'post-backhaul', ghost: true }],
      link: { t: 'Not working today →', keys: ['h5:' + today], until: availEndOfDay(now) },
      rule: 'Your dispatcher works only trucks posted in the last 24 hours.' };
  }
  if (!board) {
    // bl_comp_0723: only TRUCKS on the insurance are asked to be added; an undecided VIN gets "truck or trailer?",
    // answered on the server (carrier_coi_vin_kind). Trailers never come here. ✕ hides it for 7 days on this phone.
    const extra = coiMore(at).filter((v: any) => !off('ha:' + v.vin));
    if (extra.length) {
      const keys = extra.map((v: any) => 'ha:' + v.vin);
      return { kind: 'insurance', tone: 'green', label: 'Insurance verified', ...coiMoreText(extra),
        rows: extra.map(coiRow), actions: [], close: { keys, until: now + 7 * DAY_MS } };
    }
  }
  const unposted = at && !(Number(at.unlinked_fresh || 0) > 0)
    ? trucks.filter((t) => !t.posted && !t.paused && !t.trip && !off('nt:' + t.id + ':' + today)) : [];
  if (unposted.length && !off('h3:' + today)) {
    const total = trucks.filter((t) => !t.paused).length;
    const names = posted.map((t) => t.unit_no).filter(Boolean);
    if (board) {
      return { kind: 'some', tone: 'green', label: 'Dispatcher working · ' + posted.length + ' of ' + total + ' trucks',
        title: unposted.length + ' truck' + (unposted.length === 1 ? '' : 's') + ' with no availability today', body: '',
        actions: [{ t: 'Post your availability', a: 'post-empty' }], close: { keys: ['h3:' + today], until: availEndOfDay(now) } };
    }
    return { kind: 'some', tone: 'green', label: 'Dispatcher working · ' + posted.length + ' of ' + total + ' trucks',
      title: names.length ? 'Availability posted only for ' + names.join(', ') : 'Availability posted for ' + posted.length + ' truck' + (posted.length === 1 ? '' : 's'),
      body: 'Your dispatcher is sourcing loads for ' + (names.length ? names.join(', ') : 'your posted trucks') + ' only. A truck with no availability posted gets no loads today.',
      sub: 'No availability today',
      rows: unposted.map((t) => ({ t: t.unit_no || 'Truck', s: t.equipment || '',
        btns: [{ t: 'Post availability', a: 'post-truck', truck: t.id, primary: true }, { t: 'Not today', a: 'dismiss', keys: ['nt:' + t.id + ':' + today], until: availEndOfDay(now) }] })),
      actions: [{ t: 'Booked — post backhaul', a: 'post-backhaul', ghost: true }],
      close: { keys: ['h3:' + today], until: availEndOfDay(now) } };
  }
  if (board) return null;
  const sig = 'h2:' + (posted.length ? posted.map((t) => t.id).sort().join(',') : String(fresh));
  if (off(sig)) return null;
  const names2 = posted.map((t) => t.unit_no).filter(Boolean);
  let body2 = 'Your dispatcher is sourcing loads for ' + (names2.length ? names2.join(', ') : 'your truck') + ' right now. The post expires ' + (hrs != null ? 'in ' + Math.max(0, 24 - hrs) + 'h' : 'in 24h') + ' — confirm again tomorrow morning.';
  if (paused > 0) body2 += ' ' + paused + ' other truck' + (paused === 1 ? ' is' : 's are') + ' switched off.';
  return { kind: 'working', tone: 'green', label: 'Dispatcher working your loads',
    title: 'Availability live · ' + fresh + ' truck' + (fresh === 1 ? '' : 's') + ' · confirmed ' + agoText(hrs), body: body2,
    actions: [{ t: 'Booked — post backhaul', a: 'post-backhaul' }, { t: 'Edit this post', a: 'edit', ghost: true }],
    rule: 'full', close: { keys: [sig], until: now + 365 * DAY_MS } };
}

// ---------------------------------------------------------------------------------------------
// bl_comp_0723 — "your insurance lists N more trucks": a line-for-line copy of coiMore / coiMoreText / coiRow in
// app/carrier/availability.js. Same words and buttons on the Dashboard card, the live sheet and the Fleet plan.
// ---------------------------------------------------------------------------------------------
export function coiMore(at: any): any[] {
  return ((at && at.coi_extra) || []).filter((v: any) => v && v.vin && v.kind !== 'trailer');
}
export function coiMoreText(extra: any[]): { title: string; body: string } {
  const n = extra.length, one = n === 1, ask = extra.some((v: any) => !v.kind);
  return ask
    ? { title: 'Your insurance lists ' + n + ' more vehicle' + (one ? '' : 's'),
        body: 'Covered but not in your Fleet yet. Tell us what ' + (one ? 'it is' : 'each one is') + ': a truck is added with its VIN filled in; a trailer is just noted, nothing else to do.' }
    : { title: 'Your insurance lists ' + n + ' more truck' + (one ? '' : 's'),
        body: (one ? 'It is' : 'They are') + ' covered but not in your Fleet yet, so ' + (one ? 'it' : 'they') + ' cannot be posted. Add ' + (one ? 'it' : 'the ones you run on LoadBoot') + ' — the VIN is filled in for you.' };
}
export function coiRow(v: any): { t: string; s?: string; d?: string; btns: Btn[] } {
  return { t: v.vin, d: v.label ? v.label + (v.kind === 'truck' ? ' · truck' : ' · truck or trailer?') : v.descr || (v.kind ? '' : 'Truck or trailer?'),
    btns: v.kind === 'truck' ? [{ t: 'Add truck', a: 'add-vin', vin: v.vin, primary: true }]
      : [{ t: 'Truck · add it', a: 'vin-truck', vin: v.vin, primary: true }, { t: 'It’s a trailer', a: 'vin-trailer', vin: v.vin }] };
}
/** saves the answer on the server; a truck then opens Add truck with the VIN filled in */
export async function coiAnswer(b: Btn, after?: (vin: string, kind: string) => void, leave?: () => void, then?: FleetThen) {
  const k = b.a === 'vin-trailer' ? 'trailer' : 'truck';
  try { await rpc('carrier_coi_vin_kind', { p_vin: b.vin, p_kind: k }); }
  catch (e) { toast((e as Error)?.message || 'Could not save.', 'urgent', 'Not saved'); return; }
  if (k === 'truck') { leave?.(); openTruckForm({ vin: b.vin }, then); }
  else toast('Noted as a trailer. It stays covered — nothing to add or post for it.', 'success', 'Trailer ' + String(b.vin).slice(-6));
  after?.(String(b.vin), k);
}
/** the block for the live sheet and the Fleet plan (web: renderCoiMore). Reads cc_my_availability_trucks itself unless `at` is given. */
export function CoiMore({ at: atIn, style, onLeave, then }: { at?: any; style?: any; onLeave?: () => void; /** after the truck is saved (the quick post opens again) */ then?: FleetThen }) {
  const { p, x, dark } = useCp();
  const [at, setAt] = useState<any>(() => (atIn !== undefined ? atIn : peekRpc('cc_my_availability_trucks') ?? null));
  useEffect(() => {
    if (atIn !== undefined) { setAt(atIn); return; }
    rpcCached('cc_my_availability_trucks').then((v) => setAt(v || null), () => {});
  }, [atIn]);
  const extra = coiMore(at);
  if (!extra.length) return null;
  const tx = coiMoreText(extra);
  const ok = x('ok', '#4ade80');
  const after = (vin: string, kind: string) => setAt((a: any) => ({ ...a, coi_extra: ((a && a.coi_extra) || []).map((v: any) => (v.vin === vin ? { ...v, kind } : v)) }));
  return (
    <View style={[{ marginTop: 12, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(74,222,128,0.35)', borderLeftWidth: 4, borderLeftColor: ok, backgroundColor: 'rgba(74,222,128,0.07)', padding: 12 }, style]}>
      <RowS style={{ marginTop: 0, color: ok, fontFamily: w[800], letterSpacing: 0.23, textTransform: 'uppercase', fontSize: 11.52 }}>Insurance verified</RowS>
      <RowT style={{ marginTop: 2 }}>{tx.title}</RowT>
      <RowS style={{ marginTop: 4, lineHeight: 18.72 }}>{tx.body}</RowS>
      <View style={{ gap: 7, marginTop: 10 }}>
        {extra.map(coiRow).map((r) => (
          <View key={r.t} style={{ borderWidth: 1, borderColor: 'rgba(148,163,184,0.22)', borderRadius: 12, padding: 10, backgroundColor: dark ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.55)' }}>
            <RowT style={{ fontSize: 14 }}>
              {r.t}
              {r.s ? <Text style={{ fontFamily: w[400], fontSize: 12.5, color: p.ink2 }}>{'  · ' + r.s}</Text> : null}
            </RowT>
            {r.d ? <RowS style={{ marginTop: 2, fontSize: 12.8 }}>{r.d}</RowS> : null}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              {r.btns.map((b) => (
                <CpBtn key={b.t} size="sm" title={b.t} ghost={!b.primary} onPress={() => (b.a === 'add-vin' ? (onLeave?.(), openTruckForm({ vin: b.vin }, then)) : coiAnswer(b, after, onLeave, then))} style={{ flex: b.primary ? 1.4 : 1, minHeight: 38, borderRadius: 10 }} />
              ))}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

async function readDismiss(): Promise<Record<string, number>> {
  try { return JSON.parse((await AsyncStorage.getItem(AVAIL_DISMISS_KEY)) || '{}') || {}; } catch { return {}; }
}
async function saveDismiss(keys: string[], until: number): Promise<Record<string, number>> {
  const d = await readDismiss();
  const now = Date.now();
  Object.keys(d).forEach((k) => { if (!(Number(d[k]) > now)) delete d[k]; }); // drop what has run out
  keys.forEach((k) => { d[k] = until; });
  try { await AsyncStorage.setItem(AVAIL_DISMISS_KEY, JSON.stringify(d)); } catch {}
  // bl_disp_0726: the account remembers it too, so the website and every phone agree
  if (keys.length) rpc('carrier_avail_dismiss', { p_keys: keys, p_until: new Date(until).toISOString() }).catch(() => {});
  return d;
}
/** the device's hidden keys merged with the account's (cc_my_availability_status().dismiss); the later "until" wins */
export function mergeDismiss(local: Record<string, number>, server: Record<string, number> | null | undefined): Record<string, number> {
  const d = { ...local };
  Object.keys(server || {}).forEach((k) => { const v = Number((server as any)[k]); if (!(Number(d[k]) >= v)) d[k] = v; });
  return d;
}

export type AvailabilityCardProps = {
  /** 'board' only adds the 12px space under the card (Load Board, app.js :4727) and shows only what needs doing */
  variant?: 'dashboard' | 'board';
  /** the object from cc_my_availability_status(); leave it out and the card reads it itself */
  status?: any;
  /** opens the truck-posting form: mode is 'empty' or 'backhaul'; truckId preselects the truck ("Post" on one truck) */
  onPost?: (mode: string, truckId?: string) => void;
  /** "Available again"; without it the web falls back to onPost('empty') */
  onReactivate?: () => void;
  /** "+ Add truck" / "+ Add driver" (web: #fleet/add-truck, #fleet/add-driver); default opens the form */
  onFleet?: (which: 'truck' | 'driver') => void;
  /** after "✓ Still available today" succeeded (web: loadDashboard()) */
  onChanged?: () => void;
};

const TONE: Record<string, [string, string, string]> = {
  green: ['ok', '#4ade80', 'rgba(74,222,128,0.07)'], gold: ['gold', '#fbbf24', 'rgba(251,191,36,0.08)'], orange: ['', '#FC5305', 'rgba(252,83,5,0.08)'],
  grey: ['ink3', '#94a3b8', 'rgba(148,163,184,0.08)'], blue: ['link', '#38bdf8', 'rgba(56,189,248,0.08)'], danger: ['danger', '#f87171', 'rgba(248,113,113,0.07)'],
};

export function AvailabilityCard({ variant = 'dashboard', status, onPost, onReactivate, onFleet, onChanged }: AvailabilityCardProps) {
  const { p, x, dark } = useCp();
  const { go, ov } = useCarrier();
  const [own, setOwn] = useState<any>(() => peekRpc('cc_my_availability_status') ?? null);
  const [at, setAt] = useState<any>(() => peekRpc('cc_my_availability_trucks') ?? null);
  const [dism, setDism] = useState<Record<string, number> | null>(null);
  const [busy, setBusy] = useState(false);

  const read = useCallback(() => {
    if (status === undefined) rpcCached('cc_my_availability_status').then((v) => setOwn(v || null), () => setOwn(null));
    rpcCached('cc_my_availability_trucks').then((v) => setAt(v || null), () => setAt(null));
  }, [status]);
  useEffect(() => { read(); }, [read]);
  useEffect(() => { readDismiss().then(setDism); }, []);
  // a post made from the form (which opens over this screen) redraws the card
  useEffect(() => onPosted(read), [read]);
  useEffect(() => onFleetSaved(read), [read]);

  const s = status === undefined ? own : status;
  if (!s || !dism) return null; // app.js :4130 — no status, no card

  const post = (mode: string, label: string, truckId?: string) => (onPost ? onPost(mode, truckId) : notYet(label));
  // goFleet(which) in availability.js → #fleet/add-truck: the form itself opens (the Fleet page is not built yet)
  const fleet = (which: 'truck' | 'driver') => (onFleet ? onFleet(which) : which === 'truck' ? openTruckForm(null) : openDriverForm(null));

  // onConfirm in app.js :4134
  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ps = await rpc<any>('cc_my_truck_postings');
      const liveRows = (ps || []).filter((r: any) => r.is_live && r.status !== 'paused');
      if (!liveRows.length) {
        go('loads');
        return;
      }
      for (const r of liveRows) await rpc('cc_confirm_truck_posting', { p_id: r.id });
      toast('Confirmed for today — your dispatcher is working it.', 'success', '✓ Still available');
      read();
      onChanged?.();
    } catch (e) {
      toast((e as Error)?.message || 'Could not confirm.', 'urgent', 'Not confirmed');
    } finally {
      setBusy(false);
    }
  };
  const edit = async () => {
    let row: any = null;
    try { row = ((await rpc<any[]>('cc_my_truck_postings')) || []).find((r: any) => r.is_live && r.status !== 'paused') || null; } catch {}
    if (row) openPostingForm(row);
    else post('empty', 'Edit this post');
  };
  const hide = (keys: string[], until: number) => { saveDismiss(keys, until).then(setDism); };

  const plan = availPlan(s, at, mergeDismiss(dism, s && s.dismiss), variant, Date.now());
  if (!plan) return null;
  // "Setup needed" (no truck / no driver yet) waits until the onboarding steps are done: one thing at a time.
  if (plan.kind === 'setup' && !onboardingDone(ov)) return null;

  const run = (b: Btn) => {
    if (b.a === 'post-empty') post('empty', b.t);
    else if (b.a === 'post-backhaul') post('backhaul', b.t);
    else if (b.a === 'post-truck') post('empty', b.t, b.truck);
    else if (b.a === 'confirm') confirm();
    else if (b.a === 'reactivate') (onReactivate ? onReactivate() : post('empty', b.t));
    else if (b.a === 'edit') edit();
    else if (b.a === 'add-truck') fleet('truck');
    else if (b.a === 'add-driver') fleet('driver');
    else if (b.a === 'add-vin') openTruckForm({ vin: b.vin });
    else if (b.a === 'vin-truck' || b.a === 'vin-trailer') coiAnswer(b, (vin, kind) => setAt((a: any) => ({ ...a, coi_extra: ((a && a.coi_extra) || []).map((v: any) => (v.vin === vin ? { ...v, kind } : v)) })));   // bl_comp_0723
    else if (b.a === 'health') go('health');
    else if (b.a === 'dismiss' && b.keys) hide(b.keys, b.until || Date.now() + DAY_MS);
  };
  const [tk, tFallback, bg] = TONE[plan.tone] || TONE.green;
  const c = tk ? x(tk as any, tFallback) : tFallback;

  // LB_DEEP dashboard/loads 'availability' (bl_disp_0409: the Dispatcher tab's blockers land here)
  return (
    <DeepTarget tab={variant === 'board' ? 'loads' : 'dashboard'} ids={variant === 'board' ? ['availability'] : ['availability', 'avail', 'post-availability']} open={['post-availability']} onOpen={() => post('empty', '+ Post availability')} style={variant === 'board' ? { marginBottom: 12 } : null}>
    <View
      ref={tourRefFor('avail')}
      collapsable={false}
      style={[
        { borderRadius: 18, borderWidth: 1, borderColor: p.line, borderLeftWidth: 4, borderLeftColor: c, backgroundColor: bg, padding: 18, overflow: 'hidden' },
      ]}>
      {plan.close ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Hide" hitSlop={10} onPress={() => hide(plan.close!.keys, plan.close!.until)}
          style={{ position: 'absolute', top: 10, right: 10, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(148,163,184,0.16)', zIndex: 2 }}>
          <Text style={{ fontFamily: w[800], fontSize: 14, color: x('ink2', '#cbd5e1') }}>✕</Text>
        </Pressable>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, paddingRight: plan.close ? 30 : 0 }}>
          <RowS style={{ marginTop: 0, color: c, fontFamily: w[800], letterSpacing: 0.23, textTransform: 'uppercase', fontSize: 11.52, lineHeight: 17.86 }}>{plan.label}</RowS>
          <RowT style={{ marginTop: 2 }}>{plan.title}</RowT>
          {plan.body ? <RowS style={{ marginTop: 4, lineHeight: 18.72 }}>{plan.body}</RowS> : null}
          {plan.sub ? <RowS style={{ marginTop: 10, fontFamily: w[800] }}>{plan.sub}</RowS> : null}
        </View>
        {plan.rows && plan.rows.length ? (
          <View style={{ width: '100%', gap: 7 }}>
            {plan.rows.map((r) => (
              <View key={r.t} style={{ borderWidth: 1, borderColor: 'rgba(148,163,184,0.22)', borderRadius: 12, padding: 10, backgroundColor: dark ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.55)' }}>
                {/* one row per truck: name on top, then the two buttons side by side at equal height (owner, 17 Dec 2026) */}
                <RowT style={{ fontSize: 14 }}>
                  {r.t}
                  {r.s ? <Text style={{ fontFamily: w[400], fontSize: 12.5, color: p.ink2 }}>{'  · ' + r.s}</Text> : null}
                </RowT>
                {r.d ? <RowS style={{ marginTop: 2, fontSize: 12.8 }}>{r.d}</RowS> : null}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  {r.btns.map((b) => (
                    <CpBtn key={b.t} size="sm" title={b.t} ghost={!b.primary} onPress={() => run(b)} style={{ flex: b.primary ? 1.4 : 1, minHeight: 38, borderRadius: 10 }} />
                  ))}
                </View>
              </View>
            ))}
          </View>
        ) : null}
        {/* native-only polish (owner, 3 Dec 2026): two equal full-width buttons, the main one in the card's own colour */}
        {plan.actions.length || plan.link ? (
          <View style={{ alignSelf: 'stretch', width: '100%', gap: 8, marginTop: 2 }}>
            {plan.actions.map((a) => (
              <CpBtn
                key={a.t}
                title={a.t}
                ghost={a.ghost}
                disabled={a.a === 'confirm' && busy}
                onPress={() => run(a)}
                fill={a.ghost ? undefined : ['#0883F7', '#0A6FD6']}
                shadow="0px 12px 24px -12px rgba(8,131,247,0.8)"
                style={{ alignSelf: 'stretch', minHeight: 48, borderRadius: 14 }}
              />
            ))}
            {plan.link ? (
              <Pressable accessibilityRole="button" onPress={() => hide(plan.link!.keys, plan.link!.until)} style={{ minHeight: 40, justifyContent: 'center' }}>
                <Text style={{ fontFamily: w[800], fontSize: 14, color: x('link', '#38bdf8') }}>{plan.link.t}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
      {plan.rule ? (
        <RowS style={{ marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(148,163,184,0.18)', color: x('ink3', '#94a3b8'), lineHeight: 18.72 }}>
          <Text style={{ fontFamily: w[800], color: x('ink2', '#cbd5e1') }}>{plan.rule === 'full' ? 'The rule: ' : 'Rule: '}</Text>
          {plan.rule === 'full' ? AVAIL_RULE : plan.rule}
        </RowS>
      ) : null}
    </View>
    </DeepTarget>
  );
}
