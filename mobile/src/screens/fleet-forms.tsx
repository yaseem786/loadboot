// Fleet forms — a native copy of driverForm() and truckForm() in app/carrier/app.js (:6626, :6680).
// Same fields, same order, same words, same checks, same server calls (cc_pocket_upsert_driver,
// cc_pocket_upsert_truck, cc_vin_coverage, cc_truck_set_maintenance, the U.S. DOT VIN decode).
// Like the web, a form opens over whatever screen is showing: openDriverForm() / openTruckForm()
// (lib/fleet-forms.ts) from anywhere; <FleetFormsHost /> is mounted once in the shell.
// Unfinished forms are kept on the phone for 7 days (attachDraft, ttlMinutes 60*24*7).
// Form telemetry (fpWatch / fpDone) since 6 Dec 2026: src/lib/form-progress.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';

import { CpBtn, Icon, RowS } from '@/components/cp';
import { Field, FormSec as Sec, NO_FLAGS, Req, Select, Sheet, type Flags } from '@/components/cpx';
import { alertToast, toast } from '@/components/toast';
import { rpc, useCarrier } from '@/lib/carrier';
import { fpDone, useFpWatch } from '@/lib/form-progress';
import { afterFleetSave, currentFleet, openDriverForm, openTruckForm, setFleetReq, subscribeFleet, type FleetThen } from '@/lib/fleet-forms';
import { afterPost } from '@/lib/post-truck';
import { DateField, MiniGhost } from '@/screens/post-truck';
import { useCp, w } from '@/theme/cp';

export { openDriverForm, openTruckForm };

const DRAFT_MS = 7 * 24 * 60 * 60000;

