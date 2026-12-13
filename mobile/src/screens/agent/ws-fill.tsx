// The carrier work sheet on the Trucks tab (app/agent/carrier-fill.js, bl_disp_0459 / bl_fill_0534): the dispatcher
// fills the carrier file in place. Each section gets a numbered guide line; every empty field of the catalog becomes
// "Ask: …, type it, Save" right where it sits; a value on file shows who set it, and a locked one can only be
// suggested (the carrier or LoadBoot confirms). Server: dispatcher_carrier_gaps / _fill / _field_suggest(ions).
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CpBtn, Grad } from '@/components/cp';
import { Field, Select } from '@/components/cpx';
import { toast } from '@/components/toast';
import { carrierFill, carrierGaps, fieldSuggest, fieldSuggestions, type Asg } from '@/lib/agent-ws';
import { w } from '@/theme/cp';

import { useWx } from './kit';
import { Ic } from './ws-kit';

export type GapField = {
  tbl: 'profile' | 'prefs' | 'truck' | string;
  field: string;
  label: string;
  kind?: string;
  why?: string;
  value?: any;
  empty?: boolean;
  locked?: boolean;
  core?: boolean;
  options?: string[];
  source?: { role?: string; by_name?: string; at?: string } | null;
  truck_id?: string | null;
  unit_no?: string | null;
};
export type Gaps = Record<string, any> & { fields: GapField[]; drivers?: any[]; postings?: any[] };
export type Sheet = { asg: Asg; d: Gaps | null; err: string | null; sugs: Record<string, any> };

// grid label (as the Trucks tab prints it) → catalog field (MAP)
export const FILL_MAP: Record<string, Record<string, string>> = {
  profile: { MC: 'mc', USDOT: 'dot', Contact: 'contact_name', Phone: 'phone', WhatsApp: 'whatsapp' },
  prefs: {
    'Rate floor': 'min_rpm',
    'Target rate': 'target_rpm',
    'Home base': 'home_base',
    'Home time': 'home_time',
    'Preferred lanes': 'preferred_lanes',
    'Avoid states': 'avoid_states',
    Equipment: 'preferred_equipment',
    'Haul type': 'haul_types',
    'Load size': 'load_size',
    'Operating radius': 'operating_radius_miles',
    'Max deadhead': 'max_deadhead_miles',
    'Max weight': 'max_weight_lbs',
    Hazmat: 'hazmat',
    'Team drivers': 'team_drivers',
    Weekends: 'weekend_ok',
    'Round trips': 'round_trip_pref',
    'Notice needed': 'min_notice_hours',
    Services: 'services',
    Likes: 'facility_likes',
    Avoids: 'facility_dislikes',
  },
  truck: {
    Payload: 'payload_lbs',
    'Pallet positions': 'pallet_positions',
    Trailer: 'trailer_type',
    Domicile: 'domicile_city',
    'Max radius': 'max_radius_miles',
    'Home time': 'home_time',
    'Temp control': 'temp_control',
  },
};
/** profile cells the signup filled: empty ones are asked in Preferences instead, filled ones get a "Carrier · signup" pill */
export const LEGACY = ['Home base', 'Carrier min $/mi', 'Max deadhead', 'Avoid states', 'Weekends', 'Factoring'];

const cfAgo = (d: any) => {
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  return isNaN(m) ? '' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago';
};
const fmtDay = (d: any) => {
  const x = new Date(d);
  return isNaN(+x) ? '' : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};
export function showVal(f: GapField): string | null {
  const v = f.value;
  if (v == null || v === '') return null;
  if (Array.isArray(v)) return v.length ? v.join(', ') : null;
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (f.kind === 'money') return '$' + Number(v).toFixed(2);
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}
export const sugKey = (tbl: string, field: string, truck?: string | null) => tbl + '|' + field + '|' + (truck || '');

