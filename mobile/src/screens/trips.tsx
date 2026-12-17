// My Loads — a native copy of loadTrips() in app/carrier/app.js (:5750): the "waiting for approval"
// card, the trip cards (hero, stepper, times, the action grid, "Documents & tools") and the slim
// rows for older finished trips. The opened tools and the popups are in ./trips/parts.tsx; uploads,
// the live-location watcher and the printable pages are in lib/my-loads.ts.
// Differences from the web, on purpose: "LoadBoot live map" opens the native trip map screen;
// live tracking starts by itself only where the phone already allows location (it never asks here).
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentRef } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { CardHead, CpBtn, CpCard, Grad, money, RowS, RowT, StatusPill } from '@/components/cp';
import { toast } from '@/components/toast';
import { TourTarget } from '@/components/tour';
import { rpc, useCarrier } from '@/lib/carrier';
import { hydrate, peekRpc, rpcCached } from '@/lib/rcache';
import { FadeIn, SkelCard } from '@/components/skeleton';
import { ensureLive, errMsg, fmtT, hereNow, isActive, liveTrip, onLive, postLoc, stopLive, toggleLive, type Trip } from '@/lib/my-loads';
import { clearTripIntent, onTripIntent, tripIntent, type TripIntent } from '@/lib/trip-intent';
import { DetailSheet } from '@/screens/loads';
import { openPostingForm } from '@/lib/post-truck';   // bl_disp_0726: backhaul prompt on the trip card
import {
  Act, AssignSheet, CancelSheet, ClaimsPanel, ContactSheet, DeliveryDocsSheet, DispatchSheetSheet, DpackSheet, DwellPanel, EmergencySheet, Grid, HistorySheet, IssuePanel, PodPanel, RatePanel, RcSheet,
  ReloadsPanel, SettleSheet, StartSheet,
} from '@/screens/trips/parts';
import { useCp, w } from '@/theme/cp';

type Popup =
  | { k: 'start' | 'cancel' | 'emergency' | 'assign' | 'dsheet' | 'rc' | 'ddocs' | 'history' | 'settle' | 'dpack'; t: Trip }
  | { k: 'contact' }
  | { k: 'detail'; id: string }
  | null;

/** a dispatcher load the carrier accepted that is not a trip yet (its rate confirmation is still being approved) */
const pendOf = (v: any[] | undefined) => (v || []).filter((b) => !b.trip_id && ['carrier_accepted', 'pending_rc', 'rc_received'].includes(String(b.status || '')));

