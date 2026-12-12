// "Post your truck" — a native copy of openQuickPost() and openPostingForm() in app/carrier/app.js
// (:4206, :4313) with the place / destination pickers and the fleet gate from
// app/carrier/availability.js (:137, :183, :215). Same server calls, same rules, same words.
// Like the web, the form opens over whatever screen is showing: call openQuickPost() /
// openPostingForm() from anywhere; <PostTruckHost /> is mounted once in the shell.
// Not copied: the form telemetry (fpWatch).
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { CpBtn, RowS, RowT } from '@/components/cp';
import { Field, FormSec as Sec, NO_FLAGS, Req, Select, Sheet, type Flags } from '@/components/cpx';
import { toast } from '@/components/toast';
import { US_CITIES, US_STATES } from '@/data/us-places';
import { rpc, useCarrier } from '@/lib/carrier';
import { fpDone, useFpWatch } from '@/lib/form-progress';
import { openDriverForm, openTruckForm } from '@/lib/fleet-forms';
import { afterPost, current, onPosted, openPostingForm, openQuickPost, setReq as set, subscribe, type PostPreset } from '@/lib/post-truck';
import { AVAIL_RULE, fleetGap } from '@/screens/dash/availability';
import { useCp, w } from '@/theme/cp';

export { onPosted, openPostingForm, openQuickPost, type PostPreset };

const DRAFT = 'lb:draft:avail:'; // PREFIX + key in shared/ui/formDraft.js
const soft = <T,>(pr: Promise<T>, fb: T) => pr.catch(() => fb);
const isoDay = (plus = 0) => new Date(Date.now() + plus * 864e5).toISOString().slice(0, 10);

type FleetData = { trucks: any[]; drivers: any[]; posts: any[]; dp: Record<string, any> | null };
async function readFleet(): Promise<FleetData> {
  const [trucks, sd, drivers, posts, dp] = await Promise.all([
    soft(rpc<any[]>('cc_pocket_trucks'), []), soft(rpc<Record<string, boolean> | null>('cc_pocket_truck_side_doors'), null), // pocketTrucks() in shared/api.js :1241
    soft(rpc<any[]>('cc_pocket_drivers'), []), soft(rpc<any>('cc_my_truck_postings'), []), soft(rpc<Record<string, any> | null>('cc_get_dispatch_prefs'), null),
  ]);
  const act = (r: any) => String((r && r.status) || 'active') !== 'inactive';
  const ts = (Array.isArray(trucks) ? trucks : []).filter(act).map((t) => (sd && sd[t.id] !== undefined ? { ...t, has_side_door: sd[t.id] } : t));
  return { trucks: ts, drivers: (Array.isArray(drivers) ? drivers : []).filter(act), posts: Array.isArray(posts) ? posts : (posts && posts.rows) || [], dp: dp || null };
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
      {withZip ? <Field keyboardType="number-pad" maxLength={5} placeholder="ZIP (optional, e.g. 75201) — exact deadhead" value={pl.zip} onChangeText={(v) => onChange({ ...pl, zip: v.replace(/\D/g, '').slice(0, 5) })} /> : null}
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
        toast('First post: tell us everything once — from tomorrow it is three taps.', 'action', 'Post your truck');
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
  const d = fleet.d;
  if (!d.trucks.length || !d.drivers.length)
    return (
      <Sheet title={req.k === 'quick' ? 'Post your truck' : 'Post your availability'} onClose={close}>
        <FleetGate trucks={d.trucks.length} drivers={d.drivers.length} onFleet={(which) => { close(); if (which === 'truck') openTruckForm(null); else openDriverForm(null); }} />
      </Sheet>
    );
  return req.k === 'quick' ? <Quick key={req.n} d={d} close={close} goFleet={goFleet} /> : <Full key={req.n} d={d} existing={req.existing} kindPreset={req.kind} preset={req.preset || null} close={close} goFleet={goFleet} />;
}