/** one work sheet per assignment, read again every time the feed is read again (the web re-decorates on render) */
export function useSheets(as: Asg[], stamp: unknown) {
  const [sheets, setSheets] = useState<Record<string, Sheet>>({});
  const ids = as.map((a) => a.id).join(',');
  useEffect(() => {
    let alive = true;
    for (const a of as) {
      (async () => {
        let d: Gaps;
        try {
          d = await carrierGaps(a.id);
          if (!d || d.error) throw new Error((d && d.error) || 'no data');
        } catch (e) {
          if (alive) setSheets((s) => ({ ...s, [a.id]: { asg: a, d: null, err: (e as Error).message || String(e), sugs: {} } }));
          return;
        }
        const sugs: Record<string, any> = {};
        try {
          const sr = await fieldSuggestions(a.id);
          ((sr && sr.rows) || []).forEach((x: any) => {
            if (x.status === 'pending') sugs[sugKey(x.tbl, x.field, x.truck_id)] = x;
          });
        } catch {}
        if (alive) setSheets((s) => ({ ...s, [a.id]: { asg: a, d: { ...d, fields: d.fields || [] }, err: null, sugs } }));
      })();
    }
    return () => {
      alive = false;
    };
    // the sheet follows the assignments and each fresh read of the feed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, stamp]);
  /** a saved answer / a sent suggestion, kept until the next read */
  const patch = (asgId: string, f: GapField, next: Partial<GapField> | null, sug?: any) =>
    setSheets((s) => {
      const cur = s[asgId];
      if (!cur || !cur.d) return s;
      const fields = next ? cur.d.fields.map((x) => (x.tbl === f.tbl && x.field === f.field && (x.truck_id || '') === (f.truck_id || '') ? { ...x, ...next } : x)) : cur.d.fields;
      const sugs = sug ? { ...cur.sugs, [sugKey(f.tbl, f.field, f.truck_id)]: sug } : cur.sugs;
      return { ...s, [asgId]: { ...cur, d: { ...cur.d, fields }, sugs } };
    });
  return { sheets, patch };
}

// ---------------------------------------------------------------- small parts
/** .cf-pill */
export function CfPill({ role, label, lock, tip }: { role: string; label: string; lock?: boolean; tip?: string }) {
  const { x } = useWx();
  const c = role === 'carrier' ? x.link : role === 'dispatcher' ? x.ok : role === 'sug' ? x.violet : x.gold;
  const pill = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        borderWidth: 1,
        borderStyle: role === 'open' ? 'dashed' : 'solid',
        borderColor: c,
        borderRadius: 99,
        paddingVertical: 1,
        paddingHorizontal: 6,
      }}
    >
      {lock ? <Ic name="lock" size={9} color={c} /> : null}
      <Text style={{ fontFamily: w[700], fontSize: 10.2, lineHeight: 14, color: c }}>{label}</Text>
    </View>
  );
  // the web's title="" tooltip: a tap shows it (no hover on a phone)
  if (!tip) return pill;
  return (
    <Pressable onPress={() => toast(tip)} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={tip} hitSlop={12}>
      {pill}
    </Pressable>
  );
}
function pillOf(f: GapField) {
  const s = f.source || {};
  const role = f.empty ? 'open' : s.role || 'carrier';
  if (role === 'open') return <CfPill role="open" label="ask" />;
  const who = role === 'dispatcher' ? (s.by_name || 'You') + (s.at ? ' · ' + fmtDay(s.at) : '') : role === 'carrier' ? 'Carrier' : 'LoadBoot';
  const tip = !f.locked ? undefined : role === 'carrier' ? 'Entered by the carrier in their portal — read-only for you' : 'Set by the LoadBoot team — read-only for you';
  return <CfPill role={role} label={who} lock={f.locked} tip={tip} />;
}

