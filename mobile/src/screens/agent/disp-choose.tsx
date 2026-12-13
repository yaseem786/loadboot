// "Choose your carrier" — the Carrier Fleet Book inside the dispatcher portal (app/agent/choose-carrier.js,
// bl_disp_0442 / 0443 / 0501). Everything that decides is on the server (eligibility, availability, the hold, the
// match); this only paints what dispatcher_carrier_options() returns. Words are the web's; emoji become line icons
// and the web's dialogs become sheets.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { Chip, Field, Sheet } from '@/components/cpx';
import { Glyph } from '@/components/glyph';
import { toast } from '@/components/toast';
import { dispatcherAcceptConductTerms, dispatcherCapacity, dispatcherCarrierOptions, dispatcherChooseCarrier, dispatcherWithdrawChoice } from '@/lib/agent-disp';
import { w } from '@/theme/cp';

import { Check, Sub, useAx } from './kit';

type Book = Record<string, any>;
type Opts = Record<string, any>;

// ---------------------------------------------------------------- formatting (the web's helpers)
const fmtD = (iso?: string | null) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return String(iso);
  }
};
const fmtDT = (iso?: string | null) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET';
  } catch {
    return String(iso);
  }
};
const num = (n: any) => (n == null || n === '' ? null : Number(n).toLocaleString('en-US'));
const lbs = (n: any) => (n == null ? null : num(n) + ' lb');
const inFt = (i: any) => {
  if (i == null) return null;
  const f = Math.floor(i / 12),
    r = i % 12;
  return f + ' ft' + (r ? ' ' + r + ' in' : '');
};
const money = (n: any, dp?: number) => (n == null ? null : '$' + Number(n).toFixed(dp == null ? 2 : dp));
const cap = (s: any) => (s ? String(s).charAt(0).toUpperCase() + String(s).slice(1).replace(/_/g, ' ') : s);
const list = (a: any, sep?: string) => (Array.isArray(a) && a.length ? a.join(sep || ' · ') : null);
const yesNo = (v: any, y: string, n: string) => (v === true ? y : v === false ? n : null);
const pad2 = (n: number) => String(n).padStart(2, '0');
const orgName = (b: Book, dflt = 'Carrier') => (b.org && (b.org.label || b.org.name)) || dflt;

const MATCH: Record<string, [string, string, string, string]> = {
  exact: ['ok', 'rgba(74,222,128,0.14)', 'rgba(74,222,128,0.45)', 'EXACT MATCH'],
  partial: ['gold', 'rgba(251,191,36,0.12)', 'rgba(251,191,36,0.4)', 'PARTIAL MATCH'],
  related: ['link', 'rgba(8,131,247,0.14)', 'rgba(8,131,247,0.4)', 'RELATED CLASS'],
  unknown: ['ink3', 'rgba(148,163,184,0.12)', 'rgba(148,163,184,0.35)', 'EQUIPMENT NOT ON FILE'],
  none: ['danger', 'rgba(248,113,113,0.12)', 'rgba(248,113,113,0.4)', 'OUTSIDE YOUR EQUIPMENT'],
};
const termsAccepted = (t: any) => !!(t && t.accepted_version && t.accepted_version === t.version);
const errOf = (e: any, dflt: string) => ({ error: (e && e.message) || dflt, code: e && e.code });

// ---------------------------------------------------------------- loader
/** dispatcher_carrier_options + dispatcher_capacity. `show` is false when there is nothing to choose (the caller falls back). */
export function useCarrierOptions() {
  const [st, setSt] = useState<{ o: Opts | null; cap: any; done: boolean; n: number }>({ o: null, cap: null, done: false, n: 0 });
  const load = useCallback(async () => {
    let o: Opts | null = null;
    let c: any = null;
    try {
      [o, c] = await Promise.all([dispatcherCarrierOptions(), dispatcherCapacity().catch(() => null)]);
    } catch (e) {
      o = errOf(e, 'could not load');
    }
    setSt((s) => ({ o, cap: c, done: true, n: s.n + 1 }));
  }, []);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  const show = !!(st.o && !st.o.error && (st.o.eligible || st.o.pending));
  return { ...st, show, reload: load };
}

// ---------------------------------------------------------------- small pieces
type Tone = '' | 'on' | 'off' | 'warn';
function CChip({ label, tone = '' }: { label: string; tone?: Tone }) {
  const { p } = useAx();
  const x = p.x;
  const m = {
    '': [x.panel, x.ink2, p.line],
    on: ['rgba(74,222,128,0.14)', x.ok, 'rgba(74,222,128,0.35)'],
    off: ['rgba(248,113,113,0.1)', x.danger, 'rgba(248,113,113,0.3)'],
    warn: ['rgba(251,191,36,0.12)', x.gold, 'rgba(251,191,36,0.35)'],
  }[tone];
  return (
    <Chip bg={m[0]} fg={m[1]} line={m[2]} heavy>
      {label}
    </Chip>
  );
}
function MatchPill({ kind }: { kind?: string }) {
  const { p } = useAx();
  const m = MATCH[kind || ''] || MATCH.unknown;
  return (
    <View style={{ alignSelf: 'flex-start', borderRadius: 999, paddingVertical: 5, paddingHorizontal: 11, backgroundColor: m[1], borderWidth: 1, borderColor: m[2] }}>
      <Text style={{ fontFamily: w[800], fontSize: 11.2, letterSpacing: 0.9, color: p.x[m[0]] }}>{m[3]}</Text>
    </View>
  );
}
function Kick({ children, color }: { children: string; color?: string }) {
  const { p } = useAx();
  return <Text style={{ fontFamily: w[800], fontSize: 11.2, letterSpacing: 1.5, color: color || p.x.link }}>{children}</Text>;
}
function Tile({ val, label, strip }: { val: string | null; label: string; strip?: boolean }) {
  const { p, dark } = useAx();
  return (
    <View
      style={{
        width: '48%',
        flexGrow: 1,
        borderRadius: 12,
        padding: 10,
        paddingHorizontal: 11,
        backgroundColor: strip ? (dark ? '#10223B' : '#EAF3FE') : 'rgba(8,131,247,0.06)',
        borderWidth: 1,
        borderColor: strip ? p.line : 'rgba(8,131,247,0.18)',
      }}
    >
      <Text numberOfLines={2} style={{ fontFamily: w[800], fontSize: val == null ? 13.8 : 16.3, lineHeight: 20, color: val == null ? p.x.danger : p.ink }}>
        {val == null ? 'NULL' : val}
      </Text>
      <Text style={{ fontFamily: w[800], fontSize: 10.2, letterSpacing: 1, color: p.x.link, marginTop: 3, lineHeight: 13.3 }}>{label.toUpperCase()}</Text>
    </View>
  );
}
const truckHead = (t: any) => [t.year, t.make, t.model].filter(Boolean).join(' ') || t.equipment || 'Truck';
const truckLen = (t: any) => (t.trailer_len_ft ? t.trailer_len_ft + ' ft' : t.cargo_len_in ? inFt(t.cargo_len_in) : null);

