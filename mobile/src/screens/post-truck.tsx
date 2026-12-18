// "Post your truck" — a native copy of openQuickPost() and openPostingForm() in app/carrier/app.js
// (:4206, :4313) with the place / destination pickers and the fleet gate from
// app/carrier/availability.js (:137, :183, :215). Same server calls, same rules, same words.
// Like the web, the form opens over whatever screen is showing: call openQuickPost() /
// openPostingForm() from anywhere; <PostTruckHost /> is mounted once in the shell.
// Not copied: the form telemetry (fpWatch).
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';

import { CpBtn, Icon, RowS, RowT } from '@/components/cp';
import { Field, FormSec as Sec, NO_FLAGS, Req, Select, Sheet, type Flags } from '@/components/cpx';
import { toast } from '@/components/toast';
import { US_CITIES, US_STATES } from '@/data/us-places';
import { rpc, useCarrier } from '@/lib/carrier';
import { fpDone, useFpWatch } from '@/lib/form-progress';
import { afterFleetSave, openDriverForm, openTruckForm } from '@/lib/fleet-forms';
import { afterPost, current, onPosted, openPostingForm, openQuickPost, setReq as set, subscribe, type PostPreset } from '@/lib/post-truck';
import { AVAIL_RULE, coiAnswer, coiMore, coiRow, fleetGap } from '@/screens/dash/availability';
import { useCp, w } from '@/theme/cp';

export { onPosted, openPostingForm, openQuickPost, type PostPreset };

const DRAFT = 'lb:draft:avail:'; // PREFIX + key in shared/ui/formDraft.js
const soft = <T,>(pr: Promise<T>, fb: T) => pr.catch(() => fb);
const isoDay = (plus = 0) => new Date(Date.now() + plus * 864e5).toISOString().slice(0, 10);

type FleetData = { trucks: any[]; drivers: any[]; posts: any[]; dp: Record<string, any> | null; /** truck id → driver id (bl_fleet_0592) */ td: Record<string, string> };
async function readFleet(): Promise<FleetData> {
  const [trucks, sd, drivers, posts, dp, td] = await Promise.all([
    soft(rpc<any[]>('cc_pocket_trucks'), []), soft(rpc<Record<string, boolean> | null>('cc_pocket_truck_side_doors'), null), // pocketTrucks() in shared/api.js :1241
    soft(rpc<any[]>('cc_pocket_drivers'), []), soft(rpc<any>('cc_my_truck_postings'), []), soft(rpc<Record<string, any> | null>('cc_get_dispatch_prefs'), null),
    soft(rpc<Record<string, string> | null>('cc_pocket_truck_drivers'), null),
  ]);
  const act = (r: any) => String((r && r.status) || 'active') !== 'inactive';
  const ts = (Array.isArray(trucks) ? trucks : []).filter(act).map((t) => (sd && sd[t.id] !== undefined ? { ...t, has_side_door: sd[t.id] } : t));
  return { trucks: ts, drivers: (Array.isArray(drivers) ? drivers : []).filter(act), posts: Array.isArray(posts) ? posts : (posts && posts.rows) || [], dp: dp || null, td: td && typeof td === 'object' ? td : {} };
}

// ------------------------------------------------------------------ place picker (buildPlacePicker :137)
const OTHER = '__other__';
type Place = { state: string; citySel: string; cityTxt: string; zip: string };
const citiesIn = (st: string) => {
  const out: string[] = [];
  if (st) US_CITIES.forEach((c) => { const i = c.lastIndexOf(', '); if (i > 0 && c.slice(i + 2) === st) out.push(c.slice(0, i)); });
  return out;
};
function placeOf(v?: { city?: string | null; state?: string | null; zip?: string | null; text?: string | null } | null): Place {
  v = v || {};
  let city = v.city || '', state = v.state || '';
  if ((!city || !state) && v.text) {
    const i = String(v.text).lastIndexOf(', ');
    if (i > 0) { city = city || v.text.slice(0, i); state = state || v.text.slice(i + 2).toUpperCase(); }
  }
  const known = !!city && citiesIn(state).indexOf(city) >= 0;
  return { state, citySel: known ? city : city ? OTHER : '', cityTxt: known ? '' : city, zip: v.zip || '' };
}
function placeGet(pl: Place) {
  const city = (pl.citySel === OTHER ? pl.cityTxt : pl.citySel || '').trim();
  return { city, state: pl.state || '', zip: pl.zip.trim(), text: city && pl.state ? city + ', ' + pl.state : '' };
}
const STATE_OPTS: [string, string][] = [['', 'State…'] as [string, string]].concat(US_STATES.map((s) => [s[0], s[0] + ' — ' + s[1]] as [string, string]));

function PlacePicker({ value: pl, onChange, withZip, cityPlaceholder }: { value: Place; onChange: (p: Place) => void; withZip?: boolean; cityPlaceholder?: string }) {
  const list = citiesIn(pl.state);
  // The keyboard opens by itself only when the driver has just chosen "Other city". A form that opens with a typed
  // city already in it must not raise the keyboard: on the iPhone that covered the whole sheet as it appeared.
  const [picked, setPicked] = useState(false);
  const cityOpts: [string, string][] = pl.state
    ? [['', list.length ? 'City… (' + list.length + ' in ' + pl.state + ')' : 'City…'] as [string, string]].concat(list.map((c) => [c, c] as [string, string]), [[OTHER, 'Other city — type it']])
    : [['', 'Pick a state first']];
  return (
    <View style={{ gap: 10 }}>
      <Select title="State" value={pl.state} options={STATE_OPTS} onChange={(v) => onChange({ ...pl, state: v, citySel: '', cityTxt: '' })} />
      <Select title="City" value={pl.citySel} options={cityOpts} onChange={(v) => { setPicked(v === OTHER); onChange({ ...pl, citySel: v, cityTxt: v === OTHER ? pl.cityTxt : '' }); }} />
      {pl.citySel === OTHER ? <Field autoFocus={picked} placeholder={cityPlaceholder || 'City name (e.g. Laredo)'} value={pl.cityTxt} onChangeText={(v) => onChange({ ...pl, cityTxt: v })} /> : null}
      {withZip ? <Field keyboardType="number-pad" maxLength={5} placeholder="ZIP code (optional)" value={pl.zip} onChangeText={(v) => onChange({ ...pl, zip: v.replace(/\D/g, '').slice(0, 5) })} /> : null}
    </View>
  );
}

// ------------------------------------------------------------------ destination picker (buildDestPicker :183)
type Dest = { mode: 'any' | 'state' | 'city'; st: string; place: Place };
function destOf(text: string | null | undefined, allowAnywhere: boolean): Dest {
  const t = (text || '').trim();
  const none = placeOf({});
  if (!t) return { mode: allowAnywhere ? 'any' : 'state', st: '', place: none };
  if (/^[A-Za-z]{2}$/.test(t)) return { mode: 'state', st: t.toUpperCase(), place: none };
  if (t.indexOf(',') > 0) return { mode: 'city', st: '', place: placeOf({ text: t }) };
  const m = US_STATES.find((s) => s[1].toLowerCase() === t.toLowerCase());
  return { mode: 'state', st: m ? m[0] : '', place: none };
}
const destGet = (d: Dest) => (d.mode === 'any' ? '' : d.mode === 'state' ? d.st || '' : placeGet(d.place).text || '');
const destValid = (d: Dest) => (d.mode === 'any' ? true : d.mode === 'state' ? !!d.st : !!(placeGet(d.place).city && placeGet(d.place).state));

function DestPicker({ value: d, onChange, allowAnywhere }: { value: Dest; onChange: (d: Dest) => void; allowAnywhere: boolean }) {
  const modes: [string, string][] = [];
  if (allowAnywhere) modes.push(['any', 'Anywhere — best paying load wins']);
  modes.push(['state', 'Toward a state (e.g. TX)'], ['city', 'Toward a city (e.g. Dallas, TX)']);
  return (
    <View style={{ gap: 10 }}>
      <Select title="Where I want to end up" value={d.mode} options={modes} onChange={(v) => onChange({ ...d, mode: v as Dest['mode'] })} />
      {d.mode === 'state' ? <Select title="State" value={d.st} options={STATE_OPTS} onChange={(v) => onChange({ ...d, st: v })} /> : null}
      {d.mode === 'city' ? <PlacePicker value={d.place} onChange={(pl) => onChange({ ...d, place: pl })} cityPlaceholder="City you want to reload toward" /> : null}
    </View>
  );
}

// ------------------------------------------------------------------ <input type="date" class="cp-in">
const localIso = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const fromIso = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date();
};
export function DateField({ value, onChange, label, style, past }: { value: string; onChange: (iso: string) => void; label: string; style?: object; /** allow dates before today (a service already done) */ past?: boolean }) {
  const { p } = useCp();
  const [iosOpen, setIosOpen] = useState(false);
  if (Platform.OS === 'web') return <Field accessibilityLabel={label} placeholder="yyyy-mm-dd" value={value} onChangeText={onChange} style={style} />; // browser preview only
  const shown = /^(\d{4})-(\d{2})-(\d{2})$/.test(value) ? value.slice(5, 7) + '/' + value.slice(8, 10) + '/' + value.slice(0, 4) : '';
  const open = () => {
    if (Platform.OS === 'android') DateTimePickerAndroid.open({ value: fromIso(value), mode: 'date', minimumDate: past ? undefined : new Date(), onValueChange: (_e, d) => onChange(localIso(d)) });
    else setIosOpen(!iosOpen);
  };
  return (
    <View style={style}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={open} style={{ height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: p.fieldLine, borderRadius: 11, paddingHorizontal: 12, backgroundColor: p.field }}>
        <Text style={{ fontFamily: w[400], fontSize: 14.72, color: shown ? p.fieldInk : p.placeholder }}>{shown || 'mm/dd/yyyy'}</Text>
        <Text style={{ fontSize: 14, color: p.fieldInk }}>📅</Text>
      </Pressable>
      {iosOpen ? <DateTimePicker value={fromIso(value)} mode="date" display="inline" minimumDate={past ? undefined : new Date()} onValueChange={(_e, d) => { onChange(localIso(d)); setIosOpen(false); }} /> : null}
    </View>
  );
}

/** .cp-chip2 (carrier.css :259, carrier-dark.css :57) */
export function Chip2({ on, onPress, children, sub, style }: { on: boolean; onPress: () => void; children: ReactNode; sub?: string; style?: object }) {
  const { dark } = useCp();
  const fg = on ? '#FFFFFF' : dark ? '#b9c6db' : '#475569';
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress}
      style={[{ minHeight: 44, justifyContent: 'center', borderRadius: 999, borderWidth: 1, paddingVertical: 7, paddingHorizontal: 12, backgroundColor: on ? '#0883F7' : dark ? 'rgba(255,255,255,0.05)' : '#f1f5f9', borderColor: on ? '#0883F7' : dark ? 'rgba(255,255,255,0.12)' : '#e2e8f2' }, style]}>
      <Text style={{ fontFamily: w[600], fontSize: 13.12, color: fg }}>{children}</Text>
      {sub ? <Text style={{ fontFamily: w[600], fontSize: 11.2, color: fg, opacity: 0.75 }}>{sub}</Text> : null}
    </Pressable>
  );
}

/** the small ghost button inside a sentence ("More details", "Booked? Post a backhaul →") */
export function MiniGhost({ title, onPress, style }: { title: string; onPress: () => void; style?: object }) {
  const { p } = useCp();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={10} style={[{ alignSelf: 'flex-start', borderRadius: 12, borderWidth: 1, borderColor: p.ghostLine, backgroundColor: p.ghost, paddingVertical: 3, paddingHorizontal: 9 }, style]}>
      <Text style={{ fontFamily: w[700], fontSize: 12.48, color: p.ghostInk }}>{title}</Text>
    </Pressable>
  );
}