// bl_fleet_0710: "Remove … from fleet" — the same red ghost button the web puts under Save (confirm first)
function confirmRm(msg: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    if ((globalThis as any).confirm?.(msg)) onYes(); // browser preview only
    return;
  }
  Alert.alert('', msg, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: onYes }]);
}
function RemoveBtn({ title, busy, onPress }: { title: string; busy: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={busy} onPress={onPress}
      style={{ marginTop: 10, alignSelf: 'stretch', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 13, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(220,38,38,0.35)', opacity: busy ? 0.6 : 1 }}>
      <Text style={{ fontFamily: w[700], fontSize: 13.44, color: '#dc2626' }}>{busy ? 'Removing…' : title}</Text>
    </Pressable>
  );
}

// lbFutureDate(input, label) :297
function futureDate(v: string, label: string): boolean {
  if (!v) return true; // optional fields stay optional
  const d = new Date(v + 'T23:59:59');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (!(d.getTime() > 0)) { toast(label + ': that is not a valid date.', 'urgent', 'Invalid date'); return false; }
  if (d <= new Date(today.getTime() + 86399000)) { toast(label + ' must be a FUTURE date — an expired or same-day document cannot be saved. Renew it first.', 'urgent', 'Expired date'); return false; }
  if (d.getFullYear() > new Date().getFullYear() + 30) { toast(label + ': that year looks wrong (' + d.getFullYear() + ') — check the date.', 'urgent', 'Invalid date'); return false; }
  return true;
}

// ------------------------------------------------------------------ the 7-day draft (shared/ui/formDraft.js)
function useDraft<T extends Record<string, any>>(key: string, v: T, setV: (v: T) => void) {
  const [restored, setRestored] = useState(0); // minutes since the draft was typed; 0 = nothing restored
  const [ready, setReady] = useState(false);
  const base = useRef<string | null>(null);
  useEffect(() => {
    let on = true;
    AsyncStorage.getItem(key).then((raw) => {
      if (!on) return;
      let dr: { at: number; v: T } | null = null;
      try {
        dr = raw ? JSON.parse(raw) : null;
      } catch {}
      if (dr && typeof dr.at === 'number' && dr.v && Date.now() - dr.at <= DRAFT_MS) {
        setV({ ...v, ...dr.v });
        setRestored(Math.max(1, Math.round((Date.now() - dr.at) / 60000)));
      } else if (raw) AsyncStorage.removeItem(key).catch(() => {});
      setReady(true);
    }, () => on && setReady(true));
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const snap = JSON.stringify(v);
  useEffect(() => {
    if (!ready) return;
    if (base.current == null) {
      base.current = snap; // what the form opened with (or what was restored): only a change after this is a draft
      return;
    }
    if (snap === base.current) return;
    const id = setTimeout(() => AsyncStorage.setItem(key, JSON.stringify({ at: Date.now(), v: JSON.parse(snap) })).catch(() => {}), 400);
    return () => clearTimeout(id);
  }, [snap, ready, key]);
  const clear = () => {
    base.current = snap;
    AsyncStorage.removeItem(key).catch(() => {});
  };
  return { restored, clear, ready };
}

/** draftBanner() in shared/ui/formDraft.js */
function DraftBanner({ minutes, onFresh }: { minutes: number; onFresh: () => void }) {
  const { p, x } = useCp();
  const ago = minutes < 60 ? minutes + ' minute' + (minutes === 1 ? '' : 's') : minutes < 1440 ? Math.round(minutes / 60) + ' hour' + (Math.round(minutes / 60) === 1 ? '' : 's') : Math.round(minutes / 1440) + ' day' + (Math.round(minutes / 1440) === 1 ? '' : 's');
  return (
    <View style={{ marginBottom: 9, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(74,222,128,0.30)', backgroundColor: 'rgba(74,222,128,0.07)', flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
      <Text style={{ flex: 1, minWidth: 180, fontFamily: w[400], fontSize: 13.12, lineHeight: 20.3, color: p.ink2 }}>
        <Text style={{ fontFamily: w[700], color: x('ok', '#4ade80') }}>Picked up where you left off</Text>
        {' — restored what you had typed ' + ago + ' ago. Nothing was sent.'}
      </Text>
      <MiniGhost title="Start fresh" onPress={onFresh} />
    </View>
  );
}

// ------------------------------------------------------------------ host
export function FleetFormsHost() {
  const req = useSyncExternalStore(subscribeFleet, currentFleet, currentFleet);
  if (!req) return null;
  const close = () => setFleetReq(null);
  return req.k === 'driver' ? <DriverForm key={req.n} d={req.row} close={close} then={req.then} /> : <TruckForm key={req.n} t={req.row} close={close} then={req.then} />;
}

// ------------------------------------------------------------------ driver (:6626)
type DriverV = { name: string; phone: string; email: string; lic: string; st: string; lexp: string; mexp: string };

function DriverForm({ d, close, then }: { d: any | null; close: () => void; then?: FleetThen }) {
  const { x } = useCp();
  const [v, setV] = useState<DriverV>({
    name: (d && d.name) || '', phone: (d && d.phone) || '', email: (d && d.email) || '', lic: (d && d.license_no) || '',
    st: (d && d.license_state) || '', lexp: (d && d.license_exp) || '', mexp: (d && d.medical_exp) || '',
  });
  const [flag, setFlag] = useState<Flags>(NO_FLAGS); // required answers a refused Save found wrong — red until touched
  const set = (patch: Partial<DriverV>) => {
    setV((c) => ({ ...c, ...patch }));
    setFlag((f) => (f.keys.some((k) => k in patch) ? { ...f, keys: f.keys.filter((k) => !(k in patch)) } : f));
  };
  const mark = (k: string) => setFlag((f) => ({ keys: [k], n: f.n + 1 }));
  const [busy, setBusy] = useState(false);
  const draft = useDraft('lb:draft:driver:' + ((d && d.id) || 'new'), v, setV);
  useFpWatch('driver', v, draft.ready); // fpWatch('driver', …) :6663

  const save = async () => {
    if (!v.name.trim()) mark('name');
    if (!v.name.trim()) return toast('A driver needs a name — it is what the broker packet and the HOS clock are matched on.', 'urgent', 'Driver name required');
    if (!futureDate(v.lexp, 'License expiry') || !futureDate(v.mexp, 'Medical expiry')) return;
    // FMCSA sanity — catches typos and fake entries at the door:
    const lic = v.lic.trim();
    if (lic && !/^[A-Za-z0-9-]{4,20}$/.test(lic)) mark('lic');
    else if (lic && !/^[A-Za-z]{2}$/.test(v.st.trim())) mark('st');
    if (lic && !/^[A-Za-z0-9-]{4,20}$/.test(lic)) return toast('License # looks wrong — CDL numbers are 4–20 letters/digits. Copy it exactly from the card.', 'urgent', 'Check the license #');
    if (lic && !/^[A-Za-z]{2}$/.test(v.st.trim())) return toast('License STATE is required with the license # (2 letters, e.g. TX) — CDLs are state-issued and verified against the issuing state.', 'urgent', 'State required');
    if (v.mexp) {
      const max = new Date();
      max.setMonth(max.getMonth() + 24);
      if (new Date(v.mexp) > max) return alertToast('DOT medical certificates are valid for a MAXIMUM of 24 months (FMCSA rule) — an expiry more than 2 years out cannot be real. Check the med card date.');
    }
    if (v.lexp) {
      const max = new Date();
      max.setFullYear(max.getFullYear() + 10);
      if (new Date(v.lexp) > max) return alertToast('License expiry more than 10 years out looks like a typo — check the card.');
    }
    setBusy(true);
    try {
      const newId = await rpc<string>('cc_pocket_upsert_driver', {
        p_id: (d && d.id) ?? null, p_name: v.name.trim(), p_phone: v.phone.trim(), p_email: v.email.trim(), p_license_no: lic,
        p_license_state: v.st.trim().toUpperCase(), p_license_exp: v.lexp || null, p_medical_exp: v.mexp || null,
      });
      fpDone('driver');
      draft.clear();
      close();
      afterFleetSave();
      afterPost();
      toast('👤 Driver saved — valid license & medical unlock booking.', 'ok', 'Fleet updated');
      if (then && !(d && d.id)) then(typeof newId === 'string' ? newId : null);
    } catch (e: any) {
      setBusy(false);
      // bl_fleet_0710: the server now makes the same checks + refuses a license # that is already on another driver
      if (e && e.code === '23505') return toast(e.message, 'urgent', 'This driver is already added');
      if (e && e.code === '22023' && /BAD_/.test(e.hint || '')) { mark(e.hint === 'BAD_DATE' ? 'lexp' : e.hint === 'BAD_STATE' ? 'st' : 'lic'); return toast(e.message, 'urgent', 'Check the driver details'); }
      alertToast((e as Error)?.message || 'Could not save.');
    }
  };
  const [rmBusy, setRmBusy] = useState(false);
  const remove = () =>
    confirmRm('Remove ' + ((d && d.name) || 'this driver') + ' from your fleet? They can no longer be put on a trip, and their app access ends. Past trips keep their name.', async () => {
      setRmBusy(true);
      try {
        await rpc('cc_pocket_remove_driver', { p_id: d.id });
        draft.clear();
        close();
        afterFleetSave();
        afterPost();
        toast(((d && d.name) || 'Driver') + ' removed from your fleet.', 'ok', 'Fleet updated');
      } catch (e) {
        setRmBusy(false);
        toast((e as Error)?.message || 'Could not remove.', 'urgent', 'Not removed');
      }
    });

  return (
    <Sheet title={d && d.id ? 'Edit driver' : 'Add driver'} onClose={close}>
      <RowS style={{ marginBottom: 8, fontSize: 12.8, lineHeight: 19.84, color: x('ink3', '#94a3b8') }}>Fields marked * are required.</RowS>
      {draft.restored ? <DraftBanner minutes={draft.restored} onFresh={() => { draft.clear(); openDriverForm(d); }} /> : null}
      <Sec icon="user" title="The driver" sub={'The name is what the broker packet and the hours clock are matched on.'}>
        <Req f={flag} k="name">
          <Field placeholder="Driver name *" value={v.name} onChangeText={(t) => set({ name: t })} style={{ height: 48 }} />
        </Req>
        <Field placeholder="Phone" keyboardType="phone-pad" value={v.phone} onChangeText={(t) => set({ phone: t })} style={{ height: 48 }} />
        <Field placeholder="Email" keyboardType="email-address" autoCapitalize="none" value={v.email} onChangeText={(t) => set({ email: t })} style={{ height: 48 }} />
      </Sec>
      <Sec icon="idcard" title="License" sub={'CDLs are state-issued, so the state goes with the number. Copy both exactly from the card.'}>
        <Req f={flag} k="lic" text="Check this — 4 to 20 letters or digits">
          <Field placeholder="License #" autoCapitalize="characters" value={v.lic} onChangeText={(t) => set({ lic: t })} style={{ height: 48 }} />
        </Req>
        <Req f={flag} k="st" text="Required with the license #">
          <Field placeholder="State" maxLength={2} autoCapitalize="characters" value={v.st} onChangeText={(t) => set({ st: t })} style={{ height: 48 }} />
        </Req>
        <RowS>License expiry</RowS>
        <DateField label="License expiry" value={v.lexp} onChange={(t) => set({ lexp: t })} />
      </Sec>
      <Sec icon="shield" title="DOT medical card" sub={'A medical certificate is valid for 24 months at most (FMCSA rule).'}>
        <RowS>Medical expiry</RowS>
        <DateField label="Medical expiry" value={v.mexp} onChange={(t) => set({ mexp: t })} />
      </Sec>
      <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 19.34, marginTop: 14, marginBottom: 8, color: x('ink3', '#94a3b8') }}>A valid license and medical card unlock booking for this driver.</Text>
      <CpBtn size="lg" title={busy ? 'Saving…' : 'Save driver'} disabled={busy} onPress={save} style={{ alignSelf: 'stretch' }} />
      {d && d.id ? <RemoveBtn title="Remove driver from fleet" busy={rmBusy} onPress={remove} /> : null}
    </Sheet>
  );
}

// ------------------------------------------------------------------ truck (:6680)
const EQUIP = ['', 'Dry Van', 'Reefer', 'Flatbed', 'Step Deck', 'Hotshot', 'Power Only', 'Box Truck', 'Cargo Van', 'Sprinter Van'];
const VAN = ['Cargo Van', 'Sprinter Van'];
// bl_disp_0725: Power Only pulls the customer's trailer, so it has no trailer of its own.
const OPEN_DECK = ['Hotshot', 'Flatbed', 'Step Deck', 'Conestoga'];
// Equipment that pulls its own trailer: posted with BOTH VINs, and both must be on the insurance.
const TRAILER_EQ = ['Dry Van', 'Reefer', 'Flatbed', 'Step Deck', 'Conestoga', 'Tanker', 'Car Hauler', 'Hotshot'];
type CoiTrailer = { vin: string; kind: string | null; label: string | null; used_by: string | null };

// Premium trailer picker (17 Dec 2026): one card per insured trailer — name, VIN, chips — then a dashed "another trailer" card.
// Web twin: .cp-trl in app/carrier/app.js truckForm() + carrier.css.
function TrailerPicker({ list, value, unit, onPick }: { list: CoiTrailer[]; value: string; unit: string; onPick: (v: string) => void }) {
  const { p, x, dark } = useCp();
  const blue = dark ? '#3b9dff' : '#0883F7';
  const chip = (tone: 'ok' | 'warn' | 'mut', t: string) => {
    const c = { ok: dark ? ['rgba(74,222,128,0.12)', '#86efac'] : ['rgba(22,163,74,0.1)', '#166534'], warn: dark ? ['rgba(251,191,36,0.12)', '#fcd34d'] : ['rgba(217,119,6,0.12)', '#92400E'], mut: dark ? ['rgba(255,255,255,0.08)', '#cbd5e1'] : ['rgba(100,116,139,0.12)', '#4B5A6E'] }[tone];
    return <View key={t} style={{ backgroundColor: c[0], borderRadius: 999, paddingVertical: 4, paddingHorizontal: 8 }}><Text style={{ fontFamily: w[700], fontSize: 11.2, lineHeight: 13, color: c[1] }}>{t}</Text></View>;
  };
  const card = (val: string, title: string, vin: string | null, chips: ReactNode[], other?: boolean) => {
    const on = value === val;
    return (
      <Pressable key={val} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={title} onPress={() => onPick(on && !other ? '' : val)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderStyle: other && !on ? 'dashed' : 'solid',
          borderColor: on ? blue : dark ? 'rgba(255,255,255,0.1)' : p.line, backgroundColor: on ? (dark ? 'rgba(59,157,255,0.08)' : 'rgba(8,131,247,0.05)') : other ? 'transparent' : dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF',
          boxShadow: on ? '0 0 0 3px ' + (dark ? 'rgba(59,157,255,0.16)' : 'rgba(8,131,247,0.13)') : undefined }}>
        <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: other ? (dark ? 'rgba(255,255,255,0.06)' : 'rgba(100,116,139,0.1)') : dark ? 'rgba(59,157,255,0.14)' : 'rgba(8,131,247,0.1)' }}>
          <Icon name={other ? 'plus' : 'trailer'} size={20} color={other ? x('ink3', '#5F6B7A') : dark ? '#7cc0ff' : '#0868C9'} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={{ fontFamily: w[800], fontSize: 15.2, lineHeight: 19.8, color: x('ink', p.ink) }}>{title}</Text>
          {vin ? <Text style={{ fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 12.5, letterSpacing: 0.5, color: x('ink3', '#5F6B7A') }}>{vin}</Text> : null}
          {chips.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 4 }}>{chips}</View> : null}
        </View>
        <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? blue : dark ? 'rgba(255,255,255,0.25)' : '#c4cfdc', backgroundColor: on ? blue : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {on ? <Icon name="check" size={13} color="#FFFFFF" sw={3} /> : null}
        </View>
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 8, marginTop: 4, marginBottom: 6 }}>
      {list.map((t) => card(t.vin, t.label || 'Trailer on your insurance', t.vin, [chip('ok', '✓ On your insurance')].concat(t.kind ? [] : [chip('warn', 'Not marked yet')]).concat(t.used_by && t.used_by !== unit ? [chip('mut', 'With ' + t.used_by)] : [])))}
      {card('__other', list.length ? 'Another trailer' : 'Type the trailer VIN', null, [], true)}
    </View>
  );
}
const VANBOX = ['Dry Van', 'Reefer', 'Box Truck', 'Cargo Van', 'Sprinter Van'];
// GVWR is the whole loaded weight, so payload is always a good deal less.
const GVWR_CEIL: Record<string, number> = { 'class 1': 6000, 'class 2a': 8500, 'class 2b': 10000, 'class 2h': 10000, 'class 2': 10000, 'class 3': 14000, 'class 4': 16000, 'class 5': 19500, 'class 6': 26000, 'class 7': 33000, 'class 8': 80000 };

