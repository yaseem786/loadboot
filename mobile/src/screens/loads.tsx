// Load Board — a native copy of loadLoads() and showLoadDetail() in app/carrier/app.js (:4528, :5590).
// Same server calls, same cards, same words. The posting form is in ./post-truck.tsx; the broker-packet
// preview, the stops sheet and the dispatcher-posted-load actions are in ./loads-extra.tsx; the "within N mi"
// search uses lib/us-geo.ts. The decision engine (buildAdvisor :5227) is never shown on the web — dead code — so it is not here.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Linking, Pressable, RefreshControl, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { CpBtn, CpCard, Grad, Icon, money, Pill, RowS, RowT } from '@/components/cp';
import { tourRefFor } from '@/components/tour';
import { openTruckForm } from '@/lib/fleet-forms';
import { Chip, Field, KV, Row, Select, Sheet } from '@/components/cpx';
import { toast } from '@/components/toast';
import { AvailabilityCard } from '@/screens/dash/availability';
import { BrokerPacketSheet, DispActions, DispBadge, DispBlock, DispCountdown, dispSeen, StopsSheet } from '@/screens/loads-extra';
import { onPosted, openPostingForm, openQuickPost } from '@/screens/post-truck';
import { factorAsk } from '@/lib/factor-ask';
import { rpc, useCarrier } from '@/lib/carrier';
import { DeepScroll } from '@/lib/deep';
import { hydrate, peekRpc, rpcCached } from '@/lib/rcache';
import { FadeIn, SkelCard } from '@/components/skeleton';
import {
  ageMin, ageTxt, altEq, applyFilters, dimsTxt, dispPost, expired, feas, feasChips, fillDeadhead, live, NO_FILTERS, readJson, readPos, rnd, setLivePos, sortRows, sourceBlocked,
  sourceNotice, sourceProvider, stOf, trailerFt, tripCombos, writeJson, type Filters, type Load,
} from '@/lib/loadboard';
import { tones, useCp, w } from '@/theme/cp';

const PAGE = 50;
const soft = <T,>(pr: Promise<T>, fallback: T) => pr.catch(() => fallback);
// alert() on the web portal is a toast (:367); a failure is 'urgent', everything else 'success'
const say = (title: string, msg: string) => toast(msg, !title || /fail/i.test(title) ? 'urgent' : title === 'Declined' || title === 'Not available' ? 'info' : 'success', title || undefined);

type Data = {
  dp: Record<string, any> | null; cap: any; offers: any[]; postings: any[]; rows: Load[]; more: boolean; gate: any;
  hazVerified: boolean; fleetEq: string[] | null; prefsOk: boolean; fleetOk: boolean; compOk: boolean;
};

async function fetchBoard(): Promise<Data> {
  rpc('cc_scan_truck_matches').catch(() => {}); // silent background scan for new matches (:4711)
  const raw = await Promise.all(BOARD_READS.map(([n, a, d]) => soft(rpcCached(n, a), d)));
  return shapeBoard(raw);
}
// the board's reads (name, args, what a failed read counts as) — kept by lib/rcache so the tab opens filled
const BOARD_READS: [string, Record<string, unknown> | undefined, unknown][] = [
  ['cc_get_dispatch_prefs', undefined, null], ['cc_my_capacity', undefined, null], ['cc_carrier_offers', { p_limit: 50 }, []], ['cc_my_truck_postings', undefined, []],
  ['cc_my_onboarding_packet', undefined, null], ['cc_pocket_available_loads', { p_limit: PAGE, p_offset: 0 }, []], ['cc_fleet_maintenance', undefined, undefined],
  ['cc_my_account_health', { p_org: null }, null], ['carrier_availability_gate', undefined, null],
];
/** the board from the kept answers alone; null until every read has one */
function keptBoard(): Data | null {
  const raw = BOARD_READS.map(([n, a]) => peekRpc(n, a));
  if (raw.some((v, i) => v === undefined && i !== 6)) return null;
  return shapeBoard(raw);
}
function shapeBoard(raw: any[]): Data {
  const [dp, cap, offersRaw, postings, pk, rows, fm, ah, gate] = raw as [any, any, any[], any[], any, Load[], any, any, any];
  const now = Date.now();
  const offers = (offersRaw || []).filter((o) => (o.status === 'sent' || o.status === 'viewed') && (!o.expiry_at || new Date(o.expiry_at).getTime() > now));
  const haz = ((pk && pk.items) || []).filter((x: any) => /^hazmat/i.test(String(x.key || '')));
  const tr = fm === undefined ? null : (fm && (fm.trucks || fm.rows)) || fm || [];
  return {
    dp, cap, offers, postings: postings || [], rows: rows || [], more: (rows || []).length >= PAGE, gate,
    hazVerified: haz.length > 0 && haz.every((x: any) => ['verified', 'valid', 'approved'].indexOf(String(x.status || '').toLowerCase()) >= 0),
    fleetEq: Array.isArray(tr) ? tr.map((t: any) => String(t.equipment || '').trim().toLowerCase()).filter(Boolean) : null,
    prefsOk: !!(dp && dp.min_rpm && (dp.preferred_equipment || []).length && (dp.preferred_lanes || []).length && dp.home_base),
    fleetOk: Array.isArray(tr) ? tr.length > 0 : true,
    compOk: !((ah && ah.holds) || []).some((x: any) => x.kind === 'compliance'),   // bl_health_0711: the engine's compliance hold
  };
}

const data0Offers = () => {
  const k = keptBoard();
  return !!(k && k.offers.length);
};

type SheetState =
  | { k: 'detail'; id: string }
  | { k: 'book'; l: Load }
  | { k: 'counter'; l: Load }
  | { k: 'decline'; o: any }
  | { k: 'trip' }
  | { k: 'info'; title: string; emoji?: string; head?: string; body: string; body2?: string; ok?: string; cta?: [label: string, tab: string]; foot?: string }
  | null;

const RADII: [string, string][] = [['', 'Exact text'], ['25', 'Within 25 mi'], ['50', 'Within 50 mi'], ['100', 'Within 100 mi'], ['150', 'Within 150 mi'], ['250', 'Within 250 mi']];