/** .cf-guide — the numbered line on top of a section */
export function Guide({ n, head, children }: { n: number; head: string; children?: ReactNode }) {
  const { x } = useWx();
  return (
    <View
      style={{
        borderRadius: 10,
        borderWidth: 1,
        borderColor: 'rgba(124,192,255,0.28)',
        backgroundColor: 'rgba(8,131,247,0.08)',
        paddingVertical: 8,
        paddingHorizontal: 11,
        gap: 4,
      }}
    >
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: '#0883F7', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
          <Text style={{ fontFamily: w[800], fontSize: 11.5, color: '#FFFFFF' }}>{String(n)}</Text>
        </View>
        <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.3, lineHeight: 20.6, color: x.ink2 }}>
          <Text style={{ fontFamily: w[800], color: x.ink }}>{head}</Text>
          {typeof children === 'string' ? children : null}
        </Text>
      </View>
      {typeof children === 'string' ? null : children}
    </View>
  );
}
export function GuideProfile({ d }: { d: Gaps }) {
  const { x } = useWx();
  return (
    <Guide n={1} head="Introduce yourself, then confirm the file. ">
      <Text style={{ fontFamily: w[400], fontSize: 13.3, lineHeight: 20.6, color: x.ink2 }}>
        {'“Hi ' +
          (d.contact_name || 'there') +
          ', this is ' +
          (d.dispatcher_name || 'your dispatcher') +
          ' with LoadBoot Dispatch — LoadBoot has appointed me your dedicated dispatcher effective today. Do you have five minutes so I can confirm what I have on file and start finding you loads?” Read the MC and USDOT back digit by digit. Anything marked '}
        <Text style={{ fontFamily: w[700], color: x.gold }}>ask</Text>
        {
          ' below: ask it and type the answer while you are on the call. Locked values were set by the carrier or LoadBoot — if the owner says one is wrong, tell LoadBoot in the Messages thread, do not argue it on the call. No answer? Try the driver, then message the owner from Texts → WhatsApp in your dock (the LoadBoot line).'
        }
      </Text>
    </Guide>
  );
}
export function GuidePrefs() {
  return (
    <Guide n={2} head="How the owner wants to run. ">
      {
        'Floor first (“the lowest all-in rate per mile you will run?”), then the target, home base and home-time rule, lanes he likes, states he avoids, notice the driver needs, radius / deadhead, weekends. Every blank is a question; every answer goes straight into the field and is saved with your name.'
      }
    </Guide>
  );
}
export function GuideTruck({ unit }: { unit?: string | null }) {
  return (
    <Guide n={3} head={'Confirm ' + (unit ? 'unit ' + unit : 'this unit') + '. '}>
      {
        'Trailer type and length, payload, what is on board (straps, load bars, chains, tarps, pallet jack, liftgate), where it parks when empty. One unit at a time — brokers ask exactly these.'
      }
    </Guide>
  );
}
/** guide 4, or — when the carrier / driver already posted — the post itself, locked */
function GT({ children }: { children: ReactNode }) {
  const { x } = useWx();
  return <Text style={{ fontFamily: w[400], fontSize: 13.3, lineHeight: 20.6, color: x.ink2 }}>{children}</Text>;
}
export function GuideAvail({ d, truckId }: { d: Gaps; truckId: string }) {
  const { x } = useWx();
  const post = (d.postings || []).find((p: any) => p.truck_id === truckId) || (d.postings || []).filter((p: any) => !p.truck_id)[0] || null;
  if (post) return <Posted p={post} />;
  return (
    <Guide n={4} head="Where is the truck now, and when is it empty? ">
      <GT>
        {'Nothing posted by the carrier or the driver yet. Ask on the call and set it below — this is your daily line (status, empty at / from, must be home by, HOS, driver). '}
        <Text style={{ fontFamily: w[800], color: x.ink }}>
          Better: the carrier posts it themselves, then it lands here automatically and you never have to ask. Tell the owner exactly this:{' '}
        </Text>
      </GT>
      {[
        'Open the LoadBoot app (carrier portal) → tap the blue “Post” button at the bottom of any screen (also: Dashboard → Availability card, or Fleet → “+ Post availability”).',
        'Pick the truck (if more than one) → “Where the truck is / frees up”: state, then city.',
        '“Available from → until”. Every post expires 24 h after it starts — confirm it every morning, or post the backhaul the moment you are booked.',
        '“Where I want to end up”: a state / city, or Anywhere → Post. Your dispatcher and brokers see it immediately.',
      ].map((l, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 6, paddingLeft: 4 }}>
          <GT>{i + 1 + '.'}</GT>
          <View style={{ flex: 1 }}>
            <GT>{l}</GT>
          </View>
        </View>
      ))}
      <GT>
        {d.track === 'B'
          ? 'Track B — nothing posted in the last 7 days: call first (steps 1–3), present today’s loads, post the same day, first booking by day 4.'
          : 'Track A — this carrier is active: day 1 send 2–3 genuine offers (Texts → WhatsApp on the LoadBoot line, or the Messages thread), daily for 3 days regardless of reply; call on day 3 or sooner if the owner engages.'}
      </GT>
    </Guide>
  );
}
function Posted({ p }: { p: any }) {
  const { x } = useWx();
  const who = p.posted_by_role === 'driver' ? 'The driver' : p.posted_by_role === 'carrier' ? 'The carrier' : p.posted_by_name || 'LoadBoot';
  const cells: [string, string | null][] = [
    ['Truck is / frees up', [p.origin, p.origin_zip].filter(Boolean).join(' ') || null],
    ['Available', fmtDay(p.available_from) + (p.available_to ? ' → ' + fmtDay(p.available_to) : '') || null],
    ['Wants to end up', p.dest_pref || 'Anywhere'],
    ['Equipment', Array.isArray(p.equipment) && p.equipment.length ? p.equipment.join(', ') : null],
    ['Min $/mi', p.min_rpm != null ? '$' + Number(p.min_rpm).toFixed(2) : null],
    ['Radius', p.radius_miles != null ? p.radius_miles + ' mi' : null],
    ['HOS left', p.hos_drive_left_h != null ? p.hos_drive_left_h + ' h' : null],
    ['Note', p.notes || null],
  ];
  return (
    <View
      style={{
        borderRadius: 10,
        borderWidth: 1,
        paddingVertical: 9,
        paddingHorizontal: 12,
        gap: 6,
        borderColor: p.live ? 'rgba(74,222,128,0.35)' : 'rgba(251,191,36,0.4)',
        backgroundColor: p.live ? 'rgba(74,222,128,0.07)' : 'rgba(251,191,36,0.06)',
      }}
    >
      <Text style={{ fontFamily: w[400], fontSize: 13.4, lineHeight: 20.8, color: x.ink2 }}>
        <Ic name={p.live ? 'check' : 'alert'} size={13} color={p.live ? x.ok : x.gold} />{' '}
        <Text style={{ fontFamily: w[800], color: x.ink }}>
          {who + ' posted this availability' + (p.posted_by_name && p.posted_by_role !== 'dispatcher' ? ' (' + p.posted_by_name + ')' : '') + ' — do not ask for it again. '}
        </Text>
        {p.live
          ? 'Confirmed ' +
            cfAgo(p.last_confirmed_at || p.created_at) +
            ' · live to brokers. Work from it; your daily line below only needs touching if something changes on a call.'
          : 'Last confirmed ' +
            cfAgo(p.last_confirmed_at || p.created_at) +
            ' — the post is older than 24 h, so it is not live to brokers. Ask the owner to confirm it (the “Still available” tap in the app) or confirm what changed on your call.'}
      </Text>
      <View style={{ alignSelf: 'flex-start' }}>
        <CfPill
          role={p.posted_by_role === 'driver' ? 'carrier' : p.posted_by_role}
          lock
          label={p.posted_by_role === 'driver' ? 'Driver' : p.posted_by_role === 'carrier' ? 'Carrier' : 'LoadBoot'}
        />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4 }}>
        {cells
          .filter(([, v]) => v != null && v !== '')
          .map(([k, v]) => (
            <View key={k} style={{ width: '46%', flexGrow: 1 }}>
              <Text style={{ fontFamily: w[700], fontSize: 10.5, letterSpacing: 0.4, textTransform: 'uppercase', color: x.ink3 }}>{k}</Text>
              <Text style={{ fontFamily: w[700], fontSize: 13.4, color: x.ink }}>{v}</Text>
            </View>
          ))}
      </View>
    </View>
  );
}