/** the four KPI tiles of the card: payload · deck/length · floor · radius (the PDF's strip) */
function KpiTiles({ b, strip }: { b: Book; strip?: boolean }) {
  const t0 = (b.fleet && b.fleet.trucks && b.fleet.trucks[0]) || {};
  const p = b.prefs || {};
  const payload = t0.payload_lbs != null ? lbs(t0.payload_lbs) : p.max_weight_lbs != null ? lbs(p.max_weight_lbs) : null;
  const floor = p.min_rpm != null ? money(p.min_rpm) + '/mi' : null;
  const radius = p.operating_radius_miles != null ? num(p.operating_radius_miles) + ' mi' : t0.max_radius_miles != null ? num(t0.max_radius_miles) + ' mi' : null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <Tile strip={strip} val={payload} label="Payload" />
      <Tile strip={strip} val={truckLen(t0)} label={t0.trailer_type ? 'Deck · ' + cap(t0.trailer_type) : 'Trailer / box length'} />
      <Tile strip={strip} val={floor} label={'Rate floor' + (p.min_rpm_basis ? ' · ' + p.min_rpm_basis : '')} />
      <Tile strip={strip} val={radius} label={'Radius' + (p.max_deadhead_miles != null ? ' · ' + num(p.max_deadhead_miles) + ' deadhead' : '')} />
    </View>
  );
}
function Badges({ b }: { b: Book }) {
  const a = b.authority || {};
  const out: [string, Tone][] = [];
  if (b.org && b.org.approved_at) out.push(['APPROVED ' + fmtD(b.org.approved_at).toUpperCase(), 'on']);
  if (a.age_label)
    out.push([
      'AUTHORITY ' + a.age_label.toUpperCase() + (a.age_band === 'new' ? ' · NEW' : a.age_band === 'established' ? ' · ESTABLISHED' : ''),
      a.age_band === 'new' ? 'warn' : '',
    ]);
  if (a.cdl_drivers != null) out.push([a.cdl_drivers > 0 ? 'CDL' : 'NON-CDL', '']);
  if (a.out_of_service) out.push(['OUT OF SERVICE', 'off']);
  const t0 = b.fleet && b.fleet.trucks && b.fleet.trucks[0];
  if (t0 && t0.twic) out.push(['TWIC', 'on']);
  if (b.gaps && b.gaps.length) out.push([b.gaps.length + ' TO CONFIRM', 'warn']);
  if (b.fleet && b.fleet.count === 0) out.push(['NO TRUCK ON FILE', 'off']);
  if (!out.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {out.map(([l, t]) => (
        <CChip key={l} label={l} tone={t} />
      ))}
    </View>
  );
}
function truckChips(t: any): [string, Tone][] {
  const c: [string, Tone][] = [];
  const on = (v: any, l: string) => {
    if (v === true) c.push([l, 'on']);
    else if (v === false) c.push(['no ' + l.toLowerCase(), 'off']);
  };
  on(t.dock_high, 'Dock-high');
  on(t.liftgate, 'Liftgate' + (t.liftgate_cap_lbs ? ' ' + num(t.liftgate_cap_lbs) + ' lb' : ''));
  on(t.has_pallet_jack, 'Pallet jack');
  on(t.has_ramp, 'Ramps');
  on(t.has_etrack, 'E-track');
  on(t.has_load_bars, 'Load bars');
  on(t.has_straps, 'Straps');
  on(t.has_tarps, 'Tarps');
  on(t.has_chains, 'Chains');
  on(t.has_blankets, 'Blankets');
  if (t.twic) c.push(['TWIC', 'on']);
  if (t.tsa_sta) c.push(['TSA/STA', 'on']);
  if (t.bonded) c.push(['Bonded', 'on']);
  if (t.hazmat_placarded) c.push(['Hazmat placarded', 'warn']);
  if (t.team_driven) c.push(['Team', 'on']);
  if (t.temp_control && !/^(none|no)$/i.test(t.temp_control))
    c.push(['Temp: ' + cap(t.temp_control) + (t.temp_min_f != null ? ' ' + t.temp_min_f + '–' + (t.temp_max_f != null ? t.temp_max_f : '?') + '°F' : ''), 'on']);
  return c;
}