export default function Trips() {
  const { p } = useCp();
  const { go } = useCarrier();
  const [rows, setRows] = useState<Trip[] | null>(() => peekRpc<Trip[]>('cc_pocket_trips', { p_limit: 80 }) ?? null);
  const [pend, setPend] = useState<any[]>(() => pendOf(peekRpc<any[]>('carrier_my_dispatcher_bookings', { p_limit: 20 })));
  const [failed, setFailed] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [popup, setPopup] = useState<Popup>(null);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const load = useCallback(async () => {
    let list: Trip[];
    try {
      list = (await rpcCached<Trip[]>('cc_pocket_trips', { p_limit: 80 })) || [];
    } catch {
      if (alive.current) setFailed(true);
      return;
    }
    // tracking follows the active trip: on with it, off when nothing is active (:5754)
    const act = list.find((r) => /planned|dispatched|in_transit/.test(String(r.status || '')));
    if (act) ensureLive(String(act.id));
    else stopLive();
    // a dispatcher load the carrier accepted is not a trip until its rate confirmation is approved (:5758)
    const pd = await rpcCached<any[]>('carrier_my_dispatcher_bookings', { p_limit: 20 }).then(pendOf, () => []);
    if (!alive.current) return;
    setFailed(false);
    setPend(pd);
    setRows(list);
  }, []);
  useEffect(() => {
    hydrate().then(() => {
      if (!alive.current) return;
      setRows((cur) => cur ?? peekRpc<Trip[]>('cc_pocket_trips', { p_limit: 80 }) ?? null);
      setPend((cur) => (cur.length ? cur : pendOf(peekRpc<any[]>('carrier_my_dispatcher_bookings', { p_limit: 20 }))));
    });
    queueMicrotask(load);
  }, [load]);

  // The trip map closed with a request (trip-intent.ts): read the list again — the map may have just
  // delivered the trip — then open the emergency popup here, or hand docs / POD to the trip's card.
  const intent = useSyncExternalStore(onTripIntent, tripIntent);
  const [cardAsk, setCardAsk] = useState<TripIntent | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const listY = useRef(0);
  useEffect(() => {
    if (!intent) return;
    let on = true;
    load().then(() => on && setCardAsk(intent));
    return () => {
      on = false;
    };
  }, [intent, load]);
  useEffect(() => {
    if (!cardAsk || !rows) return;
    const t = rows.find((r) => String(r.id) === cardAsk.id);
    if (t && cardAsk.k === 'emergency') queueMicrotask(() => setPopup({ k: 'emergency', t }));
    clearTripIntent(cardAsk);
  }, [cardAsk, rows]);

  let doneSeen = 0;
  const close = () => setPopup(null);
  const pt = popup && 't' in popup ? popup.t : null;

  return (
    <>
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 14, paddingBottom: 24, gap: 14 }}
        refreshControl={<RefreshControl refreshing={pulling} tintColor="#0883F7" colors={['#0883F7']} onRefresh={async () => { setPulling(true); await load(); setPulling(false); }} />}>
        {failed && !rows ? (
          <CpCard>
            <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: p.ink2 }}>Could not load your trips — check your connection.</Text>
            <CpBtn size="sm" title="Retry" onPress={() => { setFailed(false); load(); }} style={{ marginTop: 8 }} />
          </CpCard>
        ) : !rows ? (
          <View style={{ gap: 14 }}>
            <SkelCard lines={2} tall={60} />
            <SkelCard lines={2} tall={60} />
            <SkelCard lines={2} />
          </View>
        ) : (
          <FadeIn style={{ gap: 14 }}>
            {pend.length ? (
              <CpCard style={{ borderColor: '#f59e0b' }}>
                <CardHead title="⏳ Booked — waiting for approval" sub={pend.length + (pend.length === 1 ? ' load' : ' loads')} />
                {pend.map((b, i) => (
                  <View key={String(b.id ?? i)} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: 'rgba(148,163,184,0.18)' }}>
                    <RowT>{(b.origin || '—') + ' → ' + (b.destination || '—')}</RowT>
                    <RowS>
                      {['$' + Number(b.gross || 0).toLocaleString('en-US'), b.miles ? b.miles + ' mi' : null, b.equipment, b.truck ? 'truck ' + b.truck : null,
                        b.pickup_at ? 'pickup ' + new Date(b.pickup_at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null].filter(Boolean).join(' · ')}
                    </RowS>
                    <RowS style={{ marginTop: 4, fontFamily: w[700], color: '#f59e0b' }}>
                      {String(b.status) === 'rc_received'
                        ? 'Rate confirmation received — LoadBoot is approving it. It moves to My trips the moment it is approved.'
                        : 'Your dispatcher is getting the broker’s rate confirmation. Do not roll until it is approved here.'}
                    </RowS>
                  </View>
                ))}
              </CpCard>
            ) : null}
            {!rows.length ? (
              <TourTarget id="trips-empty">
                <CpCard style={{ alignItems: 'center', paddingVertical: 26, paddingHorizontal: 16 }}>
                  <Text style={{ fontSize: 40, lineHeight: 46 }}>🚛</Text>
                  <RowT style={{ marginTop: 10, marginBottom: 4 }}>No trips yet</RowT>
                  <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: p.ink2, textAlign: 'center' }}>Book a load and it appears here with live tracking, documents and settlement.</Text>
                  <CpBtn title="🔎 Browse the Load Board" onPress={() => go('loads')} style={{ marginTop: 12, alignSelf: 'center' }} />
                </CpCard>
              </TourTarget>
            ) : (
              <View onLayout={(e) => { listY.current = e.nativeEvent.layout.y; }}>
              <TourTarget id="trips-list">
                <CpCard>
                  <CardHead title="My trips" sub={rows.length + ' total'} />
                  {rows.map((t, i) => {
                    // a finished trip after the first two is one slim row; "Details" opens the full card (:6285)
                    const done = !/planned|dispatched|in_transit/.test(String(t.status || ''));
                    const slim = done && ++doneSeen > 2;
                    const ask = cardAsk && cardAsk.id === String(t.id) && cardAsk.k !== 'emergency' ? cardAsk : null;
                    return <TripCard key={String(t.id)} t={t} slim={slim} first={i === 0} reload={load} open={setPopup} ask={ask} showAt={(y) => scroll.current?.scrollTo({ y: Math.max(0, listY.current + y - 12), animated: true })} />;
                  })}
                </CpCard>
              </TourTarget>
              </View>
            )}
          </FadeIn>
        )}
      </ScrollView>

      {popup?.k === 'start' && pt ? <StartSheet t={pt} onClose={close} onInApp={() => router.push({ pathname: '/trip-map', params: { id: String(pt.id) } })} /> : null}
      {popup?.k === 'cancel' && pt ? <CancelSheet t={pt} onClose={close} onDone={() => { close(); load(); }} /> : null}
      {popup?.k === 'emergency' && pt ? <EmergencySheet t={pt} onClose={close} /> : null}
      {popup?.k === 'assign' && pt ? <AssignSheet t={pt} onClose={close} onDone={() => { close(); load(); }} onFleet={() => go('fleet')} /> : null}
      {popup?.k === 'dsheet' && pt ? <DispatchSheetSheet t={pt} onClose={close} /> : null}
      {popup?.k === 'rc' && pt ? <RcSheet t={pt} onClose={close} /> : null}
      {popup?.k === 'ddocs' && pt ? <DeliveryDocsSheet t={pt} onClose={close} /> : null}
      {popup?.k === 'history' && pt ? <HistorySheet t={pt} onClose={close} /> : null}
      {popup?.k === 'settle' && pt ? <SettleSheet t={pt} onClose={close} onFinance={() => go('finance')} /> : null}
      {popup?.k === 'dpack' && pt ? <DpackSheet t={pt} onClose={close} /> : null}
      {popup?.k === 'contact' ? <ContactSheet onClose={close} onSupport={() => go('support')} /> : null}
      {popup?.k === 'detail' ? <DetailSheet id={popup.id} onClose={close} /> : null}
    </>
  );
}