/** fleetGateBody() :215 */
function FleetGate({ trucks, drivers, onFleet }: { trucks: number; drivers: number; onFleet: (which: 'truck' | 'driver') => void }) {
  const { x } = useCp();
  const st = { has_truck: trucks > 0, has_driver: drivers > 0 };
  return (
    <View>
      <View style={{ borderLeftWidth: 4, borderLeftColor: '#FC5305', backgroundColor: 'rgba(252,83,5,0.08)', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 12 }}>
        <RowT>{'Add your ' + (fleetGap(st) || 'truck and driver') + ' first'}</RowT>
        <RowS style={{ marginTop: 4, lineHeight: 19.34 }}>Availability is posted per truck, and a dispatcher only sells a unit with a driver behind it. Add at least one truck (with its VIN) and one driver under Fleet — then come back here; it takes a minute.</RowS>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {!st.has_truck ? <CpBtn title="+ Add truck" onPress={() => onFleet('truck')} /> : null}
        {!st.has_driver ? <CpBtn ghost={!st.has_truck} title="+ Add driver" onPress={() => onFleet('driver')} /> : null}
      </View>
      <RowS style={{ marginTop: 12, fontSize: 12.8, lineHeight: 19.2, color: x('ink3', '#94a3b8') }}>{AVAIL_RULE}</RowS>
    </View>
  );
}

/** the server's refusals that get their own words (:4294-4297, :4478-4482); true = handled */
function postError(e: any, close: () => void, goFleet: () => void): boolean {
  const code = e && e.code;
  // bl_disp_0725: the trailer's own refusal carries its own words
  if ((code === 'LB001' || code === 'LB002') && /trailer/i.test((e && e.message) || '')) { toast(e.message, 'urgent', 'Trailer not ready'); return true; }
  if (code === 'LB001') { toast('This truck is not on your certificate of insurance, so it cannot be posted for dispatch. Add the VIN to your policy schedule and upload the updated certificate — we verify it the same day.', 'urgent', 'Not on your insurance'); return true; }
  if (code === 'LB002') { toast('This truck has no valid VIN on file. Add it under Fleet first — brokers check the VIN before they release a load.', 'urgent', 'VIN required'); return true; }
  if (code === 'LB006') { toast((e && e.message) || 'Upload your insurance ID card or vehicle schedule under Documents so we can match this truck’s VIN.', 'urgent', 'VIN needed from your insurance'); return true; }
  if (code === 'LB003' || code === 'LB004') { close(); toast((e && e.message) || 'Add your truck and driver under Fleet first.', 'urgent', 'Fleet needed'); setTimeout(goFleet, 900); return true; }
  return false;
}

export function PostTruckHost() {
  const req = useSyncExternalStore(subscribe, current, current);
  const { go } = useCarrier();
  const [fleet, setFleet] = useState<{ n: number; d: FleetData } | null>(null);
  const n = req ? req.n : 0;

  useEffect(() => {
    if (!n) return;
    let alive = true;
    readFleet().then((d) => {
      if (!alive) return;
      // Owner rule (8 Oct 2026): the FIRST post ever asks everything once (the full form)
      const cur = current();
      if (cur && cur.n === n && cur.k === 'quick' && d.trucks.length && d.drivers.length && !d.posts.length) {
        toast('First post: tell us everything once — from tomorrow it is three taps.', 'action', 'Post your availability');
        openPostingForm(null, 'empty');
        return;
      }
      setFleet({ n, d });
    });
    return () => {
      alive = false;
    };
  }, [n]);

  if (!req || !fleet || fleet.n !== req.n) return null; // like the web, nothing shows until the fleet has been read
  const close = () => set(null);
  const goFleet = () => { close(); go('fleet'); };
  const goDocs = () => { close(); go('documents'); };
  const d = fleet.d;
  if (!d.trucks.length || !d.drivers.length)
    return (
      <Sheet title="Post your availability" onClose={close}>
        <FleetGate trucks={d.trucks.length} drivers={d.drivers.length} onFleet={(which) => { close(); if (which === 'truck') openTruckForm(null); else openDriverForm(null); }} />
      </Sheet>
    );
  // bl_disp_0721: a new EMPTY post on a truck that is already live shows the live post, not a second form
  const isNew = req.k === 'quick' || (!req.existing && (req.kind || 'empty') !== 'backhaul');
  if (isNew) {
    const tid = req.k === 'full' && req.preset ? req.preset.truck_id : undefined;
    const one = tid ? liveFor(d.posts, tid) : null;
    const all = d.trucks.map((t) => liveFor(d.posts, t.id));
    if (one) return <LiveSheet key={req.n} rows={[one]} d={d} close={close} go={go} />;
    if (!tid && all.length && all.every(Boolean)) return <LiveSheet key={req.n} rows={all} d={d} close={close} go={go} />;
  }
  return req.k === 'quick' ? <Quick key={req.n} d={d} truckId={req.truck} close={close} goFleet={goFleet} goDocs={goDocs} /> : <Full key={req.n} d={d} existing={req.existing} kindPreset={req.kind} preset={req.preset || null} close={close} goFleet={goFleet} />;
}

// ------------------------------------------------------------------ quick post (:4206)
// Premium pass (owner, 17 Dec 2026): each truck is a card with its driver on it (bl_fleet_0592: one driver per truck, picking
// one who is on another truck moves them; "+ Add a new driver" opens the form and comes back here), three steps, and at the
// end the trucks the insurance lists that are not in Fleet yet (bl_comp_0723), else "+ Add another truck".
// Web twin: openQuickPost() in app/carrier/app.js (data-lb="qp-…"). Change both together.
const ADD_DRIVER = '__add_driver__';
const ADD_TRUCK = '__add_truck__';

type QpTone = 'ok' | 'warn' | 'mut' | 'bad' | 'blue';
function QpChip({ tone, t }: { tone: QpTone; t: string }) {
  const { dark } = useCp();
  const c = qpTone(tone, dark);
  return <View style={{ backgroundColor: c[0], borderRadius: 999, paddingVertical: 4, paddingHorizontal: 8 }}><Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 11.2, lineHeight: 13, color: c[1] }}>{t}</Text></View>;
}

/** chip / band colours: [background, text, band background, band line] */
function qpTone(tone: QpTone, dark: boolean): [string, string, string, string] {
  return ({
    ok: dark ? ['rgba(74,222,128,0.12)', '#86efac', 'rgba(74,222,128,0.10)', 'rgba(74,222,128,0.22)'] : ['rgba(22,163,74,0.1)', '#166534', 'rgba(22,163,74,0.09)', 'rgba(22,163,74,0.18)'],
    warn: dark ? ['rgba(251,191,36,0.12)', '#fcd34d', 'rgba(251,191,36,0.09)', 'rgba(251,191,36,0.2)'] : ['rgba(217,119,6,0.12)', '#92400E', 'rgba(251,191,36,0.12)', 'rgba(217,119,6,0.18)'],
    bad: dark ? ['rgba(248,113,113,0.13)', '#fca5a5', 'rgba(248,113,113,0.1)', 'rgba(248,113,113,0.22)'] : ['rgba(220,38,38,0.09)', '#991B1B', 'rgba(220,38,38,0.07)', 'rgba(220,38,38,0.16)'],
    blue: dark ? ['rgba(59,157,255,0.14)', '#7cc0ff', 'rgba(59,157,255,0.11)', 'rgba(59,157,255,0.24)'] : ['rgba(8,131,247,0.1)', '#0868C9', 'rgba(8,131,247,0.08)', 'rgba(8,131,247,0.18)'],
    mut: dark ? ['rgba(255,255,255,0.08)', '#cbd5e1', 'rgba(255,255,255,0.05)', 'rgba(255,255,255,0.1)'] : ['rgba(100,116,139,0.12)', '#4B5A6E', 'rgba(100,116,139,0.08)', 'rgba(100,116,139,0.16)'],
  } as Record<QpTone, [string, string, string, string]>)[tone];
}
/** the truck's VIN against the certificate of insurance (cc_coi_vehicles().trucks[].coverage). Web twin: qpCov() in app.js */
export function qpCov(t: any, cov: string | undefined): { tone: QpTone; t: string } {
  if (!t.vin) return { tone: 'warn', t: 'No VIN yet' };
  const v = '…' + String(t.vin).slice(-6);
  if (cov === 'covered') return { tone: 'ok', t: '✓ Insured · ' + v };
  if (cov === 'not_covered') return { tone: 'bad', t: 'Not insured · ' + v };
  if (cov === 'coi_vins_pending') return { tone: 'warn', t: 'Insurance pending · ' + v };
  if (cov === 'no_coi') return { tone: 'warn', t: 'No insurance on file' };
  return { tone: 'mut', t: v };
}

/** what a truck that is NOT live is doing now: on a load / switched off / never posted / not posted today. Web twin: qpNow() */
export function qpNow(t: any, posts: any[], st: any | null): { tone: QpTone; t: string } {
  if (st && st.trip) return { tone: 'blue', t: 'On a load' + (st.trip.destination ? ' · to ' + String(st.trip.destination).split(',')[0] : '') };
  if (st && st.paused) return { tone: 'mut', t: 'Switched off' };
  if (!posts.some((r) => r.truck_id === t.id)) return { tone: 'warn', t: 'Never posted' };
  return { tone: 'warn', t: 'Not posted today' };
}

/** why this truck cannot be posted, the same rule cc_post_truck enforces (assert_vin_dispatchable: no valid VIN = LB002,
 *  not on the insurance = LB001, insurance VINs pending = LB006); null = it can be posted. Web twin: qpBlock() in app.js */
export function qpBlock(t: any, cov: string | undefined): { t: string; s: string; btn: string; fix: 'vin' | 'docs' } | null {
  if (!t.vin || String(t.vin).length !== 17) return { t: 'Add its VIN to post this truck', s: 'Brokers check the VIN before they release a load.', btn: 'Add VIN', fix: 'vin' };
  if (cov === 'not_covered') return { t: 'Not on your insurance — it can’t be posted', s: 'Ask your agent to add this VIN to the policy, then upload the new certificate.', btn: 'Upload insurance', fix: 'docs' };
  if (cov === 'coi_vins_pending') return { t: 'Your insurance VINs are pending', s: 'Upload the vehicle schedule or ID card so we can match this VIN.', btn: 'Upload insurance', fix: 'docs' };
  return null;
}

/** the driver choices for one truck: the ones on another truck say so (picking them moves them), and the last one adds a driver */
export function driverOpts(t: any, drivers: any[], td: Record<string, string>, trucks: any[]): [string, string][] {
  const unitOf = (tid: string) => (trucks.find((r) => r.id === tid) || {}).unit_no;
  return ([['', 'No driver set']] as [string, string][]).concat(
    drivers.map((dr) => {
      const other = Object.keys(td).find((k) => td[k] === dr.id && k !== t.id);
      return [String(dr.id), (dr.name || 'Driver') + (other && unitOf(other) ? ' · now on ' + unitOf(other) : '')] as [string, string];
    }),
    [[ADD_DRIVER, '+ Add a new driver']],
  );
}

/** the strip on top of an insurance-only card (QpCoi). Web twin: band9() */
function QpBand({ tone, t, r }: { tone: QpTone; t: string; r: string }) {
  const { dark } = useCp();
  const c = qpTone(tone, dark);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, paddingHorizontal: 14, backgroundColor: c[2], borderBottomWidth: 1, borderBottomColor: c[3] }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c[1] }} />
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: w[800], fontSize: 10.6, letterSpacing: 0.7, color: c[1] }}>{t}</Text>
      <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 11.5, color: c[1] }}>{r}</Text>
    </View>
  );
}

