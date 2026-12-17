// Fleet — a native copy of loadFleet() in app/carrier/app.js (:6542): compliance alerts, the fleet
// plan (assign-optimizer.js), fleet optimization (90 days), ELD & telematics (./fleet/eld.tsx), the
// capacity line, Drivers (./fleet/access.tsx), Trucks & equipment with the driver on each truck,
// "Services you offer" and the service & maintenance log. The two forms are in fleet-forms.tsx.
// Two things differ from the web on purpose (told to the owner):
//  • the FMCSA / maintenance banners stay on screen together with the "Compliance alerts" card — on
//    the web whichever answer arrives last wipes the other (mount(alertHost) at :7167);
//  • the truck and service rows have side padding (on the web their text touches the row's edge).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { CardHead, CpBtn, CpCard, Grad, Icon, money, Pill, RowS, RowT } from '@/components/cp';
import { Field, Row as CpRow, Select, Sheet } from '@/components/cpx';
import { alertToast, toast } from '@/components/toast';
import { rpc, useCarrier } from '@/lib/carrier';
import { DeepScroll, DeepTarget, openDeepLink } from '@/lib/deep';
import { hydrate, peekRpc, rpcCached, warm } from '@/lib/rcache';
import { FadeIn, SkelCard } from '@/components/skeleton';
import { onFleetSaved, openDriverForm, openTruckForm } from '@/lib/fleet-forms';
import { ask, DriverAccess } from '@/screens/fleet/access';
import { EldCard } from '@/screens/fleet/eld';
import { Empty } from '@/screens/fleet/empty';
import { DateField, liveFor, onPosted, openPostingForm, placeTxt } from '@/screens/post-truck';
import { useCp, w } from '@/theme/cp';
import { CoiMore } from '@/screens/dash/availability';   // bl_comp_0723

type Row = Record<string, any>;
const soft = <T,>(q: Promise<T>, fb: T): Promise<T> => q.then((v) => (v == null ? fb : v), () => fb);
const errOf = (e: unknown, fb: string) => String((e && (e as Error).message) || fb);

const Muted = ({ children }: { children: ReactNode }) => {
  const { p } = useCp();
  return <Text style={{ fontFamily: w[400], fontSize: 14.4, lineHeight: 22.3, color: p.ink2, textAlign: 'center', paddingVertical: 14 }}>{children}</Text>;
};

/** .cpx-banner amber / red / blue */
function Banner({ tone, icon, text, onPress }: { tone: 'amber' | 'red' | 'blue'; icon: string; text: string; onPress: () => void }) {
  const { p, dark } = useCp();
  const [bg, fg] = tone === 'blue' ? (dark ? ['rgba(8,131,247,0.16)', '#93c5fd'] : ['#dbeafe', '#1e40af']) : p.banner[tone];
  const t = { fontFamily: w[700], fontSize: 14.72, lineHeight: 20, color: fg };
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 16, backgroundColor: bg }}>
      <Icon name={icon} size={15} color={fg} />
      <Text style={[t, { flex: 1 }]}>{text}</Text>
      <Text style={[t, { fontFamily: w[800] }]}>›</Text>
    </Pressable>
  );
}

/** .cp-trip inside a card — one truck / one service record */
function Item({ children }: { children: ReactNode }) {
  const { dark } = useCp();
  return <View style={{ borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.07)' : '#eef2f8', borderRadius: dark ? 14 : 16, paddingVertical: 13, paddingHorizontal: 14, marginBottom: 10, backgroundColor: dark ? 'rgba(255,255,255,0.025)' : 'transparent' }}>{children}</View>;
}

// ---------------------------------------------------------------- Fleet plan (assign-optimizer.js)
// Each state says what it means and what to do next: no truck → add one; nothing fits → post the truck; a plan → open it on the board.

const plural = (n: number, one: string, many?: string) => n + ' ' + (n === 1 ? one : many || one + 's');

function PlanHead({ icon, eyebrow, title, pill }: { icon: string; eyebrow: string; title: string; pill?: string }) {
  const { p, x, dark } = useCp();
  const blue = dark ? '#7CC0FF' : '#0A6FD6';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,131,247,0.15)' }}>
        <Icon name={icon} size={21} color={blue} sw={2.1} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.1, color: blue }}>{eyebrow}</Text>
        <Text style={{ fontFamily: w[800], fontSize: 16.5, lineHeight: 23, color: p.ink }}>{title}</Text>
      </View>
      {pill ? (
        <View style={{ borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: 'rgba(52,211,153,0.16)' }}>
          <Text style={{ fontFamily: w[800], fontSize: 11.52, color: (dark ? '#34d399' : x('ok', '#15803d')) }}>{pill}</Text>
        </View>
      ) : null}
    </View>
  );
}

function PlanSub({ children }: { children: ReactNode }) {
  const { p } = useCp();
  return <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 20, color: p.ink2, marginTop: 10 }}>{children}</Text>;
}