/** tripStepper() :5736 */
function Stepper({ status }: { status?: string }) {
  const { dark, x } = useCp();
  const st = (status || '').toLowerCase();
  if (st === 'canceled' || st === 'cancelled') return <RowS style={{ color: '#dc2626', fontFamily: w[700], marginVertical: 10, marginHorizontal: 2 }}>Trip canceled</RowS>;
  const cur = st === 'dispatched' ? 1 : st === 'in_transit' ? 2 : st === 'delivered' || st === 'invoiced' || st === 'paid' ? 3 : 0;
  const idle = dark ? { bg: '#16233c', bd: '#223250', fg: '#8ea2c3' } : { bg: '#e2e8f0', bd: '#e2e8f0', fg: x('ink3', '#94a3b8') };
  const okC = dark ? '#34d399' : '#16a34a';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 14, marginHorizontal: 2, marginBottom: 6 }}>
      {['Booked', 'Dispatched', 'In transit', 'Delivered'].map((label, i) => {
        const done = i < cur, on = i === cur;
        return [
          i > 0 ? <View key={'l' + i} style={{ flex: 1, height: 3, borderRadius: 2, marginTop: 11, marginHorizontal: -4, backgroundColor: i <= cur ? okC : idle.bd }} /> : null,
          <View key={label} style={{ alignItems: 'center' }}>
            <View style={[{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? okC : on ? '#0883F7' : idle.bg, borderColor: done ? okC : on ? '#0883F7' : idle.bd }, on ? { boxShadow: '0px 0px 0px 4px rgba(8,131,247,0.18)' } : null]}>
              <Text style={{ fontFamily: w[800], fontSize: 11.52, color: done ? (dark ? '#06281c' : '#fff') : on ? '#fff' : idle.fg }}>{done ? '✓' : String(i + 1)}</Text>
            </View>
            <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 10.24, lineHeight: 15.87, marginTop: 6, color: done || on ? (dark ? '#eaf1fb' : '#10223B') : idle.fg }}>{label}</Text>
          </View>,
        ];
      })}
    </View>
  );
}