// ------------------------------------------------------------------ quick post (:4206)
function Quick({ d, close, goFleet }: { d: FleetData; close: () => void; goFleet: () => void }) {
  const { p, x } = useCp();
  const { trucks, posts, dp } = d;
  const lastOf = (tid?: string | null) => posts.filter((r) => !tid || r.truck_id === tid).sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0] || null;
  const placeFor = (t: any | null): Place => {
    const last = lastOf(t && t.id) || lastOf(null);
    if (last && (last.origin_city || last.origin_state)) return placeOf({ city: last.origin_city || '', state: last.origin_state || '', zip: '', text: last.origin || '' });
    if (t && t.domicile_city) return placeOf({ city: t.domicile_city, state: t.domicile_state || '', zip: '' });
    return placeOf({});
  };
  const [truck, setTruck] = useState<any | null>(() => (trucks.length === 1 ? trucks[0] : (lastOf(null) && trucks.find((t) => t.id === lastOf(null).truck_id)) || null));
  const [place, setPlace] = useState<Place>(() => placeFor(truck));
  const [when, setWhen] = useState<'today' | 'tomorrow' | 'pick'>('today');
  const [from, setFrom] = useState(isoDay(0));
  const [to, setTo] = useState(isoDay(1));
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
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
    openPostingForm(null, 'empty', { origin: pl.text || [pl.city, pl.state].filter(Boolean).join(', '), radius: v.radius, dest: v.dest || '', equipment: v.equipment[0] || '', min_rpm: v.minRpm || '' });
  };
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
        origin: pl.text || [pl.city, pl.state].filter(Boolean).join(', '), origin_city: pl.city, origin_state: pl.state, origin_zip: null,
        post_kind: 'empty', dest_pref: v.dest, truck_id: truck.id, radius_miles: v.radius, available_from: from, available_to: to,
        equipment: v.equipment, min_rpm: v.minRpm, notes: null, auto_request: false,
      } });
      fpDone('availability');
      close();
      toast(((r && r.matches) || 0) + ' matching load(s) on the board right now. Your dispatcher is working this post — it expires in 24h, confirm it again tomorrow.', 'success', '🚛 Availability posted');
      afterPost();
    } catch (e) {
      setBusy(false);
      if (postError(e, close, goFleet)) return;
      setMsg((e as Error)?.message || 'Could not post.');
    }
  };
  const lbl = (t: string) => <RowT style={{ marginTop: 12, marginBottom: -6 }}>{t}</RowT>;

  return (
    <Sheet title="Post your truck" onClose={close}>
      <View style={{ marginTop: 4, gap: 6 }}>
        <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 19.97, color: p.ink2 }}>
          <Text style={{ fontFamily: w[700], color: x('ink', '#e2e8f0') }}>{(truck ? '🚛 Unit ' + (truck.unit_no || '?') : 'Truck') + (v.equipment.length ? ' · ' + v.equipment.join(', ') : '')}</Text>
          {' · ' + v.radius + ' mi radius' + (v.minRpm ? ' · $' + Number(v.minRpm).toFixed(2) + '/mi floor' : '') + (v.dest ? ' · toward ' + v.dest : ' · anywhere') + ' —'}
        </Text>
        <MiniGhost title="More details" onPress={more} />
      </View>
      {trucks.length > 1 ? (
        <>
          {lbl('Which truck?')}
          <Req f={live} k="truck" text="Required — pick the truck to continue">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {trucks.map((t) => (
              <Chip2 key={String(t.id)} on={!!truck && truck.id === t.id} onPress={() => { setTruck(t); setPlace(placeFor(t)); }}>
                {'Unit ' + (t.unit_no || '?') + (t.equipment ? ' · ' + t.equipment : '')}
              </Chip2>
            ))}
          </View>
          </Req>
        </>
      ) : null}
      {lbl('Where is the truck?')}
      <Req f={live} k="place" text="Required — pick the state, then the city">
        <PlacePicker value={place} onChange={setPlace} />
      </Req>
      {lbl('Available')}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Chip2 on={when === 'today'} onPress={() => pickWhen('today')} sub="until tomorrow">Today</Chip2>
        <Chip2 on={when === 'tomorrow'} onPress={() => pickWhen('tomorrow')}>Tomorrow</Chip2>
        <Chip2 on={when === 'pick'} onPress={() => pickWhen('pick')}>Pick dates…</Chip2>
      </View>
      {when === 'pick' ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: -4 }}>
          <DateField label="Available from" value={from} onChange={setFrom} style={{ flex: 1 }} />
          <DateField label="Available until" value={to} onChange={setTo} style={{ flex: 1 }} />
        </View>
      ) : null}
      {msg ? <Text accessibilityLiveRegion="polite" style={{ fontFamily: w[400], fontSize: 13.6, color: x('danger', '#dc2626') }}>{msg}</Text> : null}
      <CpBtn title={busy ? 'Posting…' : 'Post availability'} disabled={busy} onPress={post} style={{ alignSelf: 'stretch', marginTop: 2 }} />
      <View style={{ alignItems: 'center' }}>
        <RowS style={{ marginTop: 0, textAlign: 'center' }}>Posted trucks expire after 24 h — tap “Still available” tomorrow to keep it live.</RowS>
        <MiniGhost title="Booked? Post a backhaul →" onPress={() => openPostingForm(null, 'backhaul')} style={{ alignSelf: 'center', marginTop: 6 }} />
      </View>
    </Sheet>
  );
}

