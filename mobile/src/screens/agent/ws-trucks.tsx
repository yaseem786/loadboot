// The workspace's Trucks tab (app/agent/dispatcher-workspace.js vTrucks :811-1000): one card per assigned carrier
// (profile, the contact rule, availability chip, LoadBoot's SOP, the owner's preferences, drivers) and one card per
// truck (specs, equipment, today's availability line with its editor), with the carrier work sheet (ws-fill.tsx)
// woven in. A deep link to a truck scrolls to it and outlines it; "/availability" opens its editor.
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { Field, Select } from '@/components/cpx';
import { Glyph } from '@/components/glyph';
import { toast } from '@/components/toast';
import {
  A,
  activeFor,
  ago,
  dtET,
  dwDay,
  fromET,
  ftin,
  inches,
  introLastText,
  minFor,
  MOVING,
  num,
  PREF_FIELDS,
  rulesMode,
  setAvailability,
  trucksAll,
  when,
  whenDay,
  yn,
  type Asg,
  type Feed,
  type Truck,
} from '@/lib/agent-ws';
import { w } from '@/theme/cp';

import { Check, useAx, useWx } from './kit';
import { FillGrid, FillStrip, GuideAvail, GuidePrefs, GuideProfile, GuideTruck, useSheets, type Cell, type Sheet } from './ws-fill';
import { Chips, Ic, Note, NoteHead, OPill, T, Tel, WCard } from './ws-kit';
import type { Target } from './ws';

type Go = (tab: string, id?: string) => boolean;
type Patch = ReturnType<typeof useSheets>['patch'];

