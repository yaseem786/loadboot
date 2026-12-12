// The Costs, Books, Taxes and Payroll tabs of Finance (app/carrier/app.js): expenses (with the fuel-card CSV
// import behind a button), QuickBooks Online, accounting export, tax centre, IFTA state miles and payroll;
// plus the small fee bars the Fees tab shows.
// 11 Dec 2026 (owner's ask: every card has a purpose): the fuel import is a button on Expenses, the
// "Your books, done for you" advert is the not-connected text of the QuickBooks card, "Dispatch fees over
// time" is the bars on the Fees tab's first card. Web → native: <input type=month> → a list of months.
import { useCallback, useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { CpBtn, CpCard, Icon, money, RowS, RowT } from '@/components/cp';
import { Chip, Field, Row as CpRow, Select, Sheet } from '@/components/cpx';
import { Dashed, InlineForm, Muted, Note, Tag, XBtn } from '@/components/cpk';
import { alertToast, toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';
import { Skel } from '@/components/skeleton';
import { ENV } from '@/lib/env';
import { errOf, fuelRows, pickCsv, saveText, soft, toCsv, type CsvPick, type Row } from '@/lib/finance';
import { supabase } from '@/lib/supabase';
import { ask } from '@/screens/fleet/access';
import { HeadBtn, IconHead, TONE } from '@/screens/finance/money-in';
import { DateField } from '@/screens/post-truck';
import { useCp, w } from '@/theme/cp';

const useRound = () => {
  const [n, setN] = useState(0);
  return [n, useCallback(() => setN((v) => v + 1), [])] as const;
};

// ---------------------------------------------------------------- ⛽ Fuel card import

function FuelImport({ reload, onClose }: { reload: () => void; onClose: () => void }) {
  const { p } = useCp();
  const [file, setFile] = useState<CsvPick | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!file) return setMsg('Choose the CSV first.');
    setBusy(true);
    try {
      const r = await rpc<Row>('carrier_fuel_import', { p_rows: fuelRows(file.text) });
      setMsg('Imported ' + (r.imported || 0) + ' fuel purchases — $' + Number(r.total || 0).toLocaleString('en-US') + ' added to expenses.');
      toast('Fuel statement imported — your P&L and cost-per-mile just got sharper.', 'success', 'Imported');
      reload();
    } catch (e) {
      setMsg(errOf(e, 'Import failed.'));
    }
    setBusy(false);
  };
  return (
    <Sheet title="Import a fuel-card statement" onClose={onClose}>
      <View>
      <RowS style={{ marginTop: 0, marginBottom: 10, lineHeight: 20 }}>EFS · Comdata · WEX. Export the transactions CSV from your fuel-card portal and choose it here — each purchase lands as a fuel expense (feeds your P&L and cost-per-mile). Columns auto-detected: date, amount, location.</RowS>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <CpBtn size="sm" ghost icon="folder" title="Choose file" onPress={() => pickCsv().then((f) => f && (setFile(f), setMsg('')), (e) => setMsg(errOf(e, 'Could not read that file.')))} />
        <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: w[400], fontSize: 13.6, color: p.ink }}>{file ? file.name : 'No file chosen'}</Text>
      </View>
      <CpBtn icon="upload" title={busy ? 'Importing…' : 'Import statement'} disabled={busy} onPress={run} style={{ marginTop: 12, alignSelf: 'stretch' }} />
      {msg ? <RowS style={{ marginTop: 6 }}>{msg}</RowS> : null}
      </View>
    </Sheet>
  );
}

// ---------------------------------------------------------------- 💳 Expenses

const CATS: [string, string][] = [['fuel', 'Fuel'], ['tolls', 'Tolls'], ['maintenance', 'Maintenance'], ['insurance', 'Insurance'], ['lumper', 'Lumper'], ['parking', 'Parking'], ['permits', 'Permits'], ['other', 'Other']];
const MONTHS = (() => {
  const out: [string, string][] = [];
  const d = new Date();
  for (let i = 0; i < 24; i++) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push([m.getFullYear() + '-' + String(m.getMonth() + 1).padStart(2, '0'), m.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })]);
  }
  return out;
})();