// ------------------------------------------------------------------ full form (:4313)
function Note({ tone, children }: { tone: 'ok' | 'danger' | 'gold'; children: ReactNode }) {
  const c = { ok: ['rgba(74,222,128,0.22)', 'rgba(74,222,128,0.05)'], danger: ['rgba(248,113,113,0.35)', 'rgba(248,113,113,0.07)'], gold: ['rgba(251,191,36,0.35)', 'rgba(251,191,36,0.07)'] }[tone];
  return <View style={{ borderWidth: 1, borderColor: c[0], backgroundColor: c[1], borderRadius: 11, paddingVertical: 9, paddingHorizontal: 12 }}>{children}</View>;
}

function Full({ d, existing, kindPreset, preset, close, goFleet }: { d: FleetData; existing: any | null; kindPreset?: string; preset: PostPreset | null; close: () => void; goFleet: () => void }) {
  const { p, x } = useCp();
  const { trucks, dp } = d;
  const first = !existing && trucks.length === 1 ? trucks[0] : null; // the only truck is picked for them, and fills its own defaults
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

  const pickKind = (k: string) => {
    setKind(k);
    if (k === 'backhaul' && dest.mode === 'any') setDest({ ...dest, mode: 'state' });
  };
  // paintSpec :4385 — what the truck already tells us fills the form (new posts only)
  const pickTruck = (id: string) => {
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
      toast(((r && r.matches) || 0) + ' matching load(s) on the board right now. Your dispatcher is working this post — it expires in 24h, confirm it again tomorrow.' + (r && r.geocoded === false ? ' (Pinpointing your location — a minute.)' : ''), 'success', bh ? '🚛 Backhaul posted' : '🚛 Availability posted');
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
      {preset ? (
        <View style={{ marginBottom: 8, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 10, backgroundColor: 'rgba(8,131,247,0.1)', borderWidth: 1, borderColor: 'rgba(8,131,247,0.35)' }}>
          <RowS style={{ marginTop: 0, fontSize: 13.44, lineHeight: 20.16 }}>🔔 Filled in from your board filters. Pick the truck and the dates, then post. Every new load that fits this post reaches you in the app and by email.</RowS>
        </View>
      ) : null}
      <Sec icon="truck" title="The truck" sub={'Empty now, or booked and needing a load back — then which unit.'}>
      {lbl('Situation')}
      <Select title="Situation" value={kind} onChange={pickKind} options={[['empty', 'Truck is EMPTY — post where it sits now'], ['backhaul', 'Truck is BOOKED — post where it delivers, I need a backhaul']]} />
      {lbl('Which truck *')}
      <Req f={live} k="truck" text="Required — pick the truck to continue">
      <Select title="Which truck *" value={truckId} onChange={pickTruck}
        options={[['', 'Which truck? *'] as [string, string]].concat(trucks.map((t) => [String(t.id), 'Unit ' + (t.unit_no || '?') + (t.equipment ? ' · ' + t.equipment : '') + (t.vin ? ' · VIN …' + String(t.vin).slice(-6) : ' · no VIN')] as [string, string]))} />
      </Req>
      {t9 ? (
        <View style={{ gap: 4 }}>
          <Note tone="ok">
            <Text style={[noteTxt, { fontFamily: w[800], color: x('ok', '#4ade80'), marginBottom: 2 }]}>Your dispatcher and brokers will see</Text>
            <Text style={[noteTxt, { color: x('ink3', '#94a3b8') }]}>{bits.length ? bits.join(' · ') : 'No capacity details on this truck yet — add them and you will match far more loads.'}</Text>
            {bits.length ? null : <CpBtn size="sm" ghost title="Add them now" onPress={() => { close(); openTruckForm(t9); }} style={{ marginTop: 6 }} />}
          </Note>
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