function QpTruck({ t, on, live, now, cov, driverId, opts, busy, onPick, onDriver, onFix }: { t: any; on: boolean; live: any | null; now: { tone: QpTone; t: string } | null; cov?: string; driverId: string; opts: [string, string][]; busy: boolean; onPick: () => void; onDriver: (v: string) => void; onFix: (fix: 'vin' | 'docs') => void }) {
  const { p, x, dark } = useCp();
  const blue = dark ? '#3b9dff' : '#0883F7';
  const left = live ? hrsLeft(live) : null;
  const ins = qpCov(t, cov);
  // a truck the server would refuse is not a choice here (owner, 18 Dec 2026): locked, with the reason and its fix
  const blk = live ? null : qpBlock(t, cov);
  const bad = qpTone('bad', dark);
  return (
    <View style={{ borderRadius: 16, borderWidth: 1.5, overflow: 'hidden', borderColor: on ? blue : live ? (dark ? 'rgba(74,222,128,0.3)' : 'rgba(22,163,74,0.3)') : dark ? 'rgba(255,255,255,0.1)' : p.line,
      backgroundColor: on ? (dark ? 'rgba(59,157,255,0.08)' : 'rgba(8,131,247,0.04)') : dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF',
      boxShadow: on ? '0 0 0 3px ' + (dark ? 'rgba(59,157,255,0.16)' : 'rgba(8,131,247,0.13)') : undefined }}>
      <Pressable accessibilityRole={live ? 'button' : 'radio'} accessibilityState={live ? undefined : { checked: on, disabled: !!blk }} accessibilityLabel={'Unit ' + (t.unit_no || '?') + (blk ? ', ' + blk.t : '')} onPress={blk ? undefined : onPick}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12, paddingBottom: 11, paddingHorizontal: 14 }}>
          <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: live ? (dark ? 'rgba(74,222,128,0.14)' : 'rgba(22,163,74,0.12)') : blk ? (dark ? 'rgba(255,255,255,0.06)' : 'rgba(100,116,139,0.1)') : dark ? 'rgba(59,157,255,0.14)' : 'rgba(8,131,247,0.1)' }}>
            <Icon name={live ? 'check' : 'truck'} size={20} color={live ? x('ok', '#16a34a') : blk ? (dark ? '#8EA2C3' : '#5F6B7A') : dark ? '#7cc0ff' : '#0868C9'} sw={live ? 2.4 : 1.8} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
            <Text style={{ fontFamily: w[800], fontSize: 15.2, lineHeight: 19.8, color: x('ink', p.ink) }}>{'Unit ' + (t.unit_no || '?') + (t.equipment ? ' · ' + t.equipment : '')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
              {live ? <QpChip tone="ok" t={'✓ Live' + (left != null ? ' · ' + left + ' h left' : '')} /> : null}
              {live ? <QpChip tone="mut" t={'📍 ' + placeTxt(live)} /> : now ? <QpChip tone={now.tone} t={now.t} /> : null}
              <QpChip tone={ins.tone} t={ins.t} />
            </View>
          </View>
          {live ? (
            <Text style={{ fontFamily: w[800], fontSize: 13, color: blue }}>View ›</Text>
          ) : blk ? (
            <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: bad[0] }}>
              <Icon name="lock" size={13} color={bad[1]} sw={2.2} />
            </View>
          ) : (
            <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? blue : dark ? 'rgba(255,255,255,0.25)' : '#c4cfdc', backgroundColor: on ? blue : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {on ? <Icon name="check" size={13} color="#FFFFFF" sw={3} /> : null}
            </View>
          )}
        </View>
      </Pressable>
      {blk ? (
        <View style={{ borderTopWidth: 1, borderTopColor: bad[3], backgroundColor: bad[2], paddingVertical: 10, paddingHorizontal: 14, gap: 9 }}>
          <View style={{ gap: 2 }}>
            <Text style={{ fontFamily: w[800], fontSize: 12.8, lineHeight: 17, color: bad[1] }}>{blk.t}</Text>
            <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 16.5, color: dark ? '#b9c6db' : '#5F6B7A' }}>{blk.s}</Text>
          </View>
          <CpBtn size="sm" ghost icon={blk.fix === 'docs' ? 'upload' : 'pen'} title={blk.btn} onPress={() => onFix(blk.fix)} style={{ alignSelf: 'stretch', height: 40, minHeight: 40, paddingVertical: 0, borderRadius: 11 }} />
        </View>
      ) : null}
      {driverId ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, borderTopWidth: 1, borderTopColor: dark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.07)', paddingVertical: 9, paddingHorizontal: 14 }}>
          <Icon name="user" size={16} color={(dark ? '#8EA2C3' : '#5F6B7A')} sw={2} />
          <Text style={{ fontFamily: w[700], fontSize: 12.5, color: (dark ? '#8EA2C3' : '#5F6B7A') }}>Driver</Text>
          {/* a permanent holder: the picker's own sheet never mounts as a card's direct child (iPhone unmount crash, 9 Dec 2026) */}
          <View collapsable={false} style={{ flex: 1, opacity: busy ? 0.6 : 1 }} pointerEvents={busy ? 'none' : 'auto'}>
            <Select title={'Driver on Unit ' + (t.unit_no || '?')} value={driverId} options={opts} onChange={onDriver} bold style={{ height: 40 }} />
          </View>
        </View>
      ) : (
        // no driver on this truck: say so, and put "+ Add driver" right there (owner, 17 Dec 2026)
        <View style={{ borderTopWidth: 1, borderTopColor: dark ? 'rgba(251,191,36,0.22)' : 'rgba(217,119,6,0.2)', backgroundColor: dark ? 'rgba(251,191,36,0.06)' : 'rgba(251,191,36,0.07)', borderBottomLeftRadius: 14, borderBottomRightRadius: 14, paddingVertical: 10, paddingHorizontal: 14, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="user" size={16} color={(dark ? '#fcd34d' : '#92400E')} sw={2} />
            <Text style={{ fontFamily: w[800], fontSize: 12.8, color: (dark ? '#fcd34d' : '#92400E') }}>No driver on this truck yet</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, opacity: busy ? 0.6 : 1 }} pointerEvents={busy ? 'none' : 'auto'}>
            {opts.length > 2 ? (
              <View collapsable={false} style={{ flex: 1 }}>
                <Select title={'Driver on Unit ' + (t.unit_no || '?')} value="" options={[['', 'Choose…'] as [string, string]].concat(opts.slice(1, -1))} onChange={onDriver} bold style={{ height: 40, borderRadius: 11 }} />
              </View>
            ) : null}
            <CpBtn size="sm" icon="plus" title="Add driver" onPress={() => onDriver(ADD_DRIVER)} style={{ flex: 1, height: 40, minHeight: 40, paddingVertical: 0, borderRadius: 11 }} />
          </View>
        </View>
      )}
    </View>
  );
}

/** a VIN the insurance lists that is not in Fleet: its own card in the truck list, so a covered truck that was never posted shows (owner, 18 Dec 2026). Web twin: coiCard */
function QpCoi({ v, onBtn }: { v: any; onBtn: (b: any) => void }) {
  const { p, x, dark } = useCp();
  const r = coiRow(v);
  const v6 = 'VIN …' + String(v.vin).slice(-6);
  return (
    <View style={{ borderRadius: 16, borderWidth: 1.5, overflow: 'hidden', borderColor: dark ? 'rgba(255,255,255,0.1)' : p.line, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' }}>
      <QpBand tone="warn" t="ON INSURANCE · NOT IN FLEET" r="Not posted" />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12, paddingBottom: 10, paddingHorizontal: 14 }}>
        <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(59,157,255,0.14)' : 'rgba(8,131,247,0.1)' }}>
          <Icon name="truck" size={20} color={dark ? '#7cc0ff' : '#0868C9'} sw={1.8} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
          <Text style={{ fontFamily: w[800], fontSize: 15.2, lineHeight: 19.8, color: x('ink', p.ink) }}>{v.label || v6}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
            <QpChip tone="ok" t="✓ On insurance" />
            <QpChip tone="mut" t={v6} />
            {v.kind ? null : <QpChip tone="warn" t="Truck or trailer?" />}
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 12 }}>
        {r.btns.map((b) => (
          <CpBtn key={b.a} size="sm" ghost={!b.primary} icon={b.primary ? 'plus' : undefined} title={b.t} onPress={() => onBtn(b)} style={{ flex: 1, height: 40, minHeight: 40, paddingVertical: 0, borderRadius: 11 }} />
        ))}
      </View>
    </View>
  );
}

/** the dashed "+ Add another truck" card at the end of the sheet (web: data-lb="qp-add-truck") */
export function AddTruckCard({ onPress, first }: { onPress: () => void; first?: boolean }) {
  const { p, x, dark } = useCp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={first ? 'Add a truck' : 'Add another truck'} onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed',
        borderColor: pressed ? '#0883F7' : dark ? 'rgba(255,255,255,0.16)' : '#c4cfdc', backgroundColor: 'transparent' })}>
      <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(255,255,255,0.06)' : 'rgba(100,116,139,0.1)' }}>
        <Icon name="plus" size={20} color={x('ink3', '#5F6B7A')} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontFamily: w[800], fontSize: 15.2, lineHeight: 19.8, color: x('ink', p.ink) }}>{first ? '+ Add a truck' : '+ Add another truck'}</Text>
        <Text style={{ fontFamily: w[400], fontSize: 12.3, lineHeight: 17, color: x('ink3', '#5F6B7A') }}>Unit, VIN and equipment. It can be posted once its VIN is on your insurance.</Text>
      </View>
    </Pressable>
  );
}

/** Today / Tomorrow / Pick dates: one segmented control, the real dates under each (owner, 18 Dec 2026). Web twin: .cp-qp-seg */
function WhenSeg({ when, onPick }: { when: 'today' | 'tomorrow' | 'pick'; onPick: (k: 'today' | 'tomorrow' | 'pick') => void }) {
  const { p, x, dark } = useCp();
  const blue = dark ? '#7cc0ff' : '#0868C9';
  // Dec 18–19, or Dec 31 – Jan 1 across a month
  const rng = (a: string, b: string) => (a.slice(0, 7) === b.slice(0, 7) ? mdTxt(a) + '–' + Number(b.slice(8)) : mdTxt(a) + ' – ' + mdTxt(b));
  const segs = [['today', 'Today', rng(isoDay(0), isoDay(1))], ['tomorrow', 'Tomorrow', rng(isoDay(1), isoDay(2))], ['pick', 'Pick dates', 'Your dates']] as const;
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: dark ? 'rgba(255,255,255,0.05)' : '#EEF2F7', borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.08)' : '#E2E8F0' }}>
      {segs.map(([k, t, sub]) => {
        const on = when === k;
        return (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={t + ', ' + sub} onPress={() => onPick(k)}
            style={{ flex: 1, minHeight: 54, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, gap: 2,
              backgroundColor: on ? (dark ? 'rgba(59,157,255,0.18)' : '#FFFFFF') : 'transparent', borderWidth: 1, borderColor: on ? (dark ? 'rgba(59,157,255,0.45)' : 'rgba(8,131,247,0.35)') : 'transparent',
              boxShadow: on && !dark ? '0px 2px 6px rgba(15,23,42,0.10)' : undefined }}>
            <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 14, color: on ? blue : x('ink', p.ink) }}>{t}</Text>
            <Text numberOfLines={1} style={{ fontFamily: w[600], fontSize: 11.5, color: on ? blue : x('ink3', '#5F6B7A'), opacity: on ? 0.9 : 1 }}>{sub}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** "Booked already? Post a backhaul" — a full card button, not a footnote (owner, 18 Dec 2026). Web twin: .cp-qp-bh */
function BackhaulCard({ onPress }: { onPress: () => void }) {
  const { p, x, dark } = useCp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Booked already? Post a backhaul" onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1,
        borderColor: pressed ? '#0883F7' : dark ? 'rgba(255,255,255,0.12)' : p.line, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' })}>
      <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(167,139,250,0.14)' : 'rgba(124,58,237,0.09)' }}>
        <Icon name="undo" size={19} color={dark ? '#c4b5fd' : '#6D28D9'} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontFamily: w[800], fontSize: 15.2, lineHeight: 19.8, color: x('ink', p.ink) }}>Booked already? Post a backhaul</Text>
        <Text style={{ fontFamily: w[400], fontSize: 12.3, lineHeight: 17, color: x('ink3', '#5F6B7A') }}>Post where the load delivers and your dispatcher lines up the trip back.</Text>
      </View>
      <Icon name="chevR" size={18} color={x('ink3', '#5F6B7A')} />
    </Pressable>
  );
}

