// Finance — a native copy of loadFinance() in app/carrier/app.js (:7503): the six sections
// (💰 Earnings · 📥 Money in · 📤 Costs · 📒 Accounting · 🧾 Taxes · 👥 Payroll), the "your books live
// here too" guide, the factoring (NOA) card and the LoadBoot fee invoices with their pay panel.
// The sections' cards are in ./finance/*. The web also builds "Profit & Loss (this month)" and
// "Per-trip P&L" cards but never puts them on the page (the Earnings hub replaced them) — not copied.
// Differs from the web on purpose: the web's unstyled grey buttons (class cp-btn-ghost, which has no
// CSS) are drawn as the portal's normal ghost buttons.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { CpBtn, CpCard, Grad, Icon, money, RowS, RowT, StatusPill } from '@/components/cp';
import { Field, Sheet } from '@/components/cpx';
import { InlineForm, Item, Lbl, Muted, Note, RowBtn, Tag } from '@/components/cpk';
import { alertToast, toast } from '@/components/toast';
import { tourRefFor } from '@/components/tour';
import { useAuth } from '@/lib/auth';
import { rpc, useCarrier } from '@/lib/carrier';
import { hydrate, peekRpc, rpcCached, warm } from '@/lib/rcache';
import { FadeIn, Skel, SkelCard } from '@/components/skeleton';
import { dstr, errOf, openInvoicePdf, soft, takeFinanceSection, type Row } from '@/lib/finance';
import { pickFile, type Picked } from '@/lib/my-loads';
import { uploadDocument } from '@/lib/documents';
import { AcctExport, BooksBenefits, Expenses, FeesChart, FuelImport, Ifta, Payroll, QboCard, TaxCenter } from '@/screens/finance/books';
import { EarningsHub } from '@/screens/finance/earnings';
import { CashCard, IconHead, PayFlight, StatementCard, StatusCard } from '@/screens/finance/money-in';
import { useCp, w } from '@/theme/cp';

const SECS: [string, string, string][] = [['earn', 'Earnings', 'chart'], ['in', 'Money in', 'inbox'], ['cost', 'Costs', 'card'], ['acct', 'Accounting', 'clipboard'], ['tax', 'Taxes', 'receipt'], ['pay', 'Payroll', 'users']];

/** The six sections as one sliding strip: line icons in one colour, the open one filled (owner's ask, 3 Dec 2026 —
 *  the web shows the same six as emoji buttons on two rows). The open tab slides into view. Where more tabs sit
 *  off screen the edge fades out and a round arrow button shows, so nobody misses that the strip slides
 *  (owner's ask, 3 Dec 2026); tapping it slides one screen on. */
function SecTabs({ sec, onPick }: { sec: string; onPick: (k: string) => void }) {
  const { p, dark } = useCp();
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const xs = useRef<Record<string, number>>({});
  const [m, setM] = useState({ x: 0, w: 0, cw: 0 });
  useEffect(() => {
    strip.current?.scrollTo({ x: Math.max(0, (xs.current[sec] ?? 0) - 60), animated: true });
  }, [sec]);
  const onBg = dark ? '#FFFFFF' : '#0B1220';
  const onInk = dark ? '#0B1220' : '#FFFFFF';
  const more = { l: m.x > 4, r: m.cw > 0 && m.x + m.w < m.cw - 4 };
  const slide = (dir: 1 | -1) => strip.current?.scrollTo({ x: Math.max(0, Math.min(m.cw - m.w, m.x + dir * m.w * 0.7)), animated: true });
  const edge = (side: 'l' | 'r') => (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, bottom: 0, [side === 'l' ? 'left' : 'right']: -14, width: 64, justifyContent: 'center', alignItems: side === 'l' ? 'flex-start' : 'flex-end', paddingHorizontal: 8 }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
        <Grad colors={['transparent', p.bg, p.bg]} stops={[0, 0.55, 1]} angle={side === 'l' ? 270 : 90} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={side === 'l' ? 'Earlier sections' : 'More sections'}
        hitSlop={8}
        onPress={() => slide(side === 'l' ? -1 : 1)}
        style={({ pressed }) => ({ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: p.ghost, borderWidth: 1, borderColor: p.ghostLine, opacity: pressed ? 0.8 : 1, boxShadow: dark ? undefined : '0px 2px 8px rgba(15,23,42,0.12)' })}>
        <Icon name={side === 'l' ? 'chevL' : 'chevR'} size={16} color={p.ghostInk} sw={2.2} />
      </Pressable>
    </View>
  );
  return (
    <View style={{ marginBottom: -4 }}>
      <ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        onLayout={(e) => {
          const w2 = e.nativeEvent.layout.width;
          setM((o) => (o.w === w2 ? o : { ...o, w: w2 }));
        }}
        onContentSizeChange={(cw) => setM((o) => (o.cw === cw ? o : { ...o, cw }))}
        onScroll={(e) => {
          const x2 = e.nativeEvent.contentOffset.x;
          setM((o) => (Math.abs(o.x - x2) < 2 ? o : { ...o, x: x2 }));
        }}
        style={{ marginHorizontal: -14 }}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 14, paddingVertical: 2 }}>
        {SECS.map(([k, lbl, ic]) => {
          const on = sec === k;
          return (
            <Pressable
              key={k}
              accessibilityRole="tab"
              accessibilityLabel={lbl}
              accessibilityState={{ selected: on }}
              onLayout={(e) => (xs.current[k] = e.nativeEvent.layout.x)}
              onPress={() => onPick(k)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 7, height: 42, paddingHorizontal: 15, borderRadius: 99, borderWidth: 1, borderColor: on ? onBg : p.ghostLine, backgroundColor: on ? onBg : p.ghost, opacity: pressed ? 0.85 : 1 })}>
              <Icon name={ic} size={16} color={on ? onInk : p.ghostInk} sw={2} />
              <Text style={{ fontFamily: w[700], fontSize: 13.6, letterSpacing: -0.1, color: on ? onInk : p.ghostInk }}>{lbl}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {more.l ? edge('l') : null}
      {more.r ? edge('r') : null}
    </View>
  );
}

