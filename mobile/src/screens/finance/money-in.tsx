// 📥 Money in — native copies of the four cards of that Finance section (app/carrier/app.js):
// "Your money — owed & in flight" (:7876), Cash position (cashCard :7338), Invoice status (:7873)
// and the Account statement (:7647, CSV + PDF). prompt() → a small sheet; window.open → the phone's browser.
import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { CardHead, CpBtn, CpCard, Icon, money, RowS, RowT } from '@/components/cp';
import { Row as CpRow } from '@/components/cpx';
import { Muted, Note, PromptSheet, Tag, Tile } from '@/components/cpk';
import { toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { Skel } from '@/components/skeleton';
import { dstr, errOf, saveText, signedUrl, soft, type Row } from '@/lib/finance';
import { openPrintable } from '@/lib/my-loads';
import { useCp, w } from '@/theme/cp';

/** cardHead([icon, ' title'], sub) */
export function IconHead({ icon, title, sub }: { icon?: string; title: string; sub?: string }) {
  const { p } = useCp();
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {icon ? <Icon name={icon} size={15} color={p.ink} /> : null}
        <Text style={{ flexShrink: 1, fontFamily: w[700], fontSize: 16, lineHeight: 18.9, letterSpacing: -0.16, color: p.ink }}>{title}</Text>
      </View>
      {sub ? <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: p.ink2, marginTop: 5 }}>{sub}</Text> : null}
    </View>
  );
}

// ---------------------------------------------------------------- Your money — owed & in flight

