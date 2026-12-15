// 📥 Money in — "Owed & on the way" (app/carrier/app.js payFlightCard) and the account statement, which the
// Fees tab opens as a sheet. Also the page's shared pieces: the card head (icon chip + title + the card's
// purpose + one action on the right), the segmented control and the Due → Sent → Received line.
// (11 Dec 2026, owner's ask: every card says what it is for; Cash position and the Invoice status donut were
// removed — Cash position added up LoadBoot fee-invoice statuses under a broker-payment title.)
import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { CpBtn, CpCard, Icon, money, RowS, RowT } from '@/components/cp';
import { Row as CpRow, Sheet } from '@/components/cpx';
import { Item, Muted, PromptSheet, Tag } from '@/components/cpk';
import { toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { Skel } from '@/components/skeleton';
import { dstr, errOf, saveText, signedUrl, soft, type Row } from '@/lib/finance';
import { openPrintable } from '@/lib/my-loads';
import { useCp, w } from '@/theme/cp';

/** the tones a card head or a top number can take (6-digit hex: an alpha is appended for the chip) */
export const TONE = { blue: '#0883F7', ok: '#16A34A', orange: '#FC5305', violet: '#7C3AED' } as const;

/** a card's head: icon chip, title, one line saying what the card is for, and one action on the right */
export function IconHead({ icon, title, sub, tone = TONE.blue, right }: { icon?: string; title: string; sub?: string; tone?: string; right?: ReactNode }) {
  const { p, dark } = useCp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
      {icon ? (
        <View style={{ width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: tone + (dark ? '38' : '1C') }}>
          <Icon name={icon} size={18} color={dark && tone === TONE.blue ? '#6CB6FA' : tone} sw={2} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text accessibilityRole="header" style={{ fontFamily: w[800], fontSize: 15.5, lineHeight: 19, letterSpacing: -0.2, color: p.ink }}>{title}</Text>
        {sub ? <Text style={{ fontFamily: w[400], fontSize: 12.3, lineHeight: 16.5, color: p.ink2, marginTop: 2 }}>{sub}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/** a square icon-only button for a card head (always give it a label for screen readers) */
export function HeadBtn({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  const { p } = useCp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: p.ghost, borderWidth: 1, borderColor: p.ghostLine, opacity: pressed ? 0.8 : 1 })}>
      <Icon name={icon} size={17} color={p.ghostInk} sw={2} />
    </Pressable>
  );
}

/** a segmented control: one track, the chosen part raised */
export function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const { p, x, dark } = useCp();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 2, padding: 3, borderRadius: 11, backgroundColor: dark ? 'rgba(255,255,255,0.07)' : '#EEF2F7' }}>
      {options.map(([v, lbl]) => {
        const on = v === value;
        return (
          <Pressable key={String(v)} accessibilityRole="tab" accessibilityState={{ selected: on }} hitSlop={{ top: 8, bottom: 8 }} onPress={() => onChange(v)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, backgroundColor: on ? (dark ? 'rgba(255,255,255,0.16)' : '#FFFFFF') : 'transparent', boxShadow: on && !dark ? '0px 1px 3px rgba(16,34,59,0.14)' : undefined }}>
            <Text style={{ fontFamily: w[800], fontSize: 12.5, color: on ? p.ink : x('ink3', '#7f92b3') }}>{lbl}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** a payment's road: Due → Sent → Received; `at` = how far it has come (0, 1 or 2) */
export function Track({ at }: { at: 0 | 1 | 2 }) {
  const { x, dark } = useCp();
  const on = x('link', '#3b9dff'), off = x('ink3', '#7f92b3'), rail = dark ? 'rgba(255,255,255,0.1)' : '#E3E8EF';
  const done = at === 2 ? x('ok', '#4ade80') : on;
  const lbl = (t: string, lit: boolean) => <Text style={{ fontFamily: w[800], fontSize: 11, color: lit ? done : off }}>{t}</Text>;
  const bar = (lit: boolean) => <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: lit ? done : rail }} />;
  return (
    <View accessible accessibilityLabel={'Payment status: ' + ['due', 'sent', 'received'][at]} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9 }}>
      {lbl('Due', true)}
      {bar(at >= 1)}
      {lbl('Sent', at >= 1)}
      {bar(at >= 2)}
      {lbl('Received', at >= 2)}
    </View>
  );
}