// ---------------------------------------------------------------- "Your books live here too"

function BookIntro({ jump }: { jump: (sec: string) => void }) {
  const { x } = useCp();
  const [show, setShow] = useState(false);
  const [off, setOff] = useState(false);
  useEffect(() => {
    let on = true;
    (async () => {
      const [qb, pr, ex, saved] = await Promise.all([soft<Row | null>(rpc('qbo_status'), null), soft<Row | null>(rpc('cc_payroll_list', { p_from: null, p_to: null }), null), soft<Row | null>(rpc('cc_expense_list', { p_month: null }), null), AsyncStorage.getItem('lb:bookintro:off').catch(() => null)]);
      // only while the carrier genuinely keeps no books here yet
      const usingIt = !!((qb && qb.connected) || (pr && Array.isArray(pr.entries) && pr.entries.length) || (ex && (Number(ex.total) > 0 || Object.keys(ex.by_category || {}).length)));
      if (on && !usingIt) {
        setOff(saved === '1');
        setShow(true);
      }
    })();
    return () => {
      on = false;
    };
  }, []);
  if (!show) return null;
  const set = (v: boolean) => {
    setOff(v);
    AsyncStorage.setItem('lb:bookintro:off', v ? '1' : '0').catch(() => {});
  };
  const cap = { fontFamily: w[800], fontSize: 11.52, lineHeight: 17.86, letterSpacing: 0.23, textTransform: 'uppercase' as const, color: x('link', '#3b9dff') };
  const item = (ic: string, t: string, d: string, sec: string) => (
    <RowBtn key={t} onPress={() => jump(sec)}>
      <Text>
        <Text style={{ fontSize: 14.4 }}>{ic + '  '}</Text>
        <RowT>{t}</RowT>
      </Text>
      <RowS>{d}</RowS>
    </RowBtn>
  );
  if (off)
    return (
      <CpCard style={{ borderLeftWidth: 4, borderLeftColor: '#0883F7', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 10, paddingHorizontal: 14 }}>
        <Tint />
        <Text style={[cap, { flexShrink: 1 }]}>📒 Your books live here too</Text>
        <CpBtn size="sm" ghost title="Show ▾" onPress={() => set(false)} />
      </CpCard>
    );
  return (
    <CpCard style={{ borderLeftWidth: 4, borderLeftColor: '#0883F7' }}>
      <Tint />
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={cap}>Your books live here too</Text>
          <RowT style={{ marginTop: 2 }}>You are already paying for this — most of it takes one minute</RowT>
          <RowS style={{ marginTop: 4 }}>Every load you run already produces the numbers. Turn them into books your accountant can use at tax time, instead of a shoebox in March.</RowS>
        </View>
        <CpBtn size="sm" ghost title="Hide ▴" onPress={() => set(true)} />
      </View>
      <View style={{ marginTop: 10 }}>
        {item('🟢', 'Connect QuickBooks', 'Delivered-load invoices and every expense push across automatically, and payments pull back. Set it once.', 'acct')}
        {item('⛽', 'Log an expense', 'Fuel, tolls, maintenance, lumper — 30 seconds at the pump. This is also what feeds your real cost per mile.', 'cost')}
        {item('🗺', 'IFTA state miles', 'Enter miles per state as you run them and the quarter is already done when the filing is due.', 'tax')}
        {item('👥', 'Payroll', 'Track what you owe your drivers and what is already paid — no spreadsheet.', 'pay')}
      </View>
      <RowS style={{ marginTop: 8, color: x('ink3', '#94a3b8') }}>Only you see any of this. LoadBoot staff can view it read-only for support — nobody can edit your books.</RowS>
    </CpCard>
  );
}
/** background:rgba(8,131,247,.06) over the card */
const Tint = () => <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(8,131,247,0.06)' }} />;

// ---------------------------------------------------------------- 🏦 Factoring — how brokers pay you

function Inp({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <View>
      <Lbl>{label}</Lbl>
      <Field accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder} autoCorrect={false} autoCapitalize="none" />
    </View>
  );
}

