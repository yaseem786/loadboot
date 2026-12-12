// 💰 Earnings — earningsHub() in app/carrier/app.js, as two cards (11 Dec 2026, owner's ask: each card has
// one purpose): "Net profit" (7 / 30 / 90 days, kept-vs-costs bar, per-mile tiles, the cost model that prices
// the automatic lines) and "Trip by trip" (every trip with its own profit statement and "Add" a cost or an
// earning to that trip). The cost model opens as a sheet.
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CpBtn, CpCard, Icon, RowS, RowT } from '@/components/cp';
import { Field, Select, Sheet } from '@/components/cpx';
import { Dashed, InlineForm, Muted, Tag, Tile } from '@/components/cpk';
import { toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { Skel } from '@/components/skeleton';
import { dstr, errOf, type Row } from '@/lib/finance';
import { IconHead, Seg, TONE } from '@/screens/finance/money-in';
import { useCp, w } from '@/theme/cp';

const M = (v: unknown) => {
  const n = Math.round(Number(v) || 0);
  return (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US');
};
const M2 = (v: unknown) => (v == null ? '—' : (Number(v) < 0 ? '−' : '') + '$' + Math.abs(Number(v)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const neg = (v: unknown) => '−' + M2(v).slice(1);

const MODEL: [string, string, string][] = [
  ['Truck MPG', 'truck_mpg', '6.5'], ['Fuel $/gal', 'fuel_price', '3.85'], ['Driver pay $/mi', 'driver_pay_per_mile', '0.65'],
  ['Maintenance $/mi', 'maint_per_mile', '0.18'], ['Fixed overhead $/mi', 'fixed_per_mile', '0.35'], ['Factoring %', 'factoring_pct', '3'],
];

function CostModel({ onSaved }: { onSaved: () => void }) {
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
    <View>
      <RowS style={{ marginTop: 0, marginBottom: 8 }}>These numbers drive every automatic cost line below. Set them once — every trip is priced with YOUR real costs.</RowS>
      <View style={{ gap: 9 }}>
        {MODEL.map(([lbl, k, ph]) => (
          <View key={k}>
            <RowS style={{ fontFamily: w[700] }}>{lbl}</RowS>
            <Field accessibilityLabel={lbl} keyboardType="decimal-pad" placeholder={ph} value={f[k]} onChangeText={(v) => setF({ ...f, [k]: v })} />
          </View>
        ))}
      </View>
      <CpBtn icon={busy === 'saved' ? 'check' : undefined} title={busy === 'saving' ? 'Saving…' : busy === 'saved' ? 'Saved' : 'Save cost model'} disabled={busy !== ''} onPress={save} style={{ marginTop: 12, alignSelf: 'stretch' }} />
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
        <View style={{ flex: 1, minWidth: 0 }}>
          <RowT>{(tr.origin || '—') + ' → ' + (tr.destination || '—')}</RowT>
          <RowS>{[tr.delivered_at ? dstr(tr.delivered_at) : tr.status || '', tr.miles_total ? Math.round(tr.miles_total) + ' mi' : null, mt.rpm != null ? '$' + mt.rpm + '/mi' : null].filter(Boolean).join(' · ')}</RowS>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontFamily: w[800], fontSize: 16.8, lineHeight: 26, color: netCol }}>{M(pt.net)}</Text>
          <Tag plain bg={hc[0]} fg={hc[1]} style={{ alignSelf: 'flex-end' }}>{mt.margin_pct != null ? mt.margin_pct + '% margin' : 'n/a'}</Tag>
        </View>
        <Icon name={open ? 'chevU' : 'chevD'} size={17} color={ink3} sw={2} />
      </Pressable>
      {open ? (
        <View style={{ paddingTop: 4, paddingHorizontal: 2, paddingBottom: 10 }}>
          <Text style={[cap, { color: ok, marginTop: 6 }]}>MONEY IN</Text>
          <Dashed pad={5} k="Linehaul" v={M2(rev.linehaul)} color={ok} />
          {(rev.accessorials || []).map((a: Row, i: number) => (
            <Dashed pad={5} key={'a' + i} k={String(a.kind || '').toUpperCase()} v={M2(a.amount)} sub={a.status === 'approved' ? 'approved' : a.status} color={a.status === 'approved' ? ok : ink3} />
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
            <Tile style={{ minWidth: 88, flexBasis: '30%', paddingVertical: 7, paddingHorizontal: 4, borderRadius: 10 }} k="RPM" v={mt.rpm != null ? '$' + mt.rpm : '—'} />
            <Tile style={{ minWidth: 88, flexBasis: '30%', paddingVertical: 7, paddingHorizontal: 4, borderRadius: 10 }} k="COST/MI" v={mt.cpm != null ? '$' + mt.cpm : '—'} />
            <Tile style={{ minWidth: 88, flexBasis: '30%', paddingVertical: 7, paddingHorizontal: 4, borderRadius: 10 }} k="NET/MI" v={mt.net_per_mile != null ? '$' + mt.net_per_mile : '—'} />
            <Tile style={{ minWidth: 88, flexBasis: '30%', paddingVertical: 7, paddingHorizontal: 4, borderRadius: 10 }} k="NET/HR" v={mt.net_per_hour != null ? '$' + mt.net_per_hour : '—'} />
            <Tile style={{ minWidth: 88, flexBasis: '30%', paddingVertical: 7, paddingHorizontal: 4, borderRadius: 10 }} k="BREAK-EVEN" v={mt.breakeven_rpm != null ? '$' + mt.breakeven_rpm + '/mi' : '—'} />
          </View>
          <View style={{ marginTop: 10 }}>
            <RowS style={{ fontFamily: w[700], marginBottom: 6 }}>Add a cost or an earning to this trip</RowS>
            <InlineForm style={{ marginTop: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Seg value={dir} onChange={setDir} options={[['cost', 'Cost'], ['earning', 'Earning']]} />
                <Select title="Category" value={cat} onChange={setCat} options={CATS.map((c) => [c, c.charAt(0).toUpperCase() + c.slice(1)])} style={{ flex: 1, minWidth: 0 }} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Field placeholder="What was it?" value={lab} onChangeText={setLab} style={{ flex: 1, minWidth: 0 }} />
                <Field placeholder="$ 0.00" keyboardType="decimal-pad" value={amt} onChangeText={setAmt} style={{ width: 96 }} />
              </View>
              <CpBtn size="sm" icon="plus" title={busy ? 'Adding…' : 'Add to this trip'} disabled={busy} onPress={add} style={{ alignSelf: 'stretch' }} />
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
  const [cm, setCm] = useState<Row | null>(null);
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
  useEffect(() => {
    let on = true;
    rpc<Row>('cc_get_cost_model').then((m) => on && setCm(m || {}), () => {});
    return () => {
      on = false;
    };
  }, [round]);

  // an answer for an older range / round counts as still loading (the web blanks the card on every change)
  // (the kept answer for the same range stays on screen while a pull-to-refresh round fetches)
  const cur: { d?: Row; err?: string } = st.k === days + ':' + round || (st.d && st.k && st.k.split(':')[0] === String(days) && !st.err) ? st : {};
  if (cur.err)
    return (
      <CpCard>
        <IconHead icon="finance" tone={TONE.ok} title="Net profit" sub="Did this period pay?" />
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
  const ok = x('ok', '#4ade80'), bad = x('danger', '#f87171'), ink3 = x('ink3', '#7f92b3');
  const kt = { minWidth: 74, flexBasis: 74 };
  const gross = Math.max(0, Number(t.gross) || 0), net = Number(t.net) || 0;
  const kept = gross > 0 ? Math.max(0, Math.min(1, net / gross)) : 0;
  const b = { fontFamily: w[800], color: p.ink } as const;
  const small = { fontFamily: w[400], fontSize: 11.5, color: ink3 } as const;
  // what the automatic cost lines are priced with — shown on the row, so the card says what its numbers rest on
  const cmLine = cm ? [cm.truck_mpg != null ? cm.truck_mpg + ' mpg' : null, cm.fuel_price != null ? '$' + cm.fuel_price + '/gal' : null, cm.driver_pay_per_mile != null ? '$' + cm.driver_pay_per_mile + '/mi driver' : null].filter(Boolean).join(' · ') : '';
  return (
    <>
      <CpCard>
        <IconHead icon="finance" tone={TONE.ok} title="Net profit" sub="Did this period pay?" right={<Seg value={days} onChange={setDays} options={[[7, '7d'], [30, '30d'], [90, '90d']]} />} />
        <View style={{ alignItems: 'center', paddingBottom: 4 }}>
          <Text accessibilityLabel={'Net profit, last ' + days + ' days: ' + M(t.net)} style={{ fontFamily: w[800], fontSize: 40, lineHeight: 48, letterSpacing: -1.2, color: net >= 0 ? ok : bad }}>{M(t.net)}</Text>
          <RowS style={{ textAlign: 'center', marginTop: 0 }}>{(t.trip_count || 0) + ' trips · ' + Math.round(t.miles || 0).toLocaleString('en-US') + ' mi'}</RowS>
        </View>
        <View style={{ flexDirection: 'row', height: 8, borderRadius: 5, overflow: 'hidden', marginTop: 10, backgroundColor: gross > 0 ? 'rgba(252,83,5,0.38)' : 'rgba(148,163,184,0.2)' }}>
          <View style={{ width: (kept * 100 + '%') as `${number}%`, backgroundColor: ok }} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 5 }}>
          <Text style={small}><Text style={b}>{M(net)}</Text> kept</Text>
          <Text style={[small, { flexShrink: 1, textAlign: 'right' }]}><Text style={b}>{M(t.costs)}</Text> costs of <Text style={b}>{M(t.gross)}</Text> gross</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          <Tile style={kt} k="REV/MI" v={t.rpm != null ? '$' + t.rpm : '—'} />
          <Tile style={kt} k="COST/MI" v={t.cpm != null ? '$' + t.cpm : '—'} />
          <Tile style={kt} k="NET/MI" v={t.net_per_mile != null ? '$' + t.net_per_mile : '—'} color={Number(t.net_per_mile) >= 0 ? ok : bad} />
          <Tile style={kt} k="NET/HR" v={t.net_per_hour != null ? '$' + t.net_per_hour : '—'} />
          <Tile style={kt} k="MARGIN" v={t.margin_pct != null ? t.margin_pct + '%' : '—'} color={t.margin_pct >= 30 ? ok : t.margin_pct >= 15 ? x('gold', '#fbbf24') : bad} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="My cost model" onPress={() => setModel(true)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, minHeight: 48, borderWidth: 1, borderColor: p.ghostLine, borderRadius: 12, opacity: pressed ? 0.85 : 1 })}>
          <Icon name="cog" size={18} color={p.ink2} sw={2} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: w[800], fontSize: 13.4, color: p.ink }}>My cost model</Text>
            <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 11.8, color: p.ink2, marginTop: 1 }}>{cmLine || 'Set your MPG, fuel price and driver pay — every trip is priced with them'}</Text>
          </View>
          <Icon name="chevR" size={16} color={ink3} sw={2} />
        </Pressable>
      </CpCard>
      <CpCard>
        <IconHead icon="trips" title="Trip by trip" sub="Which loads were worth it? Tap one for its full statement" />
        {trips.length ? (
          <View>
            {trips.map((pt, i) => (
              <TripRow key={(pt.trip && pt.trip.id) || i} pt={pt} reload={load} />
            ))}
          </View>
        ) : (
          <Muted>No trips in this period yet. Once you deliver, each trip gets its own full statement here.</Muted>
        )}
      </CpCard>
      {model ? (
        <Sheet title="My cost model" onClose={() => setModel(false)}>
          <CostModel onSaved={load} />
        </Sheet>
      ) : null}
    </>
  );
}
