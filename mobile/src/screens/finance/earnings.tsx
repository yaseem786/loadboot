// 💰 Earnings — a native copy of earningsHub() in app/carrier/app.js (:7363): net profit for 7 / 30 / 90
// days, five KPI tiles, every trip with its own profit statement (money in, money out, per-mile tiles,
// "+ Add" a cost or an earning to that trip) and the cost model that prices the automatic lines.
// One thing differs from the web on purpose: the cost-model box opens under the 7d / 30d / 90d row at
// full width (on a phone the web squeezes it into that row and it runs off the card).
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CpBtn, CpCard, Icon, RowS, RowT } from '@/components/cp';
import { Field, Select } from '@/components/cpx';
import { Dashed, InlineForm, Muted, Tag, Tile } from '@/components/cpk';
import { toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { Skel } from '@/components/skeleton';
import { dstr, errOf, type Row } from '@/lib/finance';
import { useCp, w } from '@/theme/cp';

const M = (v: unknown) => '$' + Math.round(Number(v) || 0).toLocaleString('en-US');
const M2 = (v: unknown) => (v == null ? '—' : '$' + Number(v).toFixed(2));
const neg = (v: unknown) => '−' + M2(v).slice(1);

const MODEL: [string, string, string][] = [
  ['Truck MPG', 'truck_mpg', '6.5'], ['Fuel $/gal', 'fuel_price', '3.85'], ['Driver pay $/mi', 'driver_pay_per_mile', '0.65'],
  ['Maintenance $/mi', 'maint_per_mile', '0.18'], ['Fixed overhead $/mi', 'fixed_per_mile', '0.35'], ['Factoring %', 'factoring_pct', '3'],
];

function CostModel({ onSaved }: { onSaved: () => void }) {
  const { x } = useCp();
  const [f, setF] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState<'' | 'saving' | 'saved'>('');
  useEffect(() => {
    let on = true;
    rpc<Row>('cc_get_cost_model').then((cm) => cm || {}, () => ({} as Row)).then((cm) => {
      if (!on) return;
      const o: Record<string, string> = {};
      MODEL.forEach(([, k]) => (o[k] = cm[k] != null ? String(cm[k]) : ''));
      setF(o);
    });
    return () => {
      on = false;
    };
  }, []);
  if (!f) return null;
  const save = async () => {
    setBusy('saving');
    const o: Row = {};
    MODEL.forEach(([, k]) => {
      const v = f[k].trim();
      if (v !== '') o[k] = Number(v);
    });
    try {
      await rpc('cc_set_cost_model', { p_truck_mpg: o.truck_mpg ?? null, p_fuel_price: o.fuel_price ?? null, p_driver_pay_per_mile: o.driver_pay_per_mile ?? null, p_maint_per_mile: o.maint_per_mile ?? null, p_fixed_per_mile: o.fixed_per_mile ?? null, p_factoring_pct: o.factoring_pct ?? null });
      setBusy('saved');
      onSaved();
    } catch (e) {
      setBusy('');
      toast(errOf(e, 'Failed.'), 'urgent');
    }
  };
  return (
    <View style={{ marginTop: 10, padding: 12, borderWidth: 1, borderColor: x('line', '#22314e'), borderRadius: 12 }}>
      <RowS style={{ marginTop: 0, marginBottom: 8 }}>These numbers drive every automatic cost line below. Set them once — every trip is priced with YOUR real costs.</RowS>
      <View style={{ gap: 9 }}>
        {MODEL.map(([lbl, k, ph]) => (
          <View key={k}>
            <RowS style={{ fontFamily: w[700] }}>{lbl}</RowS>
            <Field accessibilityLabel={lbl} keyboardType="decimal-pad" placeholder={ph} value={f[k]} onChangeText={(v) => setF({ ...f, [k]: v })} />
          </View>
        ))}
      </View>
      <CpBtn size="sm" title={busy === 'saving' ? 'Saving…' : busy === 'saved' ? 'Saved ✓' : 'Save cost model'} disabled={busy !== ''} onPress={save} style={{ marginTop: 8 }} />
    </View>
  );
}

const CATS = ['tolls', 'fuel', 'lumper', 'scale', 'parking', 'repair', 'bonus', 'other'];

function TripRow({ pt, reload }: { pt: Row; reload: () => void }) {
  const { p, x } = useCp();
  const [open, setOpen] = useState(false);
  const [dir, setDir] = useState('cost');
  const [cat, setCat] = useState('tolls');
  const [lab, setLab] = useState('');
  const [amt, setAmt] = useState('');
  const [busy, setBusy] = useState(false);
  const tr: Row = pt.trip || {}, rev: Row = pt.revenue || {}, cst: Row = pt.costs || {}, mt: Row = pt.metrics || {};
  const ok = x('ok', '#4ade80'), bad = x('danger', '#f87171'), ink3 = x('ink3', '#94a3b8');
  const HC: Record<string, [string, string]> = { good: ['rgba(34,197,94,0.16)', ok], ok: ['rgba(245,158,11,0.16)', x('gold', '#fbbf24')], risky: ['rgba(239,68,68,0.16)', bad], unknown: ['rgba(148,163,184,0.14)', ink3] };
  const hc = HC[mt.health || 'unknown'] || HC.unknown;
  const netCol = Number(pt.net) >= 0 ? ok : bad;
  const del = (id: string) => () => rpc('cc_trip_finance_remove', { p_id: id }).then(reload, () => {});
  const add = async () => {
    if (!lab.trim() || !(Number(amt) > 0)) return toast('Add a label and an amount.', 'warning');
    setBusy(true);
    try {
      await rpc('cc_trip_finance_add', { p_trip: tr.id, p_direction: dir, p_category: cat, p_label: lab.trim(), p_amount: Number(amt), p_note: null });
      reload();
    } catch (e) {
      setBusy(false);
      toast(errOf(e, 'Failed.'), 'urgent');
    }
  };
  const cap = { fontFamily: w[800], fontSize: 12.48, lineHeight: 19.34 };
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: 'rgba(148,163,184,0.14)' }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingVertical: 10 }}>
        <View style={{ flexShrink: 1 }}>
          <RowT>{(tr.origin || '—') + ' → ' + (tr.destination || '—')}</RowT>
          <RowS>{[tr.delivered_at ? dstr(tr.delivered_at) : tr.status || '', tr.miles_total ? Math.round(tr.miles_total) + ' mi' : null, mt.rpm != null ? '$' + mt.rpm + '/mi' : null].filter(Boolean).join(' · ')}</RowS>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontFamily: w[800], fontSize: 16.8, lineHeight: 26, color: netCol }}>{M(pt.net)}</Text>
          <Tag bg={hc[0]} fg={hc[1]} style={{ alignSelf: 'flex-end' }}>{mt.margin_pct != null ? mt.margin_pct + '% margin' : 'n/a'}</Tag>
        </View>
      </Pressable>
      {open ? (
        <View style={{ paddingTop: 4, paddingHorizontal: 2, paddingBottom: 10 }}>
          <Text style={[cap, { color: ok, marginTop: 6 }]}>MONEY IN</Text>
          <Dashed pad={5} k="Linehaul" v={M2(rev.linehaul)} color={ok} />
          {(rev.accessorials || []).map((a: Row, i: number) => (
            <Dashed pad={5} key={'a' + i} k={String(a.kind || '').toUpperCase()} v={M2(a.amount)} sub={a.status === 'approved' ? 'approved ✓' : a.status} color={a.status === 'approved' ? ok : ink3} />
          ))}
          {(rev.custom || []).map((c: Row) => (
            <Dashed pad={5} key={c.id} k={c.label} v={M2(c.amount)} sub={c.category} color={ok} onDel={del(c.id)} />
          ))}
          <Dashed pad={5} k="GROSS" v={M2(rev.gross)} color={ok} />
          <Text style={[cap, { color: bad, marginTop: 10 }]}>MONEY OUT</Text>
          {(cst.auto || []).map((c: Row, i: number) => (
            <Dashed pad={5} key={'c' + i} k={c.label} v={neg(c.amount)} sub="auto" color={bad} />
          ))}
          {(cst.custom || []).map((c: Row) => (
            <Dashed pad={5} key={c.id} k={c.label} v={neg(c.amount)} sub={c.category} color={bad} onDel={del(c.id)} />
          ))}
          <Dashed pad={5} k="TOTAL COST" v={neg(cst.total)} color={bad} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, paddingBottom: 4, borderTopWidth: 2, borderTopColor: 'rgba(148,163,184,0.25)', marginTop: 6 }}>
            <Text style={{ fontFamily: w[800], fontSize: 16, lineHeight: 24.8, color: p.ink }}>NET PROFIT</Text>
            <Text style={{ fontFamily: w[800], fontSize: 18.4, lineHeight: 28.5, color: netCol }}>{M2(pt.net)}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 }}>
            <Tile style={{ minWidth: 88, flexBasis: 88, paddingVertical: 7, paddingHorizontal: 4, borderRadius: 10 }} k="RPM" v={mt.rpm != null ? '$' + mt.rpm : '—'} />
            <Tile style={{ minWidth: 88, flexBasis: 88, paddingVertical: 7, paddingHorizontal: 4, borderRadius: 10 }} k="COST/MI" v={mt.cpm != null ? '$' + mt.cpm : '—'} />
            <Tile style={{ minWidth: 88, flexBasis: 88, paddingVertical: 7, paddingHorizontal: 4, borderRadius: 10 }} k="NET/MI" v={mt.net_per_mile != null ? '$' + mt.net_per_mile : '—'} />
            <Tile style={{ minWidth: 88, flexBasis: 88, paddingVertical: 7, paddingHorizontal: 4, borderRadius: 10 }} k="NET/HR" v={mt.net_per_hour != null ? '$' + mt.net_per_hour : '—'} />
            <Tile style={{ minWidth: 88, flexBasis: 88, paddingVertical: 7, paddingHorizontal: 4, borderRadius: 10 }} k="BREAK-EVEN" v={mt.breakeven_rpm != null ? '$' + mt.breakeven_rpm + '/mi' : '—'} />
          </View>
          <View style={{ marginTop: 10 }}>
            <RowS style={{ fontFamily: w[700], marginBottom: 5 }}>Add anything specific to THIS trip — tolls, scale, a repair, a bonus:</RowS>
            <InlineForm>
              <Select title="Cost or earning" value={dir} onChange={setDir} options={[['cost', '− Cost'], ['earning', '+ Earning']]} style={{ width: 110 }} />
              <Select title="Category" value={cat} onChange={setCat} options={CATS.map((c) => [c, c])} style={{ width: 130 }} />
              <Field placeholder="What was it?" value={lab} onChangeText={setLab} />
              <Field placeholder="$" keyboardType="decimal-pad" value={amt} onChangeText={setAmt} style={{ width: 100 }} />
              <CpBtn size="sm" title={busy ? '…' : '+ Add'} disabled={busy} onPress={add} style={{ alignSelf: 'stretch' }} />
            </InlineForm>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function EarningsHub() {
  const { p, x } = useCp();
  const [days, setDays] = useState(30);
  const [st, setSt] = useState<{ d?: Row; err?: string; k?: string }>(() => {
    const d = peekRpc<Row>('cc_carrier_earnings', { p_from: new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10), p_to: null });
    return d === undefined ? {} : { d: d || {}, k: '30:0' };
  });
  const [model, setModel] = useState(false);
  const [round, setRound] = useState(0);
  const load = useCallback(() => setRound((n) => n + 1), []);
  useEffect(() => {
    let on = true;
    const k = days + ':' + round;
    const from = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
    rpcCached<Row>('cc_carrier_earnings', { p_from: from, p_to: null }).then((d) => on && setSt({ d: d || {}, k }), (e) => on && setSt({ err: errOf(e, 'Could not load.'), k }));
    return () => {
      on = false;
    };
  }, [days, round]);

  // an answer for an older range / round counts as still loading (the web blanks the card on every change)
  // (the kept answer for the same range stays on screen while a pull-to-refresh round fetches)
  const cur: { d?: Row; err?: string } = st.k === days + ':' + round || (st.d && st.k && st.k.split(':')[0] === String(days) && !st.err) ? st : {};
  if (cur.err)
    return (
      <CpCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 }}>
          <Icon name="finance" size={15} color={p.ink} />
          <Text style={{ fontFamily: w[700], fontSize: 16, color: p.ink }}>Earnings</Text>
        </View>
        <Muted>{cur.err}</Muted>
      </CpCard>
    );
  if (!cur.d)
    return (
      <CpCard>
        <View style={{ gap: 9 }}><Skel h={16} w="40%" r={6} /><Skel h={60} r={12} /><Skel h={11} w="92%" r={5} /><Skel h={11} w="70%" r={5} /><Skel h={11} w="85%" r={5} /><Skel h={11} w="60%" r={5} /></View>
      </CpCard>
    );
  const t: Row = cur.d.totals || {}, trips: Row[] = cur.d.trips || [];
  const ok = x('ok', '#4ade80'), bad = x('danger', '#f87171');
  const kt = { minWidth: 90, flexBasis: 90 };
  return (
    <CpCard>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name="finance" size={15} color={p.ink} />
        <RowT style={{ fontSize: 16.8, lineHeight: 26, flexShrink: 1 }}>Earnings — every trip, A to Z</RowT>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 8 }}>
        {([[7, '7d'], [30, '30d'], [90, '90d']] as [number, string][]).map(([n, lbl]) => (
          <CpBtn key={n} size="sm" ghost={days !== n} title={lbl} onPress={() => setDays(n)} style={{ paddingVertical: 5, paddingHorizontal: 12 }} />
        ))}
        <CpBtn size="sm" ghost title="⚙ Cost model" onPress={() => setModel(!model)} />
      </View>
      {model ? <CostModel onSaved={load} /> : null}
      <View style={{ alignItems: 'center', paddingTop: 6, paddingBottom: 12 }}>
        <Text style={{ fontFamily: w[800], fontSize: 10.56, lineHeight: 16.4, letterSpacing: 1.27, color: x('ink3', '#7f92b3') }}>{'NET PROFIT · LAST ' + days + ' DAYS'}</Text>
        <Text style={{ fontFamily: w[800], fontSize: 40, lineHeight: 62, letterSpacing: -0.8, color: Number(t.net) >= 0 ? ok : bad }}>{M(t.net)}</Text>
        <RowS style={{ textAlign: 'center' }}>{M(t.gross) + ' gross − ' + M(t.costs) + ' costs · ' + (t.trip_count || 0) + ' trips · ' + Math.round(t.miles || 0).toLocaleString('en-US') + ' mi'}</RowS>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        <Tile style={kt} k="REVENUE/MI" v={t.rpm != null ? '$' + t.rpm : '—'} />
        <Tile style={kt} k="COST/MI" v={t.cpm != null ? '$' + t.cpm : '—'} />
        <Tile style={kt} k="NET/MI" v={t.net_per_mile != null ? '$' + t.net_per_mile : '—'} color={Number(t.net_per_mile) >= 0 ? ok : bad} />
        <Tile style={kt} k="NET/HR" v={t.net_per_hour != null ? '$' + t.net_per_hour : '—'} />
        <Tile style={kt} k="MARGIN" v={t.margin_pct != null ? t.margin_pct + '%' : '—'} color={t.margin_pct >= 30 ? ok : t.margin_pct >= 15 ? x('gold', '#fbbf24') : bad} />
      </View>
      {trips.length ? (
        <View>
          <RowS style={{ fontFamily: w[800], marginBottom: 2 }}>Tap any trip for its full profit statement</RowS>
          {trips.map((pt, i) => (
            <TripRow key={(pt.trip && pt.trip.id) || i} pt={pt} reload={load} />
          ))}
        </View>
      ) : (
        <Muted style={{ padding: 16 }}>No trips in this period yet. Once you deliver, each trip gets its own full P&L here.</Muted>
      )}
    </CpCard>
  );
}