/** a label / value list; a null value reads "NULL — ask" in red, an undefined one drops the row (the web's kv()) */
function Kv({ rows }: { rows: ([string, string | null | undefined] | null | false)[] }) {
  const { p } = useAx();
  return (
    <View style={{ gap: 9 }}>
      {rows
        .filter((r): r is [string, string | null | undefined] => !!r && r[1] !== undefined)
        .map(([k, v]) => (
          <View key={k} style={{ gap: 2 }}>
            <Text style={{ fontFamily: w[700], fontSize: 11.5, letterSpacing: 0.7, color: p.x.ink3 }}>{k.toUpperCase()}</Text>
            {v == null ? (
              <Text style={{ fontFamily: w[800], fontSize: 12.8, letterSpacing: 0.8, color: p.x.danger }}>NULL — ask</Text>
            ) : (
              <Text selectable style={{ fontFamily: w[400], fontSize: 14.1, lineHeight: 21, color: p.ink }}>
                {v}
              </Text>
            )}
          </View>
        ))}
    </View>
  );
}
function Sec({ title, children }: { title: string; children: ReactNode }) {
  const { p } = useAx();
  return (
    <View style={{ borderRadius: 16, padding: 16, backgroundColor: p.x.panel, borderWidth: 1, borderColor: p.line, gap: 10 }}>
      <Text style={{ fontFamily: w[800], fontSize: 11.2, letterSpacing: 1.5, color: p.x.link }}>{title.toUpperCase()}</Text>
      {children}
    </View>
  );
}
function Steps({ items }: { items: string[] }) {
  const { p } = useAx();
  return (
    <View style={{ gap: 9 }}>
      {items.map((s, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: 'rgba(8,131,247,0.16)', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: w[800], fontSize: 13, color: p.x.link }}>{String(i + 1)}</Text>
          </View>
          <Text style={{ flex: 1, fontFamily: w[400], fontSize: 14.4, lineHeight: 22.3, color: p.x.ink2 }}>{s}</Text>
        </View>
      ))}
    </View>
  );
}
function Box({ tone, children }: { tone: 'stop' | 'note'; children: ReactNode }) {
  const { dark } = useAx();
  const stop = tone === 'stop';
  return (
    <View
      style={{
        borderRadius: 14,
        padding: 12,
        paddingHorizontal: 14,
        gap: 4,
        backgroundColor: stop ? 'rgba(248,113,113,0.08)' : 'rgba(252,83,5,0.08)',
        borderWidth: stop ? 1 : 0,
        borderLeftWidth: stop ? 1 : 3,
        borderColor: stop ? 'rgba(248,113,113,0.3)' : '#FC5305',
      }}
    >
      {typeof children === 'string' ? (
        <Text style={{ fontFamily: w[400], fontSize: 13.8, lineHeight: 21.4, color: stop ? (dark ? '#fecaca' : '#b91c1c') : dark ? '#fed7aa' : '#9a3412' }}>{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}
function Banner({ tone, icon, bold, text, children }: { tone: 'ok' | 'warn' | 'info'; icon: string; bold: string; text: string; children?: ReactNode }) {
  const { p } = useAx();
  const c = {
    ok: ['rgba(74,222,128,0.09)', 'rgba(74,222,128,0.4)', p.x.ok],
    warn: ['rgba(251,191,36,0.09)', 'rgba(251,191,36,0.45)', p.x.gold],
    info: ['rgba(8,131,247,0.09)', 'rgba(8,131,247,0.4)', p.x.link],
  }[tone];
  return (
    <View
      style={{
        borderRadius: 16,
        padding: 14,
        paddingHorizontal: 16,
        flexDirection: 'row',
        gap: 12,
        alignItems: 'flex-start',
        backgroundColor: c[0],
        borderWidth: 1.5,
        borderColor: c[1],
      }}
    >
      <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: c[0], alignItems: 'center', justifyContent: 'center' }}>
        <Glyph name={icon} size={17} color={c[2]} sw={2} />
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={{ fontFamily: w[400], fontSize: 14.7, lineHeight: 22.8, color: p.ink }}>
          <Text style={{ fontFamily: w[800] }}>{bold}</Text>
          {text}
        </Text>
        {children}
      </View>
    </View>
  );
}
function Card({ children, accent, dim }: { children: ReactNode; accent?: string; dim?: boolean }) {
  const { p } = useAx();
  return (
    <View style={{ borderRadius: 20, padding: 20, gap: 12, backgroundColor: p.x.panel, borderWidth: 1, borderColor: accent || p.line, opacity: dim ? 0.72 : 1 }}>{children}</View>
  );
}
function NameBlock({ b, kick, kickColor }: { b: Book; kick: string; kickColor?: string }) {
  const { p } = useAx();
  const org = b.org || {};
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
      <Kick color={kickColor}>{kick}</Kick>
      <Text style={{ fontFamily: w[800], fontSize: 18.9, lineHeight: 22.7, color: p.ink }}>{orgName(b)}</Text>
      {org.summary ? <Sub>{org.summary}</Sub> : null}
    </View>
  );
}

// ---------------------------------------------------------------- the full book (sheet)
function BookSheet({ b, idx, onChoose, onClose }: { b: Book; idx: number; onChoose: (() => void) | null; onClose: () => void }) {
  const { p: pc } = useAx();
  const a = b.authority || {},
    p = b.prefs || {},
    ops = b.ops || {},
    org = b.org || {};
  const trucks: any[] = (b.fleet && b.fleet.trucks) || [];
  const eb = p.external_boards || {};
  const boards = ['dat', 'truckstop'].filter((k) => eb[k] && eb[k] !== 'none').map((k) => (k === 'dat' ? 'DAT' : 'Truckstop') + (eb[k] === 'interested' ? ' (interested)' : ''));
  const cost =
    p.weekly_operating_cost != null
      ? money(p.weekly_operating_cost, 0) + (p.weekly_cost_includes_pay === true ? ' incl. driver pay' : p.weekly_cost_includes_pay === false ? ' excl. driver pay' : '')
      : null;
  const s = (n: any) => (n === 1 ? '' : 's');
  const fmcsa = a.authority_date
    ? 'Authority since ' +
      fmtD(a.authority_date) +
      (a.age_label ? ' · ' + a.age_label : '') +
      (a.status ? ' · ' + a.status : '') +
      (a.power_units != null ? ' · ' + a.power_units + ' power unit' + s(a.power_units) : '') +
      (a.drivers != null ? ' · ' + a.drivers + ' driver' + s(a.drivers) : '') +
      (a.cdl_drivers != null ? ' · ' + a.cdl_drivers + ' CDL' : '') +
      (a.out_of_service === false ? ' · not out of service' : a.out_of_service ? ' · OUT OF SERVICE' : '') +
      (a.safety_rating ? ' · rating ' + a.safety_rating : ' · no safety rating yet')
    : a.status || null;
  return (
    <Sheet title={orgName(b)} onClose={onClose}>
      <View style={{ gap: 8 }}>
        <Kick>{'CARRIER ' + pad2(idx + 1) + ' · FLEET BOOK'}</Kick>
        {org.summary ? <Sub>{org.summary}</Sub> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {b.match_kind ? <MatchPill kind={b.match_kind} /> : null}
          <Badges b={b} />
        </View>
      </View>
      <KpiTiles b={b} strip />
      {(b.flags || []).map((f: string) => (
        <Box key={f} tone="note">
          {f}
        </Box>
      ))}
      <Sec title="Account">
        <Kv
          rows={[
            [
              'Who drives',
              ops.owner_drives === 'owner'
                ? 'Owner drives'
                : ops.owner_drives === 'both'
                  ? 'Owner + employed driver'
                  : ops.owner_drives === 'employed'
                    ? 'Employed driver(s)'
                    : a.drivers != null
                      ? a.drivers + ' driver' + s(a.drivers) + ' per FMCSA — ask who is on this truck'
                      : null,
            ],
            ['Home base', org.home_base || null],
            ['FMCSA' + (a.last_checked ? ' (' + fmtD(a.last_checked) + ')' : ''), fmcsa],
            a.operation ? ['Operation', Array.isArray(a.operation) ? a.operation.join(', ') : String(a.operation)] : null,
            a.cargo ? ['Cargo (FMCSA)', Array.isArray(a.cargo) ? a.cargo.join(', ') : String(a.cargo)] : null,
            a.mcs150_mileage ? ['MCS-150 mileage', num(a.mcs150_mileage) + (a.mcs150_year ? ' (' + a.mcs150_year + ')' : '')] : null,
            a.broker_authority === true ? ['Broker authority', 'Also on this entity — ask about it'] : null,
            ['Loads booked', (ops.loads_booked || 0) + (ops.loads_booked ? '' : ' — LoadBoot was hiring the dispatcher')],
            ['Drivers on file', ops.drivers_on_file != null ? String(ops.drivers_on_file) : null],
          ]}
        />
      </Sec>
      <Sec title={'Preferences' + (p.updated_at ? ' (portal, updated ' + fmtD(p.updated_at) + ')' : '')}>
        <Kv
          rows={[
            [
              'Rate floor',
              p.min_rpm != null
                ? money(p.min_rpm) + '/mi' + (p.min_rpm_basis ? ' · ' + p.min_rpm_basis + ' miles' : '') + (p.target_rpm != null ? ' · target ' + money(p.target_rpm) + '/mi' : '')
                : null,
            ],
            [
              'Haul',
              [
                list((p.haul_types || []).map(cap), ' · '),
                p.round_trip_pref === 'only' ? 'round trips only' : p.round_trip_pref === 'prefer' ? 'round trips preferred' : null,
                p.operating_radius_miles != null ? 'radius ' + num(p.operating_radius_miles) + ' mi' : null,
                p.max_deadhead_miles != null ? 'deadhead ≤ ' + num(p.max_deadhead_miles) + ' mi' : null,
              ]
                .filter(Boolean)
                .join(' · ') || null,
            ],
            [
              'Load size',
              [p.load_size ? cap(p.load_size === 'both' ? 'Full or partial' : p.load_size) : null, p.max_weight_lbs != null ? 'max ' + lbs(p.max_weight_lbs) : null]
                .filter(Boolean)
                .join(' · ') || null,
            ],
            ['Services', list(p.services, ' · ')],
            ['Lanes', list(p.preferred_lanes, ' · ')],
            ['Avoid', list(p.avoid_states, ', ')],
            ['Weekends', yesNo(p.weekend_ok, 'OK', 'No — home every weekend')],
            ['Home time', p.home_time ? cap(p.home_time) : null],
            ['Likes', list(p.facility_likes, ' · ')],
            ['Dislikes', list(p.facility_dislikes, ' · ')],
            ['Boards', boards.length ? boards.join(' + ') : eb.dat === 'none' && eb.truckstop === 'none' ? 'Not on DAT or Truckstop' : null],
            ['Weekly cost', cost],
            p.hazmat === false ? ['Hazmat', 'No'] : p.hazmat === true ? ['Hazmat', 'Yes'] : null,
            p.team_drivers === true ? ['Team', 'Yes'] : null,
            p.dat_seat ? ['DAT seat', p.dat_seat === 'yes' ? 'Allowed' : p.dat_seat === 'no' ? 'Not allowed' : 'Allowed — seat has a cost'] : null,
            p.notes ? ['Notes', p.notes] : null,
            p.equipment_detail && p.equipment_detail.note ? ['Equipment note', p.equipment_detail.note] : null,
          ]}
        />
      </Sec>
      {trucks.length ? (
        trucks.map((t, i) => {
          const av = t.availability || {};
          return (
            <Sec key={String(t.unit_no || i)} title={'Truck · unit ' + (t.unit_no || i + 1)}>
              <Kv
                rows={[
                  ['Power unit / truck', [truckHead(t), t.gvwr_class ? 'GVWR ' + t.gvwr_class : null, t.body ? t.body : null].filter(Boolean).join(' · ') || null],
                  ['Equipment', [t.equipment, t.trailer_type ? cap(t.trailer_type) : null, truckLen(t)].filter(Boolean).join(' · ') || null],
                  ['Payload', t.payload_lbs != null ? lbs(t.payload_lbs) : null],
                  [
                    'Cargo space',
                    t.cargo_len_in || t.cargo_width_in || t.cargo_height_in
                      ? [t.cargo_len_in ? t.cargo_len_in + '″ L' : null, t.cargo_width_in ? t.cargo_width_in + '″ W' : null, t.cargo_height_in ? t.cargo_height_in + '″ H' : null]
                          .filter(Boolean)
                          .join(' × ') + (t.pallet_positions ? ' · ' + t.pallet_positions + ' pallet positions' : '')
                      : t.pallet_positions
                        ? t.pallet_positions + ' pallet positions'
                        : undefined,
                  ],
                  t.deck_height_in != null ? ['Deck height', t.deck_height_in + '″'] : null,
                  t.door_type ? ['Doors', cap(t.door_type) + (t.door_width_in ? ' · ' + t.door_width_in + '″ × ' + (t.door_height_in || '?') + '″' : '')] : null,
                  t.domicile ? ['Domiciled', t.domicile] : null,
                  t.home_time ? ['Home time', cap(t.home_time)] : null,
                  t.min_rpm != null ? ['Truck floor', money(t.min_rpm) + '/mi'] : null,
                  t.inspection_exp ? ['Inspection valid to', fmtD(t.inspection_exp)] : null,
                  av.empty_location || av.status
                    ? [
                        'Last posted',
                        [av.status ? cap(av.status) : null, av.empty_location || null, av.empty_at ? fmtD(av.empty_at) : null].filter(Boolean).join(' · ') +
                          (av.updated_at ? ' (' + fmtD(av.updated_at) + ')' : ''),
                      ]
                    : null,
                  t.spec_note ? ['Spec note', t.spec_note] : null,
                  t.capacity_note ? ['Capacity note', t.capacity_note] : null,
                ]}
              />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                {truckChips(t).map(([l, tn]) => (
                  <CChip key={l} label={l} tone={tn} />
                ))}
              </View>
            </Sec>
          );
        })
      ) : (
        <Sec title="Truck">
          <Box tone="stop">
            No truck on the portal record yet. Call one is a data call: unit(s), year/make, box or deck length, payload, liftgate, dock-high, pallet jack, who drives, floor rate,
            empty location — then it gets entered before anything is posted.
          </Box>
        </Sec>
      )}
      {b.gaps && b.gaps.length ? (
        <Sec title="Confirm on the first call">
          <Box tone="stop">
            <Text style={{ fontFamily: w[800], fontSize: 13.8, lineHeight: 21, color: pc.ink, marginBottom: 2 }}>NULL is empty in the portal — it is not zero and not “no”.</Text>
            {b.gaps.map((g: string, i: number) => (
              <Text key={i} style={{ fontFamily: w[400], fontSize: 13.8, lineHeight: 21.4, color: pc.x.danger }}>
                {i + 1 + '. ' + g}
              </Text>
            ))}
          </Box>
        </Sec>
      ) : null}
      <Sec title="Timeline">
        <View style={{ paddingLeft: 14, borderLeftWidth: 2, borderLeftColor: 'rgba(8,131,247,0.35)', gap: 9 }}>
          {(b.timeline || []).map((t: any, i: number) => (
            <View key={i}>
              <View style={{ position: 'absolute', left: -19, top: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: '#0883F7' }} />
              <Text style={{ fontFamily: w[800], fontSize: 13.8, color: pc.ink }}>{fmtD(t.at)}</Text>
              <Sub>{t.label}</Sub>
            </View>
          ))}
        </View>
      </Sec>
      <Sec title="How to win this carrier">
        <Steps
          items={[
            'Day 1 — intro + confirm. Ten-minute call: truck, empty location, availability, floor, the constraints above. Fix anything wrong in the portal the same hour.',
            'Day 1 — post the exact equipment under the carrier’s authority, with your U.S. number. No rounding.',
            'Day 2–3 — show the market: 2–3 real options a day in the WhatsApp group with rate, miles, RPM, commodity, weight, both windows.',
            'Day 2–4 — book one good load at or above the floor, inside the constraints, RC in the carrier’s name before the truck moves. Then a second.',
          ]}
        />
      </Sec>
      {onChoose ? (
        <CpBtn
          title={'Choose ' + (org.label || org.name || 'this carrier')}
          size="lg"
          onPress={() => {
            onClose();
            onChoose();
          }}
        />
      ) : null}
      <Sub>
        The carrier’s name, contact details, MC/DOT, driver names and documents are issued after LoadBoot confirms your choice — not before. Dispatcher copy · confidential.
      </Sub>
    </Sheet>
  );
}

// ---------------------------------------------------------------- the contact rules (server text, bl_disp_0442 §3b)
function TermsBlock({ t }: { t: any }) {
  const { p, dark } = useAx();
  const rules: string[] = (t && t.rules) || [];
  return (
    <View style={{ borderRadius: 14, padding: 12, paddingHorizontal: 14, borderWidth: 1, borderColor: 'rgba(239,68,68,0.45)', backgroundColor: 'rgba(239,68,68,0.07)', gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Glyph name="stop" size={16} color={p.x.danger} sw={2.2} />
        <Text style={{ flex: 1, fontFamily: w[800], fontSize: 14, color: p.x.danger }}>{(t && t.title) || 'Contact rules'}</Text>
      </View>
      {rules.map((r, i) => (
        <Text key={i} style={{ fontFamily: w[400], fontSize: 13.8, lineHeight: 20.7, color: dark ? '#dfe9fb' : p.ink }}>
          {i + 1 + '. ' + r}
        </Text>
      ))}
      <Text style={{ marginTop: 2, fontFamily: w[800], fontSize: 13.8, lineHeight: 20.7, color: p.ink }}>
        {(t && t.consequence) || 'Confirmed off-platform contact = same-day suspension, permanent block, no re-application.'}
      </Text>
    </View>
  );
}

function ChooseSheet({ b, terms, onClose, onYes }: { b: Book; terms: any; onClose: () => void; onYes: (note: string, acceptTerms: boolean) => void }) {
  const [note, setNote] = useState('');
  const [tick, setTick] = useState(false);
  const needTerms = !termsAccepted(terms);
  const mk = b.match_kind && b.match_kind !== 'exact' ? (MATCH[b.match_kind] || MATCH.unknown)[3].toLowerCase().replace(/^./, (c) => c.toUpperCase()) : '';
  return (
    <Sheet title={orgName(b, 'This carrier')} onClose={onClose}>
      <Kick>CHOOSE YOUR CARRIER</Kick>
      <Sub style={{ lineHeight: 22.3 }}>
        This sends your choice to LoadBoot. Other candidates may choose the same carrier — LoadBoot decides who is assigned and tells everyone. You can withdraw it until LoadBoot
        decides. Once confirmed your paid trial starts and you receive the full operating brief.
      </Sub>
      {mk ? (
        <Box tone="note">
          {mk +
            (b.match_missing && b.match_missing.length
              ? ' — this carrier runs ' + b.match_missing.join(' / ') + ', which you did not list in your application. Say in the note why you can handle it.'
              : '.')}
        </Box>
      ) : null}
      <Field
        multiline
        value={note}
        onChangeText={setNote}
        placeholder="Optional — one line for LoadBoot. E.g. “Ran hotshots out of Ohio for two years; know the Cincinnati building-material lanes.”"
        style={{ height: undefined, minHeight: 90, paddingVertical: 10, textAlignVertical: 'top' }}
      />
      {needTerms ? (
        <>
          <TermsBlock t={terms} />
          <Check on={tick} onChange={setTick} label="I have read the contact rules and accept them. I understand a confirmed report means a permanent block." />
        </>
      ) : (
        <Sub>
          {'✓ Contact rules accepted ' +
            (terms && terms.accepted_at ? fmtD(terms.accepted_at) : '') +
            ' — every contact with the carrier goes through LoadBoot channels only; anything else is a permanent block.'}
        </Sub>
      )}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
        <CpBtn title="Not yet" ghost onPress={onClose} style={{ flex: 1 }} />
        <CpBtn
          title={'Yes — choose ' + orgName(b, 'this carrier')}
          disabled={needTerms && !tick}
          onPress={() => {
            onClose();
            onYes(note.trim(), needTerms);
          }}
          style={{ flex: 2 }}
        />
      </View>
    </Sheet>
  );
}

// ---------------------------------------------------------------- screens
function CapacityCard({ c }: { c: any }) {
  const { p } = useAx();
  if (!c || c.error) return null;
  const n = (k: string) => Number(c[k] || 0);
  const step = (now: boolean, b: string, s: string) => (
    <View
      key={b}
      style={{
        borderRadius: 12,
        padding: 10,
        paddingHorizontal: 12,
        backgroundColor: now ? 'rgba(8,131,247,0.1)' : p.bg,
        borderWidth: 1,
        borderColor: now ? 'rgba(8,131,247,0.55)' : p.line,
        gap: 3,
      }}
    >
      <Text style={{ fontFamily: w[800], fontSize: 13.8, color: p.ink }}>{b}</Text>
      <Sub>{s}</Sub>
    </View>
  );
  const pl = (k: string, word: string) => n(k) + ' ' + word + (n(k) === 1 ? '' : 's');
  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Glyph name="grid" size={16} color={p.x.link} sw={2} />
        <Text style={{ flex: 1, fontFamily: w[800], fontSize: 15, color: p.ink }}>How many carriers can you dispatch for?</Text>
      </View>
      {step(
        c.status === 'trial' || c.status === 'skills_test',
        'Trial · ' + n('trial_max_carriers') + ' carrier',
        'The one you choose here. Ten working days, paid on every load you deliver. No second carrier during the trial.',
      )}
      {step(
        c.status === 'verified' || c.status === 'active',
        'After the trial · up to ' + n('max_carriers') + ' carriers / ' + n('max_trucks') + ' trucks',
        'Added by LoadBoot, not chosen here — once you have ' + n('proof_loads') + ' delivered loads on your current carrier and no carrier report against you.',
      )}
      {step(false, 'Any carrier report open or upheld · 0', 'No new carrier until it is resolved. An upheld report is a permanent block.')}
      {c.status !== 'skills_test' ? (
        <Sub>
          {'You now: ' +
            pl('carriers', 'carrier') +
            ' · ' +
            pl('trucks', 'truck') +
            ' · ' +
            pl('delivered_loads', 'delivered load') +
            (n('reports') ? ' · ' + n('reports') + ' report' : '') +
            ' · allowed now: ' +
            n('allowed_now')}
        </Sub>
      ) : null}
    </Card>
  );
}

function Hero({ o, title, sub }: { o: Opts; title: string; sub: string }) {
  const { p, dark } = useAx();
  const d = o.dispatcher || {};
  const eq: string[] = d.equipment || [];
  const kpi = (b: string, s: string) => (
    <View key={s} style={{ flex: 1, minWidth: 96, borderRadius: 14, padding: 11, backgroundColor: p.x.panel, borderWidth: 1, borderColor: p.line }}>
      <Text style={{ fontFamily: w[800], fontSize: 21.6, lineHeight: 24, color: p.ink }}>{b}</Text>
      <Text style={{ fontFamily: w[800], fontSize: 10.9, letterSpacing: 1.1, color: p.x.ink3, marginTop: 2 }}>{s.toUpperCase()}</Text>
    </View>
  );
  return (
    <View style={{ borderRadius: 20, padding: 20, backgroundColor: dark ? '#0D2A4D' : '#EAF3FE', borderWidth: 1, borderColor: 'rgba(8,131,247,0.35)', gap: 6 }}>
      <Kick>LOADBOOT DISPATCH · CARRIER FLEET BOOK</Kick>
      <Text style={{ fontFamily: w[800], fontSize: 25, lineHeight: 29, color: p.ink }}>{title}</Text>
      <Text style={{ fontFamily: w[400], fontSize: 14.9, lineHeight: 24.6, color: p.x.ink2 }}>{sub}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
        {o.pending ? null : kpi(String(o.available_count || 0), 'Carriers open')}
        {o.pending ? null : kpi(String(o.exact_count || 0), 'Exact match')}
        {o.score != null ? kpi(o.score + ' / ' + (o.max_score || 100), 'Your test') : null}
        <View style={{ flexBasis: '100%', borderRadius: 14, padding: 11, backgroundColor: p.x.panel, borderWidth: 1, borderColor: p.line, gap: 6 }}>
          <Text style={{ fontFamily: w[800], fontSize: 10.9, letterSpacing: 1.1, color: p.x.ink3 }}>YOUR EQUIPMENT (FROM YOUR APPLICATION)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {eq.length ? eq.map((e) => <CChip key={e} label={e} tone="on" />) : <CChip label="none listed — every carrier will show as outside your equipment" tone="warn" />}
          </View>
        </View>
      </View>
    </View>
  );
}

function CarrierCard({ b, idx, onBook, onChoose }: { b: Book; idx: number; onBook: () => void; onChoose: () => void }) {
  const { p } = useAx();
  const held = !!b.held; // bl_disp_0501 — paused for new dispatchers: visible, not choosable
  const mk = b.match_kind;
  return (
    <Card accent={mk === 'exact' && !held ? 'rgba(74,222,128,0.4)' : undefined} dim={held}>
      <View style={{ gap: 8 }}>
        {held ? (
          <View style={{ alignSelf: 'flex-start', borderRadius: 99, paddingVertical: 3, paddingHorizontal: 9, borderWidth: 1, borderColor: 'rgba(252,83,5,0.55)' }}>
            <Text style={{ fontFamily: w[800], fontSize: 11, color: p.x.warn }}>Not available yet</Text>
          </View>
        ) : (
          <MatchPill kind={mk} />
        )}
        <NameBlock b={b} kick={'CARRIER ' + pad2(idx + 1)} />
      </View>
      {held ? <Sub>LoadBoot has paused this carrier for new dispatchers. It opens again when the carrier is ready — you can read its fleet book meanwhile.</Sub> : null}
      {mk === 'partial' || mk === 'related' || mk === 'none' ? (
        <Sub>
          {(b.match_common && b.match_common.length ? 'You know: ' + b.match_common.join(', ') + '. ' : '') +
            (b.match_missing && b.match_missing.length ? 'Also runs: ' + b.match_missing.join(', ') + '.' : '')}
        </Sub>
      ) : null}
      <KpiTiles b={b} />
      <Badges b={b} />
      {b.gaps && b.gaps.length ? (
        <View style={{ flexDirection: 'row', gap: 7, alignItems: 'flex-start' }}>
          <Glyph name="alert" size={14} color={p.x.gold} sw={2} />
          <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.1, lineHeight: 19.7, color: p.x.gold }}>
            {b.gaps[0] + (b.gaps.length > 1 ? ' (+' + (b.gaps.length - 1) + ' more in the book)' : '')}
          </Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <CpBtn title="Fleet book" icon="docs" ghost onPress={onBook} style={{ flex: 1 }} />
        <CpBtn title={held ? 'Not available yet' : 'Choose this carrier'} disabled={held} onPress={onChoose} style={{ flex: 1 }} />
      </View>
    </Card>
  );
}

function PendingCard({ o, onBook, reload }: { o: Opts; onBook: (b: Book) => void; reload: () => void }) {
  const { p } = useAx();
  const pend = o.pending;
  const b: Book = pend.book || {};
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const withdraw = async () => {
    setAsk(false);
    setBusy(true);
    const r = await dispatcherWithdrawChoice().catch((e) => errOf(e, 'could not withdraw'));
    if (r && r.error) {
      setBusy(false);
      toast(r.error, 'urgent');
      return;
    }
    toast('Choice withdrawn — pick another carrier', 'success');
    reload();
  };
  return (
    <Card accent="rgba(74,222,128,0.45)">
      <View style={{ gap: 8 }}>
        {pend.match_kind ? <MatchPill kind={pend.match_kind} /> : null}
        <NameBlock b={b} kick={'✓ YOUR CHOICE IS WITH LOADBOOT · ' + fmtDT(pend.created_at).toUpperCase()} kickColor={p.x.ok} />
      </View>
      <KpiTiles b={b} />
      <Badges b={b} />
      {pend.note ? <Box tone="note">{'Your note: ' + pend.note}</Box> : null}
      <Steps
        items={[
          'LoadBoot reviews your choice — usually within one working day. Other candidates may choose the same carrier; LoadBoot decides who is assigned and tells you either way.',
          'On acceptance your paid trial starts: you get the trial terms e-mail and this carrier’s full operating brief (truck, driver, rules, authority).',
          'Read the brief completely, then introduce yourself in the carrier’s WhatsApp group. Never contact the carrier before that.',
        ]}
      />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <CpBtn title="Open the fleet book" icon="docs" ghost onPress={() => onBook(b)} style={{ flex: 1 }} />
        <CpBtn title="Withdraw choice" ghost busy={busy} disabled={busy} onPress={() => setAsk(true)} style={{ flex: 1 }} />
      </View>
      {ask ? (
        <Sheet title="Withdraw this choice?" onClose={() => setAsk(false)}>
          <Sub style={{ lineHeight: 22.3 }}>The carrier is released for other candidates and you can pick another one. LoadBoot is told.</Sub>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <CpBtn title="Cancel" ghost onPress={() => setAsk(false)} style={{ flex: 1 }} />
            <CpBtn title="Withdraw" fill={['#dc2626', '#b91c1c']} shadow="none" onPress={withdraw} style={{ flex: 1 }} />
          </View>
        </Sheet>
      ) : null}
    </Card>
  );
}

function History({ o }: { o: Opts }) {
  const { p } = useAx();
  const hs = (o.history || []).filter((x: any) => x.status === 'declined' || x.status === 'withdrawn');
  if (!hs.length) return null;
  return (
    <Card>
      <Kick>EARLIER CHOICES</Kick>
      {hs.map((x: any, i: number) => (
        <Text key={i} style={{ fontFamily: w[400], fontSize: 13.4, lineHeight: 21.5, color: p.x.ink3 }}>
          <Text style={{ fontFamily: w[800], color: p.ink }}>{x.carrier || 'Carrier'}</Text>
          {' · ' +
            fmtD(x.created_at) +
            ' · ' +
            (x.status === 'declined' ? 'LoadBoot asked you to choose another' : 'withdrawn by you') +
            (x.decision_note ? ' — “' + x.decision_note + '”' : '')}
        </Text>
      ))}
    </Card>
  );
}

/** the chooser's cards (no scroll view of its own: the caller's page holds them) */
export function ChooseCarrier({ o: o0, cap: c, reload }: { o: Opts; cap: any; reload: () => void }) {
  const { p } = useAx();
  const [terms, setTerms] = useState(() => o0.conduct_terms);
  const [book, setBook] = useState<{ b: Book; idx: number; choose: boolean } | null>(null);
  const [pick, setPick] = useState<Book | null>(null);
  const [rules, setRules] = useState(false);
  const o = o0;
  const accepted = termsAccepted(terms);
  const choose = async (b: Book, note: string, acceptTerms: boolean) => {
    if (acceptTerms) {
      const t = await dispatcherAcceptConductTerms().catch((e) => errOf(e, 'could not record your acceptance'));
      if (t && t.error) {
        toast(t.error, 'urgent');
        return;
      }
      setTerms({ ...terms, accepted_at: t.accepted_at, accepted_version: t.version });
    }
    const r = await dispatcherChooseCarrier(b.org.id, note || null).catch((e) => errOf(e, 'could not send your choice'));
    if (r && r.error) {
      toast(r.error, 'urgent');
      if (/no longer|taken/i.test(r.error) || r.code === 'terms_required') reload();
      return;
    }
    toast('✓ Your choice is with LoadBoot', 'success');
    reload();
  };
  const carriers: Book[] = o.carriers || [];
  const cards = carriers.map((b, i) => (
    <CarrierCard key={(b.org && b.org.id) || i} b={b} idx={i} onBook={() => setBook({ b, idx: i, choose: !b.held })} onChoose={() => setPick(b)} />
  ));
  const sheets = (
    <>
      {book ? <BookSheet b={book.b} idx={book.idx} onChoose={book.choose ? () => setPick(book.b) : null} onClose={() => setBook(null)} /> : null}
      {pick ? <ChooseSheet b={pick} terms={terms} onClose={() => setPick(null)} onYes={(note, acc) => choose(pick, note, acc)} /> : null}
    </>
  );
  if (o.pending)
    return (
      <>
        <Hero
          o={o}
          title="Your carrier choice is with LoadBoot"
          sub="You chose a carrier. LoadBoot confirms it, sets your trial terms and opens your workspace — you get an e-mail the moment it is done."
        />
        <PendingCard o={o} onBook={(b) => setBook({ b, idx: 0, choose: false })} reload={reload} />
        <CapacityCard c={c} />
        <History o={o} />
        {sheets}
      </>
    );
  if (!carriers.some((b) => !b.held))
    return (
      <>
        <Hero
          o={o}
          title="No carrier is open right now"
          sub="You passed the skills test — this tab is where you choose the carrier you will dispatch for. Every approved carrier has a dedicated dispatcher at the moment. LoadBoot onboards carriers every week; we e-mail you the moment one opens, and it appears here."
        />
        <Banner
          tone="info"
          icon="info"
          bold="Nothing is needed from you. "
          text="Keep this inbox checked. When a carrier opens you will see its full fleet book here — truck, preferences, authority, lanes — and choose it in one tap."
        />
        {cards}
        <History o={o} />
        {sheets}
      </>
    );
  const exact = carriers.filter((b) => !b.held && b.match_kind === 'exact').length;
  const ruleLink = rules ? 'Hide the rules ▲' : accepted ? 'You accepted these rules — read again ▼' : 'Read the rules ▼';
  return (
    <>
      <Hero
        o={o}
        title="Choose your carrier"
        sub={
          'You passed the skills test' +
          (o.passed_at ? ' on ' + fmtD(o.passed_at) : '') +
          '. These carriers are approved by LoadBoot and waiting for a dedicated dispatcher. Read each fleet book — every truck, every preference, every constraint, the age of each authority — then choose the one you will dispatch for. LoadBoot confirms it and your paid trial starts.'
        }
      />
      {exact > 0 ? (
        <Banner
          tone="ok"
          icon="check"
          bold={exact + (exact === 1 ? ' carrier matches' : ' carriers match') + ' your profile exactly'}
          text={
            ' — ' +
            (exact === 1 ? 'it is' : 'they are') +
            ' listed first. Every piece of equipment ' +
            (exact === 1 ? 'it runs' : 'they run') +
            ' is one you told us you can manage.'
          }
        />
      ) : (
        <Banner
          tone="warn"
          icon="alert"
          bold="No exact match with your profile"
          text=" — but you can still choose from the following available carriers. The ones closest to your equipment are listed first. If you pick one outside your stated equipment, tell LoadBoot in the note why you can handle it."
        />
      )}
      <Banner
        tone="warn"
        icon="stop"
        bold="Contact rules apply from the moment you choose. "
        text="Every contact with a carrier goes through LoadBoot channels only — the carrier’s LoadBoot WhatsApp group, your LoadBoot line, your LoadBoot mailbox. Carriers are told to report anything else; a confirmed report is a same-day suspension and a permanent block."
      >
        <Text
          accessibilityRole="button"
          accessibilityState={{ expanded: rules }}
          onPress={() => setRules((v) => !v)}
          style={{ fontFamily: w[800], fontSize: 14.1, color: p.x.link, paddingVertical: 10, alignSelf: 'flex-start' }}
        >
          {ruleLink}
        </Text>
      </Banner>
      {rules ? <TermsBlock t={terms} /> : null}
      <CapacityCard c={c} />
      {cards}
      <Sub style={{ textAlign: 'center' }}>
        Dispatcher copy · confidential. Carrier names, contacts, MC/DOT and documents are issued after LoadBoot confirms your choice, not here.
      </Sub>
      <History o={o} />
      {sheets}
    </>
  );
}