export function Expenses({ reload }: { reload: () => void }) {
  const { p } = useCp();
  const [fuel, setFuel] = useState(false);
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [st, setSt] = useState<{ d?: Row; err?: string }>({});
  const [round, again] = useRound();
  const [cat, setCat] = useState('fuel');
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    rpc<Row>('cc_expense_list', { p_month: month || null }).then((d) => on && (setSt({ d: d || {} }), setBusy(false), setAmt(''), setNote('')), (e) => on && setSt({ err: errOf(e, 'Could not load expenses.') }));
    return () => {
      on = false;
    };
  }, [month, round]);
  if (!st.d)
    return (
      <CpCard>
        <IconHead icon="card" tone={TONE.orange} title="Expenses" sub="Log a cost in 30 seconds" />
        {st.err ? <Muted>{st.err}</Muted> : <View style={{ gap: 9 }}><Skel h={11} w="92%" r={5} /><Skel h={11} w="70%" r={5} /></View>}
      </CpCard>
    );
  const d = st.d;
  const byCat: Row = d.by_category || {};
  const add = async () => {
    if (!amt || Number(amt) <= 0) return alertToast('Enter an amount.');
    setBusy(true);
    try {
      await rpc('cc_expense_add', { p: { category: cat, amount: amt, note: note.trim() || null } });
      again();
    } catch (e) {
      setBusy(false);
      alertToast(errOf(e, 'Could not add.'));
    }
  };
  return (
    <CpCard>
      <IconHead icon="card" tone={TONE.orange} title="Expenses" sub="Log a cost in 30 seconds" right={<HeadBtn icon="upload" label="Import a fuel-card statement" onPress={() => setFuel(true)} />} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Select title="Month" value={month} onChange={setMonth} options={MONTHS} style={{ width: 170 }} />
        <Text accessibilityLabel={'Month total ' + money(d.total || 0)} style={{ fontFamily: w[800], fontSize: 22, letterSpacing: -0.5, color: p.ink }}>{money(d.total || 0)}</Text>
      </View>
      {Object.keys(byCat).length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8, marginBottom: 2 }}>
          {CATS.filter(([v]) => byCat[v]).map(([v, l]) => (
            <Chip key={v}>{l + ' ' + money(byCat[v])}</Chip>
          ))}
        </View>
      ) : null}
      {/* one rule for every form on this page: fields in even rows across the card, the action on its own full-width row */}
      <View style={{ gap: 8, marginTop: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Select title="Category" value={cat} onChange={setCat} options={CATS} style={{ flex: 1, minWidth: 0 }} />
          <Field placeholder="$ 0.00" keyboardType="decimal-pad" value={amt} onChangeText={setAmt} style={{ width: 110 }} />
        </View>
        <Field placeholder="Note (optional)" value={note} onChangeText={setNote} />
        <CpBtn size="sm" icon="plus" title="Add expense" disabled={busy} onPress={add} style={{ alignSelf: 'stretch' }} />
      </View>
      {d.rows && d.rows.length ? (
        <View style={{ marginTop: 6 }}>
          {d.rows.slice(0, 20).map((r: Row) => (
            <CpRow key={r.id}>
              <View style={{ flexShrink: 1 }}>
                <RowT>{(CATS.find((c) => c[0] === r.category) || ['', r.category])[1] + ' · ' + money(r.amount)}</RowT>
                <RowS>{String(r.incurred_on) + (r.note ? ' · ' + r.note : '')}</RowS>
              </View>
              <XBtn onPress={() => ask('Delete this expense?', 'Delete', () => rpc('cc_expense_delete', { p_id: r.id }).then(again, () => alertToast('Failed')))} />
            </CpRow>
          ))}
        </View>
      ) : (
        <Muted>No expenses logged this month yet.</Muted>
      )}
      <CpBtn size="sm" ghost icon="upload" title="Import a fuel-card statement (CSV)" onPress={() => setFuel(true)} style={{ marginTop: 10, alignSelf: 'stretch' }} />
      {fuel ? <FuelImport onClose={() => setFuel(false)} reload={() => (setFuel(false), again(), reload())} /> : null}
    </CpCard>
  );
}