export default function Loads() {
  const { p, x } = useCp();
  const { ov, go, refreshUnread } = useCarrier();
  const [data, setData] = useState<Data | null>(() => keptBoard());
  const [gps, setGps] = useState<'wait' | 'on' | 'off'>('wait');
  const [which, setWhich] = useState<'req' | 'av'>(() => (data0Offers() ? 'req' : 'av'));
  const [sheet, setSheet] = useState<SheetState>(null);
  const [pulling, setPulling] = useState(false);
  const [tick, bump] = useState(0);
  const [f, setF] = useState<Filters>(NO_FILTERS);
  const [fOpen, setFOpen] = useState(false);
  const [sort, setSort] = useState('newest');
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [favOnly, setFavOnly] = useState(false);
  const [dispOnly, setDispOnly] = useState(false);
  const [asked, setAsked] = useState<Record<string, 'req' | 'counter'>>({});
  const [moreBusy, setMoreBusy] = useState<'' | 'busy' | 'fail'>('');
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const load = useCallback(async (ask = false) => {
    // the board draws after 1.2 s at most; a position that lands later fills the deadhead chips in place (:4531)
    const posP = readPos(ask).then((pos) => {
      setLivePos(pos);
      if (alive.current) setGps(pos ? 'on' : 'off');
      return pos;
    });
    const d = await fetchBoard();
    await Promise.race([posP, new Promise((r) => setTimeout(r, 1200))]);
    if (!alive.current) return;
    setData(d);
    if (d.offers.length) setWhich('req');
    posP.then(() => fillDeadhead(d.rows)).then((any) => any && alive.current && bump((n) => n + 1));
    refreshUnread();
  }, [refreshUnread]);

  useEffect(() => {
    hydrate().then(() => alive.current && setData((cur) => cur ?? keptBoard()));
    queueMicrotask(() => load());
    readJson<string[]>('lb_fav_loads', []).then((a) => alive.current && setFavs(new Set(a.map(String))));
    readJson<Partial<Filters> | null>('lb_lb_filters', null).then((s) => {
      if (!alive.current || !s || ![s.o, s.d, s.e, s.r, s.m, s.s, s.tl].some(Boolean)) return;
      setF({ ...NO_FILTERS, ...s });
      setFOpen(true);
    });
    readJson<string>('lb_lb_sort', 'newest').then((s) => alive.current && s && setSort(s));
    return onPosted(() => load());
  }, [load]);

  const setFilter = (patch: Partial<Filters>) => setF((cur) => {
    const next = { ...cur, ...patch };
    writeJson('lb_lb_filters', next);
    return next;
  });
  const toggleFav = (id: string) => setFavs((cur) => {
    const next = new Set(cur);
    if (next.has(id)) next.delete(id); else next.add(id);
    writeJson('lb_fav_loads', Array.from(next).slice(-200));
    return next;
  });

  const redraw = useCallback(() => bump((n) => n + 1), []);
  const { shown, radHint } = useMemo(
    () => {
      if (!data) return { shown: [] as Load[], radHint: '' };
      const fl = applyFilters(data.rows, f, favOnly, favs, redraw);
      return { shown: sortRows(fl.rows, sort).filter((l) => !dispOnly || dispPost(l)), radHint: fl.hint };
    },
    // live.dh (sortRows) and the looked-up places (applyFilters) are read inside; `bump` redraws when they fill
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, f, favOnly, favs, sort, dispOnly, tick],
  );

  if (!data)
    return (
      <View style={{ flex: 1, paddingTop: 16, paddingHorizontal: 14, gap: 14 }}>
        <SkelCard lines={1} tall={44} />
        <SkelCard lines={2} />
        <SkelCard lines={3} tall={60} />
        <SkelCard lines={3} tall={60} />
      </View>
    );

  const reload = () => load();
  // "🔔 Alert me" (bl_board_0459): the filters become a truck posting — only 'City, ST' / 'ST' text carries over as a place
  const alertMe = () => {
    const cityRe = /^[^,]+,\s*[A-Za-z]{2}$/, o = f.o.trim(), dd = f.d.trim();
    openPostingForm(null, 'empty', { origin: cityRe.test(o) ? o : '', radius: f.or || '', dest: cityRe.test(dd) || /^[A-Za-z]{2}$/.test(dd) ? dd : '', equipment: f.e.trim(), min_rpm: f.r || '' });
  };
  const loadMore = async () => {
    setMoreBusy('busy');
    const nx = await soft(rpc<Load[] | null>('cc_pocket_available_loads', { p_limit: PAGE, p_offset: data.rows.length }), null);
    if (!alive.current) return;
    if (!Array.isArray(nx)) return setMoreBusy('fail');
    const seen = new Set(data.rows.map((r) => String(r.id)));
    const rows = data.rows.concat(nx.filter((r) => !seen.has(String(r.id))));
    setData({ ...data, rows, more: nx.length >= PAGE });
    setMoreBusy('');
    fillDeadhead(rows, true).then((any) => any && alive.current && bump((n) => n + 1));
  };

  /** the checks that run before a booking request may leave (:5088-5150); true = show the request sheet */
  const mayBook = async (l: Load): Promise<boolean> => {
    if (!live.pos) {
      const pos = await readPos(true);
      setLivePos(pos);
      setGps(pos ? 'on' : 'off');
      if (pos) fillDeadhead(data.rows).then(() => alive.current && bump((n) => n + 1));
      else {
        setSheet({ k: 'info', title: '📍 Location required to book', emoji: '📍', head: 'Turn on location to send a booking request', body: 'Brokers see your live deadhead with every request, and your GPS arrive/depart stamps are the proof that gets detention PAID. Blocked it by mistake? Open your phone’s Settings → Apps → LoadBoot → Permissions → Location → Allow, then try again.', ok: 'settings' });
        return false;
      }
    }
    if (!ov.compliance_ok) {
      setSheet({ k: 'info', title: 'Verify your account first', emoji: '🛡', head: 'One step before you can book', body: 'Brokers only see booking requests from verified carriers. Upload your MC/DOT authority, insurance (COI) and W-9 — our team verifies fast.', cta: ['Finish onboarding →', 'onboarding'], foot: 'Already uploaded? Verification is usually quick — check back soon.' });
      return false;
    }
    if (l.hazmat && !data.hazVerified) {
      setSheet({ k: 'info', title: 'Hazmat certificate required', emoji: '☣️', head: 'This is a HAZMAT load', body: 'Your hazmat certificate is not verified yet. If you want to haul hazmat freight, upload your hazmat certificate / permit — once verified, hazmat loads unlock automatically.', cta: ['Upload hazmat certificate →', 'account'], foot: 'Non-hazmat loads are not affected.' });
      return false;
    }
    const eqNeed = [String(l.equipment || '').trim()].concat(altEq(l)).filter(Boolean).join(' or ');
    const fleetEq = data.fleetEq;
    if (eqNeed && fleetEq && fleetEq.length && ![l.equipment].concat(altEq(l)).some((e) => e && fleetEq.indexOf(String(e).trim().toLowerCase()) >= 0)) {
      setSheet({ k: 'info', title: '🚛 ' + eqNeed + ' equipment required', emoji: '🚛', head: 'This load is for ' + eqNeed + ' equipment', body: 'Your fleet doesn’t have a ' + eqNeed + ' on file — brokers match and pay by equipment, so this one can’t be requested. If you run a ' + eqNeed + ', add the truck and loads like this unlock automatically.', cta: ['➕ Add your ' + eqNeed + ' truck → Fleet', 'fleet'], foot: 'Your fleet today: ' + (fleetEq.map((e) => e.replace(/\b\w/g, (c) => c.toUpperCase())).join(', ') || '—') });
      return false;
    }
    if (sourceBlocked(l)) {
      setSheet({ k: 'info', title: '⚠ Not bookable yet', emoji: '⏳', head: 'This load came from ' + sourceProvider(l), body: 'The brokerage that posted it has not completed LoadBoot verification yet — we have not confirmed their authority, insurance or bond. We will not let you commit a truck to freight we cannot stand behind.', foot: 'We are chasing their paperwork. The moment it clears, this load becomes bookable on its own and you will see it here — nothing for you to do.' });
      return false;
    }
    if (expired(l)) {
      setSheet({ k: 'info', title: '⏰ This load has expired', body: 'Its pickup time has already passed. The broker must update the pickup schedule before it can be booked — it stays on the board as EXPIRED until they do. You can’t request it right now.' });
      return false;
    }
    const fz = feas(l, data.dp);
    if (fz.have && (!fz.delOk || !fz.puOk)) {
      setSheet({
        k: 'info', title: !fz.delOk ? '⚠ You can’t deliver this on time' : '⚠ You can’t reach pickup in time',
        body: !fz.delOk
          ? 'From where you are now, running ' + (fz.team ? 'team (nonstop)' : 'solo (with HOS breaks)') + ' it takes ~' + rnd(fz.delEtaH) + 'h to reach pickup and deliver — but only ~' + rnd(Math.max(fz.delHoursTo || 0, 0)) + 'h remain before the delivery appointment. You would deliver LATE.'
          : 'It takes ~' + rnd(fz.puEtaH) + 'h to reach pickup but only ~' + rnd(Math.max(fz.puHoursTo || 0, 0)) + 'h remain before the pickup window — you’d be late to pickup.',
        body2: !fz.team && !fz.delOk && fz.teamDelOk ? 'A TEAM (nonstop) could make it — solo cannot. Run this only if you have a co-driver.' : undefined,
        foot: 'Booking is blocked to protect your on-time score. Pick a load you can run on time.',
      });
      return false;
    }
    return true;
  };
  const onBook = async (l: Load) => { if (await mayBook(l)) setSheet({ k: 'book', l }); };
  const onCounter = async (l: Load) => {
    if (!ov.compliance_ok || (l.hazmat && !data.hazVerified)) return onBook(l);
    if (!live.pos && !(await mayBook(l))) return;
    setSheet({ k: 'counter', l });
  };

  const cap = data.cap;
  const tabBtn = (id: 'req' | 'av', label: string) => (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: which === id }}
      onPress={() => setWhich(id)}
      style={[{ flex: 1, borderRadius: 12, padding: 12, alignItems: 'center' }, which === id && { backgroundColor: '#0883F7', boxShadow: '0px 4px 14px rgba(8,131,247,0.35)' }]}>
      <Text style={{ fontFamily: w[800], fontSize: 14.72, color: which === id ? '#FFFFFF' : p.sub }}>{label}</Text>
    </Pressable>
  );

  return (
    <FadeIn style={{ flex: 1 }}>
      <DeepScroll
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 14, paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={pulling} tintColor="#0883F7" colors={['#0883F7']} onRefresh={async () => { setPulling(true); await load(); setPulling(false); }} />}>
        {gps === 'off' ? (
          <CpCard style={{ marginBottom: 12, borderLeftWidth: 4, borderLeftColor: '#0883F7', gap: 10 }}>
            <View>
              <RowT>📍 Turn on location to see your real deadhead</RowT>
              <RowS>Browse freely — with location ON, every load shows true road miles from your truck to pickup. GPS is required when you book (it powers your detention pay proof).</RowS>
            </View>
            <CpBtn size="sm" title="Enable location" onPress={() => load(true)} />
          </CpCard>
        ) : null}
        {cap && cap.at_capacity ? (
          <CpCard style={{ marginBottom: 12, borderLeftWidth: 4, borderLeftColor: '#f59e0b' }}>
            <RowT>{'🚚 All your trucks are booked (' + cap.active_trips + '/' + cap.capacity + ')'}</RowT>
            <RowS style={{ marginTop: 4 }}>You can book another load only when a truck frees up. Add another truck to book more loads at the same time — each truck runs its own load with its own driver.</RowS>
            <CpBtn size="sm" title="+ Add a truck to book more" onPress={() => go('fleet')} style={{ marginTop: 8 }} />
          </CpCard>
        ) : null}
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 6, backgroundColor: p.x.panel ?? 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: p.line, borderRadius: 14, padding: 5, marginBottom: 12 }}>
          {tabBtn('req', '📨 Requests' + (data.offers.length ? ' (' + data.offers.length + ')' : ''))}
          {tabBtn('av', '🌐 Available loads')}
        </View>

        {which === 'req' ? (
          <Requests offers={data.offers} dp={data.dp} onDetail={(id) => setSheet({ k: 'detail', id })} onDecline={(o) => setSheet({ k: 'decline', o })} onAccepted={() => go('trips')} />
        ) : (
          <View>
            <Gate gate={data.gate} onFleet={() => openTruckForm(null)} />
            <AvailabilityCard variant="board" onChanged={reload} onPost={(k, tr) => openPostingForm(null, k, tr ? { truck_id: tr } : null)}
              onReactivate={() => { const pz = data.postings.find((r) => r.status === 'paused'); if (pz) openPostingForm(pz); else openPostingForm(null, 'empty'); }} />
            {/* with nothing posted, the availability card above already asks for the post: one card, not two */}
            {data.postings.length ? <TruckCard postings={data.postings} reload={reload} /> : null}
            {data.rows.length ? (
              <CpCard tour="loads-filters" style={{ marginBottom: 12, paddingVertical: 10, paddingHorizontal: 14 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                  <GhostSm onPress={() => setFOpen(!fOpen)}>
                    {fOpen ? '⚙ Filters ▴' : '⚙ Filters ▾'}
                    {[f.o, f.d, f.e, f.tl, f.r, f.m, f.s].filter((v) => (v || '').trim()).length ? '  ' + [f.o, f.d, f.e, f.tl, f.r, f.m, f.s].filter((v) => (v || '').trim()).length + ' active' : ''}
                  </GhostSm>
                  <GhostSm onPress={() => setFavOnly(!favOnly)} tint={favOnly ? '#f59e0b' : undefined}>★ Saved</GhostSm>
                  {data.rows.some(dispPost) ? (
                    <GhostSm onPress={() => setDispOnly(!dispOnly)} tint={x('warn', '#FC5305')} line="rgba(252,83,5,0.6)" fill={dispOnly ? 'rgba(252,83,5,0.18)' : undefined}>{'📋 From my dispatcher (' + data.rows.filter(dispPost).length + ')'}</GhostSm>
                  ) : null}
                  <GhostSm onPress={() => setSheet({ k: 'trip' })}>🔗 Trip Builder</GhostSm>
                  <GhostSm onPress={alertMe}>🔔 Alert me</GhostSm>
                  <Select title="Sort the board" value={sort} onChange={(v) => { setSort(v); writeJson('lb_lb_sort', v); }} style={{ width: 170 }}
                    options={[['newest', 'Sort: newest'], ['rate', 'Highest pay'], ['rpm', 'Highest $/mi'], ['deadhead', 'Shortest deadhead'], ['pickup', 'Earliest pickup']]} />
                </View>
                {fOpen ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 }}>
                    <Field placeholder="Origin (city, ST or ZIP)" value={f.o} onChangeText={(v) => setFilter({ o: v })} style={{ width: '100%' }} />
                    <Select title="Search around the origin" value={f.or} onChange={(v) => setFilter({ or: v })} style={{ width: 150 }} options={RADII} />
                    <Field placeholder="Destination" value={f.d} onChangeText={(v) => setFilter({ d: v })} style={{ width: '100%' }} />
                    <Select title="Search around the destination" value={f.dr} onChange={(v) => setFilter({ dr: v })} style={{ width: 150 }} options={RADII} />
                    <Field placeholder="Equipment" value={f.e} onChangeText={(v) => setFilter({ e: v })} style={{ width: '100%' }} />
                    <Select title="My trailer length" value={f.tl} onChange={(v) => setFilter({ tl: v })} style={{ width: 150 }}
                      options={[['', 'Trailer: any'], ['53', 'My trailer 53 ft'], ['48', 'My trailer 48 ft'], ['40', 'My trailer 40 ft'], ['35', 'My trailer 35 ft'], ['30', 'My trailer 30 ft'], ['26', 'My truck 26 ft'], ['24', 'My truck 24 ft'], ['20', 'My truck 20 ft'], ['16', 'My truck 16 ft'], ['14', 'My van 14 ft'], ['12', 'My van 12 ft'], ['10', 'My van 10 ft']]} />
                    <Select title="Load size" value={f.s} onChange={(v) => setFilter({ s: v })} style={{ width: 150 }} options={[['', 'Size: all'], ['full', 'Full (FTL)'], ['partial', 'Partial (LTL)']]} />
                    <Field placeholder="Min $/mi" keyboardType="decimal-pad" value={f.r} onChangeText={(v) => setFilter({ r: v })} style={{ width: 110 }} />
                    <Field placeholder="Min $" keyboardType="number-pad" value={f.m} onChangeText={(v) => setFilter({ m: v })} style={{ width: 110 }} />
                    <CpBtn size="sm" title="Apply" onPress={() => bump((n) => n + 1)} />
                    <CpBtn size="sm" ghost title="Clear" onPress={() => setFilter(NO_FILTERS)} />
                    {radHint ? <Text style={{ width: '100%', fontFamily: w[400], fontSize: 12.8, lineHeight: 19, color: p.ink3 }}>{radHint}</Text> : null}
                  </View>
                ) : null}
              </CpCard>
            ) : null}
            {!data.prefsOk || !data.compOk || !data.fleetOk ? <SetupCard prefsOk={data.prefsOk} compOk={data.compOk} fleetOk={data.fleetOk} go={go} /> : null}
            {!data.rows.length ? (
              <CpCard tour="loads-empty" style={{ alignItems: 'center', paddingVertical: 34, paddingHorizontal: 22 }}>
                <Text style={{ fontSize: 46, lineHeight: 52 }}>🛰</Text>
                <RowT style={{ fontSize: 18.4, marginTop: 12, marginBottom: 6, textAlign: 'center' }}>Your dispatcher is out hunting freight for you</RowT>
                <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 21.76, color: p.ink2, textAlign: 'center' }}>
                  LoadBoot is not a wall of 10,000 stale reposts — every load that appears here is real, verified, and gone the second it books. Freight lands from broker partners and direct shippers; the moment one matches your lanes and equipment you get an instant alert.
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 16 }}>
                  <CpBtn size="sm" title={data.dp && (data.dp.min_rpm || (data.dp.preferred_equipment || []).length || (data.dp.preferred_lanes || []).length) ? '🎯 Tune your lanes & rate' : '🎯 Tell us your lanes & rate'} onPress={() => go('account')} />
                  <CpBtn size="sm" ghost title="📈 Market rates" onPress={() => go('rates')} />
                  <CpBtn size="sm" ghost title="🚛 Add your truck" onPress={() => go('fleet')} />
                </View>
                <RowS style={{ marginTop: 14, textAlign: 'center' }}>⬆ Post your availability above — matching loads auto-alert you, and your dispatcher sees exactly where you free up next.</RowS>
              </CpCard>
            ) : (
              <View ref={tourRefFor('loads-list')} collapsable={false} style={{ gap: 14 }}>
                {shown.map((l) => (
                  <LoadCard key={String(l.id)} l={l} dp={data.dp} onGone={() => setData((cur) => (cur ? { ...cur, rows: cur.rows.filter((r) => r.id !== l.id) } : cur))} fav={favs.has(String(l.id))} onFav={() => toggleFav(String(l.id))} asked={asked[String(l.id)]}
                    onBook={() => onBook(l)} onCounter={() => onCounter(l)} onDetail={() => setSheet({ k: 'detail', id: String(l.id) })} />
                ))}
                {!shown.length ? <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: p.ink2 }}>No loads match your filters.</Text> : null}
                {data.more ? <CpBtn size="sm" ghost disabled={moreBusy === 'busy'} title={moreBusy === 'busy' ? 'Loading…' : moreBusy === 'fail' ? 'Could not load more — tap to retry' : 'Load more loads'} onPress={loadMore} style={{ alignSelf: 'center' }} /> : null}
              </View>
            )}
          </View>
        )}
      </DeepScroll>

      {sheet?.k === 'detail' ? <DetailSheet id={sheet.id} onClose={() => setSheet(null)} onChanged={() => setTimeout(() => load(), 1500)} /> : null}
      {sheet?.k === 'book' ? <BookSheet l={sheet.l} dp={data.dp} onClose={() => setSheet(null)} onSent={() => { setAsked((a) => ({ ...a, [String(sheet.l.id)]: 'req' })); setSheet(null); say('🎯 Requested', 'Request sent — pending broker approval. You’ll be notified the moment they respond.'); }} /> : null}
      {sheet?.k === 'counter' ? <CounterSheet l={sheet.l} onClose={() => setSheet(null)} onSent={() => { setAsked((a) => ({ ...a, [String(sheet.l.id)]: 'counter' })); setSheet(null); }} /> : null}
      {sheet?.k === 'decline' ? <DeclineSheet o={sheet.o} onClose={() => setSheet(null)} onDone={() => { setSheet(null); setData({ ...data, offers: data.offers.filter((x) => x.id !== sheet.o.id) }); say('Declined', 'Request declined.'); }} /> : null}
      {sheet?.k === 'trip' ? <TripSheet rows={data.rows} onClose={() => setSheet(null)} onDetail={(id) => setSheet({ k: 'detail', id })} /> : null}
      {sheet?.k === 'info' ? (
        <Sheet title={sheet.title} onClose={() => setSheet(null)}>
          <View style={{ alignItems: sheet.emoji ? 'center' : 'flex-start', paddingVertical: sheet.emoji ? 6 : 0 }}>
            {sheet.emoji ? <Text style={{ fontSize: 44, lineHeight: 50 }}>{sheet.emoji}</Text> : null}
            {sheet.head ? <RowT style={{ fontSize: 16.8, marginTop: 10, marginBottom: 6, textAlign: 'center' }}>{sheet.head}</RowT> : null}
            <RowS style={sheet.emoji ? { textAlign: 'center', maxWidth: 380 } : undefined}>{sheet.body}</RowS>
            {sheet.body2 ? <RowS style={{ marginTop: 6, color: '#16a34a', fontFamily: w[700] }}>{sheet.body2}</RowS> : null}
            {sheet.cta ? <CpBtn title={sheet.cta[0]} onPress={() => { const t = sheet.cta![1]; setSheet(null); go(t); }} style={{ marginTop: 16, alignSelf: 'center' }} /> : null}
            {sheet.ok === 'settings' ? <CpBtn title="Open phone settings" onPress={() => { Linking.openSettings().catch(() => {}); }} style={{ marginTop: 16, alignSelf: 'center' }} /> : null}
            {sheet.foot ? <RowS style={{ marginTop: 10, color: p.ink3, textAlign: sheet.emoji ? 'center' : 'left' }}>{sheet.foot}</RowS> : null}
          </View>
        </Sheet>
      ) : null}
    </FadeIn>
  );
}