export function PayFlight({ reload }: { reload: () => void }) {
  const { x } = useCp();
  const [now] = useState(() => Date.now()); // read once, so rendering stays pure
  const [st, setSt] = useState<{ trs?: Row[]; fb?: Row | null; owed?: Row[]; err?: string }>({});
  const [asked, setAsked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState('');
  const [dispute, setDispute] = useState<Row | null>(null);
  useEffect(() => {
    let on = true;
    (async () => {
      let trs: Row[];
      try {
        trs = await rpc<Row[]>('pay_my_transfers', {});
      } catch (e) {
        if (on) setSt({ err: errOf(e, 'Could not load.') });
        return;
      }
      const fb = await soft<Row | null>(rpc('carrier_factoring_brokers'), null);
      const due = await soft<Row | null>(rpc('pay_due_items', {}), null);
      if (on) setSt({ trs: Array.isArray(trs) ? trs : [], fb, owed: ((due && due.receivables) || []).filter((r: Row) => !r.transfer_status) });
    })();
    return () => {
      on = false;
    };
  }, []);
  const ok = x('ok', '#4ade80'), violet = x('violet', '#c4b5fd'), gold = x('gold', '#fbbf24'), bad = x('danger', '#f87171');

  if (st.err || !st.trs)
    return (
      <CpCard>
        <IconHead icon="finance" title="Payments in flight" />
        {st.err ? <Muted>{st.err}</Muted> : <View style={{ gap: 9 }}><Skel h={11} w="92%" r={5} /><Skel h={11} w="70%" r={5} /><Skel h={11} w="85%" r={5} /></View>}
      </CpCard>
    );
  const fb = st.fb, owed = st.owed || [];
  const dirMap: Record<string, string> = {};
  ((fb && fb.brokers) || []).forEach((b: Row) => (dirMap[b.name] = b.mode));
  // 🏦 vs 🏛 — where each payment lands: the factor (NOA) or your own bank, broker by broker
  const route = (r: Row) => {
    if (r.kind === 'platform_fee' || r.direction === 'outgoing') return null;
    const direct = !(fb && fb.factoring_on) || dirMap[r.counterparty] === 'direct';
    return direct ? (
      <Tag icon="bank" bg="rgba(34,197,94,0.13)" fg={ok}>lands in YOUR bank (direct)</Tag>
    ) : (
      <Tag icon="bank" bg="rgba(139,92,246,0.18)" fg={violet}>{'goes to ' + ((fb && fb.factoring_company) || 'your factor') + ' (NOA)'}</Tag>
    );
  };
  const open = st.trs.filter((r) => r.status === 'sent');
  const done = st.trs.filter((r) => r.status === 'received').slice(0, 5);
  const owedTotal = owed.reduce((a, r) => a + (Number(r.amount) || 0), 0);

  const owedRow = (r: Row, i: number) => {
    const age = r.due_since ? Math.max(0, Math.round((now - new Date(r.due_since).getTime()) / 86400000)) : null;
    const key = r.kind + ':' + r.ref_id;
    const chase = r.kind === 'claim' || r.kind === 'freight';
    return (
      <CpRow key={'o' + i} style={{ alignItems: 'stretch' }}>
        <View style={{ width: '100%' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Icon name="inbox" size={15} color={x('ink', '#eaf1fb')} />
            <RowT style={{ flexShrink: 1 }}>{(r.label || r.kind) + ' · ' + money(r.amount)}</RowT>
          </View>
          <RowS>{'From ' + (r.counterparty || 'broker') + (r.due_since ? ' · due since ' + dstr(r.due_since) + (age != null ? ' (' + age + 'd)' : '') : '') + ' · memo ' + (r.memo || '')}</RowS>
        </View>
        <View style={{ width: '100%', gap: 6 }}>
          <Tag icon="clock" bg="rgba(239,68,68,0.14)" fg={bad}>awaiting broker payment</Tag>
          {route(r)}
          {chase ? (
            <CpBtn
              size="sm"
              fill={['#0883F7']}
              title={asked[key] ? '✓ Requested' : '🔔 Request payment'}
              disabled={!!asked[key] || busy === key}
              style={{ alignSelf: 'stretch' }}
              onPress={async () => {
                setBusy(key);
                try {
                  await rpc('pay_request_reminder', { p_kind: r.kind, p_ref: r.ref_id });
                  setAsked((a) => ({ ...a, [key]: true }));
                  toast('Payment request sent — the broker got a 🔔 + email with the pay panel link.', 'success', '🔔 Requested');
                } catch (e) {
                  toast(errOf(e, 'Failed.'), 'urgent', 'Request');
                }
                setBusy('');
              }}
            />
          ) : null}
          {age != null && age >= 3 && chase ? <CpBtn size="sm" ghost title="⚠ Dispute non-payment" style={{ alignSelf: 'stretch' }} onPress={() => setDispute(r)} /> : null}
        </View>
      </CpRow>
    );
  };

  const row = (r: Row) => {
    const dl = r.status === 'sent' && r.expected_by ? Math.ceil((new Date(r.expected_by).getTime() - now) / 86400000) : null;
    const eta = dl == null ? '' : dl > 0 ? '🕐 landing in ~' + dl + ' day' + (dl > 1 ? 's' : '') + ' (by ' + dstr(r.expected_by) + ')' : '⚠ past the expected date — check your bank, then ✓ or dispute';
    const chip = route(r);
    return (
      <CpRow key={r.id} style={{ alignItems: 'flex-start' }}>
        <View style={{ width: '100%' }}>
          <RowT>{(r.direction === 'incoming' ? '📥 ' : '📤 ') + (r.label || r.kind) + ' · ' + money(r.amount)}</RowT>
          <RowS>{(r.direction === 'incoming' ? 'From ' : 'To ') + (r.counterparty || '') + ' · sent ' + dstr(r.sent_at) + (r.payment_ref ? ' · ref ' + r.payment_ref : '')}</RowS>
          {r.status === 'sent' && eta ? <RowS style={{ fontFamily: w[700], color: dl != null && dl <= 0 ? gold : x('link', '#60a5fa') }}>{eta}</RowS> : null}
          {chip ? <View style={{ marginTop: 4 }}>{chip}</View> : null}
          {r.status === 'sent' && r.receipt_path ? (
            <CpBtn
              size="sm"
              ghost
              title="📎 View their receipt"
              style={{ marginTop: 5 }}
              onPress={async () => {
                try {
                  await Linking.openURL(await signedUrl(r.receipt_path));
                } catch {
                  toast('Could not open the receipt.', 'urgent');
                }
              }}
            />
          ) : null}
        </View>
        {r.status === 'received' ? (
          <Tag bg="rgba(34,197,94,0.14)" fg={ok}>{'✓ received' + (r.received_at ? ' ' + dstr(r.received_at) : '')}</Tag>
        ) : r.direction === 'incoming' ? (
          <CpBtn
            size="sm"
            fill={['#16a34a']}
            title="✓ I received it"
            disabled={busy === r.id}
            onPress={async () => {
              setBusy(r.id);
              try {
                await rpc('pay_confirm_received', { p_id: r.id });
                toast('Marked received — the payer sees this as settled.', 'success', 'Payment received');
                reload();
              } catch (e) {
                setBusy('');
                toast(errOf(e, 'Failed.'), 'urgent');
              }
            }}
          />
        ) : (
          <Tag bg="rgba(245,158,11,0.16)" fg={gold}>{r.kind === 'platform_fee' ? '⏳ LoadBoot verifying' : '⏳ awaiting their ✓'}</Tag>
        )}
      </CpRow>
    );
  };

  return (
    <CpCard>
      <IconHead icon="finance" title="Your money — owed & in flight" />
      {owedTotal ? <RowS style={{ marginTop: 0, marginBottom: 4 }}>{money(owedTotal) + ' owed to you — brokers see these as DUE with your bank details and pay through the same receipt procedure.'}</RowS> : null}
      {owed.length || open.length || done.length ? (
        <View>
          {owed.map(owedRow)}
          {open.map(row)}
          {done.map(row)}
        </View>
      ) : (
        <Muted>Nothing owed or in flight. Delivered loads and approved claims appear here the moment money is due — then: on the way → ✓ received.</Muted>
      )}
      {dispute ? (
        <PromptSheet
          title="Dispute non-payment"
          placeholder="What happened? (goes to the broker AND LoadBoot support)"
          onClose={() => setDispute(null)}
          onSend={async (note) => {
            try {
              const r = await rpc<Row>('pay_dispute', { p_kind: dispute.kind, p_ref: dispute.ref_id, p_note: note });
              toast((r && r.note) || 'Dispute filed.', 'success', 'Dispute filed');
            } catch (e) {
              toast(errOf(e, 'Failed.'), 'urgent');
            }
          }}
        />
      ) : null}
    </CpCard>
  );
}

// ---------------------------------------------------------------- Cash position (cashCard :7338)

export function CashCard({ rows }: { rows: Row[] }) {
  const { x } = useCp();
  const [now] = useState(() => Date.now());
  const sent = rows.filter((i) => i.status === 'sent');
  const sum = (l: Row[]) => l.reduce((a, i) => a + (Number(i.gross) || 0), 0);
  const overdue = sent.filter((i) => i.created_at && now - new Date(i.created_at).getTime() > 30 * 864e5);
  const overdueAmt = sum(overdue);
  const ok = x('ok', '#4ade80'), bad = x('danger', '#f87171');
  const usd = (v: number) => '$' + Math.round(v).toLocaleString('en-US');
  const box = { minWidth: 130, flexBasis: 130 };
  return (
    <CpCard>
      <IconHead icon="inbox" title="Cash position" sub="trucking pays in 30–45 days — watch the gap" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
        <Tile big left style={box} k="AWAITING PAYMENT" v={usd(sum(sent))} color={x('gold', '#fbbf24')} sub={sent.length + ' invoice(s) out'} />
        <Tile big left style={box} k="OVERDUE 30+ DAYS" v={usd(overdueAmt)} color={overdueAmt > 0 ? bad : ok} sub={overdue.length + ' invoice(s)'} />
        <Tile big left style={box} k="PAID" v={usd(sum(rows.filter((i) => i.status === 'paid')))} color={ok} sub="received" />
      </View>
      {overdueAmt > 0 ? (
        <Note tone="red" style={{ marginTop: 10, paddingHorizontal: 12 }}>
          <View style={{ flexDirection: 'row', gap: 5 }}>
            <Icon name="alert" size={15} color={x('danger', '#fca5a5')} />
            <RowS style={{ flex: 1, marginTop: 0, color: x('danger', '#fca5a5') }}>{usd(overdueAmt) + ' is past 30 days. Chase it, or factor it to free the cash.'}</RowS>
          </View>
        </Note>
      ) : null}
    </CpCard>
  );
}

// ---------------------------------------------------------------- Invoice status (donut())

export function StatusCard({ rows }: { rows: Row[] }) {
  const { p, x, dark } = useCp();
  const n = (s: string) => rows.filter((i) => i.status === s).length;
  const parts = [
    { label: 'Paid', value: n('paid'), color: '#16a34a' },
    { label: 'Due', value: n('sent'), color: x('gold', '#f59e0b') },
    { label: 'Draft', value: n('draft'), color: x('ink3', '#94a3b8') },
  ];
  const total = parts.reduce((a, q) => a + q.value, 0) || 1;
  const R = 16, C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <CpCard>
      <CardHead title="Invoice status" />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Svg viewBox="0 0 42 42" width={92} height={92}>
          {parts.map((q) => {
            const len = (q.value / total) * C;
            const el = <Circle key={q.label} r={R} cx={21} cy={21} fill="none" stroke={q.color} strokeWidth={6} strokeDasharray={[len, C - len]} strokeDashoffset={-acc} transform="rotate(-90 21 21)" />;
            acc += len;
            return el;
          })}
        </Svg>
        <View style={{ gap: 6 }}>
          {parts.map((q) => (
            <View key={q.label} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ width: 10, height: 10, borderRadius: 3, marginRight: 7, backgroundColor: q.color }} />
              <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 20.3, color: dark ? '#b9c6db' : '#475569' }}>{q.label + ' · ' + q.value}</Text>
            </View>
          ))}
        </View>
      </View>
      {/* p is read so the card repaints with the theme */}
      <View style={{ height: 0, backgroundColor: p.bg }} />
    </CpCard>
  );
}