// ---------------------------------------------------------------- fee bars (the Fees tab's first card)

/** the newest fees as small bars, oldest first */
export function FeeBars({ rows, n = 10, height = 36 }: { rows: Row[]; n?: number; height?: number }) {
  const { x } = useCp();
  const series = rows.slice(0, n).reverse().map((i) => Number(i.fee) || 0);
  if (!series.length) return null;
  const max = Math.max(1, ...series);
  const W = 100, H = 40, cnt = series.length, gap = 3, bw = (W - gap * (cnt - 1)) / cnt;
  return (
    <Svg accessibilityLabel={'Your last ' + cnt + ' fees'} viewBox={'0 0 ' + W + ' ' + H} preserveAspectRatio="none" width="100%" height={height}>
      <Defs>
        <LinearGradient id="cpg" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#0883F7" />
          <Stop offset="1" stopColor={x('link', '#93c5fd')} />
        </LinearGradient>
      </Defs>
      {series.map((v, i) => {
        const hh = (v / max) * (H - 4);
        return <Rect key={i} x={i * (bw + gap)} y={H - hh} width={bw} height={Math.max(hh, 1.5)} rx={1.5} fill="url(#cpg)" />;
      })}
    </Svg>
  );
}

// ---------------------------------------------------------------- Books

// the /qbo screen (the way back from QuickBooks) tells an open card to read its status again
const qboSubs = new Set<() => void>();
export const qboChanged = () => qboSubs.forEach((f) => f());

/** Start (or restart) the QuickBooks link. Intuit sends the person to loadboot.com/app/qbo.html, and that page hands
 *  the code back to this app (loadboot://qbo → src/app/qbo.tsx), which finishes it with the app's own sign-in. */
export async function qboConnect() {
  const u = await rpc<Row>('qbo_auth_url', { p_redirect: 'https://loadboot.com/app/qbo.html', p_client: 'native' });
  await Linking.openURL(u.url);
}