/** .cp-btn.cp-btn-sm.ghost with an optional tint (the Saved / dispatcher chips colour themselves when on) */
function GhostSm({ children, onPress, tint, line, fill, size, style }: { children: ReactNode; onPress: () => void; tint?: string; line?: string; fill?: string; size?: number; style?: StyleProp<ViewStyle> }) {
  const { p } = useCp();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [{ minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: line ?? tint ?? p.ghostLine, backgroundColor: fill ?? p.ghost, paddingVertical: 8, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.9 : 1 }, style]}>
      <Text style={{ fontFamily: w[700], fontSize: size ?? 13.44, color: tint ?? p.ghostInk }}>{children}</Text>
    </Pressable>
  );
}

/** carrier-with-a-dispatcher availability gate (paintGateL :4741) */
function Gate({ gate: g, onFleet }: { gate: any; onFleet: () => void }) {
  const { p } = useCp();
  if (!g || !g.assigned || g.fresh) return null;
  const red = !!g.blocked && g.reason !== 'no_trucks';
  const box: ViewStyle = { marginBottom: 12, borderColor: red ? '#ef4444' : '#f59e0b' };
  const tint = <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: red ? 'rgba(239,68,68,0.08)' : 'rgba(245,158,11,0.08)' }} />;
  const head = (t: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icon name="truck" size={15} color={p.ink} />
      <RowT style={{ flex: 1 }}>{t}</RowT>
    </View>
  );
  if (g.reason === 'no_trucks')
    return (
      <CpCard style={box}>
        {tint}
        {head('Add your truck first')}
        <RowS style={{ marginTop: 4, marginBottom: 10 }}>Your dispatcher works only trucks you have marked available, and there is no truck on your account yet. Add it once — then post its availability.</RowS>
        <CpBtn title="+ Add a truck" onPress={onFleet} />
      </CpCard>
    );
  const last = g.last_label === 'never' ? 'You have not posted availability yet' : 'Your last post was ' + g.last_label + ' — older than ' + (g.days || 7) + ' days';
  return (
    <CpCard style={box}>
      {tint}
      {head(g.blocked ? 'You can’t see loads until you post your availability' : 'Your dispatcher hunts loads by your availability — post today’s')}
      <RowS style={{ marginTop: 4, marginBottom: 10 }}>{last + '. Your dispatcher works only trucks you have marked available' + (g.blocked ? '; the board opens the moment you post.' : '.') + ' It takes 30 seconds.'}</RowS>
      <CpBtn title="+ Post availability" onPress={() => openQuickPost('empty')} />
    </CpCard>
  );
}

// expiryLine() in app/carrier/availability.js :231
function postingLine(pg: any, x: (r: string, l: string) => string): [string, string] | null {
  const ago = (h: unknown) => (h == null || !isFinite(Number(h)) ? '' : Number(h) < 1 ? 'just now' : Number(h) < 48 ? Math.round(Number(h)) + 'h ago' : Math.round(Number(h) / 24) + 'd ago');
  if (pg.is_live === false && pg.status !== 'paused') return ['⚠ Not on the board' + (pg.days_ago ? ' — ended ' + pg.days_ago + ' day' + (pg.days_ago === 1 ? '' : 's') + ' ago' : '') + '. Extend it to go live again.', x('danger', '#fca5a5')];
  if (pg.status === 'paused') return ['⏸ Not available — off the board, dispatcher stopped. Tap Available when the truck frees up.', x('ink3', '#94a3b8')];
  if (pg.status === 'expired') return ['⚠ Expired — dispatcher stopped. Repost to go live again.', x('danger', '#fca5a5')];
  if (pg.is_fresh) return ['● Live · expires in ' + (pg.hours_left != null ? pg.hours_left + 'h' : '24h') + ' · dispatcher working it', x('ok', '#4ade80')];
  if (pg.is_live) return ['◐ Not confirmed today (' + ago(pg.hours_since_confirm) + ') — dispatcher paused until you confirm', x('gold', '#fbbf24')];
  return null;
}

/** "Post your availability" + the carrier's truck postings (truckCard :4764) */
// ------------------------------------------------------------------ "Finish setup to start booking loads"
// What stands between this carrier and a booking, as a checklist: what is done, what is next, and why each
// step matters. One button — the next step. (Truck and driver are added from the Fleet tab / the "Setup needed" card.)
const SETUP_STEPS: { k: 'prefsOk' | 'compOk' | 'fleetOk'; icon: string; title: string; sub: string }[] = [
  { k: 'prefsOk', icon: 'cog', title: 'Dispatch preferences', sub: 'Minimum rate, equipment, lanes and home base — so you only get loads you would take.' },
  { k: 'compOk', icon: 'shield', title: 'Compliance documents', sub: 'Authority, insurance and required documents, verified — brokers only book verified carriers.' },
  { k: 'fleetOk', icon: 'truck', title: 'Truck and driver', sub: 'One truck and one driver with a current license and medical, under Fleet — offers go only to a bookable fleet.' },
];
function SetupCard({ go, ...ok }: { prefsOk: boolean; compOk: boolean; fleetOk: boolean; go: (tab: string) => void }) {
  const { p, dark } = useCp();
  const green = dark ? '#34d399' : '#16a34a';
  const amber = dark ? '#fbbf24' : '#d97706';
  const done = SETUP_STEPS.filter((st) => ok[st.k]).length;
  const nextK = SETUP_STEPS.find((st) => !ok[st.k])?.k;
  const cta = !ok.prefsOk ? { title: 'Complete account setup', to: 'account' } : !ok.compOk ? { title: 'Finish onboarding', to: 'onboarding' } : null;
  return (
    <CpCard style={{ marginBottom: 12 }}>
      <Text style={{ fontFamily: w[800], fontSize: 11.2, letterSpacing: 0.9, color: amber }}>{'SETUP · ' + done + ' OF ' + SETUP_STEPS.length + ' DONE'}</Text>
      <RowT style={{ fontSize: 16.8, marginTop: 4 }}>Finish setup to start booking loads</RowT>
      <View accessibilityRole="progressbar" accessibilityLabel={done + ' of ' + SETUP_STEPS.length + ' setup steps done'} style={{ flexDirection: 'row', gap: 5, marginTop: 10, marginBottom: 4 }}>
        {SETUP_STEPS.map((st) => (
          <View key={st.k} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: ok[st.k] ? green : dark ? 'rgba(255,255,255,0.12)' : '#E3E8EF' }} />
        ))}
      </View>
      {SETUP_STEPS.map((st, i) => {
        const isOk = ok[st.k];
        const isNext = st.k === nextK;
        const tint = isOk ? green : amber;
        return (
          <View key={st.k} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: p.line }}>
            <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: tint + '24' }}>
              <Icon name={isOk ? 'check' : st.icon} size={17} color={tint} sw={2} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text style={{ fontFamily: w[700], fontSize: 14.08, color: p.ink }}>{st.title}</Text>
                {isOk ? (
                  <Text style={{ fontFamily: w[800], fontSize: 10.4, letterSpacing: 0.6, color: green }}>DONE</Text>
                ) : isNext ? (
                  <View style={{ borderRadius: 99, paddingVertical: 2, paddingHorizontal: 8, backgroundColor: amber + '24' }}>
                    <Text style={{ fontFamily: w[800], fontSize: 10.4, letterSpacing: 0.6, color: amber }}>NEXT</Text>
                  </View>
                ) : null}
              </View>
              {isOk ? null : <Text style={{ marginTop: 3, fontFamily: w[400], fontSize: 12.8, lineHeight: 19, color: p.ink3 }}>{st.sub}</Text>}
            </View>
          </View>
        );
      })}
      {cta ? <CpBtn title={cta.title + '  →'} onPress={() => go(cta.to)} style={{ marginTop: 6 }} /> : null}
    </CpCard>
  );
}