/** the ticking "⏱ Pickup in 04:59:53" box (:6138) */
function Countdown({ t }: { t: Trip }) {
  const { x } = useCp();
  const toPickup = t.status === 'planned' || t.status === 'dispatched';
  const tgt = new Date(toPickup ? t.scheduled_pickup : t.scheduled_delivery || t.scheduled_pickup).getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  let d = Math.floor((tgt - now) / 1000);
  const late = d < 0;
  if (late) d = -d;
  const hh = Math.floor(d / 3600), mm = Math.floor((d % 3600) / 60), ss = d % 60;
  const z = (n: number) => String(n).padStart(2, '0');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 10, paddingVertical: 10, paddingHorizontal: 13, borderRadius: 12, borderWidth: 1, backgroundColor: late ? 'rgba(239,68,68,0.10)' : 'rgba(252,83,5,0.08)', borderColor: late ? 'rgba(239,68,68,0.35)' : 'rgba(252,83,5,0.25)' }}>
      <Text style={{ flexShrink: 1, fontFamily: w[800], fontSize: 12.48, letterSpacing: 0.75, textTransform: 'uppercase', color: x('ink3', '#8ea2c3') }}>
        {late ? (toPickup ? '⚠ Pickup overdue by' : '⚠ Delivery overdue by') : toPickup ? '⏱ Pickup in' : '⏱ Delivery in'}
      </Text>
      <Text style={{ fontFamily: w[700], fontSize: 18.4, fontVariant: ['tabular-nums'], color: late ? x('danger', '#f87171') : x('warn', '#FC5305') }}>{hh >= 48 ? Math.floor(hh / 24) + ' d ' + (hh % 24) + ' h' : z(hh) + ':' + z(mm) + ':' + z(ss)}</Text>
    </View>
  );
}

/** "🔴 You are LATE to pickup" / "⏱ Roll now — pickup at risk" (:6158) */
function Risk({ t }: { t: Trip }) {
  const { x } = useCp();
  const [a, setA] = useState<any>(null);
  useEffect(() => {
    let on = true;
    rpc<any>('cc_trip_pickup_status', { p_trip: t.id }).then((v) => on && setA(v), () => {});
    return () => {
      on = false;
    };
  }, [t.id]);
  if (!a || (a.risk !== 'at_risk' && a.risk !== 'late')) return null;
  const isLate = a.risk === 'late';
  const col = isLate ? x('danger', '#fca5a5') : x('gold', '#fcd34d');
  return (
    <View style={{ marginTop: 10, paddingVertical: 11, paddingHorizontal: 13, borderRadius: 12, borderWidth: 1, borderColor: isLate ? x('danger', '#ef4444') : x('gold', '#f59e0b'), backgroundColor: isLate ? 'rgba(239,68,68,0.12)' : 'rgba(245,158,11,0.12)' }}>
      <Text style={{ fontFamily: w[800], fontSize: 15.2, lineHeight: 23.56, color: col }}>{isLate ? '🔴 You are LATE to pickup' : '⏱ Roll now — pickup at risk'}</Text>
      <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 19.68, color: col, marginTop: 3 }}>
        {(a.distance_mi ? '~' + a.distance_mi + ' mi to pickup · ~' + a.eta_h + 'h drive. ' : '') +
          (isLate ? 'You have not moved toward pickup in time — move now, or tap “⚠ Report issue → Emergency” if you broke down. The broker may cancel (no TONU if you never moved).' : 'Depart now to make the pickup window.')}
      </Text>
    </View>
  );
}