export function QboCard({ reload }: { reload: () => void }) {
  const { x } = useCp();
  const [st, setSt] = useState<{ s?: Row | null; gone?: boolean }>({});
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const again = () => setTick((n) => n + 1);
    qboSubs.add(again);
    return () => {
      qboSubs.delete(again);
    };
  }, []);
  useEffect(() => {
    let on = true;
    rpc<Row>('qbo_status').then((s) => on && setSt({ s: s || null }), () => on && setSt({ gone: true }));
    return () => {
      on = false;
    };
  }, [tick]);
  if (st.gone) return null; // the web empties the card when the status call fails
  if (!('s' in st))
    return (
      <CpCard>
        <IconHead icon="refresh" tone="#2CA01C" title="QuickBooks Online" sub="Books that keep themselves" />
        <View style={{ gap: 9 }}><Skel h={11} w="92%" r={5} /><Skel h={11} w="70%" r={5} /><Skel h={11} w="85%" r={5} /></View>
      </CpCard>
    );
  const s = st.s;
  const sync = async () => {
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const r = await fetch(ENV.supabaseUrl + '/functions/v1/qbo-sync', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ENV.supabaseKey, Authorization: 'Bearer ' + (data.session?.access_token || '') }, body: '{}' });
      const j: Row = await r.json();
      if (!j.ok) throw new Error(j.error || 'Sync failed');
      toast('Synced — ' + (j.note || j.invoices + ' invoices, ' + j.expenses + ' expenses'), 'success', 'QuickBooks');
      reload();
    } catch (e) {
      toast(errOf(e, 'Sync failed.'), 'urgent', 'QuickBooks');
      setBusy(false);
      if (/Reconnect/.test(errOf(e, ''))) setTick((n) => n + 1); // the sync just found the connection dead
    }
  };
  const connect = async () => {
    setBusy(true);
    try {
      await qboConnect();
    } catch (e) {
      toast(errOf(e, 'Could not start.'), 'urgent', 'QuickBooks');
    }
    setBusy(false);
  };
  const disconnect = () =>
    ask('Disconnect QuickBooks? LoadBoot stops sending invoices and expenses to ' + ((s && s.company) || 'your QuickBooks company') + '. What is already in QuickBooks stays there.', 'Disconnect', async () => {
      setBusy(true);
      try {
        const { data } = await supabase.auth.getSession();
        const r = await fetch(ENV.supabaseUrl + '/functions/v1/qbo-disconnect', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ENV.supabaseKey, Authorization: 'Bearer ' + (data.session?.access_token || '') }, body: '{}' });
        const j: Row = await r.json();
        if (!j.ok) throw new Error(j.error || 'Could not disconnect');
        toast('QuickBooks disconnected.', 'success', 'QuickBooks');
        setTick((n) => n + 1);
        reload();
      } catch (e) {
        toast(errOf(e, 'Could not disconnect.'), 'urgent', 'QuickBooks');
      }
      setBusy(false);
    });
  if (s && s.connected && s.expired)
    return (
      <CpCard>
        <IconHead icon="refresh" tone="#2CA01C" title="QuickBooks" sub="Books that keep themselves" right={<Tag icon="alert" plain bg="rgba(245,158,11,0.16)" fg={x('gold', '#fbbf24')}>Reconnect needed</Tag>} />
        {s.company ? <RowT>{s.company}</RowT> : null}
        <RowS style={{ marginTop: 4, lineHeight: 20 }}>
          {'QuickBooks ends a connection that has not synced for about 100 days. Reconnect the same company and LoadBoot carries on where it stopped — nothing is sent twice. ' + (s.synced || 0) + ' records synced so far.'}
        </RowS>
        <CpBtn size="sm" fill={['#2CA01C']} icon="refresh" title="Reconnect QuickBooks" disabled={busy} onPress={connect} style={{ marginTop: 12, alignSelf: 'stretch' }} />
        <CpBtn size="sm" ghost title="Disconnect" disabled={busy} onPress={disconnect} style={{ marginTop: 8, alignSelf: 'stretch' }} />
      </CpCard>
    );
  if (s && s.connected)
    return (
      <CpCard>
        <IconHead icon="refresh" tone="#2CA01C" title="QuickBooks" sub="Books that keep themselves" right={<Tag icon="check" plain bg="rgba(34,197,94,0.15)" fg={x('ok', '#4ade80')}>Connected</Tag>} />
        {s.company ? <RowT>{s.company}</RowT> : null}
        <RowS style={{ marginTop: 4, lineHeight: 20 }}>
          {'Pushes your delivered-freight invoices (customer = broker) and every expense into QuickBooks, and pulls back which invoices got PAID there. ' + (s.synced || 0) + ' records synced' + (s.paid_in_qbo ? ' · ' + s.paid_in_qbo + ' marked paid in QBO' : '') + (s.last_sync_note ? ' · last sync: ' + s.last_sync_note : '') + '.'}
        </RowS>
        <CpBtn size="sm" icon="refresh" title={busy ? 'Syncing…' : 'Sync now'} disabled={busy} onPress={sync} style={{ marginTop: 12, alignSelf: 'stretch' }} />
        <CpBtn size="sm" ghost title="Disconnect" disabled={busy} onPress={disconnect} style={{ marginTop: 8, alignSelf: 'stretch' }} />
      </CpCard>
    );
  return (
    <CpCard>
      <IconHead icon="refresh" tone="#2CA01C" title="QuickBooks Online" sub="Books that keep themselves" />
      <RowS style={{ marginTop: 0, lineHeight: 20.6 }}>Connect once. Every delivered load becomes an invoice in your QuickBooks, every expense lands as a purchase, and when the broker pays, the paid status flows back. No CSVs, no double entry.</RowS>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, marginBottom: 12 }}>
        {['Invoices auto-push', 'Expenses auto-push', 'Paid status pulls back'].map((t) => (
          <Tag key={t} icon="check" plain bg="rgba(34,197,94,0.15)" fg={x('ok', '#4ade80')}>{t}</Tag>
        ))}
      </View>
      <CpBtn
        fill={['#2CA01C']}
        icon="refresh"
        shadow="0px 8px 18px -10px rgba(44,160,28,0.55)"
        title="Connect QuickBooks"
        disabled={busy}
        onPress={connect}
      />
    </CpCard>
  );
}