function Factoring({ reload }: { reload: () => void }) {
  const { p, x } = useCp();
  const [st, setSt] = useState<{ pp?: Row | null }>(() => {
    const pp = peekRpc<Row>('cc_my_payment_profile');
    return pp === undefined ? {} : { pp };
  });
  const [f, setF] = useState<Record<string, string>>({ factoring_company: '', account_title: '', bank_name: '', account_number: '', routing_number: '', remittance_email: '', advance_pct: '', fee_pct: '', terms_days_broker: '30' });
  const [g, setG] = useState<Record<string, string>>({ account_title: '', bank_name: '', account_number: '', routing_number: '', remittance_email: '', source: '' });
  const [remitOpen, setRemitOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [gmsg, setGmsg] = useState('');
  const [busy, setBusy] = useState('');
  const [bl, setBl] = useState<{ d?: Row | null; gone?: boolean }>({});
  useEffect(() => {
    let on = true;
    soft<Row | null>(rpcCached('cc_my_payment_profile'), null).then((pp) => {
      if (!on) return;
      const fr: Row = (pp && pp.factor_remit) || {};
      setF((v) => ({ ...v, factoring_company: (pp && pp.factoring_company) || '' }));
      setG((v) => ({ ...v, account_title: fr.account_title || (pp && pp.factoring_company) || '', bank_name: fr.bank_name || '', remittance_email: fr.remittance_email || '' }));
      setSt({ pp });
      if (pp && pp.factoring_noa) rpc<Row>('carrier_factoring_brokers').then((d) => on && setBl({ d }), () => on && setBl({ gone: true }));
    });
    return () => {
      on = false;
    };
  }, []);
  const head = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
      <Icon name="finance" size={18} color={p.ink} />
      <Icon name="bank" size={15} color={p.ink} />
      <Text style={{ flex: 1, fontFamily: w[700], fontSize: 16, lineHeight: 18.9, letterSpacing: -0.16, color: p.ink }}>Factoring — how brokers pay you</Text>
    </View>
  );
  if (!('pp' in st))
    return (
      <CpCard>
        {head}
        <View style={{ gap: 9 }}><Skel h={11} w="92%" r={5} /><Skel h={11} w="70%" r={5} /></View>
      </CpCard>
    );
  const pp = st.pp;
  const status: string = (pp && pp.noa_status) || 'none';
  const on = !!(pp && pp.factoring_noa);
  const ink3 = x('ink3', '#94a3b8'), ok = x('ok', '#4ade80'), violet = x('violet', '#c4b5fd');
  const chip: [string, string] =
    ({
      pending: [x('gold', '#fbbf24'), '⏳ NOA under LoadBoot review — brokers already see the factor’s details with a “verification pending” note'],
      verified: [ok, '✅ NOA verified — every broker payment panel shows your FACTOR’s remit-to, never your bank'],
      rejected: [x('danger', '#f87171'), '✕ NOA rejected — fix and resubmit'],
      released: [ink3, '↩ Factoring released — brokers pay your own bank again'],
      none: [ink3, 'Not using factoring — brokers pay your bank on file directly'],
    } as Record<string, [string, string]>)[status] || [ink3, ''];
  const fr: Row = (pp && pp.factor_remit) || {};
  const company = (pp && pp.factoring_company) || '';
  const err = { marginTop: 6, fontFamily: w[700], fontSize: 13.12, lineHeight: 20.3, color: x('danger', '#f87171') };
  const fi = (k: string, label: string, ph?: string) => <Inp key={k} label={label} placeholder={ph} value={f[k]} onChange={(v) => setF({ ...f, [k]: v })} />;
  const gi = (k: string, label: string, ph?: string) => <Inp key={k} label={label} placeholder={ph} value={g[k]} onChange={(v) => setG({ ...g, [k]: v })} />;

  const activate = async () => {
    setBusy('activate');
    try {
      await rpc('carrier_factoring_set', { p: { action: 'activate', factoring_company: f.factoring_company, remit: { account_title: f.account_title, bank_name: f.bank_name, account_number: f.account_number, routing_number: f.routing_number, remittance_email: f.remittance_email, payment_method: 'ACH', advance_pct: f.advance_pct || null, fee_pct: f.fee_pct || null, terms_days_broker: f.terms_days_broker || '30' } } });
      toast('Factoring submitted — LoadBoot verifies the NOA, brokers with open loads are being notified.', 'success', '🏦 NOA filed');
      reload();
    } catch (e) {
      setBusy('');
      setMsg(errOf(e, 'Failed.'));
    }
  };
  const saveRemit = async () => {
    setBusy('remit');
    setGmsg('');
    try {
      const r = await rpc<Row>('carrier_factoring_remit_update', { p: g });
      if (r && r.error) throw new Error(r.error);
      toast('Saved — LoadBoot confirms these with ' + (company || 'your factor') + ' before the first settlement.', 'success', 'Remit-to saved');
      reload();
    } catch (e) {
      setBusy('');
      setGmsg(errOf(e, 'Failed.'));
    }
  };
  const release = async () => {
    setBusy('release');
    try {
      await rpc('carrier_factoring_set', { p: { action: 'release', release_doc: 'documents:noa-release' } });
      toast('Release filed — after LoadBoot verifies it, brokers pay your own bank again.', 'success', '↩ Release filed');
      reload();
    } catch (e) {
      setBusy('');
      setMsg(errOf(e, 'Failed.'));
    }
  };
  const showRemitForm = !fr.has_ach || remitOpen;
  const brokers: Row[] = (bl.d && bl.d.brokers) || [];
  return (
    <CpCard>
      {head}
      <Tag fg={chip[0]}>{(on ? (company || 'Factoring') + ' · ' : '') + status.toUpperCase()}</Tag>
      <RowS style={{ marginTop: 6, lineHeight: 20.6 }}>{chip[1]}</RowS>

      {!on ? (
        <View>
          <RowS style={{ lineHeight: 21.2, marginVertical: 8 }}>Use a factoring company? Declare it here ONCE — it applies to ALL your loads (a Notice of Assignment legally covers every invoice — that’s why there is no per-trip choice). Brokers then automatically see your factor’s remit-to details instead of your bank, with the NOA warning. First upload the factor’s NOA letter under Documents → Factoring NOA.</RowS>
          {fi('factoring_company', 'Factoring company *', 'e.g. OTR Capital')}
          {fi('account_title', 'Remit-to payee name *', 'exactly as the factor wrote it')}
          {fi('bank_name', 'Factor’s bank *')}
          {fi('account_number', 'Factor account #')}
          {fi('routing_number', 'Factor routing (ACH)')}
          {fi('remittance_email', 'Factor remittance email', 'payments@factor.com')}
          {fi('advance_pct', 'Advance % they pay you', 'e.g. 95')}
          {fi('fee_pct', 'Factor fee %', 'e.g. 3')}
          {fi('terms_days_broker', 'Days the broker gets to pay the factor', '30')}
          <CpBtn title="Activate factoring — file the NOA" disabled={busy === 'activate'} onPress={activate} style={{ marginTop: 10 }} />
          {msg ? <Text style={err}>{msg}</Text> : null}
        </View>
      ) : null}

      {on ? (
        <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: x('line', 'rgba(255,255,255,0.08)') }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: w[800], fontSize: 16, lineHeight: 24.8, color: p.ink }}>Factor’s remit-to (where brokers and LoadBoot send the money)</Text>
              <RowS>
                {fr.has_ach
                  ? (fr.account_title || '') + ' · ' + (fr.bank_name || '') + ' ····' + (fr.account_last4 || '') + (fr.remit_verified === false ? ' · ⏳ LoadBoot is confirming these with the factor' : fr.remit_verified ? ' · ✅ confirmed' : '')
                  : fr.remit_to
                    ? 'On file: ' + fr.remit_to + ' (mailing address only — no ACH yet)'
                    : 'Not on file yet'}
              </RowS>
            </View>
            {fr.has_ach ? <CpBtn size="sm" ghost title="Update" onPress={() => setRemitOpen(!remitOpen)} /> : null}
          </View>
          {!fr.has_ach ? (
            <Note tone="amber" style={{ marginTop: 6, paddingVertical: 9, paddingHorizontal: 12 }}>
              <Text style={{ fontFamily: w[400], fontSize: 13.76, lineHeight: 20.6, color: x('gold', '#fcd9a2') }}>Action needed: your factor’s ACH details are missing, so settlements cannot be paid electronically. Fill them in below (2 minutes).</Text>
            </Note>
          ) : null}
          {showRemitForm ? (
            <View>
              <RowS style={{ lineHeight: 21.2, marginVertical: 8 }}>These are the details your FACTORING COMPANY gave you for receiving payments — from their welcome packet, remittance-instructions letter, or their portal. Not your own bank. Brokers and LoadBoot pay the factor here; the factor pays you.</RowS>
              {gi('account_title', 'Payee name (exactly as the factor wrote it) *')}
              {gi('bank_name', 'Factor’s bank *')}
              {gi('account_number', 'Factor’s account number *', 'full number')}
              {gi('routing_number', 'Factor’s ACH routing number *', '9 digits')}
              {gi('remittance_email', 'Factor’s remittance / AR email', 'e.g. invoice@factor.com')}
              {gi('source', 'Where did you get these? ', 'e.g. Flat Rate welcome packet, page 2')}
              <CpBtn title="Save factor remit-to details" disabled={busy === 'remit'} onPress={saveRemit} style={{ marginTop: 10 }} />
              {gmsg ? <Text style={err}>{gmsg}</Text> : null}
            </View>
          ) : null}
        </View>
      ) : null}

      {on && !bl.gone ? (
        <View style={{ marginTop: 12 }}>
          {!bl.d ? (
            <Muted>Loading your brokers…</Muted>
          ) : !brokers.length ? (
            <RowS>No brokers hauled for yet — as soon as you book a load, the broker appears here with a factor/direct switch.</RowS>
          ) : (
            <View>
              <Text style={{ fontFamily: w[800], fontSize: 16, lineHeight: 24.8, color: p.ink, marginBottom: 4 }}>🎛 Per-broker control — full freedom</Text>
              <RowS style={{ marginTop: 0, lineHeight: 20, marginBottom: 8 }}>Choose which brokers pay your FACTOR and which pay YOU directly. ⚠ Use “direct” only if your factoring contract is non-exclusive AND that broker never got an NOA from your factor — otherwise keep them on factor.</RowS>
              {brokers.map((b) => {
                const direct = b.mode === 'direct';
                return (
                  <View key={b.org_id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: x('line', 'rgba(255,255,255,0.07)') }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 13.76, lineHeight: 21.3, color: p.ink }}>{b.name || 'Broker'}</Text>
                        <RowS style={{ marginTop: 0 }}>{(b.trips || 0) + ' trips'}</RowS>
                      </View>
                      <CpBtn
                        size="sm"
                        ghost
                        style={{ minWidth: 132 }}
                        title={direct ? '→ Switch to factor' : '→ Switch to direct'}
                        disabled={busy === 'b' + b.org_id}
                        onPress={async () => {
                          setBusy('b' + b.org_id);
                          try {
                            await rpc('carrier_factoring_broker_set', { p_broker: b.org_id, p_direct: !direct });
                            toast((b.name || 'Broker') + ' → ' + (!direct ? 'DIRECT to your bank' : 'via ' + ((bl.d && bl.d.factoring_company) || 'factor')) + ' — the broker was notified.', 'success', '🎛 Switched');
                            reload();
                          } catch (e) {
                            setBusy('');
                            toast(errOf(e, 'Failed.'), 'urgent', 'Switch');
                          }
                        }}
                      />
                    </View>
                    <Tag bg={direct ? 'rgba(34,197,94,0.15)' : 'rgba(139,92,246,0.18)'} fg={direct ? ok : violet} style={{ marginTop: 7 }}>{direct ? '🏛 pays YOU directly' : '🏦 pays your FACTOR'}</Tag>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      ) : null}

      {on ? (
        <View style={{ marginTop: 10 }}>
          <RowS style={{ lineHeight: 20.6 }}>Leaving your factor? Upload their signed RELEASE LETTER under Documents → Factoring NOA, then tap below — until the release, brokers must keep paying the factor.</RowS>
          <CpBtn ghost title="↩ I left my factoring company — file the release" disabled={busy === 'release'} onPress={release} style={{ marginTop: 7, alignSelf: 'stretch' }} />
          {msg ? <Text style={err}>{msg}</Text> : null}
        </View>
      ) : null}
    </CpCard>
  );
}

// ---------------------------------------------------------------- 🧾 LoadBoot fee invoices

function PacketSheet({ pk, onClose }: { pk: Row; onClose: () => void }) {
  const { p, x } = useCp();
  const li = (t: string, i?: number) => (
    <RowS key={i} style={{ marginTop: 0, paddingVertical: 9, lineHeight: 20 }}>
      {t}
    </RowS>
  );
  const b = { fontFamily: w[700], fontSize: 16, lineHeight: 24.8, color: p.ink };
  return (
    <Sheet title={'📦 Factoring packet — ' + ((pk.trip && pk.trip.origin) || '') + ' → ' + ((pk.trip && pk.trip.destination) || '')} onClose={onClose}>
      <View>
        {pk.factor ? (
          <Note tone="violet" style={{ marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Icon name="bank" size={15} color={p.ink} />
              <Text style={[b, { flex: 1 }]}>{(pk.factor.company || 'Your factor') + (pk.factor.noa_status === 'verified' ? ' · NOA verified ✓' : ' · NOA ' + (pk.factor.noa_status || ''))}</Text>
            </View>
            {li('Send the bundle to: ' + (pk.factor.remittance_email || 'your factor') + (pk.factor.advance_pct ? ' · advance ~' + pk.factor.advance_pct + '%' : '') + ' · broker pays them in ' + (pk.factor.terms_days_broker || '30') + ' days')}
          </Note>
        ) : (
          <RowS style={{ marginTop: 0, marginBottom: 8 }}>No factoring on file — this packet works for direct billing too.</RowS>
        )}
        {pk.missing && pk.missing.length ? (
          <Note tone="amber" style={{ marginBottom: 10, backgroundColor: 'rgba(245,158,11,0.1)' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Icon name="alert" size={15} color={x('gold', '#fbbf24')} />
              <Text style={[b, { color: x('gold', '#fbbf24') }]}>Still needed for funding</Text>
            </View>
            {pk.missing.map((m: string, i: number) => li('• ' + m, i))}
          </Note>
        ) : (
          <Tag icon="check" bg="rgba(34,197,94,0.15)" fg={x('ok', '#4ade80')} style={{ marginBottom: 10 }}>Packet complete — fund-ready</Tag>
        )}
        <Text style={b}>In this packet (collected automatically during the trip):</Text>
        {li('🧾 Invoice ' + ((pk.invoice && pk.invoice.invoice_no) || '—') + (pk.invoice ? ' · $' + Number(pk.invoice.gross || 0).toLocaleString('en-US') : ''))}
        {li('✍ Executed rate confirmation: ' + (pk.rate_confirmation ? 'on file (signed by the broker' + (pk.rate_confirmation.submitted_at ? ' ' + dstr(pk.rate_confirmation.submitted_at) : '') + ')' : 'not yet'))}
        {(pk.documents || []).map((d: Row, i: number) => li('📄 ' + (d.kind || '').replace(/_/g, ' ').toUpperCase() + ' — ' + (d.file_name || '') + ' · ' + dstr(d.uploaded_at) + ' (open it from the trip’s documents)', i))}
        {li('🛰 GPS proof: ' + ((pk.gps_proof && pk.gps_proof.note) || ''))}
        <Note tone="blue" style={{ marginTop: 10, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12 }}>
          <RowS style={{ marginTop: 0, lineHeight: 20.6 }}>{pk.how_to_fund || ''}</RowS>
        </Note>
      </View>
    </Sheet>
  );
}

/** the premium pay panel: remit-to card, the memo to copy, 1-2-3 steps, receipt upload (app.js :8126-8177) */
function PayPanel({ inv, pi, reload }: { inv: Row; pi: Row; reload: () => void }) {
  const { p, x, dark } = useCp();
  const [ref, setRef] = useState('');
  const [file, setFile] = useState<Picked | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const ins: string = (pi.payee_bank && pi.payee_bank.instructions) || '';
  const parts = ins.split(/\n\s*RULES\s*\n/i);
  const remit = (parts[0] || '').trim(), rules = (parts[1] || '').trim();
  const send = async () => {
    if (!file) return setMsg('Attach the payment receipt/screenshot first — that is what LoadBoot verifies.');
    setBusy(true);
    try {
      const m = await uploadDocument(file, 'payment_receipt');
      await rpc('pay_mark_sent', { p_kind: 'platform_fee', p_ref: inv.id, p_receipt_path: m.path, p_receipt_name: m.fileName ?? 'receipt', p_payment_ref: ref.trim() || null, p_method: 'bank_transfer' });
      toast('Receipt sent — LoadBoot verifies it and marks the invoice paid.', 'success', 'Payment submitted');
      reload();
    } catch (e) {
      setBusy(false);
      setMsg(errOf(e, 'Failed.'));
    }
  };
  const step = (n: string, t: string, s: string) => (
    <View key={n} style={{ flexGrow: 1, flexBasis: 140, minWidth: 140, backgroundColor: x('panel', 'rgba(255,255,255,0.04)'), borderWidth: 1, borderColor: x('line', 'rgba(255,255,255,0.1)'), borderRadius: 11, paddingVertical: 9, paddingHorizontal: 11 }}>
      <Text style={{ fontFamily: w[800], fontSize: 12.48, lineHeight: 19.34, color: x('link', '#60a5fa') }}>{n + ' · ' + t}</Text>
      <RowS style={{ lineHeight: 18.7 }}>{s}</RowS>
    </View>
  );
  return (
    <View style={{ marginTop: 8, borderWidth: 1, borderColor: x('line', 'rgba(255,255,255,0.14)'), borderRadius: 16, overflow: 'hidden' }}>
      <View style={{ paddingVertical: 12, paddingHorizontal: 16, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, overflow: 'hidden' }}>
        <Grad colors={dark ? ['#10223B', '#0d2f56'] : p.hero} angle={120} />
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Icon name="card" size={15} color={x('ink', '#fff')} />
            <Text style={{ fontFamily: w[800], fontSize: 16, lineHeight: 24.8, color: x('ink', '#fff') }}>Pay LoadBoot</Text>
          </View>
          <Text style={{ fontFamily: w[400], fontSize: 11.52, lineHeight: 17.86, color: x('ink2', '#9fb0cc') }}>flat 5% dispatch fee · net 30</Text>
        </View>
        <Text style={{ fontFamily: w[800], fontSize: 24, lineHeight: 37.2, color: x('ink', '#fff') }}>{money(pi.amount || inv.fee || 0)}</Text>
      </View>
      <View style={{ paddingVertical: 12, paddingHorizontal: 16 }}>
        <Note tone="blue" style={{ borderRadius: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
            <Icon name="bank" size={15} color={x('link', '#93c5fd')} />
            <Text style={{ fontFamily: w[800], fontSize: 12.48, lineHeight: 19.34, letterSpacing: 0.75, color: x('link', '#93c5fd') }}>REMIT-TO</Text>
          </View>
          <Text selectable style={{ fontFamily: 'monospace', fontSize: 12.8, lineHeight: 23, color: p.ink2 }}>{remit || 'Payment instructions are being finalised — contact billing@loadboot.com.'}</Text>
        </Note>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginVertical: 10 }}>
          <RowS style={{ marginTop: 0, fontFamily: w[800] }}>Transfer memo (required — tap to copy):</RowS>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Copy the transfer memo"
            onPress={() => Clipboard.setStringAsync(inv.invoice_no || '').then(() => setCopied(true), () => {})}
            style={{ borderRadius: 99, backgroundColor: '#FC5305', paddingVertical: 7, paddingHorizontal: 16 }}>
            <Text style={{ fontFamily: w[800], fontSize: 14.4, letterSpacing: 0.58, color: '#fff' }}>{(copied ? '✓ copied — ' : '') + (inv.invoice_no || '')}</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          {step('1', 'Transfer', 'ACH 1–3 business days · wires same day')}
          {step('2', 'Receipt', 'attach the screenshot/PDF below')}
          {step('3', 'PAID', 'LoadBoot verifies — usually same business day')}
        </View>
        {rules ? (
          <View style={{ marginBottom: 8 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: rulesOpen }} onPress={() => setRulesOpen(!rulesOpen)} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 }}>
              <Text style={{ fontFamily: w[700], fontSize: 12.48, color: p.ink2 }}>{rulesOpen ? '▾' : '▸'}</Text>
              <Icon name="docs" size={15} color={p.ink2} />
              <RowS style={{ marginTop: 0, fontFamily: w[700] }}>Payment rules</RowS>
            </Pressable>
            {rulesOpen ? <RowS style={{ marginTop: 4, lineHeight: 21.2 }}>{rules}</RowS> : null}
          </View>
        ) : null}
        <InlineForm>
          <Field placeholder="Transfer reference / confirmation #" value={ref} onChangeText={setRef} />
        </InlineForm>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 6 }}>
          <CpBtn size="sm" ghost title="Choose File" onPress={() => pickFile().then((f) => f && (setFile(f), setMsg('')), (e) => setMsg(errOf(e, 'Could not read that file.')))} />
          <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: w[400], fontSize: 13.6, color: p.ink }}>{file ? file.name : 'No file chosen'}</Text>
        </View>
        <CpBtn title={busy ? 'Sending…' : 'I have paid — submit receipt'} disabled={busy} onPress={send} style={{ marginTop: 10, alignSelf: 'stretch' }} />
        {msg ? <RowS style={{ marginTop: 4 }}>{msg}</RowS> : null}
      </View>
    </View>
  );
}