function TruckCard({ postings, reload }: { postings: any[]; reload: () => void }) {
  const { p, x } = useCp();
  const [matches, setMatches] = useState<Record<string, any[] | 'wait'>>({});
  const [busy, setBusy] = useState('');
  const act = async (key: string, fn: () => Promise<unknown>, done?: (r: any) => void) => {
    setBusy(key);
    try {
      const r = await fn();
      done?.(r);
      reload();
    } catch (e) {
      say('', (e as Error)?.message || 'Failed');
    }
    setBusy('');
  };
  return (
    <CpCard tour="loads-post" style={{ marginBottom: 12 }}>
      <View style={{ gap: 10 }}>
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="truck" size={15} color={p.ink} />
            <RowT>Post your availability</RowT>
          </View>
          <RowS>Where is the truck today — empty, or booked and needing a backhaul? Post it daily; your dispatcher only works posted trucks.</RowS>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <CpBtn size="sm" title="+ Post availability" onPress={() => openQuickPost('empty')} />
          <CpBtn size="sm" ghost title="Need a backhaul" onPress={() => openPostingForm(null, 'backhaul')} />
        </View>
      </View>
      {postings.length ? (
        <View style={{ marginTop: 10 }}>
          {postings.map((pg) => {
            const line = postingLine(pg, x);
            const ms = matches[pg.id];
            return (
              <View key={String(pg.id)}>
                <Row>
                  <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 220 }}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 }}>
                      {pg.post_kind === 'backhaul' ? <Pill label="BACKHAUL" tone="amber" /> : null}
                      <Text style={{ flexShrink: 1, fontFamily: w[700], fontSize: 14.4, lineHeight: 22.32, letterSpacing: -0.144, color: p.ink }}>
                        {(pg.post_kind === 'backhaul' ? 'Delivers ' : '') + pg.origin + (pg.dest_pref ? ' → ' + pg.dest_pref : ' → anywhere')}
                      </Text>
                    </View>
                    <RowS>
                      {(pg.unit_no ? 'Unit ' + pg.unit_no + ' · ' : '') + (pg.origin_zip ? 'ZIP ' + pg.origin_zip + ' · ' : '') + String(pg.from) + ' – ' + String(pg.to) + ((pg.equipment || []).length ? ' · ' + pg.equipment.join('/') : '') + (pg.min_rpm ? ' · min $' + pg.min_rpm + '/mi' : '') + (pg.auto_request ? ' · auto-request ON' : '') + (pg.status === 'paused' ? ' · NOT AVAILABLE' : pg.status === 'expired' ? ' · EXPIRED' : '')}
                    </RowS>
                    {line ? <RowS style={{ color: line[1], fontFamily: w[700] }}>{line[0]}</RowS> : null}
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'flex-end', maxWidth: '100%' }}>
                    <CpBtn size="sm" ghost title={pg.matches + ' matches'} onPress={async () => {
                      if (ms) return setMatches((m) => { const n = { ...m }; delete n[pg.id]; return n; });
                      setMatches((m) => ({ ...m, [pg.id]: 'wait' }));
                      const got = await soft(rpc<any[]>('cc_truck_posting_matches', { p_posting: pg.id }), []);
                      setMatches((m) => ({ ...m, [pg.id]: got || [] }));
                    }} />
                    {pg.status !== 'paused' && !pg.is_fresh ? (
                      <CpBtn size="sm" disabled={busy === pg.id + 'c'} title={busy === pg.id + 'c' ? '…' : pg.status === 'expired' ? 'Repost' : '✓ Today'}
                        onPress={() => act(pg.id + 'c', () => rpc('cc_confirm_truck_posting', { p_id: pg.id }), () => say('✓ Still available', 'Confirmed for today — your dispatcher is working it.'))} />
                    ) : null}
                    <CpBtn size="sm" ghost disabled={busy === pg.id + 'x'} title={busy === pg.id + 'x' ? '…' : '+3 days'}
                      onPress={() => act(pg.id + 'x', () => rpc('cc_update_truck_posting', { p_id: pg.id, p_action: 'extend', p_patch: { days: 3 } }), (r) => say('🚛 Still available', r && r.matches ? r.matches + ' matching load(s) on the board right now.' : 'Three more days added.'))} />
                    <CpBtn size="sm" ghost title="✎" onPress={() => openPostingForm(pg)} />
                    {pg.status === 'paused' ? (
                      <CpBtn size="sm" title="Available" onPress={() => openPostingForm(pg)} />
                    ) : (
                      <GhostSm tint={x('gold', '#fbbf24')} line="rgba(251,191,36,0.45)" onPress={() => act(pg.id + 'p', () => rpc('cc_set_truck_posting_available', { p_id: pg.id, p_available: false }), () => say('Not available', 'Truck is off the board. Your dispatcher has stopped on it — tap Available when it frees up.'))}>
                        {busy === pg.id + 'p' ? '…' : 'Not available'}
                      </GhostSm>
                    )}
                    <CpBtn size="sm" ghost title="✕" onPress={() => Alert.alert('', 'Delete this truck posting?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => act(pg.id + 'd', () => rpc('cc_update_truck_posting', { p_id: pg.id, p_action: 'delete', p_patch: null })) }])} />
                  </View>
                </Row>
                {ms === 'wait' ? <RowS style={{ paddingVertical: 6 }}>Loading matches…</RowS> : null}
                {Array.isArray(ms) && !ms.length ? <RowS style={{ paddingVertical: 6 }}>No matches yet — you will be notified.</RowS> : null}
                {Array.isArray(ms) ? ms.map((m, i) => <MatchRow key={i} m={m} />) : null}
              </View>
            );
          })}
        </View>
      ) : null}
    </CpCard>
  );
}

function MatchRow({ m }: { m: any }) {
  const [st, setSt] = useState<'' | 'busy' | 'done'>(m.requested ? 'done' : '');
  return (
    <Row>
      <View style={{ flexShrink: 1 }}>
        <RowT>{(m.origin || '—') + ' → ' + (m.destination || '—')}</RowT>
        <RowS>{money(m.rate) + (m.miles ? ' · ' + m.miles + ' mi' : '') + (m.pickup_date ? ' · PU ' + m.pickup_date : '') + (m.still_available ? '' : ' · no longer available')}</RowS>
      </View>
      {st === 'done' ? <Pill label="requested" tone="amber" /> : m.still_available ? (
        <CpBtn size="sm" disabled={st === 'busy'} title={st === 'busy' ? '…' : 'Request'} onPress={async () => {
          setSt('busy');
          try { await factorAsk({ load: m.load_id }); await rpc('cc_request_book_load', { p_load: m.load_id, p_note: null }); setSt('done'); } catch (e) { setSt(''); say('', (e as Error)?.message || 'Could not request.'); }
        }} />
      ) : <Pill label="gone" tone="gray" />}
    </Row>
  );
}

function Countdown({ exp, onDead }: { exp: number | null; onDead: () => void }) {
  const { x } = useCp();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!exp) return;
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, [exp]);
  const d = exp ? Math.floor((exp - now) / 1000) : null;
  useEffect(() => { if (d != null && d <= 0) onDead(); }, [d, onDead]);
  const mm = d != null ? Math.floor(d / 60) : 0;
  const txt = d == null ? 'no expiry' : d <= 0 ? 'expired' : (mm >= 60 ? Math.floor(mm / 60) + 'h ' : '') + (mm % 60) + 'm ' + String(d % 60).padStart(2, '0') + 's';
  return <Text style={{ fontFamily: w[700], fontSize: 16.32, fontVariant: ['tabular-nums'], color: d != null && d < 300 ? x('danger', '#f87171') : x('warn', '#FC5305') }}>{txt}</Text>;
}

/** Direct requests from brokers (:4589) */
function Requests({ offers, dp, onDetail, onDecline, onAccepted }: { offers: any[]; dp: Record<string, any> | null; onDetail: (id: string) => void; onDecline: (o: any) => void; onAccepted: () => void }) {
  const { p, x } = useCp();
  if (!offers.length)
    return (
      <CpCard>
        <RowT>No direct requests right now</RowT>
        <RowS>When a verified broker posts a load straight to your profile it lands here with an expiry timer. Browse Available loads meanwhile.</RowS>
      </CpCard>
    );
  return (
    <CpCard style={{ borderColor: 'rgba(252,83,5,0.4)', boxShadow: '0px 0px 22px rgba(252,83,5,0.08)' }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 8 }}>
        <Text style={{ fontFamily: w[700], fontSize: 16.32, color: p.ink }}>📨 Requests for you</Text>
        <View style={{ borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: 'rgba(252,83,5,0.14)' }}>
          <Text style={{ fontFamily: w[800], fontSize: 11.52, lineHeight: 17.86, letterSpacing: 0.115, color: x('warn', '#FC5305'), textTransform: 'capitalize' }}>{offers.length + ' direct from brokers'}</Text>
        </View>
      </View>
      <RowS style={{ marginBottom: 10 }}>A verified broker posted these straight to your profile. Everything is already vetted on the broker side — you just accept before the timer runs out.</RowS>
      {offers.map((o) => <OfferBox key={String(o.id)} o={o} dp={dp} onDetail={onDetail} onDecline={onDecline} onAccepted={onAccepted} />)}
    </CpCard>
  );
}

const fmtD = (d?: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : null);