function PlanTiles({ tiles }: { tiles: [string, string, boolean?][] }) {
  const { p, x, dark } = useCp();
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
      {tiles.map(([n, label, ok], i) => (
        <View key={i} style={{ flex: 1, borderWidth: 1, borderColor: p.line, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 11, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' }}>
          <Text style={{ fontFamily: w[800], fontSize: 20, lineHeight: 24, color: ok ? (dark ? '#34d399' : x('ok', '#15803d')) : p.ink, fontVariant: ['tabular-nums'] }}>{n}</Text>
          <Text style={{ fontFamily: w[400], fontSize: 11.52, lineHeight: 16, color: p.ink2 }}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

function PlanBox({ title, children }: { title?: string; children: ReactNode }) {
  const { p, dark } = useCp();
  return (
    <View style={{ marginTop: 12, borderWidth: 1, borderColor: p.line, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#F8FAFD' }}>
      {title ? <Text style={{ fontFamily: w[800], fontSize: 11.52, letterSpacing: 0.7, textTransform: 'uppercase', color: p.ink2, marginBottom: 4 }}>{title}</Text> : null}
      {children}
    </View>
  );
}

function PlanHow({ title, rows }: { title?: string; rows: [string, string][] }) {
  const { p, dark } = useCp();
  return (
    <PlanBox title={title}>
      {rows.map(([ic, t], i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 5 }}>
          <View style={{ width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,131,247,0.12)' }}>
            <Icon name={ic} size={14} color={dark ? '#7CC0FF' : '#0A6FD6'} sw={2} />
          </View>
          <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.12, lineHeight: 19, color: p.ink }}>{t}</Text>
        </View>
      ))}
    </PlanBox>
  );
}

const HOW_PICKS: [string, string][] = [
  ['truck', 'The truck’s equipment fits the load'],
  ['chart', 'Best $/mile after the deadhead from that truck’s last drop'],
  ['refresh', 'A reload is lined up after the delivery'],
];

function TruckBadge() {
  const { dark } = useCp();
  return (
    <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(8,131,247,0.14)' : '#EAF3FF' }}>
      <Icon name="truck" size={15} color={dark ? '#7CC0FF' : '#0A6FD6'} sw={2} />
    </View>
  );
}

function FleetPlan() {
  const { p, x, dark } = useCp();
  const { go } = useCarrier();
  const [av, setAv] = useState<{ trucks: Row[]; posts: any[]; at?: any } | null>(null);
  const [st, setSt] = useState<{ d?: Row; err?: string }>(() => {
    const v = peekRpc<Row>('carrier_fleet_plan', {});
    return v === undefined ? {} : { d: v || {} };
  });
  useEffect(() => {
    let on = true;
    rpcCached<Row>('carrier_fleet_plan', {}).then((d) => on && setSt({ d: d || {} }), (e) => on && setSt({ err: errOf(e, 'Could not build the plan.') }));
    // bl_disp_0721: which free trucks already have availability live (the button follows it: none / some / all)
    const readAv = () => Promise.all([rpc<any>('cc_my_availability_trucks').catch(() => null), rpc<any>('cc_my_truck_postings').catch(() => [])])
      .then(([at, ps]) => on && setAv({ trucks: (at && Array.isArray(at.trucks) ? at.trucks : []) as Row[], posts: Array.isArray(ps) ? ps : (ps && ps.rows) || [], at }));
    readAv();
    const off = onPosted(readAv);
    return () => {
      on = false;
      off();
    };
  }, []);
  const ok = (dark ? '#34d399' : x('ok', '#15803d')), blue = dark ? '#7CC0FF' : '#0A6FD6';
  const k: Row = (st.d && st.d.kpis) || {};
  const plan: Row[] = (st.d && st.d.plan) || [];
  const T = +k.trucks || 0, busy = +k.busy || 0, free = Math.max(T - busy, 0);
  const usd = (n: unknown) => '$' + Number(n || 0).toLocaleString('en-US');
  const item = { borderWidth: 1, borderColor: p.line, borderRadius: 14, padding: 12, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' } as const;

  if (st.err) return (<CpCard><PlanHead icon="pin" eyebrow="FLEET PLAN" title="Plan not available right now" /><PlanSub>{st.err}</PlanSub></CpCard>);
  if (!st.d) return (<CpCard><PlanHead icon="pin" eyebrow="FLEET PLAN" title="Building your plan…" /><PlanSub>Checking the live board against each of your trucks.</PlanSub></CpCard>);
  if (!T && !plan.length)
    return (
      <CpCard>
        <PlanHead icon="pin" eyebrow="FLEET PLAN" title="Add a truck to get a plan" />
        <PlanSub>The plan matches live loads to each of your trucks, so it needs at least one truck to work with.</PlanSub>
        <PlanHow title="How the plan picks a load" rows={HOW_PICKS} />
        <CpBtn title="+ Add truck" onPress={() => openTruckForm(null)} style={{ alignSelf: 'stretch', marginTop: 12 }} />
      </CpCard>
    );
  if (!plan.length) {
    // bl_disp_0721 (owner, 17 Dec 2026): the button follows what is already posted — none / some / all of the free trucks
    const freeT = av ? av.trucks.filter((t) => !t.trip && !t.paused) : [];
    const liveT = av ? freeT.map((t) => liveFor(av.posts, t.id)).filter(Boolean) as Row[] : [];
    const restT = av ? freeT.filter((t) => !liveFor(av.posts, t.id)) : [];
    const known = !!av && freeT.length > 0;
    const allLive = known && !restT.length;
    const someLive = known && liveT.length > 0 && restT.length > 0;
    const okLines = liveT.length ? (
      <View style={{ gap: 6, marginTop: 12 }}>
        {liveT.map((r) => (
          <View key={String(r.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: 'rgba(22,163,74,0.30)', backgroundColor: 'rgba(22,163,74,0.07)', borderRadius: 12, paddingVertical: 9, paddingHorizontal: 11 }}>
            <Icon name="check" size={15} color={ok} sw={2.4} />
            <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.2, lineHeight: 19, color: dark ? '#bbf7d0' : '#166534' }}>
              <Text style={{ fontFamily: w[800] }}>{r.unit_no || 'Truck'}</Text>{' live in ' + placeTxt(r) + (r.hours_left != null ? ' · ' + Math.max(0, Math.round(+r.hours_left)) + ' h left' : '')}
            </Text>
          </View>
        ))}
      </View>
    ) : null;
    return (
      <CpCard>
        <PlanHead icon="pin" eyebrow="FLEET PLAN" title={!free ? 'Every truck is on a load' : allLive ? 'Posted — waiting for a match' : 'No matching loads right now'} />
        <PlanSub>
          {!free
            ? (T === 1 ? 'Your truck is' : 'All ' + T + ' trucks are') + ' busy. The next plan shows here as soon as one comes free.'
            : allLive
              ? (liveT.length === 1 ? 'Your truck has availability posted' : 'Every free truck has availability posted') + ' and nothing on the board fits yet. Your dispatcher is on it, and you get an alert the moment a load matches.'
              : someLive
                ? liveT.length + ' of ' + freeT.length + ' free trucks have availability posted. Post the other' + (restT.length === 1 ? ' one' : 's') + ' so your dispatcher works ' + (restT.length === 1 ? 'it' : 'them') + ' too.'
                : plural(free, 'truck is', 'trucks are') + ' free and none has availability posted. Your dispatcher only works trucks with availability posted — post where each will be empty.'}
        </PlanSub>
        <PlanTiles tiles={allLive || someLive ? [[String(T), 'Trucks'], [String(liveT.length), 'Posted', true], someLive ? [String(restT.length), 'Not posted'] : [String(busy), 'On loads']] : [[String(T), 'Trucks'], [String(busy), 'On loads'], [String(free), 'Free', free > 0]]} />
        {okLines}
        <PlanHow title="How the plan picks a load" rows={HOW_PICKS} />
        {!free ? null : allLive ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <CpBtn ghost icon="truck" title={liveT.length === 1 ? 'Open post' : 'Open posts'} onPress={() => openPostingForm(null, 'empty')} style={{ flex: 1, minHeight: 48 }} />
            {liveT.length === 1 ? <CpBtn ghost icon="pen" title="Edit post" onPress={() => openPostingForm(liveT[0])} style={{ flex: 1, minHeight: 48 }} /> : null}
          </View>
        ) : someLive ? (
          <CpBtn title={restT.length === 1 ? 'Post availability · ' + (restT[0].unit_no || 'truck') : 'Post availability · ' + restT.length + ' other trucks'}
            onPress={() => openPostingForm(null, 'empty', restT.length === 1 ? { truck_id: String(restT[0].id) } : null)} style={{ alignSelf: 'stretch', marginTop: 12 }} />
        ) : (
          <CpBtn title={free > 1 ? 'Post availability · ' + free + ' trucks' : 'Post your availability'} onPress={() => openPostingForm(null, 'empty')} style={{ alignSelf: 'stretch', marginTop: 12 }} />
        )}
        {/* bl_comp_0723: insured trucks not in Fleet yet — same block as the Dashboard (web: assign-optimizer.js coiTail) */}
        {av ? <CoiMore at={av.at || null} /> : null}
      </CpCard>
    );
  }
  const planned = +k.planned || plan.length, idle = +k.idle_after_plan || 0;
  return (
    <CpCard>
      <PlanHead icon="pin" eyebrow="FLEET PLAN" title={plural(planned, 'load') + ' planned · ' + usd(k.planned_revenue)} pill={T ? planned + ' of ' + T : undefined} />
      <PlanSub>The best fit on the live board for each free truck, with the reload after it. Booking happens on the board.</PlanSub>
      <PlanTiles tiles={[[String(planned), 'Planned', true], [String(idle), 'Still idle'], k.deadhead_pct != null ? [k.deadhead_pct + '%', 'Deadhead'] : [String(busy), 'On loads']]} />
      <View style={{ gap: 10, marginTop: 12 }}>
        {plan.map((a, i) => {
          const chips: [string, boolean][] = [];
          if (a.rpm != null) chips.push(['$' + a.rpm + '/mi', true]);
          if (a.deadhead_mi != null) chips.push([a.deadhead_mi + ' mi deadhead', false]);
          if (a.lane_trips > 0) chips.push(['Ran this lane ' + a.lane_trips + '×', false]);
          if (a.pickup_date) {
            const dt = new Date(String(a.pickup_date).slice(0, 10) + 'T12:00:00');
            chips.push(['Pickup ' + (isNaN(dt.getTime()) ? a.pickup_date : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })), false]);
          }
          return (
            <View key={i} style={item}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <TruckBadge />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: w[800], fontSize: 14.72, lineHeight: 19, color: p.ink }}>{a.truck || 'Truck'}</Text>
                  <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 17, color: p.ink2 }}>{[a.equipment, a.from_city ? 'from ' + a.from_city : ''].filter(Boolean).join(' · ') || '—'}</Text>
                </View>
                <View style={{ borderRadius: 99, paddingVertical: 3, paddingHorizontal: 9, backgroundColor: 'rgba(8,131,247,0.13)' }}>
                  <Text style={{ fontFamily: w[800], fontSize: 10.56, letterSpacing: 0.5, color: blue }}>PLANNED</Text>
                </View>
              </View>
              <Text style={{ fontFamily: w[800], fontSize: 15.2, lineHeight: 21, color: p.ink, marginTop: 10 }}>{a.lane}</Text>
              {chips.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 }}>
                  {chips.map(([t, good], j) => (
                    <View key={j} style={{ borderRadius: 99, paddingVertical: 3, paddingHorizontal: 9, backgroundColor: good ? 'rgba(52,211,153,0.16)' : dark ? 'rgba(255,255,255,0.08)' : '#F1F5F9' }}>
                      <Text style={{ fontFamily: w[700], fontSize: 11.52, lineHeight: 16.7, color: good ? ok : p.ink2 }}>{t}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: p.line }}>
                <View>
                  <Text style={{ fontFamily: w[800], fontSize: 17.9, lineHeight: 22.4, color: ok, fontVariant: ['tabular-nums'] }}>{usd(a.rate)}</Text>
                  {a.miles ? <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 17, color: p.ink2 }}>{Number(a.miles).toLocaleString('en-US') + ' mi'}</Text> : null}
                </View>
                <Pressable accessibilityRole="button" onPress={() => go('loads')} style={({ pressed }) => ({ borderRadius: 10, minHeight: 38, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: pressed ? '#0A6FD6' : '#0883F7' })}>
                  <Text style={{ fontFamily: w[800], fontSize: 12.8, color: '#FFFFFF' }}>Open on board →</Text>
                </Pressable>
              </View>
              {a.reload && a.reload.lane ? (
                <View style={{ flexDirection: 'row', gap: 9, marginTop: 10, borderRadius: 11, paddingVertical: 9, paddingHorizontal: 11, backgroundColor: dark ? 'rgba(8,131,247,0.12)' : 'rgba(8,131,247,0.07)', borderWidth: 1, borderColor: dark ? 'rgba(8,131,247,0.30)' : 'rgba(8,131,247,0.20)' }}>
                  <View style={{ paddingTop: 3 }}><Icon name="refresh" size={14} color={blue} sw={2.2} /></View>
                  <Text style={{ flex: 1, fontFamily: w[400], fontSize: 12.8, lineHeight: 19.2, color: p.ink }}>
                    <Text style={{ fontFamily: w[700] }}>Then reload</Text>
                    {' ' + a.reload.lane + ' · '}
                    <Text style={{ fontFamily: w[800], color: ok }}>{usd(a.reload.rate)}</Text>
                    {(a.reload.rpm != null ? ' · $' + a.reload.rpm + '/mi' : '') + (a.reload.deadhead_mi != null ? ' · ' + a.reload.deadhead_mi + ' mi from your delivery' : '')}
                  </Text>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      <Text style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 18.2, color: p.ink2, marginTop: 10 }}>Read-only plan. First acceptance on the board wins, and the plan is rebuilt on every visit as the board moves.</Text>
      <CoiMore at={av ? av.at || null : undefined} />
    </CpCard>
  );
}