const openMaps = (dest: string) => Linking.openURL('https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(dest)).catch(() => toast('Could not open the map app.'));

type PanelKey = 'issue' | 'pod' | 'dwell' | 'claims' | 'reloads' | 'rate';

function TripCard({ t, slim, first, reload, open, ask, showAt }: { t: Trip; slim: boolean; first: boolean; reload: () => void; open: (p: Popup) => void; ask: TripIntent | null; showAt: (y: number) => void }) {
  const { p, x, dark } = useCp();
  const { go } = useCarrier();
  const [full, setFull] = useState(false);
  const [more, setMore] = useState(false);
  const [panels, setPanels] = useState<Set<PanelKey>>(new Set());
  const [confirm, setConfirm] = useState<'' | 'busy' | 'done' | 'err'>('');
  const [deliver, setDeliver] = useState(false);
  const [share, setShare] = useState('');
  const [liveMsg, setLiveMsg] = useState('');
  const tracking = useSyncExternalStore(onLive, liveTrip) === String(t.id);
  // asked by the trip map: open "Documents & tools" or the POD panel on this card and bring it into view
  const cardY = useRef(0);
  const toolsY = useRef(0);
  const askN = ask ? ask.n : 0;
  const askK = ask ? ask.k : null;
  useEffect(() => {
    if (!askN) return;
    queueMicrotask(() => {
      setFull(true);
      if (askK === 'docs') setMore(true);
      else setPanels((s) => new Set(s).add('pod'));
    });
    const id = setTimeout(() => showAt(cardY.current + toolsY.current), 250);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askN]);

  const box = dark
    ? { borderWidth: 1, borderColor: '#22314e', borderRadius: 14, paddingVertical: 13, paddingHorizontal: 15, marginBottom: 10, backgroundColor: 'rgba(255,255,255,0.024)' }
    : { borderWidth: 1, borderColor: '#eef2f8', borderRadius: 16, paddingVertical: 13, boxShadow: '0px 8px 22px -18px rgba(2,12,30,0.3)' };

  if (slim && !full) {
    const when = t.delivered_at || t.updated_at || t.created_at;
    const d9 = when ? new Date(when).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
    return (
      <View style={[box, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <RowT>
            <Text numberOfLines={1}>{(t.origin || '') + ' → ' + (t.destination || '')}</Text>
          </RowT>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
            <StatusPill status={t.status} />
            {d9 ? <RowS style={{ marginTop: 0 }}>{' · ' + d9}</RowS> : null}
          </View>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontFamily: w[800], fontSize: 16, color: p.ink }}>{money(t.rate || 0)}</Text>
          <CpBtn size="sm" ghost title="Details ▾" onPress={() => setFull(true)} style={{ marginTop: 4 }} />
        </View>
      </View>
    );
  }

  const active = isActive(t);
  const locked = active && /dispatched|in_transit/.test(String(t.status || ''));
  const canPod = t.status === 'delivered' || t.status === 'invoiced';
  const cancelled = /cancel/.test(String(t.status || '').toLowerCase());
  const tog = (k: PanelKey) => setPanels((s) => {
    const n = new Set(s);
    if (n.has(k)) n.delete(k);
    else n.add(k);
    return n;
  });
  const pop = (k: 'start' | 'cancel' | 'emergency' | 'assign' | 'dsheet' | 'rc' | 'ddocs' | 'history' | 'settle' | 'dpack') => () => open({ k, t });

  const doConfirm = async () => {
    setConfirm('busy');
    try {
      await rpc('cc_pocket_confirm_trip', { p_trip: t.id });
      setConfirm('done');
    } catch {
      setConfirm('err');
    }
  };
  const doDeliver = async () => {
    setDeliver(true);
    try {
      await rpc('cc_pocket_advance_trip', { p_trip: t.id, p_status: 'delivered' });
      reload();
    } catch (e) {
      setDeliver(false);
      toast(errMsg(e, 'Could not update.'));
    }
  };
  const doShare = async () => {
    setShare('Locating…');
    const here = await hereNow();
    if (here === 'denied') return setShare('Permission denied');
    if (here === 'none') return setShare('GPS not available');
    try {
      await rpc('cc_pocket_set_consent', { p_trip: t.id, p_consent: true });
      await postLoc(String(t.id), here.lat, here.lng, 'portal');
      setShare('📍 Shared ✓');
    } catch {
      setShare('Could not share');
    }
  };
  const doLive = async () => {
    setLiveMsg('Starting…');
    setLiveMsg((await toggleLive(String(t.id))) || '');
  };

  const late = (act?: string | null, sch?: string | null) => {
    if (!act || !sch || t.pickup_mode === 'fcfs') return '';
    const m = Math.round((new Date(act).getTime() - new Date(sch).getTime()) / 60000);
    return m > 5 ? ' · ' + (m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm') + ' late' : ' · on time';
  };
  const tRow = (label: string, sch?: string | null, act?: string | null) =>
    sch || act ? (
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 2 }}>
        <RowS style={{ fontFamily: w[800] }}>{label}</RowS>
        <RowS style={{ flexShrink: 1, textAlign: 'right' }}>
          {act ? '✓ ' + fmtT(act) : sch ? 'due ' + fmtT(sch) : '—'}
          <Text style={{ fontFamily: w[800], color: late(act, sch).includes('late') ? x('danger', '#f87171') : x('ok', '#4ade80') }}>{late(act, sch)}</Text>
        </RowS>
      </View>
    ) : null;
  const ab = (color: string, letter: string, txt?: string | null) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 3 }}>
      <View style={{ width: 19, height: 19, borderRadius: 10, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: w[800], fontSize: 11, color: '#fff' }}>{letter}</Text>
      </View>
      <Text style={{ flexShrink: 1, fontFamily: w[700], fontSize: 14.72, lineHeight: 22.8, color: x('ink', '#eef3fb') }}>{txt || '—'}</Text>
    </View>
  );
  const ev = t.cancel_evidence || {};
  const stale = t.cancel_fault === 'stale_load' || !!ev.stale;
  const g = Number(t.rate || 0);

  return (
    <View style={box} onLayout={(e) => { cardY.current = e.nativeEvent.layout.y; }}>
      {/* hero: route, rate, status, risk, countdown, the big map button */}
      <View style={{ borderRadius: 16, paddingTop: 15, paddingHorizontal: 16, paddingBottom: 14, overflow: 'hidden' }}>
        <Grad colors={dark ? ['#0b1220', '#13253f'] : p.hero} angle={dark ? 135 : 160} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            {ab('#0883F7', 'A', t.origin)}
            {ab('#FC5305', 'B', t.destination)}
          </View>
          <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
            <Text style={{ fontFamily: w[800], fontSize: 21.6, lineHeight: 33.5, color: x('ink', '#fff') }}>{money(g)}</Text>
            <StatusPill status={t.status} />
          </View>
        </View>
        {t.pickup_mode === 'fcfs' && active ? (
          <View style={{ marginTop: 10, paddingVertical: 9, paddingHorizontal: 13, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(245,158,11,0.3)', backgroundColor: 'rgba(245,158,11,0.10)' }}>
            <Text style={{ fontFamily: w[800], fontSize: 13.12, lineHeight: 20.3, color: x('gold', '#fbbf24') }}>⚡ FCFS — first come, first served · no appointment clock, arrive within the window</Text>
          </View>
        ) : null}
        {active && (t.status === 'planned' || t.status === 'dispatched') ? <Risk t={t} /> : null}
        {active && t.pickup_mode !== 'fcfs' && (t.scheduled_pickup || t.scheduled_delivery) ? <Countdown t={t} /> : null}
        {active ? (
          <Pressable accessibilityRole="button" onPress={pop('start')} style={({ pressed }) => ({ marginTop: 10, padding: 14, borderRadius: 14, alignItems: 'center', backgroundColor: '#FC5305', boxShadow: '0px 0px 18px rgba(252,83,5,0.3)', opacity: pressed ? 0.9 : 1 })}>
            <Text style={{ fontFamily: w[800], fontSize: 16, color: '#fff' }}>{t.status === 'planned' ? '▶  Start your trip' : '🗺  Continue live trip'}</Text>
          </Pressable>
        ) : null}
      </View>

      <Stepper status={t.status} />

      {cancelled ? (
        <View style={{ marginTop: 8, marginHorizontal: 2, marginBottom: 2, paddingVertical: 11, paddingHorizontal: 13, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(239,68,68,0.28)', backgroundColor: 'rgba(239,68,68,0.08)' }}>
          <Text style={{ fontFamily: w[800], fontSize: 14.72, color: x('danger', '#f87171') }}>{t.cancelled_by === 'broker' ? '✕ Cancelled by the broker' : '✕ Trip cancelled'}</Text>
          {t.cancel_reason ? <RowS style={{ marginTop: 3 }}>{'Reason: ' + t.cancel_reason}</RowS> : null}
          {t.cancel_fault && t.cancelled_by === 'broker' ? (
            t.cancel_fault === 'carrier' ? (
              <View style={{ marginTop: 9, paddingVertical: 11, paddingHorizontal: 13, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(239,68,68,0.4)', backgroundColor: 'rgba(239,68,68,0.12)' }}>
                <Text style={{ fontFamily: w[800], fontSize: 14.4, color: x('danger', '#fca5a5') }}>⛔ No TONU — you cannot claim this load</Text>
                <RowS style={{ marginTop: 4 }}>It was cancelled because your truck did not move toward pickup in time. Under the signed rate confirmation, a late / no-show carrier does NOT qualify for TONU — this is decided from your GPS, not opinion.</RowS>
                <View style={{ marginTop: 8, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 9, backgroundColor: dark ? 'rgba(0,0,0,0.25)' : 'rgba(16,34,59,0.06)' }}>
                  <Text style={{ fontFamily: w[700], fontSize: 12.48, color: x('ink', '#e5edf8'), marginBottom: 3 }}>📍 GPS evidence recorded at cancellation</Text>
                  {ev.distance_mi != null ? <RowS>{'• Truck was ~' + ev.distance_mi + ' mi from pickup and ' + (ev.moving ? 'moving' : 'NOT moving toward it')}</RowS> : null}
                  {ev.must_depart_by ? <RowS>{'• You had to depart by ' + fmtT(ev.must_depart_by) + ' to make the appointment'}</RowS> : null}
                  {ev.hours_to_pickup != null ? <RowS>{'• Pickup was ' + (Number(ev.hours_to_pickup) < 0 ? Math.abs(Math.round(ev.hours_to_pickup)) + 'h overdue' : 'in ' + Math.round(ev.hours_to_pickup) + 'h') + ' when the load was cancelled'}</RowS> : null}
                  {ev.eta_h != null ? <RowS>{'• Your ETA to pickup was ~' + ev.eta_h + 'h — too late for the window'}</RowS> : null}
                </View>
                <RowS style={{ marginTop: 7 }}>Was this a verified breakdown or emergency? Use “⚠ Report issue → Emergency” to appeal — a proven emergency is never penalised.</RowS>
              </View>
            ) : (
              <View style={{ marginTop: 9, paddingVertical: 11, paddingHorizontal: 13, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(34,197,94,0.4)', backgroundColor: 'rgba(34,197,94,0.12)' }}>
                <Text style={{ fontFamily: w[800], fontSize: 14.4, color: x('ok', '#4ade80') }}>{stale ? '✓ TONU owed — this load was already stale' : '✓ TONU filed for you — you were on track'}</Text>
                <RowS style={{ marginTop: 4 }}>
                  {stale
                    ? 'This load’s pickup time had ALREADY passed when you booked it — the lateness isn’t yours, it was a stale listing. So a TONU is owed and it does NOT count against your reliability. A claim was auto-filed; dispatch reviews it.'
                    : 'Your GPS showed you were moving toward pickup and on time, so the broker cancelling means a TONU is owed. A claim was auto-filed with your evidence — dispatch will review it. This does NOT count against your health. Open “💰 Pay claims” below to track it.'}
                </RowS>
              </View>
            )
          ) : null}
          <RowS style={{ marginTop: 8 }}>This load is no longer assigned to you. Pick up a replacement on the Load Board.</RowS>
          <CpBtn size="sm" title="🔎 Browse Load Board" fill={['#0883F7']} onPress={() => go('loads')} style={{ marginTop: 9 }} />
        </View>
      ) : null}

      {t.started_at || t.delivered_at || t.scheduled_pickup ? (
        <View style={{ marginTop: 6, marginBottom: 2, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: p.line }}>
          {tRow('Pickup' + (t.pickup_mode === 'fcfs' ? ' (FCFS)' : ''), t.scheduled_pickup, t.started_at)}
          {tRow('Delivery', t.scheduled_delivery, t.delivered_at)}
        </View>
      ) : null}

      <TourTarget id={first ? 'trip-actions' : 'trip-actions-' + t.id} style={{ marginTop: 10 }}>
        <Grid>
          {t.status === 'dispatched' ? <Act label={confirm === 'done' ? 'Confirmed ✓' : confirm === 'err' ? 'Error — try again' : 'Confirm'} disabled={confirm === 'busy' || confirm === 'done'} onPress={doConfirm} /> : null}
          {t.status === 'in_transit' ? <Act kind="blue" label={deliver ? 'Saving…' : '✓ Mark delivered'} disabled={deliver} onPress={doDeliver} /> : null}
          {t.load_id ? <Act label="🔍 Load details" onPress={() => open({ k: 'detail', id: String(t.load_id) })} /> : null}
          <Act kind="fill" fill="#16a34a" label="📦 Dispatch pack" onPress={pop('dpack')} />
          {active ? <Act icon="clock" label="Arrive / depart" onPress={() => tog('dwell')} /> : null}
          <Act icon="finance" label="Pay claims" onPress={() => tog('claims')} />
          {canPod ? <Act icon="docs" label="Proof of delivery" onPress={() => tog('pod')} /> : null}
          {active ? <Act icon="alert" label="Report issue" onPress={() => tog('issue')} /> : null}
          {active ? <Act label="🚨 Emergency" line="#dc2626" color={x('danger', '#dc2626')} onPress={pop('emergency')} /> : null}
          {t.destination && (t.status === 'dispatched' || t.status === 'in_transit') ? <Act icon="undo" label="Post backhaul" onPress={() => openPostingForm(null, 'backhaul', { origin: String(t.destination) })} /> : null}
          <Act label="📞 Contact" onPress={() => open({ k: 'contact' })} />
          {t.status === 'planned' || t.status === 'dispatched' ? <Act label="✕ Cancel load" color={x('danger', '#f87171')} onPress={pop('cancel')} /> : null}
        </Grid>
      </TourTarget>

      <View onLayout={(e) => { toolsY.current = e.nativeEvent.layout.y; }} />
      <Grid style={{ marginTop: 4 }}>
        <Act full label={more ? '📁 Documents & tools ▴' : '📁 Documents & tools ▾'} onPress={() => setMore(!more)} />
      </Grid>
      {more ? (
        <Grid style={{ marginTop: 6 }}>
          <Act kind="fill" fill="#f97316" color="#0b1b33" label="💰 Settlement" onPress={pop('settle')} />
          <Act icon="clipboard" label="Dispatch sheet" onPress={pop('dsheet')} />
          <Act icon="receipt" label="Rate con" onPress={pop('rc')} />
          {canPod ? <Act icon="loads" label="Delivery docs" onPress={pop('ddocs')} /> : null}
          <Act label="🕑 History" onPress={pop('history')} />
          {active && t.destination ? <Act label="🧭 Navigate" onPress={() => openMaps(String(t.destination))} /> : null}
          {active ? <Act icon="pin" label={share || 'Share location'} disabled={share === 'Locating…'} onPress={doShare} /> : null}
          {active ? (
            locked && tracking ? (
              <Act kind="fill" fill="#16a34a" label="🛰 Tracking LOCKED ON until delivery" onPress={() => toast('Tracking is required until delivery — it stops automatically when you deliver. For a verified on-road emergency, use the Emergency button.', 'warning', 'Tracking locked')} />
            ) : (
              <Act label={liveMsg || (tracking ? '🛰 Tracking ON — tap to stop' : '🛰 Live tracking')} disabled={liveMsg === 'Starting…'} onPress={doLive} />
            )
          ) : null}
          {active ? <Act icon="user" label="Assign driver/truck" onPress={pop('assign')} /> : null}
          {t.destination && (t.status === 'in_transit' || t.status === 'delivered' || t.status === 'dispatched') ? <Act icon="refresh" label="Reloads" onPress={() => tog('reloads')} /> : null}
          {canPod ? <Act label="⭐ Rate" onPress={() => tog('rate')} /> : null}
        </Grid>
      ) : null}

      {panels.has('issue') ? <IssuePanel t={t} /> : null}
      {panels.has('pod') ? <PodPanel t={t} /> : null}
      {panels.has('dwell') ? <DwellPanel t={t} /> : null}
      {panels.has('claims') ? <ClaimsPanel t={t} /> : null}
      {panels.has('reloads') ? <ReloadsPanel t={t} /> : null}
      {panels.has('rate') ? <RatePanel t={t} /> : null}
    </View>
  );
}
