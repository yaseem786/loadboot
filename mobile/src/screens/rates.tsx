// Market Rates — the native copy of the carrier 'rates' tab (app/carrier/app.js :2890): the shared market widget
// (app/shared/market-widget.js — hero with the lane form, the lane card, "NATIONAL SNAPSHOT — tap an equipment to load
// it") and the "Diesel prices — DOE weekly survey" card under it. Same words, same server calls: cc_lane_rate (the
// server decides the audience: carrier, shipper, broker or staff), get_public_market_rates, fuel_prices_get.
// Different from the web on purpose (owner: premium, aligned): the Account card look with one navy icon tile per card,
// line icons instead of the web's emoji (📈 ⛽ 📊), the national snapshot and diesel regions as two-column tiles.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { Grad } from '@/components/cp';
import { Select } from '@/components/cpx';
import { Glyph } from '@/components/glyph';
import { FadeIn, SkelCard } from '@/components/skeleton';
import { toast } from '@/components/toast';
import { hydrate, peekRpc, rpcCached } from '@/lib/rcache';
import { ACard, useAx } from '@/screens/account/kit';
import { useCp, w } from '@/theme/cp';

const EQ = ['Dry Van', 'Reefer', 'Flatbed', 'Step Deck', 'Conestoga', 'Power Only', 'Box Truck', 'Hotshot'];
const US = ['AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','DC'];
const SUB = 'What lanes PAY the truck right now — real LoadBoot bookings + national benchmarks. Never haul below your cost per mile.';

type Q = { p_o_state: string | null; p_d_state: string | null; p_equipment: string; p_miles: number | null };
const FIRST: Q = { p_o_state: null, p_d_state: null, p_equipment: 'Dry Van', p_miles: null };
const money = (v: unknown) => (v == null ? '—' : '$' + Number(v).toLocaleString());
const f2 = (v: unknown) => Number(v).toFixed(2);