type Drawer = { k: 'dispute' } | { k: 'disputed' } | { k: 'payload' } | { k: 'paytext'; t: string } | { k: 'verifying' } | { k: 'pay'; pi: Row } | null;

function Invoice({ i, reload, onPacket }: { i: Row; reload: () => void; onPacket: (pk: Row) => void }) {
  const { x } = useCp();
  const { ov } = useCarrier();
  const { session } = useAuth();
  const [dw, setDw] = useState<Drawer>(null);
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  const pay = async () => {
    if (dw) return setDw(null);
    setDw({ k: 'payload' });
    // when the invoice has a Stripe pay page (card or bank), the carrier goes straight there
    try {
      const lk = await rpc<Row>('pay_fee_invoice_link', { p_invoice: i.id });
      if (lk && lk.url) {
        Linking.openURL(lk.url).catch(() => {});
        toast('Opening the secure Stripe page — pay by card or bank account. It marks PAID automatically.', 'info', 'Pay invoice');
        return;
      }
    } catch {}
    let pi: Row;
    try {
      pi = await rpc<Row>('pay_instructions', { p_kind: 'platform_fee', p_ref: i.id });
    } catch (e) {
      if (alive.current) setDw({ k: 'paytext', t: errOf(e, 'Failed.') });
      return;
    }
    if (!alive.current) return;
    const tr = pi && pi.transfer;
    setDw(tr && tr.status === 'sent' ? { k: 'verifying' } : { k: 'pay', pi: pi || {} });
  };
  const sendDispute = async () => {
    if (!reason.trim()) return alertToast('Enter a reason.');
    setSending(true);
    try {
      await rpc('cc_pocket_dispute_invoice', { p_invoice: i.id, p_reason: reason.trim() });
      setDw({ k: 'disputed' });
    } catch (e) {
      alertToast(errOf(e, 'Could not dispute.'));
    }
    setSending(false);
  };
  const acts: ReactNode[] = [
    <CpBtn key="pdf" size="sm" fit fill={['#0883F7']} title="⬇ PDF" style={full} onPress={() => openInvoicePdf({ ...i, __carrier: ov.carrier || 'Your company', __email: session?.user.email || '' })} />,
  ];
  if (i.trip_id)
    acts.push(
      <CpBtn key="pk" size="sm" fit ghost title="📦 Factoring packet" style={full} onPress={() => rpc<Row>('carrier_factoring_packet', { p_trip: i.trip_id }).then((pk) => onPacket(pk || {}), (e) => toast(errOf(e, 'Could not load the packet.'), 'urgent', 'Packet'))} />,
    );
  if (i.status === 'sent') acts.push(<CpBtn key="pay" size="sm" fit fill={['#16a34a']} title="💳 Pay now" style={full} onPress={pay} />);
  if (i.status === 'sent' || i.status === 'paid') acts.push(<CpBtn key="dis" size="sm" fit ghost title="Dispute" style={full} onPress={() => setDw(dw ? null : { k: 'dispute' })} />);
  return (
    <Item>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flexShrink: 1 }}>
          <RowT>{i.invoice_no}</RowT>
          <RowS>{'Fee ' + money(i.fee) + ' · gross ' + money(i.gross)}</RowS>
        </View>
        <StatusPill status={i.status} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        {acts.map((a, k) => (
          <View key={k} style={k % 2 ? actR : actL}>
            {a}
          </View>
        ))}
      </View>
      {dw?.k === 'dispute' ? (
        <InlineForm>
          <Field placeholder="Reason for dispute" value={reason} onChangeText={setReason} />
          <CpBtn size="sm" title={sending ? 'Sending…' : 'Send'} disabled={sending} onPress={sendDispute} style={{ alignSelf: 'stretch' }} />
        </InlineForm>
      ) : dw?.k === 'disputed' ? (
        <RowS style={{ color: '#16a34a' }}>✓ Dispute opened</RowS>
      ) : dw?.k === 'payload' ? (
        <Muted>Loading payment instructions…</Muted>
      ) : dw?.k === 'paytext' ? (
        <RowS>{dw.t}</RowS>
      ) : dw?.k === 'verifying' ? (
        <Tag bg="rgba(245,158,11,0.16)" fg={x('gold', '#fbbf24')} plain style={{ marginTop: 6, borderRadius: 14 }}>⏳ Receipt uploaded — LoadBoot is verifying. This invoice flips to PAID once confirmed.</Tag>
      ) : dw?.k === 'pay' ? (
        <PayPanel inv={i} pi={dw.pi} reload={reload} />
      ) : null}
    </Item>
  );
}
/** the action grid: a narrow left column (PDF, Pay now) and a wider right one (Factoring packet, Dispute), so every label fits on one line and the columns line up */
const actL = { width: '39%' } as const;
const actR = { flexGrow: 1, flexBasis: '55%' } as const;
const full = { alignSelf: 'stretch', paddingHorizontal: 8 } as const;