function OfferBox({ o, dp, onDetail, onDecline, onAccepted }: { o: any; dp: Record<string, any> | null; onDetail: (id: string) => void; onDecline: (o: any) => void; onAccepted: () => void }) {
  const { p, x } = useCp();
  const [dead, setDead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [acc, setAcc] = useState<Record<string, any> | null | undefined>(undefined);
  const [pop, setPop] = useState<'' | 'packet' | 'stops'>('');
  useEffect(() => {
    rpc('cc_offer_respond', { p_offer: o.id, p_action: 'view', p_reason: null, p_counter: null, p_message: null }).catch(() => {});
    rpc<any>('cc_load_detail', { p_load: o.load_id }).then((d) => setAcc((d && d.terms && d.terms.accessorials) || {}), () => setAcc({}));
  }, [o.id, o.load_id]);
  const onDead = useCallback(() => setDead(true), []);
  const dx = o.details || {};
  const gross = Number(o.offered_rate || o.load_rate || 0), net = Math.round(gross * 0.95 * 100) / 100;
  const ab = (color: string, letter: string, txt: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 2 }}>
      <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: w[800], fontSize: 10.5, color: '#FFFFFF' }}>{letter}</Text>
      </View>
      <Text style={{ flexShrink: 1, fontFamily: w[700], fontSize: 14.4, color: p.ink }}>{txt || '—'}</Text>
    </View>
  );
  const chip2 = (txt?: string | null, urgent?: boolean) => (txt ? (
    <View key={txt} style={{ backgroundColor: urgent ? 'rgba(239,68,68,0.15)' : 'rgba(8,131,247,0.12)', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 9 }}>
      <Text style={{ fontFamily: w[800], fontSize: 11.84, color: urgent ? x('danger', '#f87171') : x('link', '#60A5FA') }}>{txt}</Text>
    </View>
  ) : null);
  const dRow = (k: string, v?: string | null) => (v ? (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 3 }}>
      <RowS style={{ marginTop: 0 }}>{k}</RowS>
      <Text style={{ flexShrink: 1, textAlign: 'right', fontFamily: w[700], fontSize: 13.6, color: p.ink }}>{v}</Text>
    </View>
  ) : null);
  const pr = (k: string, v: string | null) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 3 }}>
      <RowS style={{ marginTop: 0 }}>{k}</RowS>
      <Text style={{ flexShrink: 1, textAlign: 'right', fontFamily: w[800], fontSize: 13.44, color: v ? x('ok', '#4ade80') : x('gold', '#f59e0b') }}>{v || 'not set — platform standard applies'}</Text>
    </View>
  );
  const fc = { ok: ['rgba(34,197,94,0.16)', x('ok', '#4ade80')], tight: ['rgba(245,158,11,0.18)', x('gold', '#fbbf24')], late: ['rgba(239,68,68,0.16)', x('danger', '#fca5a5')] } as const;
  const dh = live.dh[o.load_id] ?? null;
  return (
    <View style={{ borderWidth: 1, borderColor: p.line, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 14, marginBottom: 10, opacity: dead ? 0.5 : 1 }}>
      <GhostSm size={11.52} onPress={() => setPop('packet')} style={{ minHeight: 0, paddingVertical: 4, paddingHorizontal: 11, marginTop: 2, marginBottom: 6 }}>🏢 Broker packet 🔒 — what you get once accepted</GhostSm>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2, marginBottom: 6 }}>
        {Array.isArray(dx.stops) && dx.stops.length ? <Chip heavy bg="rgba(139,92,246,0.16)" fg={x('violet', '#c4b5fd')} line="rgba(139,92,246,0.35)" onPress={() => setPop('stops')}>{'🟣 +' + dx.stops.length + ' STOP' + (dx.stops.length > 1 ? 'S' : '') + ' · ' + dx.stops.map((s: any) => s.city || '?').join(' → ') + ' ›'}</Chip> : null}
        {dx.team_required ? <Chip heavy bg="rgba(245,158,11,0.18)" fg={x('gold', '#fbbf24')} line="rgba(245,158,11,0.35)">⚠ 👥 TEAM DRIVERS REQUIRED</Chip> : <Chip bg="rgba(148,163,184,0.12)" fg={x('ink3', '#94a3b8')}>👤 Solo OK</Chip>}
        {dx.driver_assist_required ? <Chip heavy bg="rgba(245,158,11,0.16)" fg={x('gold', '#fbbf24')}>⚠ DRIVER ASSIST REQUIRED</Chip> : null}
        {o.hazmat ? <Chip heavy bg="rgba(239,68,68,0.15)" fg={x('danger', '#f87171')}>☢ HAZMAT</Chip> : null}
        {dx.temperature ? <Chip>{'❄ ' + dx.temperature + '°F'}</Chip> : null}
        {dh != null ? <Chip heavy bg="rgba(34,197,94,0.16)" fg={x('ok', '#4ade80')}>{'📍 ' + Number(dh).toLocaleString() + ' mi deadhead — live from your GPS'}</Chip> : null}
        {feasChips(o, dp).map((c) => <Chip key={c.txt} heavy bg={fc[c.tone][0]} fg={fc[c.tone][1]}>{c.txt}</Chip>)}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <View style={{ flexShrink: 1 }}>
          <RowS style={{ fontFamily: w[800], marginBottom: 4, marginTop: 0 }}>{'🏢 ' + (o.broker || 'Verified broker')}</RowS>
          {ab('#0883F7', 'A', (o.origin || '—') + (fmtD(o.pickup_date) ? '  · ' + fmtD(o.pickup_date) : '') + (o.pickup_time ? ' ' + o.pickup_time : ''))}
          {ab('#FC5305', 'B', (o.destination || '—') + (fmtD(o.delivery_date) ? '  · ' + fmtD(o.delivery_date) : '') + (o.delivery_time ? ' ' + o.delivery_time : ''))}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontFamily: w[800], fontSize: 21.6, color: p.ink }}>{money(gross)}</Text>
          {o.rpm ? <RowS style={{ fontFamily: w[700], marginTop: 0 }}>{'$' + Number(o.rpm).toFixed(2) + '/mi' + (o.miles ? ' · ' + o.miles + ' mi' : '')}</RowS> : null}
          <RowS style={{ fontFamily: w[800], color: x('ok', '#4ade80'), marginTop: 0 }}>{'Net ' + money(net) + ' after 5%'}</RowS>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 9, marginBottom: 4 }}>
        {chip2(o.equipment)}{chip2(o.commodity)}{chip2(o.weight)}{o.deadhead != null ? chip2(o.deadhead + ' mi deadhead') : null}{o.hazmat ? chip2('☢ HAZMAT', true) : null}
      </View>
      <View style={{ marginTop: 4, marginBottom: 6 }}>
        {dRow('Requirements', o.requirements)}
        {dRow('Load notes', o.notes)}
        {o.message ? (
          <View style={{ marginTop: 7, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 11, backgroundColor: 'rgba(8,131,247,0.08)', borderWidth: 1, borderColor: 'rgba(8,131,247,0.2)' }}>
            <Text style={{ fontFamily: w[600], fontSize: 13.44, lineHeight: 20.8, color: x('link', '#9fc3f5') }}>{'💬 ' + o.message}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ marginTop: 6, marginBottom: 4 }}>
        {acc === undefined ? <RowS>Loading rate card…</RowS> : (
          <View style={{ borderWidth: 1, borderColor: 'rgba(74,222,128,0.25)', backgroundColor: 'rgba(74,222,128,0.05)', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 13 }}>
            <Text style={{ fontFamily: w[800], fontSize: 11.52, letterSpacing: 0.92, textTransform: 'uppercase', color: x('ok', '#4ade80'), marginBottom: 4 }}>🛡 Your protections on this load</Text>
            {pr('Detention', acc && acc.detention_per_hr ? '$' + acc.detention_per_hr + '/hr after ' + (acc.detention_free_hours || 2) + 'h free' : null)}
            {pr('TONU (truck ordered, not used)', acc && acc.tonu ? '$' + acc.tonu : null)}
            {pr('Layover', acc && acc.layover_per_day ? '$' + acc.layover_per_day + '/day' : null)}
            {pr('Lumper', (acc && acc.lumper_policy) || null)}
            <RowS style={{ marginTop: 5 }}>All of these are auto-tracked from your GPS Arrive/Depart stamps — claims file themselves with proof.</RowS>
          </View>
        )}
      </View>
      <GhostSm onPress={() => onDetail(o.load_id)} style={{ alignSelf: 'stretch', marginTop: 2, marginBottom: 8 }}>🔍 View full load details — windows, stops, instructions, poster record</GhostSm>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2, marginBottom: 10 }}>
        <RowS style={{ fontFamily: w[800], marginTop: 0 }}>⏳ Expires in</RowS>
        <Countdown exp={o.expiry_at ? new Date(o.expiry_at).getTime() : null} onDead={onDead} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={async () => {
          setBusy(true);
          try {
            await factorAsk({ offer: o.id });
            await rpc('cc_offer_respond', { p_offer: o.id, p_action: 'accept', p_reason: null, p_counter: null, p_message: null });
            say('Request accepted ✓', 'Load booked — it is now in My Loads. Your pickup countdown has started.');
            onAccepted();
          } catch (e) { setBusy(false); say('Accept failed', (e as Error)?.message || 'Could not accept.'); }
        }} style={{ flex: 1, borderRadius: 12, padding: 12, alignItems: 'center', backgroundColor: '#FC5305', boxShadow: '0px 0px 14px rgba(252,83,5,0.25)' }}>
          <Text style={{ fontFamily: w[800], fontSize: 15.2, color: '#FFFFFF' }}>{busy ? 'Booking…' : 'Accept · ' + money(o.offered_rate || 0)}</Text>
        </Pressable>
        <CpBtn size="sm" ghost title="Decline" onPress={() => onDecline(o)} />
      </View>
      <RowS style={{ marginTop: 8, textAlign: 'center' }}>Accepting books this load instantly — rate confirmation and dispatch sheet are issued to your Documents automatically.</RowS>
      {pop === 'packet' ? <BrokerPacketSheet onClose={() => setPop('')} /> : null}
      {pop === 'stops' ? <StopsSheet l={{ ...o, details: dx }} onClose={() => setPop('')} /> : null}
    </View>
  );
}

function DeclineSheet({ o, onClose, onDone }: { o: any; onClose: () => void; onDone: () => void }) {
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title="Decline this request" onClose={onClose}>
      <RowS style={{ marginTop: 0 }}>Reason (goes to the broker):</RowS>
      <Field value={why} onChangeText={setWhy} autoFocus placeholder="Why are you declining?" />
      <CpBtn size="sm" disabled={busy || !why.trim()} title={busy ? 'Sending…' : 'Decline'} onPress={async () => {
        setBusy(true);
        try { await rpc('cc_offer_respond', { p_offer: o.id, p_action: 'decline', p_reason: why.trim(), p_counter: null, p_message: null }); onDone(); }
        catch (e) { setBusy(false); say('Failed', (e as Error)?.message || 'Could not decline.'); }
      }} />
    </Sheet>
  );
}