/** .cf-strip — how much of the file is still to ask, and the numbers to call */
export function FillStrip({ sh }: { sh: Sheet }) {
  const { x } = useWx();
  if (sh.err)
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Ic name="alert" size={12} color={x.ink3} />
        <Text style={{ flex: 1, fontFamily: w[400], fontSize: 12.5, color: x.ink3 }}>{'Carrier work sheet unavailable right now (' + sh.err + ').'}</Text>
      </View>
    );
  const d = sh.d;
  if (!d) return null;
  const open = d.fields.filter((f) => f.core && f.empty).length;
  const total = d.fields.filter((f) => f.core).length;
  const pct = total ? Math.round((100 * (total - open)) / total) : 100;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ic name="clipboard" size={13} color={x.ink2} />
          <Text style={{ fontFamily: w[700], fontSize: 12.8, color: x.ink2 }}>Carrier file</Text>
        </View>
        <View style={{ flex: 1, height: 6, borderRadius: 99, backgroundColor: x.panel, overflow: 'hidden' }}>
          <View style={{ width: (pct + '%') as `${number}%`, height: 6, borderRadius: 99, overflow: 'hidden' }}>
            <Grad colors={['#0883F7', '#4ADE80']} angle={90} />
          </View>
        </View>
        {open ? (
          <Text style={{ fontFamily: w[700], fontSize: 12.8, color: x.ink2 }}>{open + ' of ' + total + ' still to ask'}</Text>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Ic name="check" size={12} color={x.ok} />
            <Text style={{ fontFamily: w[800], fontSize: 12.8, color: x.ok }}>{'all ' + total + ' answered'}</Text>
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {d.phone ? <NumChip who={'Owner' + (d.contact_name ? ' · ' + d.contact_name : '')} n={d.phone} /> : null}
        {!d.phone && d.whatsapp ? <NumChip who="Owner WhatsApp" n={d.whatsapp} /> : null}
        {(d.drivers || []).map((dr: any, i: number) => (dr.phone ? <NumChip key={i} who={'Driver · ' + (dr.name || '?')} n={dr.phone} /> : null))}
        {!d.phone && !d.whatsapp ? (
          <CfPill role="open" label="No owner phone on file — it is the first open task below; until then message the owner from Texts → WhatsApp" />
        ) : null}
      </View>
    </View>
  );
}
/** .cf-num: who, the number, Call (the LoadBoot line — never the phone's own dialer) and Copy */
function NumChip({ who, n }: { who: string; n: string }) {
  const { x } = useWx();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        borderWidth: 1,
        borderColor: 'rgba(159,195,255,0.35)',
        borderRadius: 99,
        paddingLeft: 10,
        paddingRight: 2,
        minHeight: 36,
      }}
    >
      <Text style={{ fontFamily: w[600], fontSize: 12.5, color: x.ink2 }}>{who}</Text>
      <Text style={{ fontFamily: w[700], fontSize: 12.5, color: x.ink }}>{n}</Text>
      <Pressable
        onPress={() => toast('Call ' + n + ' with your LoadBoot phone — calls never go from a personal number. Long-press to copy.')}
        onLongPress={() => copy(n)}
        accessibilityRole="button"
        accessibilityLabel={'Call ' + who}
        hitSlop={6}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 99, backgroundColor: 'rgba(8,131,247,0.25)' }}
      >
        <Ic name="phone" size={11} color={x.link} />
        <Text style={{ fontFamily: w[700], fontSize: 12, color: x.link }}>Call</Text>
      </Pressable>
      <Pressable onPress={() => copy(n)} accessibilityRole="button" accessibilityLabel={'Copy ' + n} hitSlop={6} style={{ padding: 8 }}>
        <Ic name="copy" size={13} color={x.link} />
      </Pressable>
    </View>
  );
}
const copy = (n: string) =>
  Clipboard.setStringAsync(n)
    .then(() => toast('Copied ' + n, 'success'))
    .catch(() => toast('Could not copy', 'urgent'));