export function AcctExport() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const d = await rpc<Row>('carrier_accounting_export', { p_from: from || null, p_to: to || null });
      await saveText('loadboot-invoices.csv', toCsv(['Date', 'Invoice_No', 'Lane', 'Gross', 'Fee', 'Net', 'Status', 'Paid_Date'], d.invoices || []));
      await saveText('loadboot-expenses.csv', toCsv(['Date', 'Category', 'Amount', 'Note'], d.expenses || []));
      await saveText('loadboot-payments.csv', toCsv(['Date', 'Kind', 'Direction', 'Amount', 'Ref'], d.payments || []));
      setMsg('3 CSVs downloaded — invoices, expenses, payments.');
    } catch (e) {
      setMsg(errOf(e, 'Export failed.'));
    }
    setBusy(false);
  };
  return (
    <CpCard>
      <IconHead icon="download" title="Export for your accountant" sub="Three clean CSVs: invoices, expenses, payments" />
      <RowS style={{ marginTop: 0, marginBottom: 8, lineHeight: 20 }}>Revenue (invoices with gross, fee and net), every expense, and confirmed payments. Import into QuickBooks (File → Import), Wave or Xero, or hand them to your accountant.</RowS>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <RowS style={{ marginTop: 0, marginBottom: 4, fontFamily: w[700] }}>From</RowS>
          <DateField past label="From" value={from} onChange={setFrom} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <RowS style={{ marginTop: 0, marginBottom: 4, fontFamily: w[700] }}>To</RowS>
          <DateField past label="To" value={to} onChange={setTo} />
        </View>
      </View>
      <CpBtn size="sm" icon="download" title={busy ? 'Exporting…' : 'Export CSVs'} disabled={busy} onPress={run} style={{ marginTop: 10, alignSelf: 'stretch' }} />
      {msg ? <RowS style={{ marginTop: 6 }}>{msg}</RowS> : null}
    </CpCard>
  );
}

// ---------------------------------------------------------------- 🧾 Taxes

const DL: [string, string][] = [['Apr 15', 'Q1 estimated tax + Form 1040'], ['Jun 16', 'Q2 estimated tax'], ['Aug 31', 'Form 2290 (HVUT, 55,000+ lb)'], ['Sep 15', 'Q3 estimated tax'], ['Jan 15', 'Q4 estimated tax']];
const M_IDX: Record<string, number> = { Apr: 3, Jun: 5, Aug: 7, Sep: 8, Jan: 0 };