export default function Rates() {
  const a = useAx();
  const { x } = useCp();
  const [o, setO] = useState('');
  const [d, setD] = useState('');
  const [eq, setEq] = useState('Dry Van');
  const [mi, setMi] = useState('');
  const [q, setQ] = useState<Q>(FIRST);
  const [lane, setLane] = useState<{ r?: any; err?: string; busy?: boolean }>(() => {
    const r = peekRpc('cc_lane_rate', FIRST);
    return r ? { r } : { busy: true };
  });
  const [snap, setSnap] = useState<any[] | null | undefined>(() => peekRpc('get_public_market_rates'));
  const [fuel, setFuel] = useState<any[] | null | undefined>(() => peekRpc('fuel_prices_get'));
  const [pulling, setPulling] = useState(false);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);

  const ask = (nq: Q, quiet?: boolean) => {
    setQ(nq);
    const kept = peekRpc('cc_lane_rate', nq);
    setLane(kept ? { r: kept } : quiet ? (l) => l : { busy: true });
    return rpcCached('cc_lane_rate', nq).then(
      (r) => setLane({ r }),
      (e) => setLane(kept ? { r: kept } : { err: (e && e.message) || 'Could not load rates.' }),
    );
  };
  const others = () =>
    Promise.all([
      rpcCached('get_public_market_rates').then((v) => setSnap(v || []), () => setSnap((s) => s ?? null)),
      rpcCached('fuel_prices_get').then((v) => setFuel(v || []), () => setFuel((s) => s ?? [])),
    ]);
  useEffect(() => {
    hydrate().then(() => {
      if (peekRpc('cc_lane_rate', FIRST)) setLane({ r: peekRpc('cc_lane_rate', FIRST) });
      if (peekRpc('get_public_market_rates')) setSnap(peekRpc('get_public_market_rates'));
      if (peekRpc('fuel_prices_get')) setFuel(peekRpc('fuel_prices_get'));
      ask(FIRST, true);
      others();
    });
  }, []);

  const run = (eqOver?: string) => {
    const os = o.trim().toUpperCase() || null;
    const ds = d.trim().toUpperCase() || null;
    if (os && US.indexOf(os) < 0) return toast('Origin: 2-letter US state', 'warning');
    if (ds && US.indexOf(ds) < 0) return toast('Destination: 2-letter US state', 'warning');
    ask({ p_o_state: os, p_d_state: ds, p_equipment: eqOver || eq, p_miles: mi ? Number(mi) || null : null });
  };

  const fieldStyle = { height: 40, borderRadius: 11, paddingHorizontal: 13, paddingVertical: 0, backgroundColor: 'rgba(255,255,255,0.95)', color: '#10223B', fontFamily: w[700], fontSize: 13.6 } as const;
  const us = (fuel || []).find((r) => r.region === 'US average');

  return (
    <ScrollView
      ref={scroller}
      contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 3, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          onRefresh={() => {
            setPulling(true);
            Promise.all([ask(q, true), others()]).finally(() => setPulling(false));
          }}
        />
      }>
      {/* hero: .mw-hero */}
      <View style={{ marginTop: 13, borderRadius: 20, padding: 18, overflow: 'hidden', boxShadow: '0px 14px 30px -18px rgba(2,12,30,0.55)' }}>
        <Grad colors={['#0b1830', '#10223B', '#14335c']} angle={120} stops={[0, 0.6, 1]} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
            <Glyph name="chart" size={20} color="#FFFFFF" accent="#4DA8FF" fill={0.9} />
          </View>
          <Text style={{ flex: 1, fontFamily: w[800], fontSize: 19.5, lineHeight: 25, color: '#FFFFFF' }}>Market Rates & Analytics</Text>
        </View>
        <Text style={{ marginTop: 8, fontFamily: w[400], fontSize: 12.8, lineHeight: 19, color: 'rgba(255,255,255,0.8)' }}>{SUB}</Text>
        <View style={{ marginTop: 14, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TextInput value={o} onChangeText={(t) => setO(t.replace(/[^a-zA-Z]/g, '').toUpperCase())} placeholder="ORIGIN ST" placeholderTextColor="#94A3B8" maxLength={2} autoCapitalize="characters" autoCorrect={false} returnKeyType="go" onSubmitEditing={() => run()} style={[fieldStyle, { flex: 1, flexBasis: 0, minWidth: 0 }]} />
            <Text style={{ fontFamily: w[800], color: 'rgba(255,255,255,0.6)' }}>→</Text>
            <TextInput value={d} onChangeText={(t) => setD(t.replace(/[^a-zA-Z]/g, '').toUpperCase())} placeholder="DEST ST" placeholderTextColor="#94A3B8" maxLength={2} autoCapitalize="characters" autoCorrect={false} returnKeyType="go" onSubmitEditing={() => run()} style={[fieldStyle, { flex: 1, flexBasis: 0, minWidth: 0 }]} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1.3, flexBasis: 0, minWidth: 0 }}>
              <Select title="Equipment" value={eq} options={EQ.map((e) => [e, e])} onChange={setEq} ink="#10223B" bold style={{ height: 40, borderWidth: 0, backgroundColor: 'rgba(255,255,255,0.95)' }} />
            </View>
            <TextInput value={mi} onChangeText={(t) => setMi(t.replace(/[^0-9.]/g, ''))} placeholder="Miles (opt)" placeholderTextColor="#94A3B8" keyboardType="numeric" style={[fieldStyle, { flex: 1, flexBasis: 0, minWidth: 0 }]} />
          </View>
          <Pressable accessibilityRole="button" onPress={() => run()} style={({ pressed }) => ({ height: 42, borderRadius: 11, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
            <Grad colors={['#0883F7', '#0967d2']} angle={120} />
            <Text style={{ fontFamily: w[800], fontSize: 13.6, color: '#FFFFFF' }}>Get rates →</Text>
          </Pressable>
        </View>
      </View>

      {/* the lane card */}
      {lane.busy ? (
        <View style={{ marginTop: 13 }}>
          <SkelCard lines={3} tall={70} />
        </View>
      ) : lane.err ? (
        <ACard>
          <Text style={{ fontFamily: w[600], fontSize: 13.6, color: x('danger', '#dc2626') }}>{lane.err}</Text>
        </ACard>
      ) : lane.r ? (
        <FadeIn>
          <LaneCard r={lane.r} />
        </FadeIn>
      ) : null}

      {/* national snapshot */}
      <Text style={{ marginTop: 16, marginBottom: 2, marginHorizontal: 2, fontFamily: w[800], fontSize: 12.8, color: a.sub }}>NATIONAL SNAPSHOT — tap an equipment to load it</Text>
      {snap === undefined ? (
        <View style={{ marginTop: 6 }}>
          <SkelCard lines={2} tall={40} />
        </View>
      ) : snap === null ? (
        <Text style={{ marginTop: 6, fontFamily: w[400], fontSize: 12.8, color: '#94a3b8' }}>Snapshot unavailable.</Text>
      ) : (
        <FadeIn style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
          {snap.map((b) => (
            <Pressable
              key={b.equipment}
              accessibilityRole="button"
              onPress={() => {
                setEq(b.equipment);
                run(b.equipment);
                scroller.current?.scrollTo({ y: 0, animated: true });
              }}
              style={({ pressed }) => ({ width: '48%', flexGrow: 1, borderRadius: 14, borderWidth: 1, borderColor: a.line, padding: 12, overflow: 'hidden', opacity: pressed ? 0.8 : 1, boxShadow: a.shadow })}>
              <Grad colors={a.card} />
              <Text style={{ fontFamily: w[800], fontSize: 13.4, color: a.ink }}>{b.equipment}</Text>
              <Text style={{ marginTop: 2, fontFamily: w[800], fontSize: 20, color: a.dark ? '#7cc0ff' : '#0967d2' }}>${f2(b.carrier_rpm)}/mi</Text>
              <Text style={{ fontFamily: w[400], fontSize: 10.9, color: a.dark ? '#7f92b3' : '#94a3b8' }}>
                range ${f2(b.low)}–{f2(b.high)}
              </Text>
              <Text style={{ fontFamily: w[400], fontSize: 10.9, color: a.dark ? '#7f92b3' : '#94a3b8' }}>{b.as_of}</Text>
            </Pressable>
          ))}
        </FadeIn>
      )}

      {/* ⛽ Diesel prices — shown only when the survey has rows (the web adds nothing otherwise) */}
      {fuel === undefined ? (
        <View style={{ marginTop: 13 }}>
          <SkelCard lines={3} tall={50} />
        </View>
      ) : fuel && fuel.length ? (
        <FadeIn>
          <ACard icon="fuel" title="Diesel prices — DOE weekly survey" sub={us ? 'US average $' + Number(us.diesel).toFixed(3) + '/gal · week of ' + us.as_of : undefined}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {fuel
                .filter((r) => r.region !== 'US average')
                .map((r) => {
                  const hot = us && Number(r.diesel) > Number(us.diesel);
                  return (
                    <View key={r.region} style={{ width: '48%', flexGrow: 1, borderWidth: 1, borderColor: 'rgba(148,163,184,0.25)', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>
                      <Text style={{ fontFamily: w[700], fontSize: 12.5, color: a.rt }}>{r.region}</Text>
                      <Text style={{ fontFamily: w[800], fontSize: 16.8, color: hot ? x('gold', '#fbbf24') : x('ok', '#4ade80') }}>${Number(r.diesel).toFixed(3)}/gal</Text>
                    </View>
                  );
                })}
            </View>
            <Text style={{ marginTop: 8, fontFamily: w[400], fontSize: 12.5, lineHeight: 18, color: a.dark ? '#94a3b8' : '#64748b' }}>
              Fuel your profit engine uses this data — set your MPG in Settings. Green = at/below national average, amber = above.
            </Text>
          </ACard>
        </FadeIn>
      ) : null}
    </ScrollView>
  );
}

/** .mw-card: lane title, confidence + 4-week trend chips, the audience's side(s), the spread bar, 12-week trend, source line */
function LaneCard({ r }: { r: any }) {
  const a = useAx();
  const sideB = a.dark ? { borderColor: 'rgba(59,157,255,0.35)', backgroundColor: 'rgba(8,131,247,0.08)' } : { borderColor: '#bfdbfe', backgroundColor: '#f8fbff' };
  const sideS = a.dark ? { borderColor: 'rgba(52,211,153,0.3)', backgroundColor: 'rgba(52,211,153,0.07)' } : { borderColor: '#bbf7d0', backgroundColor: '#f7fdf9' };
  const side = (st: object, t: string, v: string, vc: string, rr: string) => (
    <View style={[{ flex: 1, minWidth: 220, borderWidth: 1.5, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 15 }, st]}>
      <Text style={{ fontFamily: w[800], fontSize: 9.9, letterSpacing: 1.1, color: a.dark ? '#7f92b3' : '#64748b' }}>{t}</Text>
      <Text style={{ marginTop: 2, fontFamily: w[800], fontSize: 24, color: a.dark ? '#f1f5f9' : vc }}>{v}</Text>
      <Text style={{ marginTop: 2, fontFamily: w[400], fontSize: 11.8, color: a.dark ? '#7f92b3' : '#64748b' }}>{rr}</Text>
    </View>
  );
  let body;
  if (r.audience === 'broker')
    body = (
      <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
          {side(sideB, 'BUY — WHAT YOU PAY THE CARRIER', '$' + f2(r.buy.avg) + '/mi', '#0967d2', '$' + f2(r.buy.low) + ' – $' + f2(r.buy.high) + (r.buy.flat_avg ? ' · flat avg ' + money(r.buy.flat_avg) : ''))}
          {side(sideS, 'SELL — WHAT YOU QUOTE THE SHIPPER', '$' + f2(r.sell.avg) + '/mi', '#15803d', '$' + f2(r.sell.low) + ' – $' + f2(r.sell.high) + ' · margin ~' + r.margin_pct + '%' + (r.sell.flat_avg && r.buy.flat_avg ? ' ≈ ' + money(r.sell.flat_avg - r.buy.flat_avg) + ' spread' : ''))}
        </View>
        <Tri rt={r.buy} label="Buy-side spread (carrier rate)" />
      </>
    );
  else if (r.audience === 'staff')
    body = (
      <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
          {side(sideB, 'CARRIER (BUY)', '$' + f2(r.carrier.avg) + '/mi', '#0967d2', '$' + f2(r.carrier.low) + '–' + f2(r.carrier.high))}
          {side(sideS, 'BROKER SELL / SHIPPER', '$' + f2(r.shipper.avg) + '/mi', '#15803d', 'margin ~' + r.margin_pct + '%')}
        </View>
        <Tri rt={r.carrier} label="Carrier-side spread" />
      </>
    );
  else body = <Tri rt={r.rate} label={r.audience === 'shipper' ? 'What shipping this lane costs (broker sell rate)' : 'What this lane pays the truck'} />;

  const conf = ({ HIGH: ['#dcfce7', '#166534'], MEDIUM: ['#fef9c3', '#854d0e'], LOW: ['#f1f5f9', '#64748b'] } as Record<string, string[]>)[r.confidence] || ['#f1f5f9', '#64748b'];
  const up = r.trend_pct_4wk != null && r.trend_pct_4wk >= 0;
  return (
    <ACard>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <Text style={{ fontFamily: w[800], fontSize: 16.8, color: a.ink }}>
          {(r.o_state || 'USA') + (r.d_state ? ' → ' + r.d_state : ' · national') + '  ·  ' + r.equipment}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip bg={conf[0]} fg={conf[1]} label={'CONFIDENCE: ' + r.confidence} />
          {r.trend_pct_4wk != null ? <Chip bg={up ? '#dcfce7' : '#fee2e2'} fg={up ? '#166534' : '#991b1b'} label={(up ? '▲ +' : '▼ ') + r.trend_pct_4wk + '% · 4wk'} /> : null}
        </View>
      </View>
      {body}
      <Spark hist={r.history} />
      <Text style={{ marginTop: 12, fontFamily: w[400], fontSize: 11.5, lineHeight: 17, color: a.dark ? '#7f92b3' : '#64748b' }}>
        Source: {r.source} · as of {r.as_of} · window {r.window_days}d · A guide, not a quote — confidence rises as LoadBoot bookings grow on this lane.
      </Text>
    </ACard>
  );
}

function Chip({ bg, fg, label }: { bg: string; fg: string; label: string }) {
  return (
    <View style={{ borderRadius: 99, paddingVertical: 3, paddingHorizontal: 11, backgroundColor: bg }}>
      <Text style={{ fontFamily: w[800], fontSize: 10.6, letterSpacing: 0.3, color: fg }}>{label}</Text>
    </View>
  );
}

/** .mw-tri: label, the amber→green→blue bar with the average's marker, Low / Average /mi / High, flat line */
function Tri({ rt, label }: { rt: any; label?: string }) {
  const a = useAx();
  const lo = Number(rt.low);
  const av = Number(rt.avg);
  const hi = Number(rt.high);
  const pct = hi > lo ? Math.max(3, Math.min(97, ((av - lo) / (hi - lo)) * 100)) : 50;
  const ink = a.dark ? '#f1f5f9' : '#10223B';
  const lab = { fontFamily: w[800], fontSize: 9.6, letterSpacing: 1.4, color: a.dark ? '#7f92b3' : '#94a3b8' } as const;
  const pt = (v: number, t: string, big?: boolean) => (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ fontFamily: w[800], fontSize: big ? 27 : 18.4, color: big ? (a.dark ? '#7cc0ff' : '#0967d2') : ink }}>${v.toFixed(2)}</Text>
      <Text style={lab}>{t}</Text>
    </View>
  );
  return (
    <View style={{ marginTop: 16, marginBottom: 6 }}>
      {label ? <Text style={[lab, { fontSize: 10.6, letterSpacing: 1.06, marginBottom: 8 }]}>{label.toUpperCase()}</Text> : null}
      <View style={{ height: 10, borderRadius: 99, overflow: 'visible' }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 99, overflow: 'hidden' }}>
          <Grad colors={['#f59e0b', '#22c55e', '#0883F7']} angle={90} />
        </View>
        <View style={{ position: 'absolute', top: -4, left: `${pct}%`, marginLeft: -2, width: 4, height: 18, borderRadius: 3, backgroundColor: a.dark ? '#fff' : '#10223B', boxShadow: `0px 0px 0px 2.5px ${a.dark ? '#0f1d38' : '#fff'}` }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 8 }}>
        {pt(lo, 'LOW')}
        {pt(av, 'AVERAGE /MI', true)}
        {pt(hi, 'HIGH')}
      </View>
      {rt.flat_avg ? (
        <Text style={{ textAlign: 'center', marginTop: 6, fontFamily: w[400], fontSize: 12.8, color: a.dark ? '#cbd5e1' : '#334155' }}>
          Flat for this lane: <Text style={{ fontFamily: w[800] }}>{money(rt.flat_low) + ' – ' + money(rt.flat_high) + '  (avg ' + money(rt.flat_avg) + ')'}</Text>
        </Text>
      ) : null}
    </View>
  );
}

/** .mw-spark: 12-week trend line (220×44, like the web) */
function Spark({ hist }: { hist?: any[] }) {
  const a = useAx();
  const pts = (hist || []).map((h) => Number(h.rpm)).filter((v) => v > 0);
  if (pts.length < 2) return null;
  const W = 220;
  const H = 44;
  const mn = Math.min(...pts);
  const mx = Math.max(...pts);
  const rg = mx - mn || 1;
  const xy = pts.map((p, i) => (i * (W / (pts.length - 1))).toFixed(1) + ',' + (H - 6 - ((p - mn) / rg) * (H - 12)).toFixed(1)).join(' ');
  return (
    <View style={{ marginTop: 10 }}>
      <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Polyline points={xy} fill="none" stroke="#0883F7" strokeWidth={2.5} strokeLinecap="round" />
      </Svg>
      <Text style={{ fontFamily: w[400], fontSize: 9.9, color: a.dark ? '#7f92b3' : '#94a3b8' }}>
        12-week trend · ${mn.toFixed(2)}–{mx.toFixed(2)}/mi
      </Text>
    </View>
  );
}