function Quick({ d, truckId, close, goFleet, goDocs }: { d: FleetData; truckId?: string; close: () => void; goFleet: () => void; goDocs: () => void }) {
  const { p, x, dark } = useCp();
  const { trucks, posts, dp, drivers } = d;
  const lastOf = (tid?: string | null) => posts.filter((r) => !tid || r.truck_id === tid).sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0] || null;
  const placeFor = (t: any | null): Place => {
    // B7 (17 Dec 2026): this truck's own last post, else its home, and only then another truck's last post
    const fromPost = (l: any) => !!(l && (l.origin_city || l.origin_state));
    const mine = t ? lastOf(t.id) : null;
    if (fromPost(mine)) return placeOf({ city: mine.origin_city || '', state: mine.origin_state || '', zip: mine.origin_zip || '', text: mine.origin || '' });
    if (t && t.domicile_city) return placeOf({ city: t.domicile_city, state: t.domicile_state || '', zip: '' });
    const any = lastOf(null);
    if (fromPost(any)) return placeOf({ city: any.origin_city || '', state: any.origin_state || '', zip: '', text: any.origin || '' });
    return placeOf({});
  };
  // bl_disp_0721: trucks already live are marked, and the form starts on the first truck that is not
  const liveRows = trucks.map((t) => liveFor(posts, t.id)).filter(Boolean) as any[];
  const [truck, setTruck] = useState<any | null>(() => {
    const t0 = (truckId && trucks.find((t) => t.id === truckId && !liveFor(posts, t.id))) || (trucks.length === 1 ? trucks[0] : liveRows.length ? trucks.find((t) => !liveFor(posts, t.id)) || null : (lastOf(null) && trucks.find((t) => t.id === lastOf(null).truck_id)) || null);
    return t0 && qpBlock(t0, undefined) ? trucks.find((t) => !liveFor(posts, t.id) && !qpBlock(t, undefined)) || null : t0;
  });
  const [place, setPlace] = useState<Place>(() => placeFor(truck));
  const [when, setWhen] = useState<'today' | 'tomorrow' | 'pick'>('today');
  const [from, setFrom] = useState(isoDay(0));
  const [to, setTo] = useState(isoDay(1));
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [td, setTd] = useState<Record<string, string>>(d.td || {});
  const [saving, setSaving] = useState('');
  // bl_comp_0723: the trucks the insurance lists that are not in Fleet yet (undefined = still reading)
  const [at, setAt] = useState<any>(undefined);
  useEffect(() => { let on = true; rpc<any>('cc_my_availability_trucks').then((v) => on && setAt(v || null), () => on && setAt(null)); return () => { on = false; }; }, []);
  // each truck's VIN against the insurance (bl_comp_0723 vin_coverage_state): the chip on every truck card
  const [cov, setCov] = useState<Record<string, string>>({});
  const stOf = (id: string) => (at && Array.isArray(at.trucks) ? at.trucks.find((r: any) => r.id === id) : null) || null;
  const truckNow = useRef<any>(null);
  truckNow.current = truck;
  useEffect(() => { let on = true; rpc<any>('cc_coi_vehicles').then((v) => { if (!on || !v) return; const m: Record<string, string> = {}; (v.trucks || []).forEach((r: any) => { if (r && r.id) m[r.id] = r.coverage; }); setCov(m);
    // the picked truck turned out not postable (not on the insurance): move to the first one that is
    const cur = truckNow.current;
    if (cur && qpBlock(cur, m[cur.id])) { const nt = trucks.find((t) => !liveFor(posts, t.id) && !qpBlock(t, m[t.id])) || null; setTruck(nt); if (nt) setPlace(placeFor(nt)); }
  }, () => {}); return () => { on = false; }; }, []);
  // required answers a refused Post found empty; an answer leaves the list by itself once it is given
  const [flag, setFlag] = useState<Flags>(NO_FLAGS);
  const plNow = placeGet(place);
  const missNow: Record<string, boolean> = { truck: !truck, place: !plNow.state || !plNow.city, dates: !from || !to };
  const live: Flags = { n: flag.n, keys: flag.keys.filter((k) => missNow[k]) };

  const t9 = truck || {};
  const last = lastOf(t9.id) || lastOf(null) || {};
  const v = {
    radius: t9.max_radius_miles || (dp && dp.operating_radius_miles) || last.radius || last.radius_miles || 150,
    minRpm: t9.min_rpm || (dp && dp.min_rpm) || last.min_rpm || null,
    equipment: (t9.equipment ? [t9.equipment] : Array.isArray(last.equipment) && last.equipment.length ? last.equipment : (dp && dp.preferred_equipment) || []) as string[],
    dest: (last.dest_pref || null) as string | null,
  };
  const pickWhen = (k: typeof when) => {
    setWhen(k);
    if (k === 'today') { setFrom(isoDay(0)); setTo(isoDay(1)); }
    else if (k === 'tomorrow') { setFrom(isoDay(1)); setTo(isoDay(2)); }
  };
  // "More details" = the full form, prefilled with everything typed here
  const more = () => {
    const pl = placeGet(place);
    openPostingForm(null, 'empty', { origin: pl.text || [pl.city, pl.state].filter(Boolean).join(', '), radius: v.radius, dest: v.dest || '', equipment: v.equipment[0] || '', min_rpm: v.minRpm || '', truck_id: truck ? truck.id : undefined });
  };
  // the driver on a truck (Fleet's own call): one driver per truck — picking one who is on another truck moves them
  const setDriver = async (t: any, now: string) => {
    if (now === ADD_DRIVER) {
      close();
      openDriverForm(null, async (id) => {
        if (id) { try { await rpc('cc_pocket_set_truck_driver', { p_truck: t.id, p_driver: id }); } catch {} }
        openQuickPost('empty', t.id);
      });
      return;
    }
    setSaving(t.id);
    try {
      const r = await rpc<any>('cc_pocket_set_truck_driver', { p_truck: t.id, p_driver: now || null });
      setTd((m) => {
        const o = { ...m };
        Object.keys(o).forEach((k) => { if (now && o[k] === now) delete o[k]; });
        if (now) o[t.id] = now;
        else delete o[t.id];
        return o;
      });
      toast(now ? ((r && r.driver_name) || 'Driver') + ' is now on Unit ' + t.unit_no + '.' : 'Unit ' + t.unit_no + ' has no driver set.', 'success', 'Fleet updated');
      afterFleetSave();
    } catch (e) {
      toast((e as Error)?.message || 'Could not save the driver.', 'urgent', 'Not saved');
    }
    setSaving('');
  };
  const backTo = (id: string | null) => openQuickPost('empty', id || undefined);
  const addTruck = () => { close(); openTruckForm(null, backTo); };
  const post = async () => {
    setMsg('');
    const pl = placeGet(place);
    const today = isoDay(0);
    setFlag((f) => ({ keys: Object.keys(missNow).filter((k) => missNow[k]), n: f.n + 1 }));
    if (!truck) return setMsg('Pick which truck you are posting.');
    if (!pl.state) return setMsg('Pick the state first, then the city.');
    if (!pl.city) return setMsg('Pick the city (or choose "Other city" and type it).');
    if (!from || !to) return setMsg('Pick the dates.');
    if (to < from) return setMsg('The end date cannot be before the start date.');
    if (to < today) return setMsg('That window has already passed — pick today or later.');
    setBusy(true);
    try {
      const r = await rpc<any>('cc_post_truck', { p: {
        origin: pl.text || [pl.city, pl.state].filter(Boolean).join(', '), origin_city: pl.city, origin_state: pl.state, origin_zip: pl.zip || null,
        post_kind: 'empty', dest_pref: v.dest, truck_id: truck.id, radius_miles: v.radius, available_from: from, available_to: to,
        equipment: v.equipment, min_rpm: v.minRpm, notes: null, auto_request: false,
      } });
      fpDone('availability');
      close();
      toast(((r && r.matches) || 0) + ' matching load(s) on the board right now. Your dispatcher is working this post — it expires in 24h, confirm it again tomorrow.' + (r && r.replaced ? ' Your earlier post for this truck was replaced' + (r.replaced > 1 ? ' (' + r.replaced + ')' : '') + '.' : ''), 'success', '🚛 Availability posted');
      afterPost();
    } catch (e) {
      setBusy(false);
      if (postError(e, close, goFleet)) return;
      setMsg((e as Error)?.message || 'Could not post.');
    }
  };
  const blue = dark ? '#5fb0ff' : '#0883F7';

  return (
    <Sheet title="Post your availability" onClose={close}>
      <View style={{ borderRadius: 16, padding: 14, backgroundColor: dark ? 'rgba(59,157,255,0.10)' : 'rgba(8,131,247,0.06)', borderWidth: 1, borderColor: dark ? 'rgba(59,157,255,0.28)' : 'rgba(8,131,247,0.2)' }}>
        <View style={{ flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 6, borderRadius: 99, paddingVertical: 3, paddingHorizontal: 9, backgroundColor: dark ? 'rgba(59,157,255,0.16)' : 'rgba(8,131,247,0.12)' }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: blue }} />
          <Text style={{ fontFamily: w[800], fontSize: 11, letterSpacing: 0.6, color: blue }}>{liveRows.length ? liveRows.length + ' OF ' + trucks.length + ' TRUCKS LIVE' : 'DAILY POST · 30 SECONDS'}</Text>
        </View>
        <Text style={{ fontFamily: w[800], fontSize: 17, lineHeight: 22, color: p.ink, marginTop: 8 }}>Where is your truck free today?</Text>
        <Text style={{ fontFamily: w[400], fontSize: 13, lineHeight: 19.5, color: p.ink2, marginTop: 3 }}>Your dedicated dispatcher works it for 24 hours and you get every matching load.</Text>
      </View>

      <Sec icon="truck" title={'Which truck?' + (liveRows.length ? '  ·  ' + (trucks.length - liveRows.length) + ' of ' + trucks.length + ' not live' : '')} sub="Pick the truck, and who drives it.">
        <Req f={live} k="truck" text="Required — pick the truck to continue">
          <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
            {trucks.map((t) => {
              const lv = liveFor(posts, t.id);
              return (
                <QpTruck key={String(t.id)} t={t} live={lv} now={lv ? null : qpNow(t, posts, stOf(t.id))} cov={cov[t.id]} on={!lv && !!truck && truck.id === t.id} driverId={td[t.id] || ''} opts={driverOpts(t, drivers, td, trucks)} busy={saving === t.id}
                  onPick={() => (lv ? openPostingForm(null, 'empty', { truck_id: t.id }) : (setTruck(t), setPlace(placeFor(t))))} onDriver={(val) => setDriver(t, val)}
                  onFix={(fix) => (fix === 'docs' ? goDocs() : (close(), openTruckForm(t)))} />
              );
            })}
            {coiMore(at).map((cv: any) => (
              <QpCoi key={'coi-' + cv.vin} v={cv} onBtn={(b) => (b.a === 'add-vin' ? (close(), openTruckForm({ vin: b.vin }, backTo))
                : coiAnswer(b, (vin, k) => setAt((a: any) => ({ ...a, coi_extra: ((a && a.coi_extra) || []).map((y: any) => (y.vin === vin ? { ...y, kind: k } : y)) })), close, backTo))} />
            ))}
          </View>
        </Req>
      </Sec>

      <Sec icon="pin" title="Where is the truck?" sub="The city it is empty in now — add the ZIP for the exact deadhead.">
        <Req f={live} k="place" text="Required — pick the state, then the city">
          {/* ZIP too (owner, 18 Dec 2026): optional, it gives the dispatcher the exact deadhead */}
          <PlacePicker value={place} onChange={setPlace} withZip />
        </Req>
      </Sec>

      <Sec icon="clock" title="Available" sub="Posts stay live for 24 hours.">
        <WhenSeg when={when} onPick={pickWhen} />
        {when === 'pick' ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <DateField label="Available from" value={from} onChange={setFrom} style={{ flex: 1 }} />
            <DateField label="Available until" value={to} onChange={setTo} style={{ flex: 1 }} />
          </View>
        ) : null}
      </Sec>

      <View style={{ marginTop: 12, borderRadius: 14, borderWidth: 1, borderColor: p.line, paddingVertical: 10, paddingHorizontal: 12, gap: 6, backgroundColor: dark ? 'rgba(255,255,255,0.02)' : '#FFFFFF' }}>
        <Text style={{ fontFamily: w[800], fontSize: 10.6, letterSpacing: 0.85, color: x('ink3', '#5F6B7A') }}>YOUR DISPATCHER WILL SEE</Text>
        <Text style={{ fontFamily: w[400], fontSize: 13, lineHeight: 19.5, color: p.ink2 }}>
          <Text style={{ fontFamily: w[700], color: x('ink', p.ink) }}>{(truck ? '🚛 Unit ' + (truck.unit_no || '?') : 'Truck') + (v.equipment.length ? ' · ' + v.equipment.join(', ') : '')}</Text>
          {' · ' + v.radius + ' mi radius' + (v.minRpm ? ' · $' + Number(v.minRpm).toFixed(2) + '/mi floor' : '') + (v.dest ? ' · toward ' + v.dest : ' · anywhere')}
        </Text>
        <MiniGhost title="More details" onPress={more} />
      </View>

      {msg ? <Text accessibilityLiveRegion="polite" style={{ marginTop: 10, fontFamily: w[400], fontSize: 13.6, color: x('danger', '#dc2626') }}>{msg}</Text> : null}
      <CpBtn size="lg" title={busy ? 'Posting…' : 'Post availability' + (truck && trucks.length > 1 ? ' · ' + (truck.unit_no || 'truck') : '')} disabled={busy} onPress={post} shadow="0px 12px 24px -12px rgba(8,131,247,0.8)" style={{ alignSelf: 'stretch', marginTop: 12, minHeight: 52, borderRadius: 14 }} />
      <RowS style={{ marginTop: 8, textAlign: 'center', fontSize: 12.3 }}>Posted trucks expire after 24 h — tap “Still available” tomorrow to keep it live.</RowS>

      <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: p.line, gap: 8 }}>
        {/* the insurance-only VINs sit in the truck list itself (QpCoi); the end of the sheet is always "+ Add another truck" */}
        {at !== undefined ? <AddTruckCard onPress={addTruck} /> : null}
        <BackhaulCard onPress={() => openPostingForm(null, 'backhaul')} />
      </View>
    </Sheet>
  );
}