// ---------------------------------------------------------------- Fleet optimization (:7211)

function Optimization() {
  const { p, x, dark } = useCp();
  const [st, setSt] = useState<{ d?: Row; gone?: boolean }>(() => {
    const v = peekRpc<Row>('carrier_fleet_optimization', { p_days: 90 });
    return v === undefined ? {} : { d: v || {} };
  });
  useEffect(() => {
    let on = true;
    rpcCached<Row>('carrier_fleet_optimization', { p_days: 90 }).then((d) => on && setSt({ d: d || {} }), () => on && setSt({ gone: true }));
    return () => {
      on = false;
    };
  }, []);
  if (st.gone) return null; // the web leaves an empty card; nothing to show either way
  const tr: Row[] = (st.d && st.d.trucks) || [];
  const ln: Row[] = (st.d && st.d.top_lanes) || [];
  const days = (st.d && st.d.window_days) || 90;
  const eyebrow = 'FLEET OPTIMIZATION · LAST ' + days + ' DAYS';
  const ok = (dark ? '#34d399' : x('ok', '#15803d'));
  if (!st.d) return (<CpCard><PlanHead icon="chart" eyebrow={eyebrow} title="Loading…" /></CpCard>);
  if (!tr.length)
    return (
      <CpCard>
        <PlanHead icon="chart" eyebrow={eyebrow} title="No delivered trips yet" />
        <PlanSub>After your first deliveries this card shows, from your real trips:</PlanSub>
        <PlanHow rows={[['truck', 'Which truck earns the most, and its $/mile'], ['clock', 'How many days each truck worked and how many it sat'], ['pin', 'The lanes that pay you best']]} />
      </CpCard>
    );
  const total = tr.reduce((s, t) => s + (+t.revenue || 0), 0);
  const trips = tr.reduce((s, t) => s + (+t.trips || 0), 0);
  return (
    <CpCard>
      <PlanHead icon="chart" eyebrow={eyebrow} title={money(total) + ' from ' + plural(trips, 'delivered trip')} />
      <PlanSub>Which trucks earn and which sit, and the lanes that pay you best. Set the truck on every trip to sharpen this.</PlanSub>
      <View style={{ gap: 10, marginTop: 12 }}>
        {tr.map((t, i) => {
          const pct = Math.max(0, Math.min(100, Math.round(((+t.active_days || 0) / days) * 100)));
          return (
            <View key={i} style={{ borderWidth: 1, borderColor: p.line, borderRadius: 14, padding: 12, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <TruckBadge />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: w[800], fontSize: 14.72, lineHeight: 19, color: p.ink }}>{t.truck}</Text>
                  <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 17, color: p.ink2 }}>{plural(+t.trips || 0, 'trip') + ' · ' + Number(t.miles || 0).toLocaleString('en-US') + ' mi'}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontFamily: w[800], fontSize: 17.9, lineHeight: 22.4, color: ok, fontVariant: ['tabular-nums'] }}>{money(t.revenue || 0)}</Text>
                  {t.rpm != null ? <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 17, color: p.ink2 }}>{'$' + t.rpm + '/mi'}</Text> : null}
                </View>
              </View>
              <View style={{ height: 8, borderRadius: 99, backgroundColor: dark ? 'rgba(255,255,255,0.08)' : '#E8EEF6', overflow: 'hidden', marginTop: 11 }}>
                <View style={{ width: `${pct}%`, height: 8, borderRadius: 99, backgroundColor: '#0883F7' }} />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 5 }}>
                <Text style={{ fontFamily: w[400], fontSize: 11.84, lineHeight: 16.6, color: p.ink2 }}>{'Worked ' + (+t.active_days || 0) + ' of ' + days + ' days'}</Text>
                <Text style={{ fontFamily: w[400], fontSize: 11.84, lineHeight: 16.6, color: p.ink2 }}>{pct + '% in use'}</Text>
              </View>
            </View>
          );
        })}
      </View>
      {ln.length ? (
        <PlanBox title="Your best lanes">
          {ln.map((l, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 7, borderTopWidth: i ? 1 : 0, borderTopColor: p.line }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: w[700], fontSize: 13.6, lineHeight: 19, color: p.ink }}>{l.lane}</Text>
                <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 17, color: p.ink2 }}>{plural(+l.trips || 0, 'trip') + (l.rpm != null ? ' · $' + l.rpm + '/mi' : '')}</Text>
              </View>
              <Text style={{ fontFamily: w[800], fontSize: 14.4, color: ok, fontVariant: ['tabular-nums'] }}>{money(l.revenue || 0)}</Text>
            </View>
          ))}
        </PlanBox>
      ) : null}
    </CpCard>
  );
}