export function WsTrucks({ feed, load, go, tgt, scrollToY, demo }: { feed: Feed; load: () => Promise<void>; go: Go; tgt: Target; scrollToY: (y: number) => void; demo: string[] }) {
  const as = A(feed);
  const ts = trucksAll(feed);
  const { sheets, patch } = useSheets(as, feed);
  const reload = () => {
    load().catch(() => {});
  };
  if (!ts.length)
    return (
      <WCard title="Trucks">
        <T tone={undefined}>{as.length ? 'Your carrier has no active truck on file yet — ask LoadBoot to add it.' : 'No carrier assigned yet.'}</T>
      </WCard>
    );
  return (
    <View style={{ gap: 14 }}>
      {as.map((a) => (
        <CarrierCard key={a.id} a={a} demo={demo.includes(a.carrier_org_id)} sh={sheets[a.id]} patch={patch} reload={reload} />
      ))}
      {ts.map((t) => (
        <TruckCard key={t.id} t={t} feed={feed} load={load} go={go} tgt={tgt} scrollToY={scrollToY} sh={sheets[t._a.id]} patch={patch} reload={reload} />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- carrierCard (:821)
function CarrierCard({ a, demo, sh, patch, reload }: { a: Asg; demo: boolean; sh?: Sheet; patch: Patch; reload: () => void }) {
  const { x } = useWx();
  const c = a.carrier || {};
  const s = a.sop || {};
  const live = { sh, patch, reload };
  const profile: Cell[] = [
    { k: 'MC', v: c.mc },
    { k: 'USDOT', v: c.dot },
    { k: 'Contact', v: c.contact_name },
    { k: 'Phone', v: c.phone ? <Tel n={c.phone} /> : null },
    { k: 'WhatsApp', v: c.whatsapp },
    { k: 'Email', v: c.email, wide: true },
    { k: 'Home base', v: c.home_base },
    { k: 'Carrier min $/mi', v: c.min_rpm != null ? '$' + Number(c.min_rpm).toFixed(2) : null },
    { k: 'Max deadhead', v: c.max_deadhead != null ? c.max_deadhead + ' mi' : null },
    { k: 'Avoid states', v: Array.isArray(c.avoid_states) ? c.avoid_states.join(', ') : c.avoid_states },
    { k: 'Weekends', v: yn(c.weekend_ok) },
    { k: 'Factoring', v: c.factoring_company ? c.factoring_company + (c.factoring_status ? ' · ' + c.factoring_status : '') : null },
  ];
  return (
    <WCard icon="building" title={c.name || 'Carrier'}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <OPill label="ASSIGNED" color={x.ok} />
        {demo ? <OPill label="TRAINING — NOT REAL" color="#FC5305" bg="#10223B" /> : null}
        <OPill label={c.broker_visible ? 'LIVE TO BROKERS' : 'NOT YET VISIBLE'} color={c.broker_visible ? x.ok : x.gold} />
      </View>
      {sh ? <FillStrip sh={sh} /> : null}
      {sh && sh.d ? <GuideProfile d={sh.d} /> : null}
      <FillGrid cells={profile} tbl="profile" live={live} />
      <Note tone="red">
        <NoteHead icon="alert" color={x.danger}>
          Contact rule — permanent block
        </NoteHead>
        <T tone={x.ink3}>
          Reach this carrier only through the LoadBoot WhatsApp group, your LoadBoot line and your LoadBoot mailbox. Never a personal phone, WhatsApp, e-mail or social account —
          yours or theirs. Never move the carrier, a driver, a broker or a load off LoadBoot.
        </T>
        <T bold tone={x.ink}>
          The carrier is told to report anything else. A confirmed report = same-day suspension, permanent block, no re-application.
        </T>
        <T tone={x.ink3} style={{ marginTop: 2 }}>
          Carriers: one during the trial. After it, LoadBoot may add up to 3 carriers / 5 trucks once you have 3 delivered loads and no carrier report — you never add a carrier
          yourself.
        </T>
      </Note>
      <AvailChip a={a} />
      {s.scope_value || s.lanes || s.rules || s.min_rate || s.min_rate_note ? (
        <Note tone="avail">
          <NoteHead icon="scale" color={x.link}>
            Your SOP for this carrier (set by LoadBoot)
          </NoteHead>
          <View style={{ gap: 2, marginTop: 2 }}>
            {s.scope_value ? <T tone={x.ink3}>{'Scope: ' + s.scope_value + ' — only source loads inside this scope.'}</T> : null}
            {s.lanes ? <T tone={x.ink3}>{'Lanes: ' + s.lanes}</T> : null}
            {s.min_rate ? (
              <T tone={x.ink3}>
                {'Min rate/mile: '}
                <Text style={{ fontFamily: w[800], color: x.ink }}>{'$' + Number(s.min_rate).toFixed(2)}</Text>
                {s.min_rate_note ? ' — ' + s.min_rate_note : ''}
              </T>
            ) : null}
            {s.equipment ? <T tone={x.ink3}>{'Equipment: ' + s.equipment}</T> : null}
            {s.home_time ? <T tone={x.ink3}>{'Home time: ' + s.home_time}</T> : null}
            {s.rules ? <T tone={x.ink3}>{'Rules: ' + s.rules}</T> : null}
          </View>
        </Note>
      ) : null}
      <Prefs pf={a.prefs} sh={sh} live={live} />
      <Drivers ds={a.drivers || []} />
    </WCard>
  );
}

/** availabilityChip(a) (:567) — the carrier's own availability post, and the one intro call */
function AvailChip({ a }: { a: Asg }) {
  const { x } = useWx();
  const g = a.availability;
  if (!g || !g.assigned) return null;
  const intro = a.intro_call_at
    ? 'Intro call done ' + dwDay(a.intro_call_at) + ' · from here the portal, call only if urgent'
    : 'Intro call pending' + (a.intro_last ? ' (' + introLastText(a.intro_last) + ') — call again' : ' — the one call you make') + ': show them where to post availability and why';
  if (g.fresh)
    return (
      <Note tone="ok">
        <T>
          <Ic name="check" size={13} color={x.ok} />
          {' Availability posted by the carrier ' + (g.last_label || '') + ' · ' + (g.trucks || 0) + ' truck' + (g.trucks === 1 ? '' : 's') + ' · '}
          <Text style={{ color: x.ink3 }}>{intro}</Text>
        </T>
      </Note>
    );
  return (
    <Note tone={g.blocked ? 'warn' : 'info'}>
      <T>
        <Ic name="clock" size={13} color={g.blocked ? x.gold : x.link} />
        <Text style={{ fontFamily: w[800], color: x.ink }}>{' ' + (g.chip || 'Waiting for availability')}</Text>
        {' — ' +
          (g.blocked ? 'nothing to post or book until the carrier posts it (the board is hidden on their side too).' : 'post only what fits a posted truck.') +
          ' Do not call about it — the portal reminds them. '}
        <Text style={{ color: x.ink3 }}>{intro}</Text>
      </T>
    </Note>
  );
}

/** prefsBlock(pf) (:852) — the owner's preference tiles; empty tiles become "ask" cells */
function Prefs({ pf, sh, live }: { pf: Record<string, any> | null | undefined; sh?: Sheet; live: Parameters<typeof FillGrid>[0]['live'] }) {
  const { x } = useWx();
  const p0 = pf || {};
  const cells: Cell[] = PREF_FIELDS.map(([, label, fmt]) => ({ k: label, v: fmt(p0) }));
  return (
    <View style={{ gap: 8, marginTop: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <NoteHead icon="filter" color={x.link}>
            Carrier preferences — set by the owner
          </NoteHead>
        </View>
        {p0.updated_at ? <Text style={{ fontFamily: w[400], fontSize: 12.3, color: x.ink3 }}>{'updated ' + whenDay(p0.updated_at)}</Text> : null}
      </View>
      {!pf ? (
        <Note tone="avail">
          <NoteHead icon="alert" color={x.gold}>
            No preferences set by the carrier yet
          </NoteHead>
          <T tone={x.ink3}>Ask the owner for rate floor, lanes and home time in the thread — do not guess them.</T>
        </Note>
      ) : null}
      {sh && sh.d ? <GuidePrefs /> : null}
      <FillGrid cells={cells} tbl="prefs" live={live} />
      {p0.notes ? <T tone={x.ink3}>{'Owner note: ' + p0.notes}</T> : null}
    </View>
  );
}

/** driversBlock(ds) (:879) */
function Drivers({ ds }: { ds: any[] }) {
  const [now] = useState(() => Date.now());
  const { p, x } = useWx();
  if (!ds.length)
    return (
      <Note tone="avail">
        <NoteHead icon="alert" color={x.gold}>
          No driver on file
        </NoteHead>
        <T tone={x.ink3}>Brokers need a driver name and phone for every load — ask the owner to add one in Fleet.</T>
      </Note>
    );
  const soon = (d: any) => {
    if (!d) return '';
    const days = Math.round((new Date(d).getTime() - now) / 864e5);
    return days < 0 ? ' · EXPIRED' : days < 30 ? ' · expires in ' + days + ' d' : '';
  };
  return (
    <View style={{ gap: 4, marginTop: 4 }}>
      <NoteHead icon="user" color={x.link}>
        {'Drivers on file (' + ds.length + ')'}
      </NoteHead>
      {ds.map((d, i) => (
        <View key={d.id || i} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: p.line, gap: 2 }}>
          <Text style={{ fontFamily: w[800], fontSize: 10.4, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase', color: x.ink3 }}>
            {(d.name || '?') + (d.driving ? ' · on ' + d.driving : ' · not on a truck') + (d.status && d.status !== 'active' ? ' · ' + d.status : '')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
            {d.phone ? <Tel n={d.phone} /> : <T tone={x.ink3}>no phone</T>}
            {d.email ? <T tone={p.ink}>{'· ' + d.email}</T> : null}
          </View>
          <Text style={{ fontFamily: w[400], fontSize: 12.3, lineHeight: 17, color: x.ink3 }}>
            {'CDL ' +
              (d.license_state || '—') +
              (d.license_exp ? ' · exp ' + whenDay(d.license_exp) + soon(d.license_exp) : '') +
              (d.medical_exp ? ' · medical ' + whenDay(d.medical_exp) + soon(d.medical_exp) : '') +
              ' · app ' +
              (d.app_installed ? 'installed' : 'not installed') +
              (d.location_on ? ' · GPS on' : '') +
              (d.last_seen_at ? ' · seen ' + whenDay(d.last_seen_at) : '')}
          </Text>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- truckCard (:901)
function TruckCard({
  t,
  feed,
  load,
  go,
  tgt,
  scrollToY,
  sh,
  patch,
  reload,
}: {
  t: Truck;
  feed: Feed;
  load: () => Promise<void>;
  go: Go;
  tgt: Target;
  scrollToY: (y: number) => void;
  sh?: Sheet;
  patch: Patch;
  reload: () => void;
}) {
  const { x } = useWx();
  const av = t.availability || {};
  const all = activeFor(feed, t.id);
  const act = all.filter((b) => MOVING.includes(b.status));
  const pend = all.length - act.length;
  const [editing, setEditing] = useState(false);
  const [specs, setSpecs] = useState(false);
  const [flash, setFlash] = useState(false);
  const y = useRef<number | null>(null);
  const done = useRef(0);
  const live = { sh, patch, reload };
  const tf = sh && sh.d ? sh.d.fields.filter((f) => f.tbl === 'truck' && f.truck_id === t.id) : [];
  const toAsk = tf.filter((f) => f.empty).length;

  // deep link / queue row asked for THIS truck: scroll to it, outline it 3.5 s, open the editor for "/availability"
  useEffect(() => {
    if (tgt.truck !== t.id || done.current === tgt.n) return;
    done.current = tgt.n;
    const want = tgt.action === 'availability';
    const t1 = setTimeout(() => {
      if (want) setEditing(true);
      if (y.current != null) scrollToY(y.current);
      setFlash(true);
    }, 60);
    const t2 = setTimeout(() => setFlash(false), 3560);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [tgt, t.id, scrollToY]);

  const min = minFor(t);
  const desc = [[t.year, t.make, t.model].filter(Boolean).join(' '), t.equipment].filter(Boolean);
  const chips = (
    [
      ['Dock-high', t.dock_high],
      ['Liftgate' + (t.liftgate && t.liftgate_cap_lbs ? ' ' + num(t.liftgate_cap_lbs) + ' lb' : ''), t.liftgate],
      ['Pallet jack', t.has_pallet_jack],
      ['Ramp', t.has_ramp],
      ['Straps', t.has_straps],
      ['Chains', t.has_chains],
      ['Tarps', t.has_tarps],
      ['E-track', t.has_etrack],
      ['Load bars', t.has_load_bars],
      ['Blankets', t.has_blankets],
      ['Team', t.team_driven],
      ['Hazmat', t.hazmat_placarded],
    ] as [string, any][]
  )
    .filter(([, v]) => v != null)
    .map(([l, v]) => [l, !!v] as [string, boolean]);
  const cells: Cell[] = [
    { k: 'Payload', v: t.payload_lbs != null ? num(t.payload_lbs) + ' lb' : null },
    {
      k: 'Interior L × W × H',
      v: t.cargo_len_in || t.cargo_width_in || t.cargo_height_in ? ftin(t.cargo_len_in) + ' × ' + inches(t.cargo_width_in) + ' × ' + inches(t.cargo_height_in) : null,
    },
    { k: 'Deck height', v: t.deck_height_in != null ? t.deck_height_in + '"' : null },
    { k: 'GVWR', v: t.gvwr },
    { k: 'Pallet positions', v: t.pallet_positions },
    t.trailer_type ? { k: 'Trailer', v: t.trailer_type + (t.trailer_len_ft ? ' · ' + t.trailer_len_ft + ' ft' : '') } : null,
    { k: 'Domicile', v: [t.domicile_city, t.domicile_state, t.domicile_zip].filter(Boolean).join(', ') },
    {
      k: 'Floor $/mile',
      v: min != null ? '$' + min.toFixed(2) + (t.effective_min_rpm != null && t.min_rpm != null && Number(t.effective_min_rpm) !== Number(t.min_rpm) ? ' (SOP)' : '') : null,
    },
    { k: 'Max radius', v: t.max_radius_miles != null ? t.max_radius_miles + ' mi' : null },
    { k: 'Home time', v: t.home_time },
    { k: 'Temp control', v: t.temp_control },
    { k: 'Inspection exp', v: t.inspection_exp },
  ].filter(Boolean) as Cell[];

  const pill = act.length
    ? act.length + ' LOAD' + (act.length > 1 ? 'S' : '') + ' MOVING'
    : pend
      ? pend + ' BOOKING' + (pend > 1 ? 'S' : '') + ' PENDING'
      : String(av.status || 'EMPTY').toUpperCase();
  return (
    <View
      onLayout={(e) => (y.current = e.nativeEvent.layout.y)}
      style={[{ borderRadius: 18 }, flash && { outlineWidth: 2, outlineStyle: 'solid', outlineColor: '#0883F7', outlineOffset: 3 }]}
    >
      <WCard icon="truck" title={'Unit ' + (t.unit_no || '?') + (desc.length ? ' — ' + desc.join(' · ') : '')}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <OPill label={pill} color={act.length ? x.ok : x.gold} />
          <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13, color: x.ink3 }}>{(t._a.carrier && t._a.carrier.name) || ''}</Text>
        </View>
        <View style={{ borderWidth: 1, borderColor: x.line, borderRadius: 13, backgroundColor: x.panel, overflow: 'hidden' }}>
          <Pressable
            onPress={() => setSpecs(!specs)}
            accessibilityRole="button"
            accessibilityState={{ expanded: specs }}
            style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 12, paddingHorizontal: 13 }}
          >
            <Ic name="truck" size={16} color={x.ink2} />
            <Text style={{ flex: 1, fontFamily: w[800], fontSize: 14, color: x.ink }}>
              {'Truck specs & equipment'}
              {toAsk ? <Text style={{ fontFamily: w[700], color: x.gold }}>{' · ' + toAsk + ' to ask'}</Text> : null}
            </Text>
            <View style={{ transform: [{ rotate: specs ? '-90deg' : '90deg' }] }}>
              <Glyph name="chevron" size={16} color={x.ink3} sw={2.2} />
            </View>
          </Pressable>
          {specs ? (
            <View style={{ paddingHorizontal: 13, paddingBottom: 12, gap: 10 }}>
              {tf.length ? <GuideTruck unit={tf[0].unit_no} /> : null}
              <FillGrid cells={cells} tbl="truck" truckId={t.id} live={live} />
              {chips.length ? <Chips items={chips} /> : null}
            </View>
          ) : null}
        </View>
        {t.spec_note ? (
          <Note tone="warn">
            <T>
              <Ic name="alert" size={14} color={x.gold} />
              {' ' + t.spec_note}
            </T>
          </Note>
        ) : null}
        {t.capacity_note ? <T tone={x.ink3}>{t.capacity_note}</T> : null}
        {tf.length && sh && sh.d ? <GuideAvail d={sh.d} truckId={t.id} /> : null}
        {editing ? <AvailEdit t={t} load={load} onClose={() => setEditing(false)} /> : <AvailView t={t} feed={feed} onEdit={() => setEditing(true)} />}
        <View style={{ gap: 8 }}>
          <CpBtn title="Log a booking for this truck" icon="plus" onPress={() => go('bookings', 'new/' + t.id)} />
          <CpBtn title="Find a load" ghost icon="search" onPress={() => go('board')} />
        </View>
      </WCard>
    </View>
  );
}

/** the availability line, read-only */
function AvailView({ t, feed, onEdit }: { t: Truck; feed: Feed; onEdit: () => void }) {
  const { x } = useWx();
  const av = t.availability || {};
  const gps = t.last_gps && t.last_gps.lat != null ? t.last_gps : null;
  const by = av.updated_by_role ? ' by ' + (av.updated_by_role === 'eld' ? 'ELD' : av.updated_by_role) : '';
  const cells: Cell[] = [
    { k: 'Status', v: String(av.status || 'empty').toUpperCase() },
    { k: 'Empty at', v: av.empty_location ? av.empty_location + (av.empty_zip ? ' ' + av.empty_zip : '') : null },
    { k: 'Empty from', v: av.empty_at ? when(av.empty_at) : null },
    { k: 'Must be home by', v: av.must_be_home_by ? whenDay(av.must_be_home_by) + (av.home_location ? ' · ' + av.home_location : '') : null },
    { k: 'Overnight weekdays', v: yn(av.overnight_weekdays) },
    { k: 'Overnight weekends', v: yn(av.overnight_weekends) },
    { k: 'HOS drive left', v: av.hos_drive_left_h != null ? av.hos_drive_left_h + ' h' + (av.hos_note ? ' · ' + av.hos_note : '') : av.hos_note || null },
    {
      k: 'Driver',
      v: av.driver_name ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
          <T tone={x.ink} bold>
            {av.driver_name}
          </T>
          {av.driver_phone ? <Tel n={av.driver_phone} /> : null}
        </View>
      ) : null,
    },
  ];
  if (gps)
    cells.push({
      k: 'Last GPS',
      v: (
        <Pressable onPress={() => Linking.openURL('https://www.google.com/maps?q=' + gps.lat + ',' + gps.lng).catch(() => {})} accessibilityRole="link" hitSlop={8}>
          <Text style={{ fontFamily: w[700], fontSize: 13.8, color: x.link }}>{Number(gps.lat).toFixed(3) + ', ' + Number(gps.lng).toFixed(3) + ' · ' + ago(gps.at)}</Text>
        </Pressable>
      ),
    });
  return (
    <Note tone="avail">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <NoteHead icon="pin" color={x.link}>
            {'Availability' + (av.updated_at ? ' · updated ' + ago(av.updated_at) + by : ' · NOT SET')}
          </NoteHead>
        </View>
        {rulesMode(feed) === 'enforce' ? (
          <Text style={{ maxWidth: 150, fontFamily: w[400], fontSize: 12.3, color: x.ink3 }}>Carrier posts this — ask in the thread</Text>
        ) : (
          <CpBtn title={av.updated_at ? 'Update' : 'Set availability'} size="sm" fit onPress={onEdit} />
        )}
      </View>
      <FillGridPlain cells={cells} />
      {av.note ? <T tone={x.ink3}>{av.note}</T> : null}
      {av.updated_by_role === 'carrier' && av.driver_name ? (
        <Text style={{ fontFamily: w[400], fontSize: 12.3, color: x.ink3 }}>The carrier set the driver — ask in the thread before changing it.</Text>
      ) : null}
    </Note>
  );
}
/** a grid with no work-sheet cells (the availability line is never part of the carrier file) */
function FillGridPlain({ cells }: { cells: Cell[] }) {
  return <FillGrid cells={cells} tbl="truck" truckId="__none__" live={{ sh: undefined, patch: () => {}, reload: () => {} }} />;
}

/** "Update availability" — sends only what changed (the server keeps the rest and refuses driver overwrites) */
function AvailEdit({ t, load, onClose }: { t: Truck; load: () => Promise<void>; onClose: () => void }) {
  const { x } = useWx();
  const av = t.availability || {};
  const s0 = (k: string) => (av[k] == null ? '' : String(av[k]));
  const [st, setSt] = useState(av.status || 'empty');
  const [eloc, setEloc] = useState(s0('empty_location'));
  const [ezip, setEzip] = useState(s0('empty_zip'));
  const [eat, setEat] = useState(dtET(av.empty_at));
  const [home, setHome] = useState(dtET(av.must_be_home_by));
  const [hloc, setHloc] = useState(s0('home_location'));
  const [hos, setHos] = useState(s0('hos_drive_left_h'));
  const [dn, setDn] = useState(s0('driver_name'));
  const [dp, setDp] = useState(s0('driver_phone'));
  const [owd, setOwd] = useState(av.overnight_weekdays !== false);
  const [owe, setOwe] = useState(av.overnight_weekends === true);
  const [note, setNote] = useState(s0('note'));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      const next: Record<string, unknown> = {
        status: st,
        empty_location: eloc,
        empty_zip: ezip,
        empty_at: fromET(eat),
        must_be_home_by: fromET(home),
        home_location: hloc,
        overnight_weekdays: owd,
        overnight_weekends: owe,
        hos_drive_left_h: hos === '' ? null : Number(hos),
        driver_name: dn,
        driver_phone: dp,
        note,
      };
      const norm = (k: string, v: any) => {
        if (v == null || v === '') return k === 'overnight_weekdays' ? 'true' : k === 'overnight_weekends' ? 'false' : '';
        if (k === 'empty_at' || k === 'must_be_home_by') {
          const d0 = new Date(v);
          return isNaN(+d0) ? '' : d0.toISOString().slice(0, 16);
        }
        return String(v);
      };
      const p: Record<string, unknown> = {};
      for (const k of Object.keys(next)) if (norm(k, av[k]) !== norm(k, next[k])) p[k] = next[k];
      if (!Object.keys(p).length) p.status = st; // nothing changed → just re-confirm today's line (bumps updated_at)
      const r = await setAvailability(t.id, p);
      if (r && r.error) throw new Error(r.error);
      toast(r && r.warning ? 'Saved — ' + r.warning : 'Availability saved', r && r.warning ? 'urgent' : 'success');
      await load();
      onClose();
    } catch (e) {
      setErr((e as Error).message || String(e));
      setBusy(false);
    }
  };
  return (
    <Note tone="avail">
      <NoteHead icon="pin" color={x.link}>
        Update availability
      </NoteHead>
      <View style={{ gap: 10, marginTop: 6 }}>
        <Lbl k="Status">
          <Select title="Status" value={st} options={['empty', 'loaded', 'off', 'maintenance'].map((v) => [v, v.toUpperCase()] as [string, string])} onChange={setSt} />
        </Lbl>
        <Lbl k="Empty at (City, ST)">
          <Field value={eloc} onChangeText={setEloc} autoCapitalize="words" />
        </Lbl>
        <Lbl k="ZIP">
          <Field value={ezip} onChangeText={setEzip} keyboardType="number-pad" maxLength={10} />
        </Lbl>
        <Lbl k="Empty from (ET)">
          <EtField value={eat} onChange={setEat} label="Empty from" />
        </Lbl>
        <Lbl k="Must be home by (ET)">
          <EtField value={home} onChange={setHome} label="Must be home by" />
        </Lbl>
        <Lbl k="Home location">
          <Field value={hloc} onChangeText={setHloc} />
        </Lbl>
        <Lbl k="HOS drive hours left (0–14)">
          <Field value={hos} onChangeText={setHos} keyboardType="decimal-pad" />
        </Lbl>
        <Lbl k="Driver name">
          <Field value={dn} onChangeText={setDn} autoCapitalize="words" />
        </Lbl>
        <Lbl k="Driver phone">
          <Field value={dp} onChangeText={setDp} keyboardType="phone-pad" />
        </Lbl>
        <View>
          <Check on={owd} onChange={setOwd} label="Overnight OK on weekdays" />
          <Check on={owe} onChange={setOwe} label="Overnight OK on weekends" />
        </View>
        <Lbl k="Note for LoadBoot / carrier">
          <Field value={note} onChangeText={setNote} multiline style={{ height: undefined, minHeight: 64, textAlignVertical: 'top', paddingTop: 12 }} />
        </Lbl>
        {err ? <Text style={{ fontFamily: w[700], fontSize: 13, color: x.danger }}>{err}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <CpBtn title="Cancel" ghost onPress={onClose} style={{ flex: 1 }} />
          <CpBtn title="Save" busy={busy} disabled={busy} onPress={save} style={{ flex: 1 }} />
        </View>
      </View>
    </Note>
  );
}
function Lbl({ k, children }: { k: string; children: ReactNode }) {
  const { p } = useAx();
  return (
    <View style={{ gap: 5 }}>
      <Text style={{ fontFamily: w[700], fontSize: 12.8, color: p.label }}>{k}</Text>
      {children}
    </View>
  );
}

/**
 * <input type="datetime-local"> holding US Eastern wall-clock time ("YYYY-MM-DDTHH:MM", see dtET/fromET): the phone's
 * own day + time pickers. The picker works in the phone's zone, so its wall clock is read as the ET wall clock.
 */
function EtField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const { p } = useAx();
  const [ios, setIos] = useState(false);
  const z = (n: number) => String(n).padStart(2, '0');
  const toDate = (s: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s);
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : new Date();
  };
  const toStr = (d: Date) => d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes());
  if (Platform.OS === 'web') return <Field value={value} onChangeText={onChange} placeholder="YYYY-MM-DDTHH:MM" />;
  const open = () => {
    if (Platform.OS !== 'android') return setIos(!ios);
    DateTimePickerAndroid.open({
      value: toDate(value),
      mode: 'date',
      onValueChange: (_e, day) => {
        DateTimePickerAndroid.open({ value: day, mode: 'time', onValueChange: (_e2, at) => onChange(toStr(at)) });
      },
    });
  };
  const shown = value
    ? toDate(value).toLocaleString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET'
    : 'mm/dd/yyyy, --:-- --';
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label + ', US Eastern time'}
        onPress={open}
        style={{
          height: 46,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          borderWidth: 1,
          borderColor: p.fieldLine,
          borderRadius: 11,
          paddingHorizontal: 12,
          backgroundColor: p.field,
        }}
      >
        <Text style={{ flex: 1, fontFamily: w[400], fontSize: 14.72, color: value ? p.fieldInk : p.placeholder }}>{shown}</Text>
        {value ? (
          <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel={'Clear ' + label} hitSlop={10} style={{ padding: 4 }}>
            <Ic name="x" size={15} color={p.fieldInk} />
          </Pressable>
        ) : (
          <Ic name="clock" size={15} color={p.placeholder} />
        )}
      </Pressable>
      {ios ? <DateTimePicker value={toDate(value)} mode="datetime" display="inline" onValueChange={(_e, d) => onChange(toStr(d))} /> : null}
    </View>
  );
}