// ---------------------------------------------------------------- Your money — owed & in flight

export function PayFlight({ reload }: { reload: () => void }) {
  const { p, x } = useCp();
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
        <IconHead icon="inbox" title="Owed & on the way" sub="Chase what is late, confirm what arrived" />
        {st.err ? <Muted>{st.err}</Muted> : <View style={{ gap: 9 }}><Skel h={11} w="92%" r={5} /><Skel h={11} w="70%" r={5} /><Skel h={11} w="85%" r={5} /></View>}
      </CpCard>
    );
  const fb = st.fb, owed = st.owed || [];
  const dirMap: Record<string, string> = {};
  ((fb && fb.brokers) || []).forEach((b: Row) => (dirMap[b.name] = b.mode));
  // 🏦 vs 🏛 — where each payment lands: the factor (NOA) or your own bank, broker by broker
  const route = (r: Row) => {
    if (r.kind === 'platform_fee' || r.direction === 'outgoing') return null;
    // bl_pay_0669: the factor is paid only once the NOA is verified, and only by a broker set to "factor"
    const direct = !(fb && fb.factoring_on && fb.noa_status === 'verified') || dirMap[r.counterparty] !== 'factor';
    return direct ? (
      <Tag icon="bank" plain bg="rgba(34,197,94,0.13)" fg={ok}>lands in your bank</Tag>
    ) : (
      <Tag icon="bank" plain bg="rgba(139,92,246,0.18)" fg={violet}>{'goes to ' + ((fb && fb.factoring_company) || 'your factor') + ' (NOA)'}</Tag>
    );
  };
  const open = st.trs.filter((r) => r.status === 'sent');
  const done = st.trs.filter((r) => r.status === 'received').slice(0, 5);
  const owedTotal = owed.reduce((a, r) => a + (Number(r.amount) || 0), 0);

  const amt = { fontFamily: w[800], fontSize: 17, letterSpacing: -0.3, color: p.ink } as const;
  const owedRow = (r: Row, i: number) => {
    const age = r.due_since ? Math.max(0, Math.round((now - new Date(r.due_since).getTime()) / 86400000)) : null;
    const key = r.kind + ':' + r.ref_id;
    const chase = r.kind === 'claim' || r.kind === 'freight';
    return (
      <Item key={'o' + i}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <RowT>{r.label || r.kind}</RowT>
            <RowS>{(r.counterparty || 'Broker') + (r.due_since ? ' · due since ' + dstr(r.due_since) + (age != null ? ' (' + age + 'd)' : '') : '') + (r.memo ? ' · memo ' + r.memo : '')}</RowS>
          </View>
          <Text style={amt}>{money(r.amount)}</Text>
        </View>
        <Track at={0} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 9 }}>
          <Tag icon="clock" plain bg="rgba(239,68,68,0.14)" fg={bad}>awaiting broker payment</Tag>
          {route(r)}
        </View>
        {chase ? (
          <View style={{ gap: 8, marginTop: 10 }}>
            <CpBtn
              size="sm"
              fit
              icon={asked[key] ? 'check' : 'bell'}
              fill={['#0883F7']}
              title={asked[key] ? 'Requested' : 'Request payment'}
              disabled={!!asked[key] || busy === key}
              style={{ alignSelf: 'stretch' }}
              onPress={async () => {
                setBusy(key);
                try {
                  await rpc('pay_request_reminder', { p_kind: r.kind, p_ref: r.ref_id });
                  setAsked((a) => ({ ...a, [key]: true }));
                  toast('Payment request sent — the broker got a notification and an email with the pay panel link.', 'success', 'Requested');
                } catch (e) {
                  toast(errOf(e, 'Failed.'), 'urgent', 'Request');
                }
                setBusy('');
              }}
            />
            {age != null && age >= 3 ? <CpBtn size="sm" ghost icon="alert" title="Dispute non-payment" style={{ alignSelf: 'stretch' }} onPress={() => setDispute(r)} /> : null}
          </View>
        ) : null}
      </Item>
    );
  };

  const row = (r: Row) => {
    const dl = r.status === 'sent' && r.expected_by ? Math.ceil((new Date(r.expected_by).getTime() - now) / 86400000) : null;
    const late = dl != null && dl <= 0;
    const eta = dl == null ? '' : dl > 0 ? 'lands in ~' + dl + ' day' + (dl > 1 ? 's' : '') + ' (by ' + dstr(r.expected_by) + ')' : 'past the expected date — check your bank';
    const chip = route(r);
    const got = r.status === 'received';
    return (
      <Item key={r.id}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon name={r.direction === 'incoming' ? 'download' : 'upload'} size={14} color={p.ink2} sw={2} />
              <RowT style={{ flexShrink: 1 }}>{r.label || r.kind}</RowT>
            </View>
            <RowS>{(r.direction === 'incoming' ? 'From ' : 'To ') + (r.counterparty || '') + ' · sent ' + dstr(r.sent_at) + (r.payment_ref ? ' · ref ' + r.payment_ref : '')}</RowS>
          </View>
          <Text style={amt}>{money(r.amount)}</Text>
        </View>
        <Track at={got ? 2 : 1} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 9 }}>
          {got ? (
            <Tag icon="check" plain bg="rgba(34,197,94,0.14)" fg={ok}>{'received' + (r.received_at ? ' ' + dstr(r.received_at) : '')}</Tag>
          ) : eta ? (
            <Tag icon={late ? 'alert' : 'clock'} plain bg={late ? 'rgba(245,158,11,0.16)' : 'rgba(8,131,247,0.12)'} fg={late ? gold : x('link', '#60a5fa')}>{eta}</Tag>
          ) : null}
          {!got && r.direction !== 'incoming' ? <Tag icon="clock" plain bg="rgba(245,158,11,0.16)" fg={gold}>{r.kind === 'platform_fee' ? 'LoadBoot verifying' : 'awaiting their confirmation'}</Tag> : null}
          {chip}
        </View>
        {!got && (r.receipt_path || r.direction === 'incoming') ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            {r.receipt_path ? (
              <CpBtn
                size="sm"
                fit
                ghost
                icon="file"
                title="Receipt"
                style={{ flex: 1 }}
                onPress={async () => {
                  try {
                    await Linking.openURL(await signedUrl(r.receipt_path));
                  } catch {
                    toast('Could not open the receipt.', 'urgent');
                  }
                }}
              />
            ) : null}
            {r.direction === 'incoming' ? (
              <CpBtn
                size="sm"
                fit
                icon="check"
                fill={['#16a34a']}
                shadow="0px 8px 18px -10px rgba(22,163,74,0.55)"
                title="I received it"
                disabled={busy === r.id}
                style={{ flex: 1 }}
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
            ) : null}
          </View>
        ) : null}
      </Item>
    );
  };

  return (
    <CpCard>
      <IconHead icon="inbox" title="Owed & on the way" sub="Chase what is late, confirm what arrived" />
      {owedTotal ? <RowS style={{ marginTop: 0, marginBottom: 4 }}>{money(owedTotal) + ' owed to you — brokers see these as DUE with your bank details and pay through the same receipt procedure.'}</RowS> : null}
      {owed.length || open.length || done.length ? (
        <View>
          {owed.map(owedRow)}
          {open.map(row)}
          {done.map(row)}
        </View>
      ) : (
        <Muted>Nothing owed or on the way. Delivered loads and approved claims appear here the moment money is due — then: sent, received.</Muted>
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

// ---------------------------------------------------------------- Account statement

/** the account statement, opened from the Fees tab's "Statement" button */
export function StatementSheet({ rows, onClose }: { rows: Row[]; onClose: () => void }) {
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
      <Sheet title="Account statement" onClose={onClose}>
        {st.err ? <Muted>{st.err}</Muted> : <View style={{ gap: 9 }}><Skel h={11} w="92%" r={5} /><Skel h={11} w="70%" r={5} /><Skel h={11} w="85%" r={5} /></View>}
      </Sheet>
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
    <Sheet title="Account statement" onClose={onClose}>
      <View>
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
                  icon="download"
                  title="PDF"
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
        <CpBtn size="sm" fit ghost icon="download" title="CSV" onPress={csv} style={{ flex: 1 }} />
        <CpBtn size="sm" fit icon="download" fill={['#0883F7']} title="PDF" onPress={pdf} style={{ flex: 1 }} />
      </View>
      </View>
    </Sheet>
  );
}