// ---------------------------------------------------------------- alerts (:7144)

const FMCSA_BIZ = ['dot_not_found', 'dot_name_mismatch', 'mc_mismatch', 'usdot_inactive'];

function Alerts({ trucks }: { trucks: Row[] }) {
  const { go } = useCarrier();
  const [ck, setCk] = useState<Row | null>(() => peekRpc<Row>('cc_fleet_fmcsa_check') ?? null);
  const [mt, setMt] = useState<Row[]>(() => peekRpc<Row[]>('cc_fleet_maintenance') || []);
  const [alerts, setAlerts] = useState<Row[]>(() => peekRpc<Row[]>('cc_pocket_fleet_alerts') || []);
  useEffect(() => {
    let on = true;
    rpcCached<Row>('cc_fleet_fmcsa_check').then((v) => on && setCk(v), () => {});
    rpcCached<Row[]>('cc_fleet_maintenance').then((v) => on && setMt(v || []), () => {});
    rpcCached<Row[]>('cc_pocket_fleet_alerts').then((v) => on && setAlerts(v || []), () => {});
    return () => {
      on = false;
    };
  }, []);
  const f = ((ck && ck.findings) || []).filter((q: Row) => q && q.code !== 'no_fmcsa');
  const out: ReactNode[] = [];
  f.forEach((q: Row, i: number) =>
    out.push(
      <Banner key={'f' + i} tone={q.level === 'block' ? 'red' : q.level === 'warn' ? 'amber' : 'blue'} icon="alert" text={q.title}
        onPress={() => {
          // a finding the carrier can fix in the app opens the place where it is fixed (owner, 13 Dec 2026):
          // a wrong USDOT / MC / company name → Account · Business; fewer trucks here than FMCSA shows → Add truck
          if (FMCSA_BIZ.includes(q.code)) {
            openDeepLink('account', 'business');
            go('account');
            return;
          }
          if (q.code === 'units_under') {
            openTruckForm(null);
            return;
          }
          toast(q.detail + (ck && ck.safer_url ? '\n\nYour SAFER snapshot: ' + ck.safer_url : ''), q.level === 'block' ? 'urgent' : 'info', q.title);
        }} />,
    ),
  );
  mt.forEach((q, i) => {
    const edit = () => openTruckForm(trucks.find((t) => t.id === q.id) || null);
    if (q.service_due) out.push(<Banner key={'s' + i} tone="amber" icon="tools" text={'Unit ' + (q.unit_no || '?') + ' — service due ' + String(q.next_service_date)} onPress={edit} />);
    if (q.inspection_due) out.push(<Banner key={'i' + i} tone="red" icon="alert" text={'Unit ' + (q.unit_no || '?') + ' — annual inspection expires ' + String(q.inspection_exp)} onPress={edit} />);
  });
  if (alerts.length)
    out.push(
      <CpCard key="c" style={{ borderLeftWidth: 4, borderLeftColor: '#f59e0b' }}>
        <CardHead title="Compliance alerts" sub={alerts.length + ' item' + (alerts.length === 1 ? '' : 's')} />
        {alerts.map((a, i) => (
          <CpRow key={i} style={[{ flexDirection: 'column', alignItems: 'flex-start', gap: 8 }, i === alerts.length - 1 ? { borderBottomWidth: 0 } : null]}>
            <View style={{ flexShrink: 1 }}>
              <RowT>{a.name + ' · ' + a.kind}</RowT>
              <RowS>{(a.days_left < 0 ? 'Expired ' + Math.abs(a.days_left) + ' days ago' : 'Expires in ' + a.days_left + ' days') + ' (' + a.expires_on + ')'}</RowS>
            </View>
            <Pill label={a.days_left < 0 ? 'expired' : 'soon'} tone={a.days_left < 0 ? 'red' : 'amber'} />
          </CpRow>
        ))}
      </CpCard>,
    );
  return out.length ? <View style={{ gap: 10 }}>{out}</View> : null;
}