type TextKey =
  | 'unit' | 'plate' | 'vin' | 'payload' | 'cLen' | 'cWid' | 'cHgt' | 'wWell' | 'pallets' | 'doorW' | 'doorH' | 'deckH' | 'lgCap'
  | 'trLen' | 'trVin' | 'tMin' | 'tMax' | 'radius' | 'minRpm' | 'dCity' | 'dState' | 'dZip';
type SelKey = 'eq' | 'doorType' | 'trType' | 'tempCtl' | 'homeTime';
type BoolKey = 'dockHigh' | 'sideDoor' | 'liftgate' | 'palletJack' | 'ramp' | 'etrack' | 'loadBars' | 'straps' | 'blankets' | 'tarps' | 'chains' | 'hazmat' | 'twic' | 'tsa' | 'bonded' | 'team';
type TruckV = Record<TextKey | SelKey | 'specNote' | 'svc' | 'insp', string> & Record<BoolKey, boolean>;

// F9 :6901 — field → [its name in a message, its database column, its placeholder without the mark]
const F: Record<TextKey | 'eq' | 'trType', [label: string, col: string, ph: string]> = {
  unit: ['Unit number', 'unit_no', 'Unit number'], plate: ['Plate', 'plate', 'Plate'], vin: ['VIN', 'vin', 'VIN (17 characters)'],
  payload: ['Payload (lb)', 'payload_lbs', 'Payload (lb) — from your door sticker'],
  cLen: ['Cargo length (in)', 'cargo_len_in', 'Cargo length (in)'], cWid: ['Cargo width (in)', 'cargo_width_in', 'Cargo width (in)'], cHgt: ['Cargo height (in)', 'cargo_height_in', 'Cargo height (in)'],
  wWell: ['Between wheel wells (in)', 'wheel_well_width_in', 'Between wheel wells (in) — blank if none'], pallets: ['Pallet positions', 'pallet_positions', 'Pallet positions (48×40)'],
  doorW: ['Door width (in)', 'door_width_in', 'Door opening width (in)'], doorH: ['Door height (in)', 'door_height_in', 'Door opening height (in)'], deckH: ['Deck height (in)', 'deck_height_in', 'Deck height off ground (in)'],
  lgCap: ['Liftgate capacity (lb)', 'liftgate_cap_lbs', 'Liftgate capacity (lb)'], trLen: ['Deck length (ft)', 'trailer_len_ft', 'Deck length (ft) — from the trailer plate'],
  trVin: ['Trailer VIN', 'trailer_vin', 'Trailer VIN (17 characters) — it is on your COI schedule'],
  tMin: ['Coldest °F', 'temp_min_f', 'Coldest °F it holds'], tMax: ['Warmest °F', 'temp_max_f', 'Warmest °F it holds'], radius: ['Max miles from home', 'max_radius_miles', 'Max miles from home'],
  minRpm: ['Floor rate $/mi', 'min_rpm', 'Floor rate $/mi'], dCity: ['Home city', 'domicile_city', 'Home city'], dState: ['State', 'domicile_state', 'ST'], dZip: ['ZIP', 'domicile_zip', 'ZIP'],
  eq: ['Equipment type', 'equipment', ''], trType: ['Trailer type', 'trailer_type', ''],
};
// the number inputs of the form (type="number" on the web)
const NUMS: TextKey[] = ['payload', 'cLen', 'cWid', 'cHgt', 'wWell', 'pallets', 'doorW', 'doorH', 'deckH', 'lgCap', 'trLen', 'tMin', 'tMax', 'radius', 'minRpm'];