export function TaxCenter() {
  const { p, x } = useCp();
  const [d, setD] = useState<{ nights: number; byCat: Record<string, number> } | null>(null);
  const yr = new Date().getFullYear();
  useEffect(() => {
    let on = true;
    (async () => {
      const y0 = yr + '-01-01';
      const e = await soft<Row>(rpc('cc_carrier_earnings', { p_from: y0, p_to: null }), { trips: [] });
      const ex = await soft<Row[]>(rpc('cc_carrier_expenses', { p_from: y0, p_to: null, p_limit: 500 }), []);
      // per diem: nights away, from each trip's own start and delivery time
      let nights = 0;
      (e.trips || []).forEach((q: Row) => {
        const t = q.trip || {};
        if (t.started_at && t.delivered_at) nights += Math.max(0, Math.round((new Date(t.delivered_at).getTime() - new Date(t.started_at).getTime()) / 864e5));
      });
      const byCat: Record<string, number> = {};
      (ex || []).forEach((r) => {
        const c = String(r.category || 'other');
        byCat[c] = (byCat[c] || 0) + (Number(r.amount) || 0);
      });
      if (on) setD({ nights, byCat });
    })();
    return () => {
      on = false;
    };
  }, [yr]);
  if (!d)
    return (
      <CpCard>
        <View style={{ gap: 9 }}><Skel h={11} w="92%" r={5} /><Skel h={11} w="70%" r={5} /><Skel h={11} w="85%" r={5} /></View>
      </CpCard>
    );
  const PD_RATE = 80, PD_PCT = 0.8;
  const ok = x('ok', '#4ade80');
  const cats = Object.keys(d.byCat).sort((a, b) => d.byCat[b] - d.byCat[a]);
  const exTotal = cats.reduce((a, c) => a + d.byCat[c], 0);
  const now = new Date();
  const nextI = DL.findIndex(([dt]) => {
    const [mo, dy] = dt.split(' ');
    return new Date(yr + (mo === 'Jan' ? 1 : 0), M_IDX[mo], Number(dy)) >= now;
  });
  const usd = (v: number) => '$' + Math.round(v).toLocaleString('en-US');
  const sec = { fontFamily: w[800], fontSize: 12.48, lineHeight: 19.34, color: p.ink2 };
  return (
    <CpCard>
      <IconHead icon="clipboard" title={'Tax centre — ' + yr} sub="What to set aside and what to deduct · estimates, not tax advice" />
      <Note tone="green" style={{ borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 10 }}>
        <Text style={{ fontFamily: w[800], fontSize: 16, lineHeight: 24.8, color: ok }}>{'Per diem — ' + d.nights + ' nights away'}</Text>
        <Text style={{ fontFamily: w[800], fontSize: 25.6, lineHeight: 39.7, color: ok, marginVertical: 2 }}>{'$' + Math.round(d.nights * PD_RATE * PD_PCT).toLocaleString('en-US')}</Text>
        <RowS>{d.nights + ' nights × $' + PD_RATE + '/day × 80% deductible. Most owner-ops leave this on the table — your GPS trip records ARE the proof.'}</RowS>
      </Note>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10, marginBottom: 2 }}>
        <Icon name="clock" size={15} color={p.ink2} />
        <Text style={sec}>Deadlines</Text>
      </View>
      {DL.map(([dt, what], i) => (
        <Dashed key={dt} k={dt} sub={what} v={i === nextI ? 'NEXT UP' : ''} color={i === nextI ? x('gold', '#fbbf24') : x('ink3', '#7f92b3')} />
      ))}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 12, marginBottom: 2 }}>
        <Icon name="chart" size={15} color={p.ink2} />
        <Text style={sec}>Schedule C — deductible expenses logged</Text>
      </View>
      {cats.length ? (
        <View>
          {cats.map((c) => (
            <Dashed key={c} k={c} v={usd(d.byCat[c])} />
          ))}
          <Dashed k="TOTAL LOGGED" v={usd(exTotal)} color={ok} />
        </View>
      ) : (
        <Muted tight style={{ paddingHorizontal: 0 }}>No expenses logged yet — log fuel, tolls, scales, repairs under Costs and they roll up here for Schedule C.</Muted>
      )}
      <RowS style={{ marginTop: 10, color: x('ink3', '#7f92b3') }}>Deduct: fuel · per diem · truck payment interest · insurance · maintenance · tolls · scales · parking · permits. Principal on the truck loan is NOT deductible. This is a worksheet, not tax advice.</RowS>
    </CpCard>
  );
}

const QUARTERS = (() => {
  const y = new Date().getFullYear();
  const out: [string, string][] = [];
  [y, y - 1].forEach((yy) => {
    for (let q = 4; q >= 1; q--) out.push([yy + '-Q' + q, yy + ' Q' + q]);
  });
  return out;
})();