// ---------------------------------------------------------------- Services you offer (:7257)

// what the carrier offers, and what each one means to a shipper (name = the value the matching engine stores)
const SERVICES: [name: string, icon: string, means: string][] = [
  ['Hazmat', 'alert', 'Placarded freight'],
  ['Team drivers', 'users', 'Two drivers, non-stop'],
  ['Liftgate', 'upload', 'Deliver with no dock'],
  ['Tarping', 'shield', 'Covered flatbed loads'],
  ['TWIC', 'idcard', 'Ports & secure sites'],
  ['Drop and hook', 'refresh', 'Swap trailers, no wait'],
  ['Expedited', 'zap', 'Time-critical runs'],
  ['White glove', 'handshake', 'Inside delivery'],
  ['Multi-stop', 'pin', 'Several picks or drops'],
  ['Pallet jack', 'tools', 'Unload it yourself'],
];

function Services() {
  const { p, x, dark } = useCp();
  const [cur, setCur] = useState<string[] | null>(() => {
    const v = peekRpc<Row>('cc_my_services');
    return v === undefined ? null : (v && v.services) || [];
  });
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  useEffect(() => {
    let on = true;
    soft(rpcCached<Row>('cc_my_services'), {}).then((v) => on && setCur((v && v.services) || []));
    return () => {
      on = false;
    };
  }, []);
  const flip = async (o: string) => {
    const before = cur!;
    const next = before.includes(o) ? before.filter((q) => q !== o) : [...before, o];
    setCur(next);
    try {
      await rpc('cc_set_my_services', { p_services: next });
      setMsg({ t: 'Saved — live on the next matching run' });
      setTimeout(() => setMsg(null), 1800);
    } catch (e) {
      setCur(before); // the tile must not stay lit when the server did not take it
      setMsg({ t: errOf(e, 'Could not save.'), bad: true });
    }
  };
  const n = cur ? SERVICES.filter(([o]) => cur.includes(o)).length : 0;
  const ok = x('ok', '#34d399');
  return (
    <CpCard>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,131,247,0.15)' }}>
          <Icon name="tag" size={21} color={dark ? '#7CC0FF' : '#0A6FD6'} sw={2.1} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: w[800], fontSize: 16.5, lineHeight: 23, color: p.ink }}>Services you offer</Text>
          <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 18.4, color: p.ink2 }}>Tick everything your trucks can run</Text>
        </View>
        {cur ? (
          <View style={{ borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: n ? 'rgba(52,211,153,0.16)' : dark ? 'rgba(255,255,255,0.07)' : '#F1F5F9' }}>
            <Text style={{ fontFamily: w[800], fontSize: 11.52, lineHeight: 17, color: n ? ok : p.ink2 }}>{n + ' of ' + SERVICES.length}</Text>
          </View>
        ) : null}
      </View>
      {!cur ? (
        <Muted>Loading…</Muted>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -4 }}>
            {SERVICES.map(([o, icon, means]) => {
              const on = cur.includes(o);
              return (
                <View key={o} style={{ width: '50%', padding: 4 }}>
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={o + ' — ' + means} onPress={() => flip(o)}
                    style={({ pressed }) => ({ flex: 1, minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, borderWidth: 1.5, paddingVertical: 9, paddingHorizontal: 9, overflow: 'hidden', opacity: pressed ? 0.85 : 1,
                      borderColor: on ? '#0883F7' : dark ? 'rgba(255,255,255,0.10)' : '#E2E8F2', backgroundColor: on ? (dark ? 'rgba(8,131,247,0.16)' : '#EEF6FF') : dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' })}>
                    <View style={{ width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#0883F7' : dark ? 'rgba(255,255,255,0.07)' : '#F1F5F9' }}>
                      <Icon name={on ? 'check' : icon} size={15} color={on ? '#FFFFFF' : p.ink2} sw={on ? 2.8 : 1.9} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: w[700], fontSize: 13.12, lineHeight: 17.5, color: p.ink }}>{o}</Text>
                      <Text numberOfLines={2} style={{ fontFamily: w[400], fontSize: 11.2, lineHeight: 15.4, color: p.ink2 }}>{means}</Text>
                    </View>
                  </Pressable>
                </View>
              );
            })}
          </View>
          {msg ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
              {msg.bad ? null : <Icon name="check" size={13} color={ok} sw={2.8} />}
              <Text style={{ flex: 1, fontFamily: w[700], fontSize: 12.48, lineHeight: 18, color: msg.bad ? x('danger', '#f87171') : ok }}>{msg.t}</Text>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 9, marginTop: 12, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: 'rgba(8,131,247,0.09)', borderWidth: 1, borderColor: 'rgba(8,131,247,0.22)' }}>
            <View style={{ marginTop: 2 }}>
              <Icon name="info" size={15} color={dark ? '#7CC0FF' : '#0A6FD6'} sw={2} />
            </View>
            <Text style={{ flex: 1, fontFamily: w[400], fontSize: 12.48, lineHeight: 18.6, color: p.ink2 }}>
              A load that needs a service you have not ticked is never pushed to you. Tick it and the very next matching run includes you — it saves the moment you tap.
            </Text>
          </View>
        </>
      )}
    </CpCard>
  );
}

// ---------------------------------------------------------------- Service & maintenance (:7178)

const SVC_KINDS: [string, string][] = [['oil_change', 'Oil change'], ['tires', 'Tires'], ['brakes', 'Brakes'], ['inspection', 'Inspection'], ['dot_inspection', 'DOT inspection'], ['pm_service', 'PM service'], ['repair', 'Repair'], ['registration', 'Registration'], ['permit', 'Permit'], ['other', 'Other']];
const cap = (s: string) => s.replace(/(^|\s)\S/g, (c) => c.toUpperCase()); // text-transform: capitalize