// ------------------------------------------------------------------ full form (:4313)
function Note({ tone, children }: { tone: 'ok' | 'danger' | 'gold'; children: ReactNode }) {
  const c = { ok: ['rgba(74,222,128,0.22)', 'rgba(74,222,128,0.05)'], danger: ['rgba(248,113,113,0.35)', 'rgba(248,113,113,0.07)'], gold: ['rgba(251,191,36,0.35)', 'rgba(251,191,36,0.07)'] }[tone];
  return <View style={{ borderWidth: 1, borderColor: c[0], backgroundColor: c[1], borderRadius: 11, paddingVertical: 9, paddingHorizontal: 12 }}>{children}</View>;
}

// ------------------------------------------------------------------ bl_disp_0721 — a truck that already has a live post
// Owner, 17 Dec 2026: "Post your availability" on a truck that is already live must not show an empty form again (it looked
// like nothing was posted, and a second post made a duplicate). It shows the live post: where, until when, matches, time
// left, and every control — Still available / Edit / Post backhaul / Pause / Delete. Web twin: liveSheet() in app/carrier/app.js.
export const isLivePost = (r: any) => !!r && r.status === 'active' && !!r.is_live;
export const liveFor = (posts: any[], tid: string) =>
  posts.filter((r) => r.truck_id === tid && isLivePost(r)).sort((a, b) => String(b.last_confirmed_at || '').localeCompare(String(a.last_confirmed_at || '')))[0] || null;
const hrsLeft = (r: any) => (r.hours_left == null ? null : Math.max(0, Math.round(Number(r.hours_left))));
const endsSoon = (r: any) => !r.is_fresh || (hrsLeft(r) != null && (hrsLeft(r) as number) < 4);
export const placeTxt = (r: any) => [r.origin_city, r.origin_state].filter(Boolean).join(', ') || r.origin || '—';
const mdTxt = (iso: any) => { const d = new Date(String(iso || '').slice(0, 10) + 'T12:00:00'); return isNaN(d.getTime()) ? String(iso || '') : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const winTxt = (r: any) => (r.from && String(r.from) <= isoDay(0) ? 'Today' : mdTxt(r.from)) + ' → ' + mdTxt(r.to);
const agoTxt = (h: any) => (h == null ? '—' : +h < 1 ? 'Just now' : +h < 24 ? Math.round(+h) + ' h ago' : Math.round(+h / 24) + ' d ago');
const leftTxt = (r: any) => (hrsLeft(r) == null ? '—' : (hrsLeft(r) as number) < 1 ? 'Under 1 h' : hrsLeft(r) + ' h more');

function ActBtn({ icon, title, tone, onPress, busy }: { icon: string; title: string; tone?: 'warn' | 'danger'; onPress: () => void; busy?: boolean }) {
  const { p, x } = useCp();
  const c = tone === 'warn' ? x('gold', '#fbbf24') : tone === 'danger' ? x('danger', '#f87171') : p.ghostInk;
  return (
    <Pressable accessibilityRole="button" disabled={busy} onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: p.ghostLine, backgroundColor: p.ghost, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 8, opacity: busy ? 0.6 : pressed ? 0.85 : 1 })}>
      <Icon name={icon} size={16} color={c} sw={2.2} />
      <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 14, color: c, flexShrink: 1 }}>{title}</Text>
    </Pressable>
  );
}

/** one live post, compact (the partial form's strip, the all-live list) */
export function LiveRow({ r, onOpen, label = 'Open' }: { r: any; onOpen: () => void; label?: string }) {
  const { p, x } = useCp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: p.line, borderRadius: 13, padding: 10, backgroundColor: p.field }}>
      <View style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(22,163,74,0.13)' }}>
        <Icon name="check" size={17} color={x('ok', '#4ade80')} sw={2.4} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 14, color: p.ink }}>{(r.unit_no || 'Truck') + (r.post_kind === 'backhaul' ? ' · backhaul from ' : ' · ') + placeTxt(r)}</Text>
        <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 12.3, color: p.ink2 }}>{(hrsLeft(r) == null ? 'Live' : hrsLeft(r) + ' h left') + ' · ' + (+r.matches || 0) + ' matching load' + (+r.matches === 1 ? '' : 's')}</Text>
      </View>
      <CpBtn size="sm" ghost title={label} onPress={onOpen} style={{ minHeight: 36 }} />
    </View>
  );
}