/** one load on the board (loadCard :5085) */
function LoadCard({ l, dp, fav, onFav, asked, onBook, onCounter, onDetail, onGone }: { l: Load; dp: Record<string, any> | null; fav: boolean; onFav: () => void; asked?: 'req' | 'counter'; onBook: () => void; onCounter: () => void; onDetail: () => void; onGone: () => void }) {
  const { p, x, dark } = useCp();
  const dx = l.details || {};
  const rpm = l.rpm ? '$' + Number(l.rpm).toFixed(2) + '/mi' : '';
  const dpost = dispPost(l);
  const [pop, setPop] = useState<'' | 'packet' | 'stops'>('');
  const dpId = dpost ? l.id : null;
  useEffect(() => { if (dpId) dispSeen(dpId, 'board'); }, [dpId]);
  const alt = altEq(l), tft = trailerFt(l), dims = dimsTxt(l), age = ageMin(l), notice = sourceNotice(l);
  const cpm = dp && Number(dp.cost_per_mile) > 0 ? Number(dp.cost_per_mile) : null;
  const profit = cpm && l.rate && Number(l.miles) > 0 ? Math.round(Number(l.rate) - Number(l.miles) * cpm) : null;
  const dh = live.dh[l.id] ?? null;
  const gold = x('gold', '#fbbf24'), ok = x('ok', '#4ade80'), danger = x('danger', '#fca5a5'), ink3 = x('ink3', '#94a3b8'), link = x('link', '#7cc0ff'), violet = x('violet', '#c4b5fd');
  const fc = { ok: ['rgba(34,197,94,0.16)', ok], tight: ['rgba(245,158,11,0.18)', gold], late: ['rgba(239,68,68,0.16)', danger] } as const;
  const meta: string[] = [];
  if (l.commodity) meta.push('Commodity: ' + l.commodity);
  if (l.weight) meta.push('Weight: ' + l.weight);
  if (l.deadhead) meta.push(l.deadhead + ' mi deadhead');
  if (dx.load_size) meta.unshift(/partial|ltl/i.test(dx.load_size) ? '🟨 PARTIAL (LTL)' : '🟦 FULL (FTL)');
  if (dx.pallets) meta.push(dx.pallets + ' plt');
  if (dx.temperature) meta.push('Reefer ' + dx.temperature + '°F');
  if (dx.tarps) meta.push(dx.tarps);
  if (alt.length) meta.push('Also: ' + alt.join(', '));
  if (tft) meta.push(tft + ' ft+ trailer');
  if (dims) meta.push((dx.oversize ? '⚠ OVERSIZE ' : '') + dims);
  if (dx.load_method_pickup) meta.push('PU: ' + dx.load_method_pickup);
  if (dx.load_method_delivery) meta.push('DEL: ' + dx.load_method_delivery);
  if (dx.dock_hours_pickup) meta.push('PU hours ' + dx.dock_hours_pickup);
  if (dx.dock_hours_delivery) meta.push('DEL hours ' + dx.dock_hours_delivery);
  if (dx.driver_assist_required) meta.push('⚠ driver assist required');
  if (dx.team_required) meta.push('⚠ TEAM drivers required');
  if (dx.cargo_value) meta.push('cargo value $' + Number(dx.cargo_value).toLocaleString());
  const a = l.accessorials;
  const bp = dx.broker_pay;
  const pt = (to: boolean, children: ReactNode) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 13, height: 13, borderRadius: 7, borderWidth: 3, borderColor: to ? '#16A34A' : '#0883F7' }} />
      <Text style={{ flexShrink: 1, fontFamily: w[700], fontSize: 14.5, lineHeight: 22.48, color: p.ink }}>{children}</Text>
    </View>
  );
  return (
    <View style={{ borderRadius: 18, borderWidth: 1, borderColor: dark ? 'rgba(130,165,225,0.16)' : '#C9D6EC', backgroundColor: dark ? '#101A2E' : '#FFFFFF', padding: 16, gap: 10, overflow: 'hidden', boxShadow: dark ? '0px 18px 40px -28px rgba(0,0,0,0.7)' : '0px 18px 40px -24px rgba(37,99,235,0.5)' }}>
      {dark ? <Grad colors={p.card} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
        <Text style={{ fontFamily: w[800], fontSize: 26, lineHeight: 40.3, letterSpacing: -0.52, color: p.ink }}>{money(l.rate)}</Text>
        {rpm ? <Text style={{ fontFamily: w[700], fontSize: 13, lineHeight: 20.15, color: dark ? '#0883F7' : '#0868C9' }}>{rpm}</Text> : null}
        {profit != null ? <Chip bg={profit >= 0 ? 'rgba(22,163,74,0.14)' : 'rgba(220,38,38,0.12)'} fg={profit >= 0 ? '#15803d' : '#b91c1c'}>{(profit >= 0 ? '≈ +' : '≈ −') + money(Math.abs(profit)) + ' est. profit'}</Chip> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Save this load" accessibilityState={{ selected: fav }} onPress={onFav} hitSlop={8} style={{ marginLeft: 'auto', width: 32, height: 32, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
          <Text style={{ fontSize: 20, lineHeight: 24, color: fav ? '#F59E0B' : dark ? '#94A3B8' : '#5F6B7A' }}>{fav ? '★' : '☆'}</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {dpost ? <DispBadge dp={dpost} /> : null}
        {dpost ? <Chip heavy bg="rgba(8,131,247,0.14)" fg={link}>{'🔎 Found on ' + (dpost.board_label || 'a load board')}</Chip> : null}
        {dpost ? <Chip heavy bg="rgba(252,83,5,0.12)" fg={x('warn', '#FC5305')}>⏳ <DispCountdown iso={dpost.expires_at} /></Chip> : null}
        {dpost && dx.below_min ? <Chip heavy bg="rgba(245,158,11,0.18)" fg={gold} line="rgba(245,158,11,0.35)">⚠ BELOW YOUR MINIMUM — see why</Chip> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: dark ? 'rgba(249,115,22,0.2)' : 'rgba(252,83,5,0.13)', maxWidth: '100%' }}>
          <Icon name="truck" size={15} color={dark ? '#FDBA74' : '#C2540A'} />
          <Text style={{ flexShrink: 1, fontFamily: w[700], fontSize: 12, lineHeight: 18.6, color: dark ? '#FDBA74' : '#C2540A' }}>{[l.equipment || 'Van'].concat(alt).join(' or ')}</Text>
        </View>
        {tft ? <Chip>{'📏 ' + tft + ' ft+'}</Chip> : null}
        {dims ? (dx.oversize ? <Chip heavy bg="rgba(245,158,11,0.18)" fg={gold} line="rgba(245,158,11,0.35)">{'⚠ OVERSIZE · ' + dims}</Chip> : <Chip>{'📐 ' + dims}</Chip>) : null}
        {l.hazmat ? <Chip heavy bg="rgba(220,38,38,0.14)" fg="#b91c1c">☣ HAZMAT</Chip> : null}
        {l.pickup_date ? <Chip>{'🕐 Pickup: ' + l.pickup_date}</Chip> : null}
        {age != null ? (age < 60 ? <Chip heavy bg="rgba(34,197,94,0.16)" fg={ok}>{'🆕 Posted ' + ageTxt(age)}</Chip> : <Chip>{'Posted ' + ageTxt(age)}</Chip>) : null}
        {l.direct_to_you ? (l.direct_offer_expired ? <Chip heavy bg="rgba(148,163,184,0.18)" fg={ink3}>🎯 DIRECT REQUEST — expired · still bookable</Chip> : <Chip heavy bg="rgba(139,92,246,0.2)" fg={violet}>🎯 DIRECT REQUEST — reserved for you</Chip>) : null}
        {Array.isArray(dx.stops) && dx.stops.length ? <Chip heavy bg="rgba(139,92,246,0.16)" fg={violet} line="rgba(139,92,246,0.35)" onPress={() => setPop('stops')}>{'🟣 +' + dx.stops.length + ' STOP' + (dx.stops.length > 1 ? 'S' : '') + ' · ' + dx.stops.map((s: any) => s.city || '?').join(' → ') + ' ›'}</Chip> : null}
        {dx.team_required ? <Chip heavy bg="rgba(245,158,11,0.18)" fg={gold} line="rgba(245,158,11,0.35)">⚠ 👥 TEAM DRIVERS REQUIRED</Chip> : <Chip bg="rgba(148,163,184,0.12)" fg={x('ink3', '#94a3b8')}>👤 Solo OK</Chip>}
        {dx.driver_assist_required ? <Chip heavy bg="rgba(245,158,11,0.16)" fg={gold}>⚠ DRIVER ASSIST REQUIRED</Chip> : null}
        {expired(l) ? <Chip heavy bg="rgba(239,68,68,0.2)" fg={danger} line="rgba(239,68,68,0.45)">⏰ EXPIRED — pickup date passed, waiting on broker</Chip> : null}
        {sourceBlocked(l) ? <Chip heavy bg="rgba(245,158,11,0.18)" fg={gold} line="rgba(245,158,11,0.45)">{'⚠ VIA ' + sourceProvider(l).toUpperCase() + ' — broker not LoadBoot-verified yet, not bookable'}</Chip>
          : notice && notice.request_only ? <Chip heavy bg="rgba(8,131,247,0.16)" fg={link} line="rgba(8,131,247,0.4)">{'🛡 ' + (notice.tier === 'agent_confirmed' ? 'Agent-posted · brokerage confirmed' : 'New brokerage · FMCSA-verified') + ' · broker approves your request'}</Chip>
          : notice ? <Chip bg="rgba(148,163,184,0.12)" fg={x('ink3', '#94a3b8')}>{'↪ Posted via ' + sourceProvider(l)}</Chip> : null}
        {bp && bp.eligible === true ? <Chip heavy bg="rgba(34,197,94,0.16)" fg={ok} line="rgba(34,197,94,0.35)">{'💰 Pays ~' + Math.round(Number(bp.median_days)) + 'd · ' + bp.paid_n + ' paid'}</Chip> : null}
        {dh != null ? <Chip heavy bg="rgba(34,197,94,0.16)" fg={ok}>{'📍 ' + Number(dh).toLocaleString() + ' mi deadhead — live from your GPS'}</Chip> : null}
        {dh != null ? feasChips(l, dp).map((c) => <Chip key={c.txt} heavy bg={fc[c.tone][0]} fg={fc[c.tone][1]}>{c.txt}</Chip>) : null}
        {l.delivery_date ? <Chip>{'DEL ' + l.delivery_date}</Chip> : null}
      </View>
      <View style={{ gap: 7 }}>
        {pt(false, l.origin || '—')}
        {pt(true, <>{String(l.destination || '—')}{l.miles ? <Text style={{ fontFamily: w[500], fontSize: 12, color: '#64748B' }}>{'  ·  ' + Number(l.miles).toLocaleString() + ' mi'}</Text> : null}</>)}
      </View>
      {meta.length ? <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 19.34, color: dark ? '#8EA2C3' : '#64748B' }}>{meta.join(' · ')}</Text> : null}
      {l.requirements ? <RowS style={{ marginTop: 0 }}>{l.requirements}</RowS> : null}
      {dpost ? (
        <View style={{ marginTop: 4, paddingVertical: 8, paddingHorizontal: 11, borderLeftWidth: 3, borderLeftColor: '#FC5305', backgroundColor: 'rgba(252,83,5,0.07)', borderTopRightRadius: 10, borderBottomRightRadius: 10 }}>
          <RowS style={{ marginTop: 0 }}><Text style={{ fontFamily: w[700] }}>{'🏢 ' + (l.broker || 'Broker')}</Text>{(dx.broker_mc ? ' · MC ' + dx.broker_mc : '') + (dx.broker_rep ? ' · ' + dx.broker_rep : '')}</RowS>
          {dpost.note ? <RowS style={{ marginTop: 3, fontStyle: 'italic' }}>{'💬 “' + dpost.note + '”'}</RowS> : null}
        </View>
      ) : null}
      <GhostSm size={11.84} onPress={() => setPop('packet')} style={{ alignSelf: 'flex-start', minHeight: 0, paddingVertical: 5, paddingHorizontal: 12, marginVertical: 4 }}>
        {dx.poster_kind === 'shipper' ? '📦 Shipper’s own load — you contract with the shipper 🔒 what you get on booking' : '🏢 Broker packet 🔒 — what you get on booking'}
      </GhostSm>
      {a && (a.detention_per_hr || a.tonu) ? (
        <RowS style={{ color: '#0f766e', marginTop: 0 }}>
          {'🧾 Rate card: ' + ['detention $' + (a.detention_per_hr || '60') + '/hr after ' + (a.detention_free_hours || '2') + 'h', 'layover $' + (a.layover_per_day || '250') + '/day', 'TONU $' + (a.tonu || '250'), a.lumper_policy ? 'lumper: ' + a.lumper_policy : null, a.fcfs === 'true' || a.fcfs === true ? 'FCFS' : null].filter(Boolean).join(' · ')}
        </RowS>
      ) : null}
      <View style={{ marginTop: 4, gap: 10 }}>
        {dpost ? (
          <DispActions l={l} onDone={(what) => { if (what === 'declined') setTimeout(onGone, 1200); }} />
        ) : asked ? (
          <View>
            <RowS style={{ color: '#d97706', fontFamily: w[700], marginBottom: 4, marginTop: 0 }}>{asked === 'req' ? '⏳ Requested — pending broker approval' : '↩ Counter sent — pending broker approval'}</RowS>
            <RowS style={{ marginTop: 0 }}>{asked === 'req' ? 'You will be notified when the broker responds. Once approved it appears in My trips.' : 'The broker sees your proposed rate and approves or declines. Nothing is committed until approved.'}</RowS>
          </View>
        ) : (
          <ActBtn title="Request to book" onPress={onBook} />
        )}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {!dpost && !asked ? <ActBtn ghost title="Propose rate" onPress={onCounter} style={{ flex: 1 }} /> : null}
          <ActBtn ghost title="Details" onPress={onDetail} style={{ flex: 1 }} />
        </View>
      </View>
      {pop === 'packet' ? <BrokerPacketSheet onClose={() => setPop('')} /> : null}
      {pop === 'stops' ? <StopsSheet l={l} onClose={() => setPop('')} /> : null}
    </View>
  );
}