// ---------------------------------------------------------------- Account statement

export function StatementCard({ rows }: { rows: Row[] }) {
  const { p } = useCp();
  const [st, setSt] = useState<{ s?: Row; err?: string }>(() => {
    const s = peekRpc<Row>('cc_pocket_statement');
    return s === undefined ? {} : { s: s || {} };
  });
  useEffect(() => {
    let on = true;
    rpcCached<Row>('cc_pocket_statement').then((s) => on && setSt({ s: s || {} }), (e) => on && setSt({ err: errOf(e, 'Could not load.') }));
    return () => {
      on = false;
    };
  }, []);
  if (!st.s)
    return (
      <CpCard>
        <CardHead title="Account statement" />
        {st.err ? <Muted>{st.err}</Muted> : <View style={{ gap: 9 }}><Skel h={11} w="92%" r={5} /><Skel h={11} w="70%" r={5} /><Skel h={11} w="85%" r={5} /></View>}
      </CpCard>
    );
  const s = st.s;
  const settlements: Row[] = Array.isArray(s.settlements) ? s.settlements : [];
  const val = { fontFamily: w[400], fontSize: 16, lineHeight: 24.8, color: p.ink };
  const line = (k: string, v: string) => (
    <CpRow key={k}>
      <RowT>{k}</RowT>
      <Text style={val}>{v}</Text>
    </CpRow>
  );
  const csv = () =>
    saveText(
      'loadboot-statement-' + new Date().toISOString().slice(0, 10) + '.csv',
      ['LoadBoot — Account Statement', 'Carrier: ' + (s.carrier || '—'), 'Generated: ' + new Date().toLocaleString('en-US'), '', 'Invoices total,' + (s.invoices_total || 0), 'Fees outstanding,' + (s.fees_outstanding || 0), 'Fees paid,' + (s.fees_paid || 0), 'Adjustments,' + (s.adjustments || 0), 'Open disputes,' + (s.open_disputes || 0), '', 'Settlement,Net,Status', ...settlements.map((q) => [q.no, q.net, q.status].join(','))].join('\n'),
    ).catch((e) => toast(errOf(e, 'Could not save the file.'), 'urgent'));
  const pdf = () =>
    openPrintable('Account Statement', 'STATEMENT', [
      { rows: [['Carrier', s.carrier || '—'], ['Generated', new Date().toLocaleString('en-US')], ['Invoices', String(s.invoices_total || 0)], ['Fees outstanding', money(s.fees_outstanding || 0)], ['Fees paid', money(s.fees_paid || 0)], ['Adjustments', money(s.adjustments || 0)], ['Open disputes', String(s.open_disputes || 0)]] },
      { h: 'Invoices', rows: rows.map((i) => [i.invoice_no || '—', money(i.gross || 0) + ' gross · ' + money(i.fee || 0) + ' fee · ' + (i.status || '')]) },
      { h: 'Settlements', rows: settlements.map((q) => [String(q.no || '—'), money(q.net || 0) + ' · ' + (q.status || '—')]) },
    ]);
  return (
    <CpCard>
      <CardHead title="Account statement" />
      {line('Invoices', String(s.invoices_total || 0))}
      {line('Fees outstanding', money(s.fees_outstanding || 0))}
      {line('Fees paid', money(s.fees_paid || 0))}
      {line('Open disputes', String(s.open_disputes || 0))}
      {settlements.length ? (
        <View style={{ marginTop: 10 }}>
          <RowS style={{ fontFamily: w[700] }}>Settlements</RowS>
          {settlements.map((q, i) => (
            <CpRow key={i}>
              <View style={{ flexShrink: 1 }}>
                <RowT>{'Settlement ' + (q.no || '—')}</RowT>
                <RowS>{q.status || '—'}</RowS>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontFamily: w[700], fontSize: 16, color: p.ink }}>{money(q.net || 0)}</Text>
                <CpBtn
                  size="sm"
                  fill={['#0883F7']}
                  title="⬇ PDF"
                  onPress={() =>
                    openPrintable('Settlement ' + (q.no || ''), 'SETTLEMENT', [
                      { rows: [['Settlement #', String(q.no || '—')], ['Status', q.status || '—'], ['Net paid', money(q.net || 0)], ['Gross', money(q.gross || q.net || 0)], ['Fees', money(q.fees || 0)], ['Date', q.date ? dstr(q.date) : q.paid_at ? dstr(q.paid_at) : '—']] },
                      { note: 'LoadBoot settlement statement — flat 5% dispatch, no contracts.' },
                    ])
                  }
                />
              </View>
            </CpRow>
          ))}
        </View>
      ) : (
        line('Settlements', '0')
      )}
      <View style={{ marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <CpBtn size="sm" title="⬇ Download (CSV)" onPress={csv} />
        <CpBtn size="sm" fill={['#0883F7']} title="⬇ Download (PDF)" onPress={pdf} />
      </View>
    </CpCard>
  );
}