function ServiceForm({ trucks, onClose, onSaved }: { trucks: Row[]; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({ truck: '', kind: 'oil_change', date: '', odo: '', cost: '', vendor: '', notes: '', next: '' });
  const set = (patch: Partial<typeof v>) => setV((c) => ({ ...c, ...patch }));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await rpc('cc_fleet_service_add', { p: { truck_id: v.truck || null, kind: v.kind, service_date: v.date || null, odometer: v.odo || null, cost: v.cost || null, vendor: v.vendor.trim() || null, notes: v.notes.trim() || null, next_due_date: v.next || null } });
      onClose();
      onSaved();
    } catch (e) {
      setBusy(false);
      alertToast(errOf(e, 'Could not save.'));
    }
  };
  return (
    <Sheet title="Log service" onClose={onClose}>
      <View style={{ gap: 10 }}>
        <View style={{ gap: 4 }}>
          <RowS>Truck</RowS>
          <Select title="Truck" value={v.truck} onChange={(t) => set({ truck: t })} options={[['', 'No specific truck'], ...trucks.map((t): [string, string] => [String(t.id), 'Unit ' + t.unit_no])]} />
        </View>
        <View style={{ gap: 4 }}>
          <RowS>Type</RowS>
          <Select title="Type" value={v.kind} onChange={(t) => set({ kind: t })} options={SVC_KINDS} />
        </View>
        <View style={{ gap: 4 }}>
          <RowS>Service date</RowS>
          <DateField past label="Service date" value={v.date} onChange={(t) => set({ date: t })} />
        </View>
        <Field keyboardType="numeric" placeholder="Odometer (optional)" value={v.odo} onChangeText={(t) => set({ odo: t })} />
        <Field keyboardType="decimal-pad" placeholder="Cost (optional)" value={v.cost} onChangeText={(t) => set({ cost: t })} />
        <Field placeholder="Vendor / shop (optional)" value={v.vendor} onChangeText={(t) => set({ vendor: t })} />
        <Field placeholder="Notes (optional)" value={v.notes} onChangeText={(t) => set({ notes: t })} />
        <View style={{ gap: 4 }}>
          <RowS>Next due date</RowS>
          <DateField label="Next due date" value={v.next} onChange={(t) => set({ next: t })} />
        </View>
        <CpBtn title={busy ? 'Saving…' : 'Save'} disabled={busy} onPress={save} style={{ alignSelf: 'stretch' }} />
      </View>
    </Sheet>
  );
}

function ServiceLog({ trucks }: { trucks: Row[] }) {
  const [recs, setRecs] = useState<Row[] | null>(() => peekRpc<Row[]>('cc_fleet_service_list', { p_truck: null, p_limit: 100 }) ?? null);
  const [form, setForm] = useState(false);
  const load = useCallback(() => {
    soft(rpcCached<Row[]>('cc_fleet_service_list', { p_truck: null, p_limit: 100 }), []).then(setRecs);
  }, []);
  useEffect(() => {
    queueMicrotask(load);
  }, [load]);
  const del = (r: Row) =>
    ask('Delete this service record?', 'Delete', async () => {
      try {
        await rpc('cc_fleet_service_delete', { p_id: r.id });
        load();
      } catch (e) {
        alertToast(errOf(e, 'Could not delete.'));
      }
    });
  return (
    <CpCard>
      <CardHead title="Service & maintenance" sub="Log & track upkeep" />
      <CpBtn size="sm" title="+ Log service" onPress={() => setForm(true)} style={{ marginBottom: 12 }} />
      {!recs ? null : recs.length ? (
        recs.map((r) => (
          <Item key={r.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <RowT>{cap(String(r.kind || '').replace(/_/g, ' ')) + (r.truck_unit ? ' · Unit ' + r.truck_unit : '')}</RowT>
                <RowS>{[r.service_date, r.cost != null ? money(r.cost) : null, r.vendor].filter(Boolean).join(' · ')}</RowS>
              </View>
              <CpBtn size="sm" ghost title="Delete" onPress={() => del(r)} />
            </View>
            {r.next_due_date ? <RowS style={r.due_soon ? { color: '#d97706' } : undefined}>{(r.due_soon ? '⏰ ' : '') + 'Next due ' + r.next_due_date}</RowS> : null}
          </Item>
        ))
      ) : (
        <Empty icon="tools" title="No service records yet" sub="Log oil changes, tires and inspections — we remind you before the next one is due." />
      )}
      {form ? <ServiceForm trucks={trucks} onClose={() => setForm(false)} onSaved={load} /> : null}
    </CpCard>
  );
}

// ---------------------------------------------------------------- Trucks & equipment (:6584)

/** loadingChip(profile) in economics.js :137 */
function LoadingChip({ prof }: { prof: Row }) {
  const { x } = useCp();
  const [fg, bg] =
    prof.code === 'ground_capable' ? [x('ok', '#34d399'), 'rgba(52,211,153,0.14)']
    : prof.code === 'dock_or_forklift' ? [x('link', '#7cc0ff'), 'rgba(8,131,247,0.14)']
    : prof.code === 'forklift_or_leveler' ? [x('gold', '#fbbf24'), 'rgba(251,191,36,0.14)']
    : [x('ink3', '#8ea2c3'), 'rgba(255,255,255,0.07)'];
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: bg, borderWidth: 1, borderColor: fg + '55', borderRadius: 999, paddingVertical: 3, paddingHorizontal: 10 }}>
      <Text style={{ fontFamily: w[800], fontSize: 11.84, lineHeight: 18.35, color: fg }}>{(prof.code === 'unknown' ? '? ' : '') + prof.label}</Text>
    </View>
  );
}

function profilesOf(rows: Row[] | null | undefined) {
  const o: Record<string, Row> = {};
  (rows || []).forEach((r) => {
    if (r && r.id) o[r.id] = r.profile;
  });
  return o;
}