function FeeInvoices({ rows, reload }: { rows: Row[]; reload: () => void }) {
  const [all, setAll] = useState(false);
  const [packet, setPacket] = useState<Row | null>(null);
  // on a phone the web lists what is due plus the three newest; the rest sit behind one button
  const vis = all ? rows : rows.filter((i, k) => i.status === 'sent' || k < 3);
  const hid = rows.length - vis.length;
  return (
    <CpCard>
      <IconHead icon="receipt" title="LoadBoot fee invoices" sub="the flat 5% dispatch fee — nothing else" />
      <Note tone="blue" style={{ marginBottom: 10 }}>
        <RowS style={{ marginTop: 0, lineHeight: 21.2 }}>What these are: every time a load DELIVERS, LoadBoot auto-issues an invoice for its flat 5% service fee (e.g. $1,175 gross → $59). This is the ONLY thing you ever pay LoadBoot — broker freight money is separate and tracked under 📥 Money in. DUE = pay within 15 days (💳 Pay now → transfer to the details shown → attach receipt → LoadBoot verifies → PAID). Factored carriers: this fee comes from YOUR account, not your factor.</RowS>
      </Note>
      {rows.length ? (
        <View>
          {vis.map((i, k) => (
            <Invoice key={i.id || k} i={i} reload={reload} onPacket={setPacket} />
          ))}
          {hid > 0 ? <CpBtn size="sm" ghost title={'Show ' + hid + ' older invoice' + (hid === 1 ? '' : 's')} onPress={() => setAll(true)} style={{ marginTop: 4, alignSelf: 'stretch' }} /> : null}
        </View>
      ) : (
        <Muted>No invoices yet.</Muted>
      )}
      {packet ? <PacketSheet pk={packet} onClose={() => setPacket(null)} /> : null}
    </CpCard>
  );
}