export function Ifta() {
  const { p } = useCp();
  const [q, setQ] = useState(() => {
    const d = new Date();
    return d.getFullYear() + '-Q' + (Math.floor(d.getMonth() / 3) + 1);
  });
  const [st, setSt] = useState<{ d?: Row; err?: string }>({});
  const [round, again] = useRound();
  const [state, setState] = useState('');
  const [mi, setMi] = useState('');
  const [ga, setGa] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    rpc<Row>('cc_ifta_summary', { p_quarter: q }).then((d) => on && (setSt({ d: d || {} }), setBusy(false), setState(''), setMi(''), setGa('')), (e) => on && setSt({ err: errOf(e, 'Could not load IFTA.') }));
    return () => {
      on = false;
    };
  }, [q, round]);
  if (!st.d)
    return (
      <CpCard>
        <IconHead icon="pin" title="IFTA — state miles" sub="Is my quarter ready to file?" />
        {st.err ? <Muted>{st.err}</Muted> : <View style={{ gap: 9 }}><Skel h={11} w="92%" r={5} /><Skel h={11} w="70%" r={5} /></View>}
      </CpCard>
    );
  const d = st.d;
  const save = async () => {
    const s = state.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(s)) return alertToast('2-letter state code (e.g. TX).');
    if (!mi) return alertToast('Enter miles.');
    setBusy(true);
    try {
      await rpc('cc_ifta_set', { p_quarter: q, p_state: s, p_miles: Number(mi), p_gallons: ga ? Number(ga) : null });
      again();
    } catch (e) {
      setBusy(false);
      alertToast(errOf(e, 'Could not save.'));
    }
  };
  return (
    <CpCard>
      <IconHead icon="pin" title="IFTA — state miles" sub="Is my quarter ready to file?" />
      <RowS style={{ marginTop: 0 }}>Log miles per state each quarter. Setting a state to 0 removes it. This is your filing worksheet — not tax advice.</RowS>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 }}>
        <Select title="Quarter" value={q} onChange={setQ} options={QUARTERS} style={{ width: 130 }} />
        <Text style={{ fontFamily: w[700], fontSize: 16, color: p.ink }}>{Number(d.total_miles || 0).toLocaleString('en-US') + ' mi'}</Text>
        {d.avg_mpg ? <Chip>{d.avg_mpg + ' avg MPG'}</Chip> : null}
      </View>
      <View style={{ gap: 8, marginTop: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Field placeholder="State" maxLength={2} autoCapitalize="characters" value={state} onChangeText={(v) => setState(v.toUpperCase())} style={{ width: 76 }} />
          <Field placeholder="Miles" keyboardType="number-pad" value={mi} onChangeText={setMi} style={{ flex: 1, minWidth: 0 }} />
          <Field placeholder="Gallons" keyboardType="decimal-pad" value={ga} onChangeText={setGa} style={{ flex: 1, minWidth: 0 }} />
        </View>
        <CpBtn size="sm" icon="check" title="Save state" disabled={busy} onPress={save} style={{ alignSelf: 'stretch' }} />
      </View>
      {d.rows && d.rows.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {d.rows.map((r: Row) => (
            <Chip key={r.state} onPress={() => (setState(r.state), setMi(String(r.miles)), setGa(r.gallons ? String(r.gallons) : ''))}>
              {r.state + ' · ' + Number(r.miles).toLocaleString('en-US') + ' mi' + (r.gallons ? ' · ' + r.gallons + ' gal' : '')}
            </Chip>
          ))}
        </View>
      ) : (
        <Muted>No states logged for this quarter yet.</Muted>
      )}
    </CpCard>
  );
}

// ---------------------------------------------------------------- 👥 Payroll

const PAY_TYPES: [string, string][] = [['salary', 'Salary'], ['hourly', 'Hourly'], ['per_mile', 'Per mile'], ['percentage', 'Percentage'], ['bonus', 'Bonus'], ['reimbursement', 'Reimbursement']];