const str = (n: unknown) => (n === 0 || n ? String(n) : '');
const numOf = (s: string) => (String(s).trim() === '' ? null : Number(s));

type Coi = { state?: string; mode?: string; covered_vins?: { vin?: string }[]; expired?: boolean; expiry_date?: string } | null;
type Hint = { t: string; c: 'ok' | 'gold' | 'danger' } | null;

function TruckForm({ t, close, then }: { t: any | null; close: () => void; then?: FleetThen }) {
  const { p, x } = useCp();
  const { go } = useCarrier();
  const [v, setV] = useState<TruckV>(() => {
    const eq = (t && EQUIP.includes(t.equipment) && t.equipment) || '';
    return {
      unit: (t && t.unit_no) || '', plate: (t && t.plate) || '', vin: (t && t.vin) || '', eq,
      payload: str(t && t.payload_lbs), cLen: str(t && t.cargo_len_in), cWid: str(t && t.cargo_width_in), cHgt: str(t && t.cargo_height_in),
      wWell: str(t && t.wheel_well_width_in), pallets: str(t && t.pallet_positions),
      // syncDoors9 :6734 — a van with no door type yet starts on "Swing / barn"
      doorType: (t && t.door_type) || (VAN.includes(eq) ? 'swing' : ''), doorW: str(t && t.door_width_in), doorH: str(t && t.door_height_in), deckH: str(t && t.deck_height_in),
      dockHigh: !!(t && t.dock_high) && !VAN.includes(eq), sideDoor: !!(t && t.has_side_door),
      liftgate: !!(t && t.liftgate), lgCap: str(t && t.liftgate_cap_lbs), palletJack: !!(t && t.has_pallet_jack), ramp: !!(t && t.has_ramp), etrack: !!(t && t.has_etrack),
      loadBars: !!(t && t.has_load_bars), straps: !!(t && t.has_straps), blankets: !!(t && t.has_blankets),
      trType: (t && t.trailer_type) || '', trLen: str(t && t.trailer_len_ft), trVin: (t && t.trailer_vin) || '', tarps: !!(t && t.has_tarps), chains: !!(t && t.has_chains),
      tempCtl: (t && t.temp_control) || 'none', tMin: str(t && t.temp_min_f), tMax: str(t && t.temp_max_f),
      hazmat: !!(t && t.hazmat_placarded), twic: !!(t && t.twic), tsa: !!(t && t.tsa_sta), bonded: !!(t && t.bonded), team: !!(t && t.team_driven),
      radius: str(t && t.max_radius_miles), minRpm: (t && t.min_rpm && String(t.min_rpm)) || '', homeTime: (t && t.home_time) || '', specNote: (t && t.spec_note) || '',
      dCity: (t && t.domicile_city) || '', dState: (t && t.domicile_state) || '', dZip: (t && t.domicile_zip) || '',
      svc: (t && t.next_service_date) || '', insp: (t && t.inspection_exp) || '',
    };
  });
  const [flag, setFlag] = useState<string[]>([]); // flag9 — a red ring until the field is touched
  const [flagN, setFlagN] = useState(0); // goes up on every refused Save, so the first flagged field scrolls into sight again
  const set = (patch: Partial<TruckV>) => {
    setV((c) => {
      const n = { ...c, ...patch };
      // syncDoors9 :6734
      if (('eq' in patch || 'doorType' in patch) && VAN.includes(n.eq)) {
        if (!n.doorType) n.doorType = 'swing';
        n.dockHigh = false;
      }
      return n;
    });
    const ks = Object.keys(patch);
    setFlag((f) => (f.some((k) => ks.includes(k)) ? f.filter((k) => !ks.includes(k)) : f));
  };
  const [busy, setBusy] = useState('');
  const [vinInfo, setVinInfo] = useState<Hint>(null);
  const [coi, setCoi] = useState<Coi>(null);
  const facts = useRef<{ make?: string | null; model?: string | null; year?: string | null; gvwr?: string | null; body?: string | null }>({});
  const [gvwr, setGvwr] = useState('');
  const draft = useDraft('lb:draft:truck:' + ((t && t.id) || 'new'), v, setV);
  useFpWatch('truck', v, draft.ready); // fpWatch('truck', bodyT9) :7136

  const van = VAN.includes(v.eq);
  const openDeck = OPEN_DECK.includes(v.eq);
  const pullsTrailer = TRAILER_EQ.includes(v.eq);
  // bl_disp_0725: the trailer is picked from the trailers on the certificate; "another" types one
  const [coiTrailers, setCoiTrailers] = useState<CoiTrailer[]>([]);
  const [trOther, setTrOther] = useState(false);
  useEffect(() => {
    let live = true;
    rpc<CoiTrailer[]>('carrier_coi_trailers').then((r) => { if (live) setCoiTrailers(Array.isArray(r) ? r : []); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const trVinNow = v.trVin.trim().toUpperCase();
  const trHit = coiTrailers.find((x) => x.vin === trVinNow);
  const trPickVal = trOther || (trVinNow && !trHit) || !coiTrailers.length ? '__other' : trVinNow;
  const trTyping = trPickVal === '__other' || !coiTrailers.length;
  const trHint = !trVinNow ? 'Pick the trailer this truck pulls. It must be on your insurance, like the truck.'
    : trHit ? '✓ On your insurance' + (trHit.kind ? '' : ' — saving marks this VIN as a trailer') + (trHit.used_by && trHit.used_by !== v.unit.trim() ? ' · also with ' + trHit.used_by : '')
    : 'Not on the insurance we have. The truck cannot be posted with this trailer until your agent adds it and you re-upload the certificate.';
  const sideDoorShown = !['side', 'none', 'curtain'].includes(v.doorType);
  const hasTemp = v.tempCtl !== 'none';

  // Live insurance match (checkCoi :6895) — on leaving the VIN field, and once for a truck that already has one
  const checkCoi = async (vin: string): Promise<Coi> => {
    // a fake VIN (wrong shape, or all digits — the same test Save uses) gets no insurance verdict at all
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin) || /^\d{17}$/.test(vin)) { setCoi(null); return null; }
    try {
      const r = await rpc<Coi>('cc_vin_coverage', { p_vin: vin });
      setCoi(r);
      return r;
    } catch {
      setCoi(null);
      return null;
    }
  };
  useEffect(() => {
    const vin0 = t && t.vin ? String(t.vin).toUpperCase() : '';
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin0)) return;
    let on = true;
    rpc<Coi>('cc_vin_coverage', { p_vin: vin0 }).then((r) => on && setCoi(r), () => {});
    return () => {
      on = false;
    };
  }, [t]);

  // bl_fleet_0610 — REQUIRED vs OPTIONAL, by equipment (reqEls9 :6909)
  // radius: a load-board search is origin + radius + equipment + length + weight; without the radius the dispatcher has no search to run
  const req: (TextKey | 'eq' | 'trType')[] = ['unit', 'eq', 'vin', 'payload', 'radius'];
  if (openDeck) req.push('trType', 'trLen');
  else if (VANBOX.includes(v.eq)) req.push('cLen', 'cWid', 'cHgt');
  if (hasTemp) req.push('tMin', 'tMax');
  if (v.liftgate) req.push('lgCap');
  const homeOk = !!(v.dZip.trim() || (v.dCity.trim() && v.dState.trim()));
  const ph = (k: TextKey) => (k === 'dCity' || k === 'dState' ? F[k][2] + ' *' : k === 'dZip' ? F[k][2] + ' (or city + ST)' : F[k][2] + (req.includes(k) ? ' *' : ' (optional)'));

  // capCheck :6839
  let cap: Hint = null;
  {
    const lb = Number(v.payload || 0);
    const g = gvwr.toLowerCase();
    const key = lb ? Object.keys(GVWR_CEIL).sort((a, b) => b.length - a.length).find((k) => g.indexOf(k) >= 0) : undefined;
    if (key) {
      const ceil = GVWR_CEIL[key];
      if (lb >= ceil) cap = { t: '✕ ' + lb.toLocaleString() + ' lb is more than this chassis weighs in total when loaded (' + ceil.toLocaleString() + ' lb gross). Payload is what you carry on top of the empty vehicle.', c: 'danger' };
      else if (lb > ceil * 0.55) cap = { t: '⚠ ' + lb.toLocaleString() + ' lb looks high for a ' + ceil.toLocaleString() + ' lb gross chassis — worth double-checking the door sticker before a scale does it for you.', c: 'gold' };
      else cap = { t: '✓ Sits comfortably inside the ' + ceil.toLocaleString() + ' lb gross rating.', c: 'ok' };
    }
  }

  // readyCheck :6789 — advisory, never blocking
  const notReady: string[] = [];
  { // a fake VIN is not posting-ready either: boards and insurers check it (same test Save uses)
    const vn = v.vin.trim().toUpperCase();
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vn) || /^\d{17}$/.test(vn)) notReady.push('a real 17-character VIN');
  }
  if (!numOf(v.payload)) notReady.push('payload');
  if (!numOf(v.cLen) && !numOf(v.trLen)) notReady.push('deck/cargo length');
  if (!homeOk) notReady.push('home base');
  if (openDeck && !v.trType) notReady.push('trailer type');
  if (pullsTrailer && !v.trVin.trim()) notReady.push('the trailer VIN (from your insurance)'); // bl_disp_0725: a warning, not a block

  const hintC = (c: 'ok' | 'gold' | 'danger') => (c === 'ok' ? x('ok', '#4ade80') : c === 'gold' ? x('gold', '#fbbf24') : x('danger', '#f87171'));

  // friendlyErr9 :6936 — a raw database error becomes the field and the fix
  const friendly = (e: any): { k?: string; title: string; msg: string } | null => {
    const m = String((e && e.message) || '');
    const c = e && e.code;
    const keys = Object.keys(F) as (keyof typeof F)[];
    const byCol = (col?: string) => keys.find((k) => F[k][1] === col);
    if (c === '22P02') {
      const bad = (m.match(/:\s*"([^"]*)"/) || [])[1];
      const k = keys.find((kk) => kk !== 'eq' && kk !== 'trType' && bad !== undefined && String(v[kk as TextKey]).trim() === bad);
      return { k, title: 'Check ' + (k ? F[k][0] : 'the numbers'), msg: (k ? F[k][0] : 'One of the number fields') + ' has "' + (bad || '?') + '", which this field does not accept. Use whole numbers only (for example 5 instead of 5.1), with no units or commas, then press Save again.' };
    }
    if (c === '22003') return { title: 'A number is too large', msg: 'One of the numbers is bigger than any real truck would have — check payload (lb), sizes (inches) and deck length (ft), then press Save again.' };
    if (c === '23505' && e.hint === 'DUP_VIN') return { k: 'vin', title: 'This truck is already added', msg: m }; // bl_fleet_0710
    if (c === '23505') return { k: 'unit', title: 'Unit number already used', msg: 'You already have a truck with unit number "' + v.unit.trim() + '". Give this truck its own unit number, or edit the existing truck instead.' };
    if (c === '23502') {
      const col = (m.match(/column "([a-z_]+)"/) || [])[1];
      const k = byCol(col);
      return { k, title: 'Missing: ' + (k ? F[k][0] : col || 'a required field'), msg: (k ? F[k][0] : 'A required field') + ' is required. Fill it in and press Save again.' };
    }
    if (c === '23514') {
      const k = keys.find((kk) => m.indexOf(F[kk][1]) >= 0);
      return { k, title: 'Check ' + (k ? F[k][0] : 'the values'), msg: (k ? F[k][0] + ' has a value that is not allowed.' : 'One of the values is outside what a real truck can have.') + ' Please check it and press Save again.' };
    }
    return null;
  };

  const save = async () => {
    // Nothing in this form is allowed to fail in silence (the web's outer guard, :6967)
    try {
      // reqMissing9 :6925 — the unit number is flagged together with everything else that is missing (13 Dec 2026)
      const miss: [string, string][] = req.filter((k) => !String(v[k] || '').trim()).map((k) => [k, F[k][0]]);
      if (!homeOk) miss.push([v.dCity.trim() ? 'dState' : 'dCity', 'Home base (city + state, or ZIP)']);
      if (v.eq === 'Reefer' && v.tempCtl === 'none') miss.push(['tempCtl', 'Temperature (a reefer needs the range it holds)']);
      NUMS.forEach((k) => { if (String(v[k]).trim() !== '' && Number(v[k]) < 0) miss.push([k, F[k][0] + ' (cannot be negative)']); });
      if (miss.length) {
        setFlag(miss.map((mm) => mm[0]));
        setFlagN((n) => n + 1);
      }
      if (!v.unit.trim()) return toast('Every truck needs a unit number — it is how you, your dispatcher and the broker all refer to this truck.', 'urgent', 'Unit number required');
      {
        if (miss.length) {
          return toast('Please fill in: ' + miss.map((mm) => mm[1]).join(', ') + '. These are what load boards and LoadBoot need before this truck can get loads.', 'urgent', miss.length === 1 ? 'One field needed' : miss.length + ' fields needed');
        }
      }
      if (!futureDate(v.insp, 'Inspection expiry')) return;
      const ww = numOf(v.wWell);
      const cw = numOf(v.cWid);
      if (ww !== null && cw !== null && ww > cw) return toast('The gap between the wheel wells (' + ww + ' in) cannot be wider than the cargo box itself (' + cw + ' in). On a box truck there are no wheel wells — leave that field blank.', 'urgent', 'Check the measurements');
      // REAL-truck check: valid 17-char VIN, decoded LIVE against U.S. DOT (NHTSA).
      const vin = v.vin.trim().toUpperCase();
      let vinOk = false;
      let coiNow: Coi = coi;
      if (vin) {
        if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin) || /^\d{17}$/.test(vin)) {
          setCoi(null); // never leave an earlier VIN's insurance box next to a fake one
          setVinInfo({ t: '✕ Not a real VIN — 17 characters, letters AND digits (no I, O, Q). Copy it from the door-jamb sticker or registration.', c: 'danger' });
          return alertToast('⚠ “' + vin + '” is not a valid VIN.\n\nA real VIN is exactly 17 characters and mixes letters and digits (never I, O or Q). It’s on the door-jamb sticker, dash plate, title and registration. Fake VINs fail verification and can pause your account.');
        }
        setBusy('Verifying VIN…');
        try {
          const ctl = new AbortController();
          const tm = setTimeout(() => ctl.abort(), 7000);
          const r = await fetch('https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/' + encodeURIComponent(vin) + '?format=json', { signal: ctl.signal });
          clearTimeout(tm);
          const j = await r.json();
          const dv = j && j.Results && j.Results[0];
          if (dv && dv.Make) {
            facts.current = { make: dv.Make || null, model: dv.Model || null, year: dv.ModelYear || null, gvwr: dv.GVWR || null, body: dv.BodyClass || null };
            setGvwr(String(dv.GVWR || ''));
            setVinInfo({ t: '✓ VIN verified with U.S. DOT: ' + [dv.ModelYear, dv.Make, dv.Model].filter(Boolean).join(' ') + (dv.BodyClass ? ' · ' + dv.BodyClass : '') + (dv.GVWR ? ' · ' + dv.GVWR : ''), c: 'ok' });
            vinOk = true;
          } else setVinInfo({ t: '⚠ U.S. DOT registry could not identify this VIN — double-check it against the truck. Saving anyway; verification may flag it.', c: 'gold' });
        } catch {
          setVinInfo({ t: '⚠ VIN registry unreachable — format OK, saving. It will be verified later.', c: 'gold' });
        }
        coiNow = await checkCoi(vin);
      }
      setBusy('Saving…');
      try {
        const f = facts.current;
        const newId = await rpc<string>('cc_pocket_upsert_truck', {
          p: {
            id: (t && t.id) ?? null, unit_no: v.unit.trim(), plate: v.plate.trim(), vin: vin || v.vin.trim(), equipment: v.eq || null,
            payload_lbs: numOf(v.payload), cargo_len_in: numOf(v.cLen), cargo_width_in: cw, cargo_height_in: numOf(v.cHgt),
            vin_make: f.make ?? null, vin_model: f.model ?? null, vin_year: f.year ?? null, vin_gvwr: f.gvwr ?? null, vin_body: f.body ?? null,
            domicile_city: v.dCity.trim() || null, domicile_state: v.dState.trim().toUpperCase() || null, domicile_zip: v.dZip.trim() || null,
            door_type: v.doorType || null, door_width_in: numOf(v.doorW), door_height_in: numOf(v.doorH),
            deck_height_in: numOf(v.deckH), dock_high: v.dockHigh,
            liftgate: v.liftgate, liftgate_cap_lbs: numOf(v.lgCap),
            has_pallet_jack: v.palletJack, has_ramp: v.ramp, has_etrack: v.etrack, has_load_bars: v.loadBars, has_straps: v.straps, has_blankets: v.blankets,
            pallet_positions: numOf(v.pallets), wheel_well_width_in: ww,
            temp_control: v.tempCtl || 'none', temp_min_f: hasTemp ? numOf(v.tMin) : null, temp_max_f: hasTemp ? numOf(v.tMax) : null,
            hazmat_placarded: v.hazmat, twic: v.twic, tsa_sta: v.tsa, bonded: v.bonded,
            team_driven: v.team, min_rpm: v.minRpm ? Number(v.minRpm) : null, max_radius_miles: numOf(v.radius),
            home_time: v.homeTime || null, spec_note: v.specNote.trim() || null,
            trailer_type: v.trType || null, trailer_len_ft: numOf(v.trLen), trailer_vin: pullsTrailer ? v.trVin.trim().toUpperCase() || null : null,
            trailer_clear: !(pullsTrailer && v.trVin.trim()), // bl_disp_0725: an emptied trailer VIN is removed
            has_tarps: v.tarps, has_chains: v.chains,
            has_side_door: sideDoorShown ? v.sideDoor : v.doorType === 'side', // bl_fleet_0511
          },
        });
        // bl_disp_0725: a trailer picked from the insurance that was not marked yet is now known to be a trailer
        if (pullsTrailer && trHit && !trHit.kind) {
          try { await rpc('carrier_coi_vin_kind', { p_vin: trHit.vin, p_kind: 'trailer' }); } catch {}
        }
        if (v.svc || v.insp) {
          try {
            const id = t && t.id ? t.id : ((await rpc<any[]>('cc_pocket_trucks')) || []).find((r) => r.unit_no === v.unit.trim())?.id;
            if (id) await rpc('cc_truck_set_maintenance', { p_truck: id, p_service: v.svc || null, p_inspection: v.insp || null });
          } catch {}
        }
        fpDone('truck');
        draft.clear();
        close();
        afterFleetSave();
        afterPost();
        const cs = coiNow && coiNow.state;
        toast(
          '🚛 Truck saved' + (vinOk ? ' — VIN verified with U.S. DOT' : '') + (cs === 'covered' ? ' and matched to your certificate of insurance' : '') +
            (cs === 'coi_vins_pending' ? '. Upload your insurance ID card or vehicle schedule under Documents — the truck can be posted once we match its VIN.' : '. Matching loads unlock on the board.'),
          'success', 'Fleet updated');
        if (then && !(t && t.id)) then(typeof newId === 'string' ? newId : null);
      } catch (e: any) {
        // every code the server can raise on this path is named and shown (:7039)
        const code = e && e.code;
        const msg = (e && e.message) || '';
        if (code === 'LB002') return toast('Every truck needs its full 17-character VIN — that is what your insurance certificate lists, and what brokers check before they release a load.', 'urgent', 'VIN required');
        if (code === 'LB001') {
          if (/trailer/i.test(msg)) return toast(msg, 'urgent', 'Check the trailer VIN');
          let listed = '';
          try {
            const cov = await rpc<any>('cc_coi_vehicles');
            const vins = ((cov && cov.vins) || []).map((r: any) => r.vin).filter(Boolean);
            if (vins.length) listed = ' Right now it covers ' + (vins.length === 1 ? 'one truck: ' : vins.length + ' trucks: ') + vins.join(', ') + '.';
          } catch {}
          return toast('Your certificate of insurance does not list this VIN, so this truck cannot be dispatched.' + listed + ' Ask your insurance agent to add it to the policy schedule — it is free — then upload the updated certificate under Documents. We verify it the same day and the truck goes live.', 'urgent', 'Not on your insurance');
        }
        if (code === 'LB003') return toast(msg || 'That payload does not fit this chassis.', 'urgent', 'Check the payload');
        if (code === 'LB004') return toast(msg || 'We need your certificate of insurance on file and verified before a truck can be added. Upload the COI on your Documents page and we will review it, usually the same working day.', 'urgent', 'Certificate of insurance needed first');
        if (code === '22023') return toast(msg || 'One of the values on this form is not allowed.', 'urgent', 'Check what you typed');
        if (code === '42501') return toast('This account is not allowed to change that truck. If you think that is wrong, tell your dispatcher.', 'urgent', 'Not allowed on this account');
        if (/failed to fetch|networkerror|network request failed|load failed/i.test(msg)) return toast('The truck was NOT saved — the app could not reach the server. Check your signal and press Save again.', 'urgent', 'No connection');
        const fe = friendly(e);
        if (fe) {
          if (fe.k) setFlag([fe.k]);
          return toast(fe.msg, 'urgent', fe.title);
        }
        toast((msg || 'Could not save.') + (code ? ' (code ' + code + ')' : ''), 'urgent', 'Truck not saved');
      }
    } catch (e) {
      toast('The form hit a problem before it could save, so nothing was sent. ' + ((e as Error)?.message ? '(' + (e as Error).message + ') ' : '') + 'Please tell your dispatcher what you had typed and we will sort it out.', 'urgent', 'Nothing was saved');
    } finally {
      setBusy(''); // whatever happened, the carrier gets a live button back
    }
  };

  // ---- drawing helpers
  const ring = (k: string) => (flag.includes(k) ? { borderColor: x('danger', '#f87171'), boxShadow: '0px 0px 0px 2px rgba(248,113,113,0.25)' } : null);
  // The name sits above the box and stays there while typing; in a three-across row a placeholder was cut to "Cargo ler".
  const cap2 = (k: TextKey) => {
    const star = ph(k).endsWith(' *');
    const tail = F[k][2].includes(' — ') ? F[k][2].split(' — ')[1] : k === 'dZip' ? 'or city + ST' : star ? '' : 'optional';
    return { name: F[k][0], star, tail };
  };
  const inp = (k: TextKey, extra?: object) => {
    const c = cap2(k);
    return (
      <Req key={k} f={{ keys: flag, n: flagN }} k={k} bare text="Required" style={[{ flex: 1, minWidth: 0, gap: 4 }, extra]}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82} style={{ fontFamily: w[700], fontSize: 11.2, lineHeight: 15, color: x('ink3', '#94a3b8') }}>
          {c.name}
          {c.star ? <Text style={{ color: '#FC5305' }}> *</Text> : null}
        </Text>
        <Field
          accessibilityLabel={c.name + (c.star ? ', required' : ', optional')}
          placeholder={c.tail}
          value={v[k]}
          onChangeText={(s) => set({ [k]: s } as Partial<TruckV>)}
          keyboardType={k === 'tMin' || k === 'tMax' ? 'numbers-and-punctuation' : k === 'minRpm' ? 'decimal-pad' : NUMS.includes(k) || k === 'dZip' ? 'number-pad' : 'default'}
          autoCapitalize={k === 'vin' || k === 'trVin' || k === 'dState' || k === 'plate' ? 'characters' : 'sentences'}
          maxLength={k === 'dState' ? 2 : undefined}
          style={[{ height: 48 }, ring(k)]}
        />
      </Req>
    );
  };
  const row = (...kids: ReactNode[]) => <View style={{ flexDirection: 'row', gap: 9, alignItems: 'flex-end' }}>{kids}</View>;
  const check = (k: BoolKey, label: string, half?: boolean) => (
    <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: v[k] }} onPress={() => set({ [k]: !v[k] } as Partial<TruckV>)} style={[{ flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 6 }, half ? { width: '50%', paddingRight: 12 } : null]}>
      <View style={{ width: 19, height: 19, borderRadius: 6, borderWidth: 1.5, borderColor: v[k] ? '#0883F7' : p.placeholder, backgroundColor: v[k] ? '#0883F7' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {v[k] ? <Icon name="check" size={12} color="#FFFFFF" sw={3.2} /> : null}
      </View>
      <Text style={{ flexShrink: 1, fontFamily: w[400], fontSize: 13.76, lineHeight: 21.33, color: p.ink }}>{label}</Text>
    </Pressable>
  );
  const grid = (...kids: ReactNode[]) => <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{kids}</View>;
  const hint = (h: Hint) => (h ? <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 18, marginTop: -4, color: hintC(h.c) }}>{h.t}</Text> : null);
  const box = (color: string, bg: string, title: string, body?: string, kid?: ReactNode) => (
    <View style={{ borderWidth: 1, borderColor: color + '55', backgroundColor: bg, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12 }}>
      <Text style={{ fontFamily: w[800], fontSize: 13.28, lineHeight: 20.58, color, marginBottom: 2 }}>{title}</Text>
      {body ? <Text style={{ fontFamily: w[400], fontSize: 13.28, lineHeight: 20.58, color: x('ink3', '#94a3b8') }}>{body}</Text> : null}
      {kid}
    </View>
  );
  const covered = ((coi && coi.covered_vins) || []).map((r) => r.vin).filter(Boolean);

  const [rmBusy, setRmBusy] = useState(false);
  const remove = () =>
    confirmRm('Remove unit ' + ((t && t.unit_no) || '') + ' from your fleet? It can no longer be put on a trip or posted. Past trips keep it.', async () => {
      setRmBusy(true);
      try {
        await rpc('cc_pocket_remove_truck', { p_id: t.id });
        draft.clear();
        close();
        afterFleetSave();
        afterPost();
        toast('Unit ' + ((t && t.unit_no) || '') + ' removed from your fleet.', 'ok', 'Fleet updated');
      } catch (e) {
        setRmBusy(false);
        toast((e as Error)?.message || 'Could not remove.', 'urgent', 'Not removed');
      }
    });
  return (
    <Sheet title={t && t.id ? 'Edit truck' : 'Add truck'} onClose={close}>
      <View>
        <RowS style={{ marginBottom: 8, fontSize: 12.8, lineHeight: 19.84, color: x('ink3', '#94a3b8') }}>
          Fields marked * are required: they are what load boards like DAT and Truckstop ask before a truck can be posted, plus what LoadBoot needs to match loads and check your insurance. Fields marked (optional) help you match more loads. The required fields change with the equipment you pick.
        </RowS>
        {draft.restored ? <DraftBanner minutes={draft.restored} onFresh={() => { draft.clear(); openTruckForm(t); }} /> : null}

        <Sec icon="truck" title="The truck" sub={'Unit number is how we call it out on a dispatch sheet.'}>
        {row(inp('unit'), inp('plate'))}
        <Select title="Equipment" value={v.eq} onChange={(s) => set({ eq: s })} options={EQUIP.map((o) => [o, o || 'Equipment…'] as [string, string])} style={[{ height: 48 }, ring('eq')]} />

        </Sec>
        <Sec icon="shield" title="VIN and insurance" sub={'We check the VIN against U.S. DOT and against your certificate of insurance as you type.'}>
        <Field placeholder={ph('vin')} value={v.vin} autoCapitalize="characters" autoCorrect={false} onChangeText={(s) => { set({ vin: s }); setCoi(null); setVinInfo(null); }} onBlur={() => checkCoi(v.vin.trim().toUpperCase())} style={[{ height: 48 }, ring('vin')]} />
        {hint(vinInfo)}
        <View style={coi ? null : { display: 'none' }}>
          {coi && coi.state === 'covered' ? box(x('ok', '#4ade80'), 'rgba(74,222,128,0.07)', '✓ This VIN is on your certificate of insurance', coi.mode === 'any_auto' ? 'Your policy covers any auto, so every truck you add is dispatchable.' : 'Cleared for dispatch.') : null}
          {coi && coi.state === 'not_covered'
            ? box(x('danger', '#f87171'), 'rgba(248,113,113,0.07)', '✕ Not on your certificate of insurance',
                (covered.length ? 'It currently lists ' + (covered.length === 1 ? 'one truck: ' : covered.length + ' trucks: ') + covered.join(', ') + '. ' : '') + 'Ask your agent to add this VIN to the policy schedule — it is free — then upload the updated certificate under Documents. We verify it the same day.')
            : null}
          {coi && coi.state === 'coi_vins_pending' ? (
            <>
              {box(x('link', '#38bdf8'), 'rgba(56,189,248,0.07)', '✓ Your insurance is approved', 'Send your insurance ID card or vehicle schedule so we can match this truck\'s VIN. You can save the truck now — it can be posted for loads as soon as the VIN is matched, usually the same working day.')}
              <CpBtn size="sm" title="Upload your insurance ID cards or vehicle schedule" onPress={() => { close(); go('documents'); }} style={{ marginTop: 8, alignSelf: 'flex-start' }} />
            </>
          ) : null}
          {coi && coi.state === 'no_coi' ? box(x('gold', '#fbbf24'), 'rgba(251,191,36,0.07)', '⚠ We need your certificate of insurance first', 'A truck cannot be added until we have your COI on file and verified. Upload it on the Documents page — we review it the same working day, then this truck saves in one tap.') : null}
          {coi && coi.expired ? <Text style={{ fontFamily: w[700], fontSize: 13.28, lineHeight: 20.58, color: x('danger', '#f87171'), marginTop: 5 }}>{'⚠ The certificate we hold expired on ' + coi.expiry_date + ' — send the renewal so nothing stops mid-load.'}</Text> : null}
        </View>

        </Sec>
        <Sec icon="chart" title="Capacity" sub={'This is what decides which loads we can offer you — and whether two loads fit on one run.'}>
        <View style={{ flexDirection: 'row' }}>{inp('payload')}</View>
        {hint(cap)}
        {row(inp('cLen'), inp('cWid'), inp('cHgt'))}
        {row(inp('wWell'), inp('pallets'))}

        </Sec>
        <Sec icon="building" title="Doors and deck" sub={'Shippers filter on this. A truck without it gets skipped.'}>
        <Select title="Door type" value={v.doorType} onChange={(s) => set({ doorType: s })} options={[['', 'Door type…'], ['roll_up', 'Roll-up'], ['swing', 'Swing / barn'], ['side', 'Side door'], ['curtain', 'Curtain side'], ['none', 'Open deck — no doors']]} style={{ height: 48 }} />
        {sideDoorShown ? check('sideDoor', 'Side door too — sliding / side-loading door') : null}
        {row(inp('doorW'), inp('doorH'), inp('deckH'))}
        {!van ? check('dockHigh', 'Dock high — backs straight up to a standard dock') : null}

        </Sec>
        <Sec icon="tools" title="On-board loading equipment" sub={'Every box ticked here is a load someone else cannot take.'}>
        {grid(check('liftgate', 'Liftgate', true), check('palletJack', 'Pallet jack on board', true), check('ramp', 'Ramp', true), check('etrack', 'E-track', true), check('loadBars', 'Load bars', true), check('straps', 'Straps', true), check('blankets', 'Moving blankets', true))}
        <View style={{ flexDirection: 'row' }}>{inp('lgCap')}</View>

        </Sec>
        {pullsTrailer ? (
          <>
            <Sec icon="ship" title="The trailer" sub={'A truck that pulls a trailer is posted with both VINs, and both must be on your insurance. For open-deck work the trailer IS the capacity.'}>
            <TrailerPicker
              list={coiTrailers}
              value={trPickVal}
              unit={v.unit.trim()}
              onPick={(s) => { if (s === '__other') { setTrOther(true); if (coiTrailers.some((t) => t.vin === trVinNow)) set({ trVin: '' }); } else { setTrOther(false); set({ trVin: s }); } }}
            />
            {trTyping ? <View style={{ flexDirection: 'row', marginTop: 8 }}>{inp('trVin')}</View> : null}
            <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.2, marginTop: 4, marginBottom: 10, marginHorizontal: 2, color: trVinNow && !trHit ? x('gold', '#fbbf24') : trHit ? x('ok', '#166534') : x('ink3', '#94a3b8') }}>{trHint}</Text>
            {openDeck ? (
              <>
                <Select title="Trailer type" value={v.trType} onChange={(s) => set({ trType: s })} options={[['', 'Trailer type…'], ['gooseneck', 'Gooseneck'], ['bumper_pull', 'Bumper pull'], ['deckover', 'Deckover'], ['lowboy', 'Lowboy'], ['none', 'No trailer — deck on chassis']]} style={[{ height: 48 }, ring('trType')]} />
                <View style={{ flexDirection: 'row' }}>{inp('trLen')}</View>
                {grid(check('tarps', 'Tarps on board', true), check('chains', 'Chains & binders', true))}
              </>
            ) : null}
            </Sec>
          </>
        ) : null}

        <Sec icon="zap" title="Temperature">
        <Select title="Temperature" value={v.tempCtl} onChange={(s) => set({ tempCtl: s })} options={[['none', 'No temperature control'], ['chilled', 'Chilled / fresh'], ['frozen', 'Frozen'], ['multi', 'Multi-temp']]} style={[{ height: 48 }, ring('tempCtl')]} />
        {hasTemp ? row(inp('tMin'), inp('tMax')) : null}

        </Sec>
        <Sec icon="idcard" title="Certifications and crew">
        {grid(check('hazmat', 'Hazmat placarded', true), check('twic', 'TWIC card (ports)', true), check('tsa', 'TSA / STA approved (air freight)', true), check('bonded', 'Customs bonded', true), check('team', 'Team driven', true))}

        </Sec>
        <Sec icon="pin" title="Where this truck runs" sub={'The truck’s own home base — often not the company address on your MCS-150.'}>
        {row(inp('dCity', { flex: 2 }), inp('dState', { flex: 0.7 }), inp('dZip', { flex: 1 }))}
        <View style={{ flexDirection: 'row', gap: 9, alignItems: 'flex-end' }}>
          {inp('radius')}
          {inp('minRpm')}
          <Select title="Home time" value={v.homeTime} onChange={(s) => set({ homeTime: s })} style={{ flex: 1, minWidth: 0, height: 48 }}
            options={[['', 'Home time…'], ['otr', 'OTR — out as long as it pays'], ['2_weeks', 'Home every 2 weeks'], ['weekly', 'Home weekly'], ['weekends', 'Home on weekends'], ['regional_daily', 'Regional — home most nights'], ['local', 'Local only — home daily']]} />
        </View>

        </Sec>
        <Sec icon="pen" title="Notes">
        <Field placeholder="Anything a broker should know about this truck" multiline value={v.specNote} onChangeText={(s) => set({ specNote: s })} style={{ height: 76, paddingVertical: 12, textAlignVertical: 'top' }} />

        </Sec>
        <Sec icon="clock" title="Maintenance">
        <RowS>Next service due</RowS>
        <DateField label="Next service due" value={v.svc} onChange={(s) => set({ svc: s })} />
        <RowS>Annual inspection expires</RowS>
        <DateField label="Annual inspection expires" value={v.insp} onChange={(s) => set({ insp: s })} />

        </Sec>
        <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 19.34, marginTop: 14, marginBottom: 8, color: notReady.length ? x('gold', '#fbbf24') : x('ok', '#4ade80') }}>
          {notReady.length ? '⚠ Not posting-ready — load boards will ask for: ' + notReady.join(', ') : '✓ Posting-ready — this unit can go on a load board as-is.'}
        </Text>
        <CpBtn size="lg" title={busy || 'Save truck'} disabled={!!busy} onPress={save} style={{ alignSelf: 'stretch' }} />
        {t && t.id ? <RemoveBtn title="Remove truck from fleet" busy={rmBusy} onPress={remove} /> : null}
      </View>
    </Sheet>
  );
}