// ---------------------------------------------------------------- the page

// what the Finance page shows on arrival (Earnings, 30 days, is the default section) — fetched together on the first visit
const FIN_READS = (): [string, Record<string, unknown>?][] => [
  ['cc_carrier_earnings', { p_from: new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10), p_to: null }],
  ['cc_my_payment_profile'],
];

export default function Finance() {
  const { p } = useCp();
  const [st, setSt] = useState<{ rows?: Row[]; failed?: boolean }>(() => {
    const rows = peekRpc<Row[]>('cc_pocket_invoices', { p_limit: 100 });
    return rows === undefined ? {} : { rows: rows || [] };
  });
  const [round, setRound] = useState(0);
  const [pulling, setPulling] = useState(false);
  const [sec, setSec] = useState(() => takeFinanceSection() || 'earn');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const secY = useRef(0);
  const reload = useCallback(() => setRound((n) => n + 1), []);
  useEffect(() => {
    let on = true;
    // the first visit waits (at most 2.5 s) for the cards on screen too, so the page lands as one piece
    const first = peekRpc('cc_pocket_invoices', { p_limit: 100 }) === undefined;
    hydrate().then(() => {
      const kept = peekRpc<Row[]>('cc_pocket_invoices', { p_limit: 100 });
      if (on && kept !== undefined) setSt((cur) => (cur.rows ? cur : { rows: kept || [] }));
    });
    Promise.all([rpcCached<Row[]>('cc_pocket_invoices', { p_limit: 100 }), first ? Promise.race([warm(FIN_READS()), new Promise((r) => setTimeout(r, 2500))]) : null]).then(
      ([rows]) => on && (setSt({ rows: rows || [] }), setPulling(false)),
      () => on && (setSt((cur) => (cur.rows ? cur : { failed: true })), setPulling(false)),
    );
    return () => {
      on = false;
    };
  }, [round]);
  const refresh = <RefreshControl refreshing={pulling} onRefresh={() => (setPulling(true), reload())} />;
  if (st.failed)
    return (
      <ScrollView contentContainerStyle={{ padding: 14 }} refreshControl={refresh}>
        <CpCard>
          <Muted>Could not load your finance data — check your connection.</Muted>
          <CpBtn size="sm" title="Retry" onPress={() => (setSt({}), reload())} style={{ marginTop: 8 }} />
        </CpCard>
      </ScrollView>
    );
  if (!st.rows)
    return (
      <View style={{ flex: 1, backgroundColor: p.bg, padding: 14, gap: 14 }}>
        <Skel h={40} r={12} />
        <SkelCard lines={2} tall={80} />
        <SkelCard lines={3} />
      </View>
    );
  const rows = st.rows;
  const jump = (s: string) => {
    setSec(s);
    scroll.current?.scrollTo({ y: Math.max(0, secY.current - 8), animated: true });
  };
  return (
    <ScrollView ref={scroll} contentContainerStyle={{ padding: 14, paddingBottom: 28, gap: 14 }} keyboardShouldPersistTaps="handled" refreshControl={refresh}>
      <FadeIn style={{ gap: 14 }}>
      <SecTabs sec={sec} onPick={setSec} />
      <BookIntro key={'bi' + round} jump={jump} />
      <View key={sec + round} ref={tourRefFor('fin-summary')} collapsable={false} onLayout={(e) => (secY.current = e.nativeEvent.layout.y)} style={{ gap: 14 }}>
        {sec === 'earn' ? (
          <EarningsHub />
        ) : sec === 'in' ? (
          <>
            <PayFlight reload={reload} />
            <CashCard rows={rows} />
            <StatusCard rows={rows} />
            <StatementCard rows={rows} />
          </>
        ) : sec === 'cost' ? (
          <>
            <FuelImport reload={reload} />
            <Expenses />
            <FeesChart rows={rows} />
          </>
        ) : sec === 'acct' ? (
          <>
            <BooksBenefits />
            <QboCard reload={reload} />
            <AcctExport />
          </>
        ) : sec === 'tax' ? (
          <>
            <TaxCenter />
            <Ifta />
          </>
        ) : (
          <Payroll />
        )}
      </View>
      <Factoring key={'fc' + round} reload={reload} />
      <FeeInvoices key={'fi' + round} rows={rows} reload={reload} />
      </FadeIn>
    </ScrollView>
  );
}