export function Payroll() {
  const { p, x } = useCp();
  const [st, setSt] = useState<{ d?: Row; err?: string }>({});
  const [round, again] = useRound();
  const [f, setF] = useState({ name: '', role: '', type: 'salary', amt: '', end: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    rpc<Row>('cc_payroll_list', { p_from: null, p_to: null }).then((d) => on && (setSt({ d: d || {} }), setBusy(false), setF({ name: '', role: '', type: 'salary', amt: '', end: '' })), (e) => on && setSt({ err: errOf(e, 'Could not load.') }));
    return () => {
      on = false;
    };
  }, [round]);
  if (!st.d)
    return (
      <CpCard>
        <IconHead icon="users" tone={TONE.violet} title="Payroll" sub="Owed to drivers, and paid" />
        {st.err ? <Muted>{st.err}</Muted> : <View style={{ gap: 9 }}><Skel h={11} w="92%" r={5} /><Skel h={11} w="70%" r={5} /><Skel h={11} w="85%" r={5} /></View>}
      </CpCard>
    );
  const pr = st.d;
  const entries: Row[] = Array.isArray(pr.entries) ? pr.entries : [];
  const add = async () => {
    if (!f.name.trim() || !f.amt) return alertToast('Enter an employee name and amount.');
    setBusy(true);
    try {
      await rpc('cc_payroll_add', { p: { employee_name: f.name.trim(), role: f.role.trim() || null, pay_type: f.type, amount: f.amt, period_end: f.end || null } });
      again();
    } catch (e) {
      setBusy(false);
      alertToast(errOf(e, 'Could not add.'));
    }
  };
  return (
    <CpCard>
      <IconHead icon="users" tone={TONE.violet} title="Payroll" sub="Owed to drivers, and paid" right={<Tag plain bg={Number(pr.unpaid) > 0 ? 'rgba(245,158,11,0.16)' : 'rgba(34,197,94,0.15)'} fg={Number(pr.unpaid) > 0 ? x('gold', '#fbbf24') : x('ok', '#4ade80')}>{money(pr.unpaid) + ' unpaid'}</Tag>} />
      <RowS style={{ marginTop: 0 }}>{'Total ' + money(pr.total) + ' · paid ' + money(pr.paid) + ' · unpaid ' + money(pr.unpaid) + ' — ' + (pr.basis || '')}</RowS>
      {entries.length ? (
        <View>
          {entries.map((e) => (
            <CpRow key={e.id} style={{ flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch', gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <RowT>{e.employee_name + (e.role ? ' · ' + e.role : '')}</RowT>
                  <RowS style={{ textTransform: 'capitalize' }}>{[(e.pay_type || '').replace(/_/g, ' '), e.period_end].filter(Boolean).join(' · ')}</RowS>
                </View>
                <Text style={{ fontFamily: w[700], fontSize: 16, color: e.paid ? '#16a34a' : p.ink }}>{money(e.amount)}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <CpBtn size="sm" ghost icon={e.paid ? 'check' : undefined} title={e.paid ? 'Paid' : 'Mark paid'} style={{ flex: 1 }} onPress={() => rpc('cc_payroll_mark_paid', { p_id: e.id, p_paid: !e.paid }).then(again, () => {})} />
                <XBtn onPress={() => ask('Delete this payroll entry?', 'Delete', () => rpc('cc_payroll_delete', { p_id: e.id }).then(again, () => {}))} />
              </View>
            </CpRow>
          ))}
        </View>
      ) : (
        <Muted>No payroll entries yet. Add your team’s pay below.</Muted>
      )}
      <InlineForm style={{ marginTop: 8 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Field placeholder="Employee name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} style={{ flex: 1.3, minWidth: 0 }} />
          <Field placeholder="Role" value={f.role} onChangeText={(v) => setF({ ...f, role: v })} style={{ flex: 1, minWidth: 0 }} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Select title="Pay type" value={f.type} onChange={(v) => setF({ ...f, type: v })} options={PAY_TYPES} style={{ flex: 1.3, minWidth: 0 }} />
          <Field placeholder="Amount $" keyboardType="decimal-pad" value={f.amt} onChangeText={(v) => setF({ ...f, amt: v })} style={{ flex: 1, minWidth: 0 }} />
        </View>
        <DateField past label="Period end" value={f.end} onChange={(v) => setF({ ...f, end: v })} />
        <CpBtn size="sm" icon="plus" title="Add pay entry" disabled={busy} onPress={add} style={{ alignSelf: 'stretch' }} />
      </InlineForm>
    </CpCard>
  );
}