// ---------------------------------------------------------------- the grid with fill cells (decorateGrid / paintCell)
export type Cell = { k: string; v: ReactNode; wide?: boolean };
type Live = { sh: Sheet | undefined; patch: (asgId: string, f: GapField, next: Partial<GapField> | null, sug?: any) => void; reload: () => void };
/**
 * A field grid whose cells the work sheet decorates: `tbl` picks the label → field map, `truckId` the unit.
 * Empty cells that are not on the catalog fold behind "+ N fields not on file" (foldGrids); open catalog fields the grid
 * never printed are added after the printed ones, core first. Cells being edited take the full row.
 */
export function FillGrid({ cells, tbl, truckId, live }: { cells: (Cell | null)[]; tbl: 'profile' | 'prefs' | 'truck'; truckId?: string | null; live: Live }) {
  const { x } = useWx();
  const [all, setAll] = useState(false);
  const d = live.sh && live.sh.d;
  const tf = d ? d.fields.filter((f) => f.tbl === tbl && (tbl !== 'truck' || f.truck_id === truckId)) : [];
  const map = FILL_MAP[tbl];
  const done = new Set<string>();
  type Row = { key: string; k: string; v: ReactNode; wide?: boolean; f?: GapField; legacy?: boolean; empty: boolean };
  const rows: Row[] = [];
  for (const c of cells) {
    if (!c) continue;
    const empty = c.v == null || c.v === '';
    if (d && tbl === 'profile' && LEGACY.includes(c.k)) {
      if (empty) continue; // asked in Preferences, not here
      rows.push({ key: c.k, k: c.k, v: c.v, wide: c.wide, legacy: true, empty: false });
      continue;
    }
    const f = d && map[c.k] ? tf.find((z) => z.field === map[c.k]) : undefined;
    if (f) done.add(f.field);
    rows.push({ key: c.k, k: c.k, v: c.v, wide: c.wide, f, empty: empty && !(f && f.empty) });
  }
  tf.filter((f) => !done.has(f.field) && f.empty)
    .sort((a, b) => Number(!!b.core) - Number(!!a.core))
    .forEach((f) => rows.push({ key: '+' + f.field, k: f.label, v: null, f, empty: false }));
  const n = rows.filter((r) => r.empty).length;
  const show = all ? rows : rows.filter((r) => !r.empty);
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
        {show.map((r) => (
          <FillCell key={r.key} r={r} live={live} />
        ))}
      </View>
      {n ? (
        <Pressable
          onPress={() => setAll(!all)}
          accessibilityRole="button"
          accessibilityState={{ expanded: all }}
          style={{ minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start' }}
        >
          <Text style={{ fontFamily: w[700], fontSize: 12.8, color: x.link }}>{all ? 'Hide empty fields' : '+ ' + n + ' field' + (n === 1 ? '' : 's') + ' not on file'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function FillCell({ r, live }: { r: { k: string; v: ReactNode; wide?: boolean; f?: GapField; legacy?: boolean; empty: boolean }; live: Live }) {
  const { p, x } = useWx();
  const [mode, setMode] = useState<'' | 'edit' | 'suggest'>('');
  const f = r.f;
  const sug = f && live.sh ? live.sh.sugs[sugKey(f.tbl, f.field, f.truck_id)] : null;
  const editing = !!f && (f.empty || mode !== '');
  // a value the dispatcher added shows even where the printed grid still has no value
  let v: ReactNode = r.v;
  if (f && f.source && f.source.role === 'dispatcher' && (v == null || v === '')) v = showVal(f);
  const empty = v == null || v === '';
  return (
    <View
      style={[
        {
          width: r.wide || editing ? '100%' : '47%',
          flexGrow: r.wide || editing ? 0 : 1,
          paddingVertical: 8,
          borderBottomWidth: 1,
          borderBottomColor: p.line,
          opacity: r.empty ? 0.6 : 1,
        },
        editing && { borderWidth: 1, borderColor: 'rgba(251,191,36,0.45)', backgroundColor: 'rgba(251,191,36,0.05)', borderRadius: 10, paddingHorizontal: 10, marginVertical: 4 },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
        <Text style={{ fontFamily: w[800], fontSize: 10.4, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase', color: editing ? x.gold : x.ink3 }}>{r.k}</Text>
        {r.legacy ? <CfPill role="carrier" label="Carrier · signup" lock /> : null}
        {f ? pillOf(f) : null}
        {f && !f.empty && mode === '' ? (
          !f.locked ? (
            <PenBtn label="" a11y="Correct your own entry" onPress={() => setMode('edit')} />
          ) : sug ? (
            <CfPill role="sug" label={'Suggested · pending'} tip={'Waiting for the carrier / LoadBoot to confirm: ' + sug.new_text + (sug.reason ? ' — ' + sug.reason : '')} />
          ) : (
            <PenBtn label=" suggest" a11y="Wrong on file? Suggest the correct value — the carrier (or LoadBoot) confirms it before it changes" onPress={() => setMode('suggest')} />
          )
        ) : null}
      </View>
      {f && editing ? (
        <Editor f={f} live={live} suggest={mode === 'suggest'} editing={mode === 'edit'} onDone={() => setMode('')} />
      ) : typeof v === 'string' || typeof v === 'number' || empty ? (
        <Text selectable style={{ fontFamily: w[700], fontSize: 13.8, lineHeight: 20, color: p.ink, marginTop: 1 }}>
          {empty ? '—' : String(v)}
        </Text>
      ) : (
        <View style={{ marginTop: 1 }}>{v}</View>
      )}
    </View>
  );
}
function PenBtn({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  const { x } = useWx();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      hitSlop={12}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 2 }}
    >
      <Ic name="pen" size={12} color={x.link} />
      {label ? <Text style={{ fontFamily: w[700], fontSize: 11.5, color: x.link }}>{label}</Text> : null}
    </Pressable>
  );
}

// one workspace reload 4 s after the last save (debounced), even when the editor that saved has closed
let reloadTimer: ReturnType<typeof setTimeout> | null = null;
function reloadSoon(fn: () => void) {
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    fn();
  }, 4000);
}

/** editor() / suggestEditor() — one input by the field's kind; a suggestion also needs a reason */
function Editor({ f, live, suggest, editing, onDone }: { f: GapField; live: Live; suggest: boolean; editing: boolean; onDone: () => void }) {
  const { x } = useWx();
  const cur = editing || suggest ? f.value : null;
  const [val, setVal] = useState(cur == null ? '' : Array.isArray(cur) ? cur.join(', ') : cur === true ? 'true' : cur === false ? 'false' : String(cur));
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const asg = live.sh!.asg;
  const read = () => {
    if (String(val).trim() === '') return null;
    if (f.kind === 'bool') return val === 'true';
    if (f.kind === 'number' || f.kind === 'money') return Number(val);
    if (f.kind === 'list')
      return String(val)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    return String(val).trim();
  };
  const save = async () => {
    const v = read();
    if (v == null && !editing) return toast('Type the answer first', 'urgent');
    setBusy(true);
    try {
      const r = await carrierFill(asg.id, f.tbl, f.field, v, f.truck_id || null);
      if (!r || r.error) throw new Error((r && (r.message || r.error)) || 'save failed');
      live.patch(asg.id, f, { value: r.value, empty: r.value == null, locked: false, source: r.source });
      toast(f.label + (f.unit_no ? ' (unit ' + f.unit_no + ')' : '') + ' saved — LoadBoot sees it as added by you', 'success');
      onDone();
      reloadSoon(live.reload);
    } catch (e) {
      toast((e as Error).message || String(e), 'urgent');
      setBusy(false);
    }
  };
  const send = async () => {
    const v = read();
    if (v == null) return toast('Type the suggested value first', 'urgent');
    if (!why.trim()) return toast('Say why — the carrier reads this line', 'urgent');
    setBusy(true);
    try {
      const r = await fieldSuggest(asg.id, f.tbl, f.field, v, why.trim(), f.truck_id || null);
      if (!r || r.error) throw new Error((r && (r.message || r.error)) || 'could not send');
      live.patch(asg.id, f, null, r.suggestion || { status: 'pending' });
      toast('Suggested — the carrier sees it on their Home screen and in Account; LoadBoot can confirm it too', 'success');
      onDone();
    } catch (e) {
      toast((e as Error).message || String(e), 'urgent');
      setBusy(false);
    }
  };
  const input =
    f.kind === 'bool' ? (
      <Select
        title={f.label}
        value={val}
        options={[
          ['', 'Yes / No?'],
          ['true', 'Yes'],
          ['false', 'No'],
        ]}
        onChange={setVal}
      />
    ) : (
      <Field
        value={val}
        onChangeText={setVal}
        multiline={f.kind === 'textarea'}
        keyboardType={f.kind === 'number' || f.kind === 'money' ? 'decimal-pad' : 'default'}
        returnKeyType={f.kind === 'textarea' ? 'default' : 'done'}
        onSubmitEditing={f.kind === 'textarea' || suggest ? undefined : save}
        placeholder={
          f.kind === 'textarea'
            ? 'What the owner said…'
            : f.kind === 'money'
              ? '$ per mile'
              : f.kind === 'number'
                ? f.label
                : f.kind === 'list'
                  ? 'comma-separated' + (f.options && !suggest ? ' · e.g. ' + f.options.slice(0, 2).join(', ') : '')
                  : f.options && !suggest
                    ? 'e.g. ' + f.options.slice(0, 2).join(' / ')
                    : f.label
        }
        style={f.kind === 'textarea' ? { height: undefined, minHeight: 72, textAlignVertical: 'top', paddingTop: 12 } : undefined}
      />
    );
  // the web's <datalist>: the catalog's answers as taps
  const opts =
    f.options && f.options.length && f.kind !== 'bool' ? (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {f.options.slice(0, 8).map((o) => (
          <Pressable
            key={o}
            onPress={() => setVal(f.kind === 'list' && val.trim() ? val.replace(/\s*,?\s*$/, '') + ', ' + o : o)}
            accessibilityRole="button"
            style={{ minHeight: 32, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 99, borderWidth: 1, borderColor: x.line, backgroundColor: x.panel }}
          >
            <Text style={{ fontFamily: w[700], fontSize: 12, color: x.ink2 }}>{o}</Text>
          </Pressable>
        ))}
      </View>
    ) : null;
  if (suggest)
    return (
      <View style={{ gap: 8, marginTop: 4 }}>
        <Text style={{ fontFamily: w[600], fontSize: 12.3, lineHeight: 17, color: x.violet }}>
          {'On file: ' +
            (showVal(f) == null ? '—' : showVal(f)) +
            ' (set by the ' +
            ((f.source && f.source.role === 'carrier') || !f.source ? 'carrier' : 'LoadBoot team') +
            '). Suggest the correct value:'}
        </Text>
        {input}
        {opts}
        <Field
          value={why}
          onChangeText={setWhy}
          maxLength={300}
          placeholder={'Why? e.g. Said on call ' + new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ': no weekends'}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <CpBtn title="Cancel" ghost size="sm" onPress={onDone} style={{ flex: 1 }} />
          <CpBtn title={busy ? 'Sending…' : 'Send suggestion'} size="sm" busy={busy} disabled={busy} onPress={send} style={{ flex: 1 }} />
        </View>
      </View>
    );
  return (
    <View style={{ gap: 8, marginTop: 4 }}>
      <Text style={{ fontFamily: w[500], fontSize: 12.3, lineHeight: 17, color: x.ink2 }}>{'Ask: ' + (f.why || f.label)}</Text>
      {input}
      {opts}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {editing ? <CpBtn title="Cancel" ghost size="sm" onPress={onDone} style={{ flex: 1 }} /> : null}
        <CpBtn title={busy ? 'Saving…' : editing ? 'Update' : 'Save'} size="sm" busy={busy} disabled={busy} onPress={save} style={{ flex: 1 }} />
      </View>
    </View>
  );
}