function LiveOne({ r, close, go }: { r: any; close: () => void; go: (k: string) => void }) {
  const { p, x } = useCp();
  const [busy, setBusy] = useState('');
  const soon = endsSoon(r);
  const m = +r.matches || 0;
  const tint = soon ? ['rgba(217,119,6,0.10)', 'rgba(217,119,6,0.35)', x('gold', '#fbbf24')] : ['rgba(22,163,74,0.08)', 'rgba(22,163,74,0.28)', x('ok', '#4ade80')];
  const run = async (k: string, fn: () => Promise<any>, done: [string, string]) => {
    setBusy(k);
    try { await fn(); close(); toast(done[1], 'success', done[0]); afterPost(); }
    catch (e) { setBusy(''); toast((e as Error)?.message || 'Could not save.', 'urgent', 'Not saved'); }
  };
  const left = hrsLeft(r);
  const fact = (k: string, v: string) => (
    <View style={{ width: '48.5%', backgroundColor: p.field, borderWidth: 1, borderColor: p.line, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10 }}>
      <Text style={{ fontFamily: w[700], fontSize: 11, color: x('ink3', '#94a3b8') }}>{k}</Text>
      <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 14, color: p.ink }}>{v}</Text>
    </View>
  );
  return (
    <View>
      <View style={{ borderRadius: 16, padding: 14, backgroundColor: tint[0], borderWidth: 1, borderColor: tint[1] }}>
        <View style={{ flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 6, borderRadius: 99, paddingVertical: 3, paddingHorizontal: 9, backgroundColor: soon ? 'rgba(217,119,6,0.16)' : 'rgba(22,163,74,0.15)' }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: tint[2] }} />
          <Text style={{ fontFamily: w[800], fontSize: 11, letterSpacing: 0.6, color: tint[2] }}>{soon ? (r.is_fresh ? 'LIVE · ENDS IN ' + (left ?? 0) + ' H' : 'LIVE · CONFIRM TO KEEP IT') : 'LIVE · DISPATCHER WORKING IT'}</Text>
        </View>
        <Text style={{ fontFamily: w[800], fontSize: 17, color: p.ink, marginTop: 8 }}>{'🚛 Unit ' + (r.unit_no || '?') + ((r.equipment || []).length ? ' · ' + r.equipment.join(', ') : '')}</Text>
        <Text style={{ fontFamily: w[400], fontSize: 13, lineHeight: 19.5, color: p.ink2, marginTop: 3 }}>
          {(r.post_kind === 'backhaul' ? 'Delivers in ' : 'Empty in ') }
          <Text style={{ fontFamily: w[800], color: p.ink }}>{placeTxt(r)}</Text>
          {soon ? '. Still there? One tap keeps your dispatcher working it for another 24 h.' : ' · ' + (r.dest_pref ? 'toward ' + r.dest_pref : 'heading anywhere') + (r.radius ? ' · ' + r.radius + ' mi radius' : '') + (r.min_rpm ? ' · $' + Number(r.min_rpm).toFixed(2) + '/mi floor' : '')}
        </Text>
        {soon ? null : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8, marginTop: 12 }}>
            {fact('Available', winTxt(r))}
            {fact('Matching loads now', m + ' load' + (m === 1 ? '' : 's'))}
            {fact('Posted', agoTxt(r.hours_since_confirm))}
            {fact('Stays live', leftTxt(r))}
          </View>
        )}
        <View style={{ marginTop: 12, backgroundColor: p.field, borderWidth: 1, borderColor: p.line, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 10 }}>
          <Text style={{ fontFamily: w[400], fontSize: 12.5, color: p.ink2 }}>{soon ? 'Live time left' : 'Live time left — tap “Still available” tomorrow to keep it on.'}</Text>
          <View style={{ height: 6, borderRadius: 9, backgroundColor: p.line, marginTop: 6, overflow: 'hidden' }}>
            <View style={{ height: 6, borderRadius: 9, width: (Math.max(3, Math.min(100, ((left ?? 0) / 24) * 100)) + '%') as any, backgroundColor: tint[2] }} />
          </View>
        </View>
      </View>
      <View style={{ gap: 8, marginTop: 12 }}>
        {soon ? (
          <CpBtn icon="check" title={busy === 'c' ? 'Saving…' : 'Still available — keep live'} busy={busy === 'c'} onPress={() => run('c', () => rpc('cc_confirm_truck_posting', { p_id: r.id }), ['✓ Still available', 'Confirmed for today — your dispatcher is working it.'])} style={{ alignSelf: 'stretch', minHeight: 48 }} />
        ) : m > 0 ? (
          <CpBtn title={'See the ' + m + ' matching load' + (m === 1 ? '' : 's')} onPress={() => { close(); go('loads'); }} style={{ alignSelf: 'stretch', minHeight: 48 }} />
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {soon ? <ActBtn icon="pin" title="Moved city" onPress={() => openPostingForm(r)} /> : <ActBtn icon="pen" title="Edit post" onPress={() => openPostingForm(r)} />}
          <ActBtn icon="undo" title="Post backhaul" onPress={() => openPostingForm(null, 'backhaul', { truck_id: r.truck_id })} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <ActBtn icon="pause" tone="warn" title="Pause post" busy={busy === 'p'} onPress={() => run('p', () => rpc('cc_set_truck_posting_available', { p_id: r.id, p_available: false }), ['Paused', 'Your dispatcher stops working this truck. Tap “Available again” when it is free.'])} />
          <ActBtn icon="trash" tone="danger" title="Delete post" busy={busy === 'd'} onPress={() => Alert.alert('Delete this post?', 'Unit ' + (r.unit_no || '?') + ' · ' + placeTxt(r) + ' stops showing to your dispatcher and brokers. This cannot be undone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run('d', () => rpc('cc_update_truck_posting', { p_id: r.id, p_action: 'delete', p_patch: null }), ['Deleted', 'The post is gone.']) }])} />
        </View>
        <RowS style={{ marginTop: 2, textAlign: 'center', fontSize: 12.3 }}>{m > 0 || soon ? 'Pause = stop for now, one tap brings it back. Delete = gone for good.' : 'No matching loads yet — you get an alert the moment one fits. Pause = stop for now · Delete = gone for good.'}</RowS>
      </View>
    </View>
  );
}

/** "Availability is live" also lists the trucks that are NOT live, so the next one is posted from here (owner, 18 Dec 2026).
 *  Web twin: otherTrucksEl() in app.js */
function OtherTrucks({ d, at, close, go }: { d: FleetData; at: any; close: () => void; go: (k: string) => void }) {
  const { p, x, dark } = useCp();
  const [cov, setCov] = useState<Record<string, string>>({});
  useEffect(() => { let on = true; rpc<any>('cc_coi_vehicles').then((v) => { if (!on || !v) return; const m: Record<string, string> = {}; (v.trucks || []).forEach((r: any) => { if (r && r.id) m[r.id] = r.coverage; }); setCov(m); }, () => {}); return () => { on = false; }; }, []);
  const rest = d.trucks.filter((t) => !liveFor(d.posts, t.id));
  // the VINs on the insurance that were never added to Fleet (bl_comp_0723), as their own rows
  const [kinds, setKinds] = useState<Record<string, string>>({});
  const ins = coiMore(at).filter((v: any) => kinds[v.vin] !== 'trailer');
  if (!rest.length && !ins.length) return null;
  const stOf = (id: string) => (at && Array.isArray(at.trucks) ? at.trucks.find((r: any) => r.id === id) : null) || null;
  // owner, 18 Dec 2026: a truck that can be posted now goes first, then one on a load (backhaul), then the locked ones
  const rank = (t: any) => (qpBlock(t, cov[t.id]) ? 2 : (stOf(t.id) || {}).trip ? 1 : 0);
  rest.sort((a, b) => rank(a) - rank(b));
  // owner, 18 Dec 2026: the live truck stays on top; under it the Fleet trucks with no availability posted,
  // then the insurance VINs never added to Fleet - two sections, each with its one action (web: otherTrucksEl)
  const sec = (tone: 'warn' | 'blue') => ({ gap: 8, marginTop: 14, padding: 12, borderRadius: 16, borderWidth: 1,
    borderColor: tone === 'warn' ? (dark ? 'rgba(251,191,36,0.24)' : 'rgba(217,119,6,0.22)') : dark ? 'rgba(59,157,255,0.24)' : 'rgba(8,131,247,0.2)',
    backgroundColor: tone === 'warn' ? (dark ? 'rgba(251,191,36,0.05)' : '#FFFBEB') : dark ? 'rgba(59,157,255,0.05)' : '#F0F7FF' });
  const head = (tone: 'warn' | 'blue', k: string, sub: string) => (
    <View>
      <View style={{ flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 6, borderRadius: 99, paddingVertical: 3, paddingHorizontal: 9, backgroundColor: tone === 'warn' ? (dark ? 'rgba(251,191,36,0.14)' : 'rgba(217,119,6,0.12)') : dark ? 'rgba(59,157,255,0.14)' : 'rgba(8,131,247,0.1)' }}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: tone === 'warn' ? (dark ? '#fcd34d' : '#B45309') : dark ? '#7cc0ff' : '#0883F7' }} />
        <Text style={{ fontFamily: w[800], fontSize: 10.6, letterSpacing: 0.7, color: tone === 'warn' ? (dark ? '#fcd34d' : '#92400E') : dark ? '#7cc0ff' : '#0868C9' }}>{k}</Text>
      </View>
      <Text style={{ fontFamily: w[400], fontSize: 12.5, lineHeight: 18, color: p.ink2, marginTop: 6 }}>{sub}</Text>
    </View>
  );
  return (
    <>
    {rest.length ? (
    <View style={sec('warn')}>
      {head('warn', rest.length + ' IN FLEET · AVAILABILITY NOT POSTED', 'Your dispatcher works only posted trucks. Post the next one from here.')}
      {rest.map((t) => {
        const st = stOf(t.id);
        const blk = qpBlock(t, cov[t.id]);
        const ins = qpCov(t, cov[t.id]);
        const now = qpNow(t, d.posts, st);
        return (
          <View key={String(t.id)} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.1)' : p.line, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 12, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' }}>
            <View style={{ width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: blk ? (dark ? 'rgba(255,255,255,0.06)' : 'rgba(100,116,139,0.1)') : dark ? 'rgba(59,157,255,0.14)' : 'rgba(8,131,247,0.1)' }}>
              <Icon name="truck" size={18} color={blk ? (dark ? '#8EA2C3' : '#5F6B7A') : dark ? '#7cc0ff' : '#0868C9'} sw={1.8} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 14.4, color: x('ink', p.ink) }}>{'Unit ' + (t.unit_no || '?') + (t.equipment ? ' · ' + t.equipment : '')}</Text>
              <View style={{ gap: 9 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                <QpChip tone={now.tone} t={now.t} />
                <QpChip tone={ins.tone} t={ins.t} />
              </View>
            {blk ? (
              <CpBtn size="sm" ghost icon={blk.fix === 'docs' ? 'upload' : 'pen'} title={blk.fix === 'docs' ? 'Insurance' : 'Add VIN'} onPress={() => { close(); if (blk.fix === 'docs') go('documents'); else openTruckForm(t); }} style={{ alignSelf: 'stretch', height: 38, minHeight: 38, paddingVertical: 0, borderRadius: 11 }} />
            ) : st && st.trip ? (
              <CpBtn size="sm" ghost icon="undo" title="Post backhaul" onPress={() => openPostingForm(null, 'backhaul', { truck_id: t.id })} style={{ alignSelf: 'stretch', height: 38, minHeight: 38, paddingVertical: 0, borderRadius: 11 }} />
            ) : (
              <CpBtn size="sm" icon="plus" title="Post availability" onPress={() => openQuickPost('empty', t.id)} style={{ alignSelf: 'stretch', height: 38, minHeight: 38, paddingVertical: 0, borderRadius: 11 }} />
            )}
              </View>
            </View>
          </View>
        );
      })}
    </View>
    ) : null}
    {ins.length ? (
    <View style={sec('blue')}>
      {head('blue', ins.length + ' ON YOUR INSURANCE · NOT IN FLEET', 'Your insurance lists ' + (ins.length === 1 ? 'this VIN' : 'these VINs') + '. Add the truck, then post its availability.')}
      {ins.map((v: any) => (
        <View key={'coi-' + v.vin} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.1)' : p.line, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 12, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' }}>
          <View style={{ width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(59,157,255,0.14)' : 'rgba(8,131,247,0.1)' }}>
            <Icon name="truck" size={18} color={dark ? '#7cc0ff' : '#0868C9'} sw={1.8} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 14.4, color: x('ink', p.ink) }}>{v.label || 'VIN …' + String(v.vin).slice(-6)}</Text>
            <View style={{ gap: 9 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
              <QpChip tone="warn" t="Not in Fleet" />
              <QpChip tone="ok" t={'✓ Insured · …' + String(v.vin).slice(-6)} />
            </View>
          <CpBtn size="sm" icon="plus" title="Add this truck" onPress={() => (v.kind === 'truck' ? (close(), openTruckForm({ vin: v.vin }, (id) => openQuickPost('empty', id || undefined)))
            : coiAnswer({ t: '', a: 'vin-truck', vin: v.vin } as any, (vin, k) => setKinds((m) => ({ ...m, [vin]: k })), close, (id) => openQuickPost('empty', id || undefined)))} style={{ alignSelf: 'stretch', height: 38, minHeight: 38, paddingVertical: 0, borderRadius: 11 }} />
            </View>
          </View>
        </View>
      ))}
    </View>
    ) : null}
    </>
  );
}

function LiveSheet({ rows, d, close, go }: { rows: any[]; d: FleetData; close: () => void; go: (k: string) => void }) {
  const { p, x } = useCp();
  const [one, setOne] = useState<any | null>(rows.length === 1 ? rows[0] : null);
  // bl_comp_0723: "Nothing else to post today" only when the insurance lists no other truck (web: liveSheet in app.js)
  const [at, setAt] = useState<any>(undefined);
  useEffect(() => { let on = true; rpc<any>('cc_my_availability_trucks').then((v) => on && setAt(v || null), () => on && setAt(null)); return () => { on = false; }; }, []);
  const more = at ? coiMore(at).length : 0;
  if (one) return (
    <Sheet title="Availability is live" onClose={close}>
      {rows.length > 1 ? <MiniGhost title="← All trucks" onPress={() => setOne(null)} style={{ alignSelf: 'flex-start', marginBottom: 8 }} /> : null}
      <LiveOne r={one} close={close} go={go} />
      <OtherTrucks d={d} at={at} close={close} go={go} />
    </Sheet>
  );
  return (
    <Sheet title="All availability live" onClose={close}>
      <View style={{ borderRadius: 16, padding: 14, backgroundColor: 'rgba(22,163,74,0.08)', borderWidth: 1, borderColor: 'rgba(22,163,74,0.28)' }}>
        <Text style={{ fontFamily: w[800], fontSize: 11, letterSpacing: 0.6, color: x('ok', '#4ade80') }}>{rows.length + ' OF ' + rows.length + ' LIVE'}</Text>
        <Text style={{ fontFamily: w[400], fontSize: 13, lineHeight: 19.5, color: p.ink2, marginTop: 4 }}>{more ? 'Your dispatcher is working every truck in your Fleet.' : 'Your dispatcher is working every truck. Nothing else to post today.'}</Text>
      </View>
      <View style={{ gap: 8, marginTop: 10 }}>{rows.map((r) => <LiveRow key={String(r.id)} r={r} onOpen={() => setOne(r)} />)}</View>
      <View style={{ flexDirection: 'row', marginTop: 10 }}>
        <ActBtn icon="undo" title="Booked one? Post a backhaul" onPress={() => openPostingForm(null, 'backhaul')} />
      </View>
      <RowS style={{ marginTop: 8, textAlign: 'center', fontSize: 12.3 }}>Posts stay live for 24 h. Tap “Still available” to keep one on.</RowS>
      <OtherTrucks d={d} at={at} close={close} go={go} />
    </Sheet>
  );
}