function Trucks({ trucks, drivers }: { trucks: Row[]; drivers: Row[] }) {
  const { p } = useCp();
  const [profiles, setProfiles] = useState<Record<string, Row>>(() => profilesOf(peekRpc<Row[]>('cc_truck_loading_profiles')));
  const [map, setMap] = useState<Record<string, string>>(() => peekRpc<Record<string, string>>('cc_pocket_truck_drivers') || {});
  const [saving, setSaving] = useState('');
  useEffect(() => {
    let on = true;
    rpcCached<Row[]>('cc_truck_loading_profiles').then((rows) => {
      if (!on) return;
      setProfiles(profilesOf(rows));
    }, () => {});
    rpcCached<Record<string, string>>('cc_pocket_truck_drivers').then((v) => on && setMap(v || {}), () => {});
    return () => {
      on = false;
    };
  }, [trucks]);
  const usable = drivers.filter((d) => (d.status || 'active') === 'active');
  // one driver per truck; choosing a driver already on another truck moves them (bl_fleet_0592)
  const setDriver = async (t: Row, now: string) => {
    setSaving(t.id);
    try {
      const r = await rpc<Row>('cc_pocket_set_truck_driver', { p_truck: t.id, p_driver: now || null });
      setMap((m) => {
        const o = { ...m };
        Object.keys(o).forEach((k) => { if (now && o[k] === now) delete o[k]; });
        if (now) o[t.id] = now;
        else delete o[t.id];
        return o;
      });
      toast(now ? ((r && r.driver_name) || 'Driver') + ' is now on Unit ' + t.unit_no + '.' : 'Unit ' + t.unit_no + ' has no driver set.', 'success', 'Fleet updated');
    } catch (e) {
      toast(errOf(e, 'Could not save the driver.'), 'urgent', 'Not saved');
    }
    setSaving('');
  };
  if (!trucks.length) return <Empty icon="truck" title="No trucks yet" sub="Add your first truck — loads are matched to its equipment, size and home base." />;
  return (
    <View>
      {trucks.map((t) => {
        const prof = profiles[t.id];
        return (
          <Item key={t.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <RowT>{'Unit ' + t.unit_no}</RowT>
                <RowS>{[t.equipment, t.plate ? 'Plate ' + t.plate : null].filter(Boolean).join(' · ') || '—'}</RowS>
                {prof ? <View style={{ marginTop: 6 }}><LoadingChip prof={prof} /></View> : null}
              </View>
              <CpBtn size="sm" ghost title="Edit" onPress={() => openTruckForm(t)} />
            </View>
            {usable.length ? (
              <View style={{ marginTop: 8 }}>
                <RowS>Driver on this truck</RowS>
                <View style={{ marginTop: 4, maxWidth: 320, opacity: saving === t.id ? 0.6 : 1 }} pointerEvents={saving === t.id ? 'none' : 'auto'}>
                  <Select title={'Driver on Unit ' + t.unit_no} value={map[t.id] || ''} onChange={(v) => setDriver(t, v)} options={[['', 'No driver set'], ...usable.map((d): [string, string] => [String(d.id), d.name || 'Driver'])]} />
                </View>
              </View>
            ) : (
              <RowS style={{ marginTop: 8 }}>
                No driver on this truck yet.{' '}
                <Text accessibilityRole="button" onPress={() => openDriverForm(null)} style={{ textDecorationLine: 'underline', color: p.ink2 }}>
                  Add a driver
                </Text>
              </RowS>
            )}
            {prof && prof.code === 'unknown' ? (
              <View style={{ marginTop: 8 }}>
                <Banner tone="amber" icon="alert" text={'Tell us about the ' + prof.ask + ' — until we know, we cannot promise a shipper how this truck loads'} onPress={() => openTruckForm(t)} />
              </View>
            ) : null}
          </Item>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- Fleet readiness (was the "Capacity" line, :6570)
// The web line always said "1 load at a time" — even with no truck and no driver, when nothing can be
// booked at all. This card says what is true for the fleet as it stands, and the one next step.

function Readiness({ trucks, drivers }: { trucks: Row[]; drivers: Row[] }) {
  const { p, x, dark } = useCp();
  const [map, setMap] = useState<Record<string, string>>(() => peekRpc<Record<string, string>>('cc_pocket_truck_drivers') || {});
  useEffect(() => {
    let on = true;
    rpcCached<Record<string, string>>('cc_pocket_truck_drivers').then((v) => on && setMap(v || {}), () => {});
    return () => {
      on = false;
    };
  }, [trucks, drivers]);
  const T = trucks.length;
  const D = drivers.filter((d) => (d.status || 'active') === 'active').length;
  const crewed = trucks.filter((t) => map[t.id]).length; // trucks with a driver set on them
  const ready = T > 0 && D > 0;
  const cap = Math.min(T, Math.max(D, 0)); // one load per truck, and a truck needs a driver to be dispatched
  const ok = x('ok', '#34d399'), blue = dark ? '#7CC0FF' : '#0A6FD6', amber = x('gold', '#fbbf24');
  const tone = ready ? ok : amber;
  const title = !T && !D ? 'Not ready to book yet' : !T ? 'Add a truck to start booking' : !D ? 'Add a driver to start booking'
    : cap === 1 ? 'You can run 1 load at a time' : 'You can run ' + cap + ' loads at a time';
  const sub = !T && !D ? 'A load is booked to a truck with a driver on it. Add both and you are ready — it takes a couple of minutes.'
    : !T ? 'Your driver is in. Now add the truck they drive — loads are matched to its equipment and size.'
    : !D ? 'Your truck is in. Now add who drives it — if you own and drive, add yourself.'
    : D < T ? T + ' trucks but ' + D + ' driver' + (D === 1 ? '' : 's') + ' — a truck with no driver cannot be dispatched. Add ' + (T - D === 1 ? 'a driver' : (T - D) + ' drivers') + ' to run ' + T + ' loads at once.'
    : T === 1 ? 'One truck carries one load. Add a second truck and driver, and a second load can be booked while the first is still rolling.'
    : 'Each truck carries its own load at the same time. Invite every driver to the app so each truck is tracked separately.';
  const steps: [boolean, string, string, (() => void) | null][] = [
    [T > 0, T ? T + ' truck' + (T === 1 ? '' : 's') + ' added' : 'Add your first truck', 'Add truck', T ? null : () => openTruckForm(null)],
    [D > 0, D ? D + ' driver' + (D === 1 ? '' : 's') + ' added' : 'Add your first driver', 'Add driver', D ? null : () => openDriverForm(null)],
    [T > 0 && crewed >= T, !T || !D ? 'Set a driver on each truck' : crewed >= T ? 'Every truck has its driver' : crewed + ' of ' + T + ' trucks have a driver set', '', null],
  ];
  const tile = (n: string, label: string, color?: string) => (
    <View style={{ flex: 1, borderWidth: 1, borderColor: p.line, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 11, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' }}>
      <Text style={{ fontFamily: w[800], fontSize: 20, lineHeight: 24, color: color ?? p.ink, fontVariant: ['tabular-nums'] }}>{n}</Text>
      <Text style={{ fontFamily: w[400], fontSize: 11.52, lineHeight: 16, color: p.ink2 }}>{label}</Text>
    </View>
  );
  return (
    <CpCard style={{ borderColor: ready ? 'rgba(52,211,153,0.38)' : 'rgba(251,191,36,0.42)' }}>
      <Grad colors={[ready ? 'rgba(52,211,153,0.11)' : 'rgba(251,191,36,0.11)', 'rgba(0,0,0,0)']} angle={135} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: ready ? 'rgba(52,211,153,0.18)' : 'rgba(251,191,36,0.18)' }}>
          <Icon name="truck" size={22} color={tone} sw={2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.1, color: tone }}>{ready ? 'FLEET CAPACITY' : 'FLEET SETUP'}</Text>
          <Text style={{ fontFamily: w[800], fontSize: 16.5, lineHeight: 23, color: p.ink }}>{title}</Text>
        </View>
      </View>
      <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 20, color: p.ink2, marginTop: 10 }}>{sub}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        {tile(String(T), 'Trucks')}
        {tile(String(D), 'Drivers')}
        {tile(String(cap), 'Loads at once', ready ? ok : undefined)}
      </View>
      {steps.every(([done]) => done) ? null : (
        <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: p.line }}>
          {steps.map(([done, label, btn, act], i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, borderBottomWidth: i < 2 ? 1 : 0, borderBottomColor: p.line }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? ok : 'transparent', borderWidth: done ? 0 : 1.5, borderColor: dark ? 'rgba(148,163,184,0.5)' : '#B6C2D2' }}>
                {done ? <Icon name="check" size={13} color={dark ? '#06281B' : '#FFFFFF'} sw={3} /> : <Text style={{ fontFamily: w[800], fontSize: 11, color: p.ink2 }}>{i + 1}</Text>}
              </View>
              <Text style={{ flex: 1, fontFamily: done ? w[400] : w[700], fontSize: 13.6, lineHeight: 19.5, color: done ? p.ink2 : p.ink }}>{label}</Text>
              {act ? (
                <Pressable accessibilityRole="button" onPress={act} hitSlop={6} style={({ pressed }) => ({ borderRadius: 10, paddingVertical: 7, paddingHorizontal: 12, backgroundColor: pressed ? 'rgba(8,131,247,0.22)' : 'rgba(8,131,247,0.13)' })}>
                  <Text style={{ fontFamily: w[800], fontSize: 12.48, color: blue }}>{'+ ' + btn}</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </CpCard>
  );
}

// ---------------------------------------------------------------- the page

// every read the Fleet page's cards make — fetched together on the first visit so the page arrives whole
const FLEET_CARD_READS: [string, Record<string, unknown>?][] = [
  ['carrier_fleet_plan', {}], ['carrier_fleet_optimization', { p_days: 90 }], ['cc_fleet_fmcsa_check'], ['cc_fleet_maintenance'], ['cc_pocket_fleet_alerts'],
  ['cc_my_services'], ['cc_fleet_service_list', { p_truck: null, p_limit: 100 }], ['cc_truck_loading_profiles'], ['cc_pocket_truck_drivers'],
];
function shapeFleet(drivers: Row[] | null, trucks: Row[] | null, sd: Record<string, boolean> | null) {
  const tr = (trucks || []).map((r) => (r && sd && sd[r.id] !== undefined ? { ...r, has_side_door: sd[r.id] } : r));
  return { drivers: drivers || [], trucks: tr };
}
/** the page from the kept answers (lib/rcache); null until drivers and trucks have one */
function keptFleet() {
  const d = peekRpc<Row[]>('cc_pocket_drivers'), t = peekRpc<Row[]>('cc_pocket_trucks');
  if (d === undefined || t === undefined) return null;
  return shapeFleet(d, t, peekRpc<Record<string, boolean>>('cc_pocket_truck_side_doors') ?? null);
}

export default function Fleet() {
  const { p } = useCp();
  const { ov } = useCarrier();
  const [data, setData] = useState<{ drivers: Row[]; trucks: Row[] } | null>(() => keptFleet());
  const [failed, setFailed] = useState('');
  const [pulling, setPulling] = useState(false);
  const [round, setRound] = useState(0);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const load = useCallback(async () => {
    try {
      // the cards' reads go out with the main ones; the first reveal waits for them (at most 2.5 s) so it lands whole
      const first = !keptFleet();
      const [[drivers, trucks]] = await Promise.all([
        Promise.all([rpcCached<Row[]>('cc_pocket_drivers'), rpcCached<Row[]>('cc_pocket_trucks')]),
        first ? Promise.race([warm(FLEET_CARD_READS), new Promise((r) => setTimeout(r, 2500))]) : null,
      ]);
      // has_side_door comes from its own small call and is merged in (bl_fleet_0511)
      const sd = await rpcCached<Record<string, boolean>>('cc_pocket_truck_side_doors').catch(() => null);
      if (!alive.current) return;
      setFailed('');
      setData(shapeFleet(drivers, trucks, sd));
    } catch (e) {
      if (alive.current) setFailed(errOf(e, 'Failed to load.'));
    }
  }, []);
  useEffect(() => {
    hydrate().then(() => alive.current && setData((cur) => cur ?? keptFleet()));
    queueMicrotask(load);
  }, [load]);
  useEffect(() => onFleetSaved(load), [load]);

  const pull = async () => {
    setPulling(true);
    await load();
    setRound((n) => n + 1); // every card reads again
    setPulling(false);
  };

  if (failed && !data)
    return (
      <ScrollView contentContainerStyle={{ padding: 14 }} refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} />}>
        <CpCard>
          <Muted>{failed}</Muted>
        </CpCard>
      </ScrollView>
    );
  if (!data)
    return (
      <View style={{ flex: 1, backgroundColor: p.bg, padding: 14, gap: 14 }}>
        <SkelCard lines={2} />
        <SkelCard lines={2} tall={70} />
        <SkelCard lines={3} />
      </View>
    );
  const { drivers, trucks } = data;
  return (
    <DeepScroll key={round} contentContainerStyle={{ padding: 14, paddingBottom: 28, gap: 14 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} />}>
      <FadeIn style={{ gap: 14 }}>
      <Alerts trucks={trucks} />
      <FleetPlan />
      <Optimization />
      <EldCard />
      <Readiness trucks={trucks} drivers={drivers} />
      <DeepTarget tab="fleet" ids={['driver', 'drivers']}>
        <CpCard tour="fleet-list">
          <CardHead title="Drivers" sub={drivers.length + ' total'} />
          <DeepTarget tab="fleet" ids={['add-driver']} open={['add-driver']} onOpen={() => openDriverForm(null)} radius={12} style={{ alignSelf: 'flex-start', marginBottom: 12 }}>
            <CpBtn size="sm" title="+ Add driver" onPress={() => openDriverForm(null)} />
          </DeepTarget>
          <DriverAccess drivers={drivers} carrier={ov.carrier || 'Your carrier'} orgId={ov.org_id || null} />
        </CpCard>
      </DeepTarget>
      <DeepTarget tab="fleet" ids={['truck', 'trucks']}>
        <CpCard>
          <CardHead title="Trucks & equipment" sub={trucks.length + ' total'} />
          <DeepTarget tab="fleet" ids={['add-truck']} open={['add-truck']} onOpen={() => openTruckForm(null)} radius={12} style={{ alignSelf: 'flex-start', marginBottom: 12 }}>
            <CpBtn size="sm" title="+ Add truck" onPress={() => openTruckForm(null)} />
          </DeepTarget>
          <Trucks trucks={trucks} drivers={drivers} />
        </CpCard>
      </DeepTarget>
      <Services />
      <ServiceLog trucks={trucks} />
      </FadeIn>
    </DeepScroll>
  );
}