/** the three buttons under a load: 15 px / 800, 49 high (.cpx-req-actions .cp-btn) */
function ActBtn({ title, onPress, ghost, style }: { title: string; onPress: () => void; ghost?: boolean; style?: StyleProp<ViewStyle> }) {
  const { p } = useCp();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [{ minHeight: ghost ? 44 : 49, borderRadius: 12, paddingVertical: ghost ? 11 : 14, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', opacity: pressed ? 0.9 : 1 }, ghost ? { backgroundColor: p.ghost, borderWidth: 1, borderColor: p.ghostLine } : { boxShadow: '0px 8px 18px -10px rgba(8,131,247,0.55)' }, style]}>
      {ghost ? null : <Grad colors={['#0883F7', '#0A6FD6']} angle={135} />}
      <Text style={{ fontFamily: w[800], fontSize: ghost ? 14 : 15, letterSpacing: -0.15, color: ghost ? p.ghostInk : '#FFFFFF' }}>{title}</Text>
    </Pressable>
  );
}

/** lbLaneRateCard :327 — the lane's market $/mi next to this load's */
function LaneRate({ l }: { l: Load }) {
  const { p } = useCp();
  const [r, setR] = useState<any>(null);
  const o = stOf(l.origin), d = stOf(l.destination);
  useEffect(() => {
    if (!o || !d) return;
    let on = true;
    rpc('cc_lane_rate', { p_o_state: o, p_d_state: d, p_equipment: l.equipment || null, p_miles: l.miles || null }).then((v) => on && setR(v), () => {});
    return () => { on = false; };
  }, [o, d, l.equipment, l.miles]);
  if (!r) return null;
  const fx = (v: unknown) => (v == null ? null : '$' + Number(v).toFixed(2));
  const avgN = r.avg_rpm ?? r.avg;
  const rows = [fx(r.low_rpm ?? r.low) ? 'low ' + fx(r.low_rpm ?? r.low) : null, fx(avgN) ? 'avg ' + fx(avgN) : null, fx(r.high_rpm ?? r.high) ? 'high ' + fx(r.high_rpm ?? r.high) : null].filter(Boolean).join(' · ');
  if (!rows) return null;
  const my = l.rate && Number(l.miles) > 0 ? Number(l.rate) / Number(l.miles) : null;
  return (
    <View style={{ backgroundColor: 'rgba(8,131,247,0.08)', borderWidth: 1, borderColor: 'rgba(8,131,247,0.3)', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 13 }}>
      <Text style={{ fontFamily: w[700], fontSize: 12.8, lineHeight: 19.84, color: p.ink, marginBottom: 2 }}>{'📊 ' + o + ' → ' + d + ' market ($/mi): ' + rows}</Text>
      {my && avgN ? <Text style={{ fontFamily: w[700], fontSize: 12.8, lineHeight: 19.84, color: my >= Number(avgN) ? '#16a34a' : '#d97706' }}>{'This load pays $' + my.toFixed(2) + '/mi — ' + (my >= Number(avgN) ? 'at or above' : 'below') + ' the lane average.'}</Text> : null}
    </View>
  );
}

/** "🎯 Request to book" (:5151) */
function BookSheet({ l, dp, onClose, onSent }: { l: Load; dp: Record<string, any> | null; onClose: () => void; onSent: () => void }) {
  const { p, x, dark } = useCp();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const a = l.accessorials;
  const rpm = l.rpm ? '$' + Number(l.rpm).toFixed(2) + '/mi' : null;
  const fc = { ok: ['rgba(34,197,94,0.16)', x('ok', '#4ade80')], tight: ['rgba(245,158,11,0.18)', x('gold', '#fbbf24')], late: ['rgba(239,68,68,0.16)', x('danger', '#fca5a5')] } as const;
  const dh = live.dh[l.id] ?? null;
  return (
    <Sheet title="🎯 Request to book" onClose={onClose}>
      <View style={{ borderRadius: 16, paddingVertical: 16, paddingHorizontal: 18, overflow: 'hidden', backgroundColor: dark ? '#0b1830' : '#F1F5FB' }}>
        <Grad colors={dark ? ['#0b1830', '#14335c'] : p.hero} angle={120} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
          <Text style={{ fontFamily: w[800], fontSize: 16.8, color: p.ink }}>{(l.origin || '') + ' → ' + (l.destination || '')}</Text>
          <Text style={{ fontFamily: w[800], fontSize: 20, color: x('link', '#7cc0ff') }}>{money(l.rate)}</Text>
        </View>
        <Text style={{ fontFamily: w[400], fontSize: 12.8, color: p.ink, opacity: 0.8, marginTop: 4 }}>{[rpm, l.equipment || null, l.miles ? Number(l.miles).toLocaleString() + ' mi' : null, l.pickup_date ? 'PU ' + l.pickup_date : null].filter(Boolean).join(' · ')}</Text>
        {dh != null ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            <Chip heavy bg="rgba(34,197,94,0.16)" fg={x('ok', '#4ade80')}>{'📍 ' + Number(dh).toLocaleString() + ' mi deadhead — live from your GPS'}</Chip>
            {feasChips(l, dp).map((c) => <Chip key={c.txt} heavy bg={fc[c.tone][0]} fg={fc[c.tone][1]}>{c.txt}</Chip>)}
          </View>
        ) : null}
      </View>
      {a && (a.detention_per_hr || a.tonu) ? (
        <View style={{ backgroundColor: 'rgba(34,197,94,0.08)', borderWidth: 1, borderColor: 'rgba(34,197,94,0.3)', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 13 }}>
          <Text style={{ fontFamily: w[700], fontSize: 12.8, lineHeight: 19.84, color: '#0f766e' }}>{'🛡 Protected in writing: detention $' + (a.detention_per_hr || '60') + '/hr after ' + (a.detention_free_hours || '2') + 'h · TONU $' + (a.tonu || '250') + ' · layover $' + (a.layover_per_day || '250') + '/day'}</Text>
        </View>
      ) : null}
      <LaneRate l={l} />
      <RowS style={{ marginTop: 0 }}>The shipper or broker who posted it reviews your verified trust profile and approves or declines. Nothing moves and you’re not committed until approved — first acceptance wins the load.</RowS>
      {err ? <Text style={{ fontFamily: w[600], fontSize: 13.12, color: x('danger', '#f87171') }}>{err}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <CpBtn fill={['#0883F7', '#0967d2']} disabled={busy} title={busy ? 'Sending request…' : '🎯 Send booking request'} style={{ flex: 1 }} onPress={async () => {
          setBusy(true);
          try { await factorAsk({ load: l.id }); await rpc('cc_request_book_load', { p_load: l.id, p_note: null }); onSent(); }
          catch (e) { setBusy(false); setErr((e as Error)?.message || 'Could not send your request.'); }
        }} />
        <CpBtn ghost title="Cancel" onPress={onClose} />
      </View>
    </Sheet>
  );
}

/** "Propose your rate" (:5181) */
function CounterSheet({ l, onClose, onSent }: { l: Load; onClose: () => void; onSent: () => void }) {
  const { x } = useCp();
  const [rate, setRate] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const rpm = l.rpm ? '$' + Number(l.rpm).toFixed(2) + '/mi' : '';
  return (
    <Sheet title="Propose your rate" onClose={onClose}>
      <LaneRate l={l} />
      <RowS style={{ marginTop: 0 }}>{'Posted: ' + money(l.rate) + (rpm ? ' · ' + rpm : '') + '. Propose your all-in rate — it goes to the broker with your booking request.'}</RowS>
      <Field keyboardType="number-pad" placeholder="Your all-in rate ($)" value={rate} onChangeText={setRate} />
      <Field placeholder="Optional note to the broker" value={note} onChangeText={setNote} />
      {err ? <Text style={{ fontFamily: w[600], fontSize: 13.12, color: x('danger', '#f87171') }}>{err}</Text> : null}
      <CpBtn size="sm" disabled={busy} title={busy ? 'Sending…' : 'Send counter'} onPress={async () => {
        const amt = Number(rate);
        if (!amt || amt <= 0) return setErr('Enter your proposed rate.');
        setBusy(true);
        try { await factorAsk({ load: l.id }); await rpc('cc_request_book_load', { p_load: l.id, p_note: 'Rate counter: $' + amt.toLocaleString('en-US') + ' all-in' + (note.trim() ? ' — ' + note.trim() : '') }); onSent(); }
        catch (e) { setBusy(false); setErr((e as Error)?.message || 'Could not send.'); }
      }} />
    </Sheet>
  );
}

/** "🔗 Trip Builder — 2-leg tours" (:4928) */
function TripSheet({ rows, onClose, onDetail }: { rows: Load[]; onClose: () => void; onDetail: (id: string) => void }) {
  const { p, x } = useCp();
  const top = useMemo(() => tripCombos(rows), [rows]);
  return (
    <Sheet title="🔗 Trip Builder — 2-leg tours" onClose={onClose}>
      <RowS style={{ marginTop: 0 }}>Loads on the board chained into round-style tours: leg 2 starts in the state where leg 1 delivers. Ranked by total revenue — book each leg normally.</RowS>
      {top.length ? top.map((c, i) => (
        <View key={i} style={{ borderWidth: 1, borderColor: 'rgba(148,163,184,0.25)', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <Text style={{ flexShrink: 1, fontFamily: w[700], fontSize: 15.2, color: p.ink }}>{(c.a.origin || '') + ' → ' + (c.a.destination || '') + '  ⇒  ' + (c.b.origin || '') + ' → ' + (c.b.destination || '')}</Text>
            <Text style={{ fontFamily: w[700], fontSize: 16.8, color: x('ok', '#4ade80') }}>{money(c.rate)}</Text>
          </View>
          <RowS style={{ marginTop: 4 }}>{[Math.round(c.mi).toLocaleString() + ' total mi', '$' + c.rpm.toFixed(2) + '/mi combined', c.dh != null ? c.dh + ' mi connect deadhead' : 'same-state reload', c.a.pickup_date ? 'PU ' + c.a.pickup_date : null].filter(Boolean).join(' · ')}</RowS>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            <CpBtn size="sm" ghost title="Leg 1 details" onPress={() => onDetail(String(c.a.id))} />
            <CpBtn size="sm" ghost title="Leg 2 details" onPress={() => onDetail(String(c.b.id))} />
          </View>
        </View>
      )) : <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: p.ink2, paddingVertical: 14 }}>No chainable pairs on the current board — more loads unlock tours automatically. Try widening your filters.</Text>}
    </Sheet>
  );
}

const POLICY = 'https://loadboot.com';
const STD: [key: string, label: string, href: string, fmt: (v: any) => string, std: string][] = [
  ['detention_per_hr', 'Detention (per hour)', '/detention-pay-policy.html', (v) => '$' + Number(v).toLocaleString('en-US') + '/hr', '$60/hr'],
  ['detention_free_hours', 'Detention free time', '/detention-pay-policy.html', (v) => v + ' hours', '2 hours'],
  ['layover_per_day', 'Layover (per day)', '/layover-policy.html', (v) => '$' + Number(v).toLocaleString('en-US') + '/day', '$250/day'],
  ['tonu', 'TONU (Truck Ordered, Not Used)', '/tonu-policy.html', (v) => '$' + Number(v).toLocaleString('en-US'), '$250'],
  ['lumper_policy', 'Lumper policy', '/lumper-policy.html', (v) => String(v), 'Reimbursed with receipt'],
  ['driver_assist', 'Driver assist', '/driver-assist-policy.html', (v) => '$' + Number(v).toLocaleString('en-US') + '/stop', '$75/stop'],
  ['extra_stop', 'Extra stop', '/driver-assist-policy.html', (v) => '$' + Number(v).toLocaleString('en-US') + '/stop', '$50/stop'],
  ['fcfs', 'Scheduling', '/fcfs-policy.html', (v) => (v === true || v === 'true' ? 'FCFS — first come, first served' : 'Appointment / window'), 'Appointment / window'],
];
const DETAIL_ROWS: [string, string][] = [
  ['load_size', 'Load size'], ['pallets', 'Pallets / pieces'], ['temperature', 'Reefer temperature (°F)'], ['tarps', 'Tarps'], ['load_method_pickup', 'Pickup loading'], ['load_method_delivery', 'Delivery unloading'],
  ['dock_hours_pickup', 'Pickup facility hours'], ['dock_hours_delivery', 'Delivery facility hours'], ['facility_contact_pickup', '📞 Pickup dock contact'], ['facility_contact_delivery', '📞 Delivery dock contact'], ['cargo_value', 'Cargo value (check your cargo insurance)'],
];

/** "Load overview" (showLoadDetail :5590) */
export function DetailSheet({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged?: () => void }) {
  const { p, x, dark } = useCp();
  const [d, setD] = useState<any>(undefined);
  const [err, setErr] = useState('');
  const [fr, setFr] = useState<string | null>(null);
  const [ps, setPs] = useState<any>(null);
  useEffect(() => {
    let on = true;
    rpc<any>('cc_load_detail', { p_load: id }).then(
      (v) => {
        if (!on) return;
        setD(v);
        const o = v && (v.origin || (v.load && v.load.origin)), de = v && (v.destination || (v.load && v.load.destination));
        if (o || de)
          rpc<any>('facility_ratings', { p_keys: [o, de].filter(Boolean) }).then((r) => {
            const pk = r && r[String(o || '').toLowerCase().trim()], dl = r && r[String(de || '').toLowerCase().trim()];
            if (on && (pk || dl)) setFr([pk ? 'pickup ' + pk.avg + '★ (' + pk.n + ')' : null, dl ? 'delivery ' + dl.avg + '★ (' + dl.n + ')' : null].filter(Boolean).join(' · '));
          }, () => {});
      },
      (e) => on && setErr((e as Error)?.message || 'Could not load details.'),
    );
    rpc('cc_carrier_view_poster', { p_load: id }).then((v) => on && setPs(v), () => {});
    return () => { on = false; };
  }, [id]);
  let body: ReactNode;
  if (err) body = <Text style={{ fontFamily: w[600], fontSize: 13.12, color: x('danger', '#f87171') }}>{err}</Text>;
  else if (!d) body = <Text style={{ fontFamily: w[400], fontSize: 12.8, color: p.ink2 }}>Loading load details…</Text>;
  else {
    const t = d.terms || {}, acc = t.accessorials || {}, dx = t.details || {};
    const rpm = d.rpm != null ? '$' + Number(d.rpm).toFixed(2) + '/mi' : null;
    const tag = (s: string) => (
      <View key={s} style={{ borderRadius: 999, paddingVertical: 4, paddingHorizontal: 9, backgroundColor: dark ? 'rgba(8,131,247,0.14)' : '#F1F5F9' }}>
        <Text style={{ fontFamily: w[600], fontSize: 11.84, lineHeight: 18.35, color: dark ? '#9CC5F4' : '#475569' }}>{s}</Text>
      </View>
    );
    const extra: [string, string][] = DETAIL_ROWS.filter(([k]) => dx[k] != null && dx[k] !== '').map(([k, lb]) => [lb, k === 'cargo_value' ? '$' + Number(dx[k]).toLocaleString('en-US') : String(dx[k])]);
    if (dx.driver_assist_required) extra.push(['Driver assist', '⚠ REQUIRED — driver loads/unloads (paid per the rate card)']);
    if (dx.team_required) extra.push(['Drivers', '⚠ TEAM required']);
    if (altEq(t).length) extra.push(['Also OK with', altEq(t).join(', ')]);
    if (trailerFt(t)) extra.push(['Trailer length', trailerFt(t) + ' ft or longer']);
    if (dimsTxt(t)) extra.push(['Freight dimensions', dimsTxt(t) + (dx.oversize ? ' · ⚠ OVERSIZE — permits may be needed' : '')]);
    const bverified = ps && ps.broker_verified === true;
    const btone = tones(x)[bverified ? 'success' : 'info'];
    const brate = Number((ps && ps.broker_rating) || 0);
    body = (
      <View>
        <DispBlock d={d} onDone={onChanged} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <Text style={{ fontFamily: w[700], fontSize: 16.8, lineHeight: 26, color: p.ink }}>{(d.origin || '—') + ' → ' + (d.destination || '—')}</Text>
          <Text style={{ fontFamily: w[700], fontSize: 16, color: '#16a34a' }}>
            {money(d.rate)}
            {rpm ? <Text style={{ fontFamily: w[400], fontSize: 12.8, color: p.ink2 }}>{'  ' + rpm}</Text> : null}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {[d.equipment || 'Van', d.miles ? Number(d.miles).toLocaleString() + ' mi' : null, d.deadhead ? d.deadhead + ' mi deadhead' : null, d.posted_by || 'LoadBoot dispatch'].filter(Boolean).map((s) => tag(s as string))}
        </View>
        <KV k="Commodity" v={d.commodity} />
        <KV k="Weight" v={d.weight} />
        <KV k="Scheduling" v={t.scheduling} />
        <KV k="Pickup" v={[d.pickup_date, t.pickup_window].filter(Boolean).join(' · ')} />
        <KV k="Delivery" v={[d.delivery_date, t.delivery_window].filter(Boolean).join(' · ')} />
        <KV k="Reference" v={t.reference} />
        <View style={{ marginVertical: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#94a3b8', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: 'rgba(148,163,184,0.06)' }}>
          <Text style={{ fontFamily: w[800], fontSize: 14.08, lineHeight: 21.8, color: p.ink }}>🔒  You get this the moment you ACCEPT the load</Text>
          <RowS style={{ marginTop: 6, lineHeight: 22.46 }}>
            {'📍 Exact facility street addresses (pickup & delivery)\n📦 Pickup / release number for the gate\n🏁 Delivery confirmation number\n📅 Appointment confirmation\n🧾 Executed rate confirmation (signed by the broker + LoadBoot)\n🛰 Turn-by-turn trip map with geofenced check-ins'}
          </RowS>
        </View>
        {t.instructions ? (
          <View style={{ marginVertical: 8 }}>
            <RowT>Instructions</RowT>
            <RowS>{t.instructions}</RowS>
          </View>
        ) : null}
        {extra.length ? (
          <View style={{ marginVertical: 8 }}>
            <RowT style={{ marginBottom: 4 }}>Load details</RowT>
            {extra.map(([k, v]) => <KV key={k} k={k} v={v} />)}
          </View>
        ) : null}
        <View style={{ marginTop: 8 }}>
          <RowT>Accessorial rate card</RowT>
          <RowS style={{ marginBottom: 4 }}>Every item is clickable — full policy opens. Posted rates are bold; anything not customized uses the LoadBoot marketplace standard.</RowS>
          {STD.map(([k, label, href, fmt, std]) => {
            const raw = acc[k];
            const has = raw !== undefined && raw !== null && raw !== '';
            return (
              <Row key={k}>
                <Text accessibilityRole="link" onPress={() => { Linking.openURL(POLICY + href).catch(() => {}); }} style={{ fontFamily: w[800], fontSize: 14.08, lineHeight: 21.8, color: p.ink, textDecorationLine: 'underline', textDecorationColor: 'rgba(8,131,247,0.4)' }}>{label}</Text>
                <Text style={{ flexShrink: 1, textAlign: 'right', fontFamily: w[700], fontSize: 16, color: p.ink }}>
                  {has ? fmt(raw) : std}
                  {has ? null : <Text style={{ fontFamily: w[400], fontSize: 11, color: p.ink2 }}>{'  · LoadBoot standard'}</Text>}
                </Text>
              </Row>
            );
          })}
        </View>
        <View style={{ marginTop: 10, borderRadius: 12, borderWidth: 1, borderColor: dark ? 'rgba(52,211,153,0.3)' : '#BBF7D0', backgroundColor: dark ? 'rgba(22,163,74,0.1)' : '#F0FDF4', paddingVertical: 10, paddingHorizontal: 13 }}>
          <Text style={{ fontFamily: w[700], fontSize: 13.6, color: dark ? '#34D399' : '#166534' }}>📍 Tracking</Text>
          <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 20.3, color: dark ? '#A7F3D0' : '#166534', marginTop: 2 }}>{t.tracking_note || 'Location tracking is on from booking until delivery.'}</Text>
        </View>
        {fr ? (
          <View style={{ marginTop: 10, paddingVertical: 9, paddingHorizontal: 12, borderWidth: 1, borderColor: 'rgba(245,158,11,0.35)', borderRadius: 10, backgroundColor: 'rgba(245,158,11,0.07)' }}>
            <RowS style={{ marginTop: 0 }}>{'🏭 Facility ratings from carriers: ' + fr}</RowS>
          </View>
        ) : null}
        {ps ? (
          <View style={{ marginTop: 10, borderLeftWidth: 4, borderLeftColor: btone.c, paddingLeft: 10, paddingVertical: 11, borderRadius: 8 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <RowT>{'Posting party: ' + (ps.posted_by || '—')}</RowT>
              {ps.broker_trust_score != null ? (
                <View style={{ borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: btone.bg }}>
                  <Text style={{ fontFamily: w[800], fontSize: 11.52, color: btone.c }}>{bverified ? '✓ Verified broker' : 'Unverified broker'}</Text>
                </View>
              ) : null}
              {brate ? <Text style={{ fontFamily: w[700], fontSize: 14.4, color: x('gold', '#f59e0b') }}>{'★'.repeat(Math.round(brate)) + '☆'.repeat(5 - Math.round(brate)) + ' ' + brate.toFixed(1)}</Text> : null}
            </View>
            <RowS>{[ps.broker_trust_score != null ? 'Trust ' + ps.broker_trust_score + '/100' : null, ps.loads_delivered != null ? ps.loads_delivered + ' loads delivered' : null, ps.on_time_pct != null ? ps.on_time_pct + '% on-time' : null, ps.loads_submitted != null ? ps.loads_submitted + ' submitted' : null].filter(Boolean).join(' · ') || ps.signal || '—'}</RowS>
            {ps.basis ? <RowS>{ps.basis}</RowS> : null}
          </View>
        ) : null}
      </View>
    );
  }
  return <Sheet title="Load overview" onClose={onClose}>{body}</Sheet>;
}