function Full({ d, existing, kindPreset, preset, close, goFleet }: { d: FleetData; existing: any | null; kindPreset?: string; preset: PostPreset | null; close: () => void; goFleet: () => void }) {
  const { p, x, dark: dk } = useCp();
  const { trucks, dp } = d;
  // the only truck is picked for them, and fills its own defaults; bl_disp_0720: "Post" on one truck picks that truck
  const first = !existing ? (trucks.length === 1 ? trucks[0] : (preset && preset.truck_id ? trucks.find((t: any) => t.id === preset.truck_id) || null
    // bl_disp_0721: some trucks already live → start on the first one that is not (a backhaul starts on the live one: it is the booked truck)
    : kindPreset !== 'backhaul' && trucks.some((t: any) => liveFor(d.posts, t.id)) ? trucks.find((t: any) => !liveFor(d.posts, t.id)) || null : null)) : null;
  const [kind, setKind] = useState<string>((existing && existing.post_kind) || kindPreset || 'empty');
  const [truckId, setTruckId] = useState<string>(existing && existing.truck_id ? existing.truck_id : first ? first.id : '');
  const [place, setPlace] = useState<Place>(() => {
    const pl = existing ? placeOf({ city: existing.origin_city, state: existing.origin_state, zip: existing.origin_zip, text: existing.origin }) : placeOf(preset && preset.origin ? { text: preset.origin } : {});
    return first && !placeGet(pl).city && first.domicile_city ? placeOf({ city: first.domicile_city, state: first.domicile_state || '', zip: first.domicile_zip || '' }) : pl;
  });
  const [rad, setRad] = useState(String((first && first.max_radius_miles) || (existing && existing.radius) || (preset && preset.radius) || '150'));
  const [dest, setDest] = useState<Dest>(() => destOf((existing && existing.dest_pref) || (preset && preset.dest) || '', kind !== 'backhaul'));
  // Owner rule (5 Sep 2026): reopening an existing post NEVER shows the dates it was saved with.
  const [from, setFrom] = useState(existing ? '' : isoDay(0));
  const [to, setTo] = useState(existing ? '' : isoDay(1));
  const [eq, setEq] = useState<string>((first && first.equipment) || ((existing && existing.equipment) || (preset && preset.equipment ? [preset.equipment] : null) || (dp && dp.preferred_equipment) || []).join(', '));
  const [rpm, setRpm] = useState(String((existing && existing.min_rpm) || (preset && preset.min_rpm) || (dp && dp.min_rpm) || (first && first.min_rpm) || ''));
  const [notes, setNotes] = useState<string>((existing && existing.notes) || '');
  const [hos, setHos] = useState(existing && existing.hos_drive_left_h != null ? String(existing.hos_drive_left_h) : '');
  const [auto, setAuto] = useState(!!(existing && existing.auto_request));
  const [busy, setBusy] = useState(false);
  const [flag, setFlag] = useState<Flags>(NO_FLAGS);
  const [cover, setCover] = useState<{ vin: string; state: string } | null>(null);

  // Unfinished-post recovery (attachDraft :4492, shared/ui/formDraft.js). 60 minutes only: this form says
  // where the truck is RIGHT NOW, and an hours-old answer would bring back a stale window. Kept on the phone only.
  const dkey = DRAFT + (existing ? existing.id : 'new');
  const [restored, setRestored] = useState(0); // minutes since the draft was typed; 0 = nothing restored
  const [draftReady, setDraftReady] = useState(false);
  const base = useRef<string | null>(null);
  useEffect(() => {
    let on = true;
    AsyncStorage.getItem(dkey).then((raw) => {
      if (!on) return;
      let dr: { at: number; v: Record<string, any> } | null = null;
      try {
        dr = raw ? JSON.parse(raw) : null;
      } catch {}
      if (dr && typeof dr.at === 'number' && dr.v && Date.now() - dr.at <= 60 * 60000) {
        const v = dr.v;
        if (v.kind) setKind(v.kind);
        if (v.truck) setTruckId(v.truck);
        if (v.place) setPlace(v.place);
        if (v.radius) setRad(v.radius);
        if (v.dest) setDest(v.dest);
        if (v.from) setFrom(v.from);
        if (v.to) setTo(v.to);
        if (v.eq) setEq(v.eq);
        if (v.rpm) setRpm(v.rpm);
        if (v.hos) setHos(v.hos);
        if (v.notes) setNotes(v.notes);
        if (v.auto) setAuto(true);
        setRestored(Math.max(1, Math.round((Date.now() - dr.at) / 60000)));
      } else if (raw) AsyncStorage.removeItem(dkey).catch(() => {});
      setDraftReady(true);
    }, () => on && setDraftReady(true));
    return () => {
      on = false;
    };
  }, [dkey]);
  const snap = JSON.stringify({ kind, truck: truckId, place, radius: rad, dest, from, to, eq, rpm, hos, notes, auto });
  useFpWatch('availability', { kind, truck: truckId, radius: rad, from, to, eq, rpm, hos, notes, auto }, draftReady); // fpWatch :4499
  useEffect(() => {
    if (!draftReady) return;
    if (base.current == null) {
      base.current = snap; // what the form opened with (or what was restored): only a change after this is a draft
      return;
    }
    if (snap === base.current) return;
    const id = setTimeout(() => AsyncStorage.setItem(dkey, JSON.stringify({ at: Date.now(), v: JSON.parse(snap) })).catch(() => {}), 400);
    return () => clearTimeout(id);
  }, [snap, draftReady, dkey]);
  const clearDraft = () => {
    base.current = snap;
    AsyncStorage.removeItem(dkey).catch(() => {});
  };

  const bh = kind === 'backhaul';
  const t9 = trucks.find((t) => t.id === truckId) || null;
  const vin = t9 && t9.vin && String(t9.vin).length === 17 ? String(t9.vin) : '';
  // The certificate decides what we can dispatch, so say it before they post.
  useEffect(() => {
    if (!vin) return;
    let alive = true;
    rpc<any>('cc_vin_coverage', { p_vin: vin }).then((cv) => alive && setCover({ vin, state: (cv && cv.state) || '' }), () => {});
    return () => {
      alive = false;
    };
  }, [vin]);
  // bl_disp_0725: the trailer rides on the truck, not on the post — show which one is hooked (web twin: data-lb="post-trailer")
  const pullsTr = !!t9 && ['Dry Van', 'Reefer', 'Flatbed', 'Step Deck', 'Conestoga', 'Tanker', 'Car Hauler', 'Hotshot'].includes(String(t9.equipment || ''));
  const trv = pullsTr ? String(t9.trailer_vin || '').trim().toUpperCase() : '';
  const [trLab, setTrLab] = useState<{ vin: string; label: string } | null>(null);
  useEffect(() => {
    if (!trv) return;
    let alive = true;
    rpc<any>('carrier_coi_trailers', {}).then((l) => { const x0 = (Array.isArray(l) ? l : []).find((r: any) => String(r.vin || '').toUpperCase() === trv); if (alive && x0 && x0.label) setTrLab({ vin: trv, label: String(x0.label) }); }, () => {});
    return () => {
      alive = false;
    };
  }, [trv]);

  const pickKind = (k: string) => {
    setKind(k);
    if (k === 'backhaul' && dest.mode === 'any') setDest({ ...dest, mode: 'state' });
  };
  // paintSpec :4385 — what the truck already tells us fills the form (new posts only)
  const pickTruck = (id: string) => {
    // "+ Add another truck" (owner, 17 Dec 2026): the truck form, then this form again on the new truck
    if (id === ADD_TRUCK) { close(); openTruckForm(null, (nid) => openPostingForm(null, kind, { ...(preset || {}), truck_id: nid || undefined })); return; }
    setTruckId(id);
    const t = trucks.find((r) => r.id === id);
    if (!t || existing) return;
    if (!placeGet(place).city && t.domicile_city) setPlace(placeOf({ city: t.domicile_city, state: t.domicile_state || '', zip: t.domicile_zip || '' }));
    if (t.equipment) setEq(t.equipment);
    if (t.min_rpm && !rpm) setRpm(String(t.min_rpm));
    if (t.max_radius_miles) setRad(String(t.max_radius_miles));
  };

  const bits: string[] = [];
  if (t9) {
    if (t9.payload_lbs) bits.push(Number(t9.payload_lbs).toLocaleString('en-US') + ' lb');
    if (t9.cargo_len_in && t9.cargo_width_in && t9.cargo_height_in) bits.push(t9.cargo_len_in + '×' + t9.cargo_width_in + '×' + t9.cargo_height_in + ' in');
    if (t9.pallet_positions) bits.push(t9.pallet_positions + ' pallets');
    if (t9.liftgate) bits.push('liftgate' + (t9.liftgate_cap_lbs ? ' ' + Number(t9.liftgate_cap_lbs).toLocaleString('en-US') + ' lb' : ''));
    if (t9.dock_high) bits.push('dock high');
    if (t9.has_side_door) bits.push('side door');
    if (t9.has_pallet_jack) bits.push('pallet jack');
    if (t9.has_ramp) bits.push('ramp');
    if (t9.temp_control && t9.temp_control !== 'none') bits.push(t9.temp_control);
    if (t9.hazmat_placarded) bits.push('hazmat');
    if (t9.twic) bits.push('TWIC');
    if (t9.team_driven) bits.push('team');
  }
  const cv = cover && cover.vin === vin ? cover.state : '';
  const noteTxt = { fontFamily: w[400], fontSize: 13.28, lineHeight: 21.25 } as const;
  const saveTitle = existing ? (existing.status === 'paused' ? 'Post availability' : 'Save changes') : bh ? 'Post backhaul' : 'Post availability';

  // required answers a refused Post found empty; an answer leaves the list by itself once it is given
  const plNow = placeGet(place);
  const missNow: Record<string, boolean> = { truck: !truckId, place: !plNow.state || !plNow.city, dest: !destValid(dest) || (bh && !destGet(dest)), dates: !from || !to };
  const live: Flags = { n: flag.n, keys: flag.keys.filter((k) => missNow[k]) };

  const save = async () => {
    const pl = placeGet(place);
    setFlag((f) => ({ keys: Object.keys(missNow).filter((k) => missNow[k]), n: f.n + 1 }));
    if (!truckId) return toast('Pick which truck you are posting.', 'urgent', 'Truck required');
    if (!pl.state) return toast('Pick the state first, then the city.', 'urgent', 'Where is the truck?');
    if (!pl.city) return toast('Pick the city (or choose "Other city" and type it).', 'urgent', 'City required');
    if (pl.zip && !/^\d{5}$/.test(pl.zip)) return toast('ZIP must be 5 digits — or leave it blank.', 'urgent', 'ZIP');
    if (!destValid(dest) || (bh && !destGet(dest))) return toast(bh ? 'Where do you want the backhaul to go? Pick a state or a city.' : 'Finish the destination, or choose Anywhere.', 'urgent', 'Destination');
    if (!from || !to) return toast(bh ? 'Enter the delivery date and how long you can wait for the reload.' : 'Enter the dates this truck is available — we never reuse an old window.', 'urgent', 'Dates needed');
    if (to < from) return toast('The end date cannot be before the start date.', 'urgent', 'Dates');
    if (to < isoDay(0)) return toast('That window has already passed — pick today or later.', 'urgent', 'Dates');
    const hosV = hos.trim();
    if (hosV !== '' && (isNaN(Number(hosV)) || Number(hosV) < 0 || Number(hosV) > 11)) return toast('Drive hours left must be between 0 and 11 — FMCSA caps driving at 11 hours after 10 off duty.', 'urgent', 'Hours look wrong');
    setBusy(true);
    const common = { truck_id: truckId, radius_miles: rad || null, available_from: from, available_to: to, equipment: eq.split(',').map((s) => s.trim()).filter(Boolean), min_rpm: rpm || null, notes: notes.trim() || null, auto_request: auto };
    try {
      if (existing) {
        // ONE call — place, kind, destination, the fresh dates and every truck/rate field — and it re-activates + re-confirms the post
        const r2 = await rpc<any>('cc_update_truck_posting_place', { p_id: existing.id, p: { origin_city: pl.city, origin_state: pl.state, origin_zip: pl.zip || null, post_kind: kind, dest_pref: destGet(dest) || '', ...common } });
        await soft(rpc('cc_set_posting_hos', { p_id: existing.id, p_hours: hosV === '' ? null : Number(hosV), p_source: 'carrier' }), null);
        close();
        toast(r2 && r2.matches ? r2.matches + ' matching load(s) on the board right now.' : 'Posted for today — your dispatcher is working it again.', 'success', existing.status === 'paused' ? '🚛 Available again' : '🚛 Availability updated');
        fpDone('availability');
        clearDraft();
      afterPost();
        return;
      }
      const r = await rpc<any>('cc_post_truck', { p: { origin: pl.text, origin_city: pl.city, origin_state: pl.state, origin_zip: pl.zip || null, post_kind: kind, dest_pref: destGet(dest) || null, ...common } });
      // The posting engine does not take this field (bl_avail_0329) — set it after.
      if (hosV !== '' && r && r.id) await soft(rpc('cc_set_posting_hos', { p_id: r.id, p_hours: Number(hosV), p_source: 'carrier' }), null);
      close();
      toast(((r && r.matches) || 0) + ' matching load(s) on the board right now. Your dispatcher is working this post — it expires in 24h, confirm it again tomorrow.' + (r && r.replaced ? ' Your earlier post for this truck was replaced' + (r.replaced > 1 ? ' (' + r.replaced + ')' : '') + '.' : '') + (r && r.geocoded === false ? ' (Pinpointing your location — a minute.)' : ''), 'success', bh ? '🚛 Backhaul posted' : '🚛 Availability posted');
      fpDone('availability');
      clearDraft();
      afterPost();
    } catch (e: any) {
      setBusy(false);
      if (postError(e, close, goFleet)) return;
      if (e && e.code === 'LB005') return toast('Pick which truck you are posting.', 'urgent', 'Truck required');
      toast((e && e.message) || 'Could not post.', 'urgent', 'Not posted');
    }
  };

  const lbl = (t: string) => <RowS style={{ marginTop: 8, marginBottom: -2 }}>{t}</RowS>;
  return (
    <Sheet title={existing ? (existing.status === 'paused' ? 'Available again — check and post' : 'Edit availability') : 'Post your availability'} onClose={close}>
      <RowS style={{ marginTop: 0, marginBottom: 8, fontSize: 12.8, color: x('ink3', '#94a3b8') }}>Fields marked * are required — we will not post a truck a dispatcher cannot act on.</RowS>
      {restored ? (
        <View style={{ marginBottom: 9, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(74,222,128,0.30)', backgroundColor: 'rgba(74,222,128,0.07)', flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <Text style={{ flex: 1, minWidth: 180, fontFamily: w[400], fontSize: 13.12, lineHeight: 20.3, color: p.ink2 }}>
            <Text style={{ fontFamily: w[700], color: x('ok', '#4ade80') }}>Picked up where you left off</Text>
            {' — restored what you had typed ' + (restored < 60 ? restored + ' minute' + (restored === 1 ? '' : 's') : Math.round(restored / 60) + ' hour' + (Math.round(restored / 60) === 1 ? '' : 's')) + ' ago. Nothing was sent.'}
          </Text>
          <MiniGhost title="Start fresh" onPress={() => { clearDraft(); openPostingForm(existing, kindPreset, preset); }} />
        </View>
      ) : null}
      {preset && Object.keys(preset).some((k) => k !== 'truck_id' && (preset as any)[k]) ? (
        <View style={{ marginBottom: 8, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 10, backgroundColor: 'rgba(8,131,247,0.1)', borderWidth: 1, borderColor: 'rgba(8,131,247,0.35)' }}>
          <RowS style={{ marginTop: 0, fontSize: 13.44, lineHeight: 20.16 }}>{(kindPreset === 'backhaul' && preset.origin ? '🔔 Filled in from your trip: this truck delivers in ' + preset.origin + '.' : '🔔 Filled in from your board filters.') + ' Pick the truck and the dates, then post. Every new load that fits this post reaches you in the app and by email.'}</RowS>
        </View>
      ) : null}
      <Sec icon="truck" title="The truck" sub={'Empty now, or booked and needing a load back — then which unit.'}>
      {lbl('Situation')}
      <Select title="Situation" value={kind} onChange={pickKind} options={[['empty', 'Truck is EMPTY — post where it sits now'], ['backhaul', 'Truck is BOOKED — post where it delivers, I need a backhaul']]} />
      {lbl('Which truck *')}
      <Req f={live} k="truck" text="Required — pick the truck to continue">
      <Select title="Which truck *" value={truckId} onChange={pickTruck}
        options={[['', 'Which truck? *'] as [string, string]].concat(trucks.map((t) => [String(t.id), 'Unit ' + (t.unit_no || '?') + (t.equipment ? ' · ' + t.equipment : '') + (t.vin ? ' · VIN …' + String(t.vin).slice(-6) : ' · no VIN')] as [string, string]), [[ADD_TRUCK, '+ Add another truck']])} />
      </Req>
      {(() => {
        // bl_disp_0721: one truck = one live post — say what happens to the post that is live now
        const lv = !existing && truckId ? liveFor(d.posts, truckId) : null;
        if (!lv) return null;
        return (
          <Note tone="gold">
            <Text style={[noteTxt, { color: x('gold', '#fbbf24') }]}>
              {kind === 'backhaul' && lv.post_kind !== 'backhaul'
                ? 'Unit ' + (lv.unit_no || '?') + '’s “Empty in ' + placeTxt(lv) + '” availability closes when you post this — the truck is booked.'
                : 'Unit ' + (lv.unit_no || '?') + ' is already live in ' + placeTxt(lv) + '. Posting this replaces that post.'}
            </Text>
          </Note>
        );
      })()}
      {t9 ? (
        <View style={{ gap: 4 }}>
          <Note tone="ok">
            <Text style={[noteTxt, { fontFamily: w[800], color: x('ok', '#4ade80'), marginBottom: 2 }]}>Your dispatcher and brokers will see</Text>
            <Text style={[noteTxt, { color: x('ink3', '#94a3b8') }]}>{bits.length ? bits.join(' · ') : 'No capacity details on this truck yet — add them and you will match far more loads.'}</Text>
            {bits.length ? null : <CpBtn size="sm" ghost title="Add them now" onPress={() => { close(); openTruckForm(t9); }} style={{ marginTop: 6 }} />}
          </Note>
          {vin && pullsTr ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 12,
              borderColor: trv ? (dk ? 'rgba(255,255,255,0.1)' : p.line) : dk ? 'rgba(251,191,36,0.3)' : 'rgba(217,119,6,0.35)', backgroundColor: trv ? (dk ? 'rgba(255,255,255,0.03)' : '#F9FBFD') : 'rgba(251,191,36,0.07)' }}>
              <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: trv ? (dk ? 'rgba(59,157,255,0.14)' : 'rgba(8,131,247,0.1)') : dk ? 'rgba(251,191,36,0.12)' : 'rgba(217,119,6,0.12)' }}>
                <Icon name="trailer" size={20} color={trv ? (dk ? '#7cc0ff' : '#0868C9') : x('gold', '#92400E')} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={{ fontFamily: w[800], fontSize: 10.6, letterSpacing: 0.85, color: x('ink3', '#5F6B7A') }}>{trv ? 'TRAILER HOOKED' : 'TRAILER'}</Text>
                <Text style={{ fontFamily: w[800], fontSize: 15.2, lineHeight: 19.8, color: x('ink', p.ink) }}>{trv ? (trLab && trLab.vin === trv ? trLab.label : 'Trailer on file') : 'No trailer yet'}</Text>
                <Text style={{ fontFamily: trv ? (Platform.OS === 'ios' ? 'Menlo' : 'monospace') : w[400], fontSize: 12.5, letterSpacing: trv ? 0.5 : 0, color: x('ink3', '#5F6B7A') }}>{trv ? 'VIN …' + trv.slice(-6) : 'Brokers see the truck only.'}</Text>
              </View>
              <CpBtn size="sm" ghost title={trv ? 'Change' : 'Add trailer'} onPress={() => { close(); openTruckForm(t9); }} />
            </View>
          ) : null}
          {!vin ? (
            <Note tone="danger">
              <Text style={[noteTxt, { color: x('danger', '#fca5a5') }]}>This truck has no valid VIN on file — it cannot be posted until it does.</Text>
              <CpBtn size="sm" ghost title="Add VIN" onPress={() => { close(); openTruckForm(t9); }} style={{ marginTop: 6 }} />
            </Note>
          ) : cv === 'not_covered' ? (
            <Note tone="danger"><Text style={[noteTxt, { color: x('danger', '#fca5a5') }]}>This truck is not listed on your certificate of insurance, so we cannot dispatch it. Ask your agent to add the VIN and upload the updated certificate — then post it.</Text></Note>
          ) : cv === 'coi_vins_pending' ? (
            <Note tone="gold"><Text style={[noteTxt, { color: x('gold', '#fcd34d') }]}>Your insurance is approved, but it does not list this truck’s VIN yet. Upload your insurance ID card or vehicle schedule under Documents — this truck can be posted as soon as we match it.</Text></Note>
          ) : cv === 'no_coi' ? (
            <Note tone="gold"><Text style={[noteTxt, { color: x('gold', '#fcd34d') }]}>We do not have your certificate of insurance yet. You can post, but nothing can be dispatched until it is on file.</Text></Note>
          ) : null}
        </View>
      ) : null}
      </Sec>
      <Sec icon="pin" title="Where" sub={bh ? 'Where it delivers, and where you want the backhaul to take you.' : 'Where it sits now, how far you will drive to pick up, and where you want to end up.'}>
      {lbl(bh ? 'Where the truck DELIVERS * (state → city, ZIP if you know it)' : 'Where the truck is / frees up * (state → city, ZIP if you know it)')}
      <Req f={live} k="place" text="Required — pick the state, then the city">
        <PlacePicker value={place} onChange={setPlace} withZip />
      </Req>
      {lbl('How far I will drive to pick up (miles)')}
      <Field keyboardType="number-pad" placeholder="Miles I will drive to pick up" value={rad} onChangeText={setRad} />
      {lbl(bh ? 'Backhaul toward * — home base or a market' : 'Where I want to end up (optional)')}
      <Req f={live} k="dest" text={bh ? 'Required — pick where the backhaul should go' : 'Finish this, or choose Anywhere'}>
        <DestPicker value={dest} onChange={setDest} allowAnywhere={!bh} />
      </Req>
      </Sec>
      <Sec icon="clock" title="When" sub={'Every post expires 24 hours after you last confirm it.'}>
      {lbl(bh ? 'Delivery date → how long you can wait for the reload *' : 'Available from → until * · every post expires 24h after you last confirm it')}
      <Req f={live} k="dates" text="Required — enter both dates" style={{ gap: 10 }}>
        <DateField label="From" value={from} onChange={setFrom} />
        <DateField label="Until" value={to} onChange={setTo} />
      </Req>
      {existing ? <RowS style={{ marginTop: -6, color: x('gold', '#fbbf24'), fontSize: 12.8, lineHeight: 19.2 }}>Dates start blank on purpose — tell us today’s window, not the one you saved last time.</RowS> : null}
      </Sec>
      <Sec icon="chart" title="Equipment, rate and hours" sub={'Your floor rate and drive hours are the first things a dispatcher checks.'}>
      {lbl('Equipment and floor rate')}
      <Field placeholder="Equipment (e.g. Van, Reefer)" value={eq} onChangeText={setEq} />
      <Field keyboardType="decimal-pad" placeholder="Min $/mi (optional)" value={rpm} onChangeText={setRpm} />
      {lbl('Drive hours left')}
      <Field keyboardType="decimal-pad" placeholder="Drive hours left today (0–11)" value={hos} onChangeText={setHos} />
      <RowS style={{ marginTop: -8, fontSize: 12.8, lineHeight: 19.2 }}>{existing && existing.hos_source === 'eld' ? 'Filled from your connected ELD — edit it if the clock has moved since.' : 'Optional, but it is the first thing a dispatcher checks before offering you a long run.'}</RowS>
      </Sec>
      <Sec icon="pen" title="Notes and auto-request">
      {lbl('Notes')}
      <Field multiline numberOfLines={2} placeholder="Anything else a dispatcher should know (optional)" value={notes} onChangeText={setNotes} style={{ height: 66, paddingVertical: 11, textAlignVertical: 'top' }} />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: auto }} onPress={() => setAuto(!auto)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, minHeight: 44 }}>
        <View style={{ width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', borderColor: auto ? '#0883F7' : p.fieldLine, backgroundColor: auto ? '#0883F7' : p.field }}>
          {auto ? <Text style={{ fontFamily: w[800], fontSize: 12, lineHeight: 14, color: '#FFFFFF' }}>✓</Text> : null}
        </View>
        <Text style={{ flex: 1, fontFamily: w[400], fontSize: 14.08, color: p.ink }}>Auto-request matching loads (broker still approves every booking)</Text>
      </Pressable>
      </Sec>
      <View style={{ marginTop: 12, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: 'rgba(252,83,5,0.08)', borderWidth: 1, borderColor: 'rgba(252,83,5,0.25)' }}>
        <RowS style={{ marginTop: 0, fontSize: 12.8, lineHeight: 19.2, color: x('ink2', '#cbd5e1') }}>{AVAIL_RULE}</RowS>
      </View>
      <CpBtn size="lg" title={busy ? (existing ? 'Saving…' : 'Posting…') : saveTitle} disabled={busy} onPress={save} style={{ alignSelf: 'stretch', marginTop: 8 }} />
    </Sheet>
  );
}
