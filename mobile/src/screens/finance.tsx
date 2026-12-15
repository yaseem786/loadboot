// Finance — "Your money: earned, coming in, to pay". Same page as loadFinance() in app/carrier/app.js.
// 11 Dec 2026 redesign (owner's ask: the page, every tab and every card has one purpose; slide tabs; an icon
// on every button). Three numbers stay on top (net profit, owed to you, you owe LoadBoot — each opens its
// tab), then seven tabs that each answer one question:
//   Earnings · Money in (+ where brokers pay / factoring) · Fees (LoadBoot's 5% invoices, statement) ·
//   Costs · Taxes · Payroll · Books (QuickBooks, export).
// Factoring and the fee invoices used to sit under every tab; they now live in Money in and Fees only.
// The tabs' cards are in ./finance/*.
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Linking, PanResponder, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { CpBtn, CpCard, Grad, Icon, money, RowS, RowT, StatusPill } from '@/components/cp';
import { Field, Sheet } from '@/components/cpx';
import { InlineForm, Item, Lbl, Muted, Note, Tag } from '@/components/cpk';
import { alertToast, toast } from '@/components/toast';
import { tourRefFor } from '@/components/tour';
import { useAuth } from '@/lib/auth';
import { rpc, useCarrier } from '@/lib/carrier';
import { hydrate, peekRpc, rpcCached, warm } from '@/lib/rcache';
import { FadeIn, Skel, SkelCard } from '@/components/skeleton';
import { dstr, errOf, openInvoicePdf, soft, takeFinanceSection, type Row } from '@/lib/finance';
import { pickFile, type Picked } from '@/lib/my-loads';
import { uploadDocument } from '@/lib/documents';
import { hasNoa } from '@/lib/onboarding';
import { NoaPick } from '@/components/noa-upload';
import { AcctExport, Expenses, FeeBars, Ifta, Payroll, QboCard, TaxCenter } from '@/screens/finance/books';
import { EarningsHub } from '@/screens/finance/earnings';
import { IconHead, PayFlight, StatementSheet, TONE } from '@/screens/finance/money-in';
import { useCp, w } from '@/theme/cp';

/** key, label, icon, and the one question the tab answers (shown under the tab bar) */
const SECS: [string, string, string, string][] = [
  ['earn', 'Earnings', 'chart', 'What you kept on every trip, after every cost'],
  ['in', 'Money in', 'inbox', 'Who owes you, and when it lands'],
  ['fees', 'Fees', 'receipt', 'The flat 5% — all you ever pay LoadBoot'],
  ['cost', 'Costs', 'card', 'Where your money goes'],
  ['tax', 'Taxes', 'clipboard', 'What to set aside, and what you can deduct'],
  ['pay', 'Payroll', 'users', 'What you owe your drivers'],
  ['acct', 'Books', 'folder', 'Hand clean books to your accountant'],
];

/** The sections as one sliding strip: line icons in one colour, the open one filled (owner's ask, 3 Dec 2026 —
 *  the web shows the same six as emoji buttons on two rows). The open tab slides into view. Where more tabs sit
 *  off screen the edge fades out and a round arrow button shows, so nobody misses that the strip slides
 *  (owner's ask, 3 Dec 2026); tapping it slides one screen on. */
function SecTabs({ sec, onPick, dot }: { sec: string; onPick: (k: string) => void; /** the tab that has something due */ dot?: string }) {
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
              accessibilityLabel={lbl + (dot === k ? ', payment due' : '')}
              accessibilityState={{ selected: on }}
              onLayout={(e) => (xs.current[k] = e.nativeEvent.layout.x)}
              onPress={() => onPick(k)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 7, height: 42, paddingHorizontal: 15, borderRadius: 99, borderWidth: 1, borderColor: on ? onBg : p.ghostLine, backgroundColor: on ? onBg : p.ghost, opacity: pressed ? 0.85 : 1 })}>
              <Icon name={ic} size={16} color={on ? onInk : p.ghostInk} sw={2} />
              <Text style={{ fontFamily: w[700], fontSize: 13.6, letterSpacing: -0.1, color: on ? onInk : p.ghostInk }}>{lbl}</Text>
              {dot === k ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#FC5305' }} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
      {more.l ? edge('l') : null}
      {more.r ? edge('r') : null}
    </View>
  );
}

// ---------------------------------------------------------------- 🏦 Factoring — how brokers pay you

function Inp({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <View>
      <Lbl>{label}</Lbl>
      <Field accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder} autoCorrect={false} autoCapitalize="none" />
    </View>
  );
}

/** "all" = every broker pays the factor, "mixed" = some factor, some direct (bl_pay_0669); web twin in account-view.js */
const MODES: [string, string, string][] = [
  ['all', 'Every broker pays my factor', 'A broker you set to “direct” pays your own bank'],
  ['mixed', 'Some brokers factor, some pay me', 'New brokers pay you direct until you choose — we ask on their first load'],
];
function ModePick({ mode, onPick, busy }: { mode: string; onPick: (m: string) => void; busy?: boolean }) {
  const { p, x, dark } = useCp();
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
      {MODES.map(([k, t, s]) => {
        const on = mode === k;
        return (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: on, disabled: !!busy }} disabled={!!busy} onPress={() => onPick(k)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: on ? 2 : 1, borderColor: on ? '#0883F7' : x('line', 'rgba(255,255,255,0.10)'), paddingVertical: 10, paddingHorizontal: 12, backgroundColor: on ? (dark ? 'rgba(8,131,247,0.16)' : 'rgba(8,131,247,0.07)') : 'transparent' }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 0 : 1.5, borderColor: dark ? 'rgba(255,255,255,0.25)' : '#cbd5e1', backgroundColor: on ? '#0883F7' : 'transparent' }}>
              {on ? <Icon name="check" size={12} color="#FFFFFF" sw={3} /> : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: w[800], fontSize: 14.1, lineHeight: 19, color: p.ink }}>{t}</Text>
              <RowS style={{ marginTop: 1 }}>{s}</RowS>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** everything about factoring (file with the NOA, how brokers pay, remit-to, per-broker switch, release) — opened as a sheet from "Where brokers pay" */
function FactoringBody({ reload }: { reload: () => void }) {
  const { p, x } = useCp();
  const [st, setSt] = useState<{ pp?: Row | null }>(() => {
    const pp = peekRpc<Row>('cc_my_payment_profile');
    return pp === undefined ? {} : { pp };
  });
  const [f, setF] = useState<Record<string, string>>({ factoring_company: '', account_title: '', bank_name: '', account_number: '', routing_number: '', remittance_email: '', advance_pct: '', fee_pct: '', terms_days_broker: '30', mode: 'all' });
  const [g, setG] = useState<Record<string, string>>({ account_title: '', bank_name: '', account_number: '', routing_number: '', remittance_email: '', source: '' });
  const [noa, setNoa] = useState<{ on: boolean; path?: string } | null>(null);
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
      setF((v) => ({ ...v, factoring_company: (pp && pp.factoring_company) || '', mode: (pp && pp.factoring_mode) || 'all' }));
      setG((v) => ({ ...v, account_title: fr.account_title || (pp && pp.factoring_company) || '', bank_name: fr.bank_name || '', remittance_email: fr.remittance_email || '' }));
      setSt({ pp });
      if (pp && pp.factoring_noa) rpc<Row>('carrier_factoring_brokers').then((d) => on && setBl({ d }), () => on && setBl({ gone: true }));
    });
    hasNoa().then((v) => on && setNoa((o) => o || { on: v }));
    return () => {
      on = false;
    };
  }, []);
  if (!('pp' in st)) return <View style={{ gap: 9 }}><Skel h={11} w="92%" r={5} /><Skel h={11} w="70%" r={5} /></View>;
  const pp = st.pp;
  const status: string = (pp && pp.noa_status) || 'none';
  const on = !!(pp && pp.factoring_noa) && ['pending', 'verified'].includes(status);
  const mode: string = (pp && pp.factoring_mode) || 'all';
  const ownBank = !!(pp && pp.has_own_bank);
  const ink3 = x('ink3', '#94a3b8'), ok = x('ok', '#4ade80'), violet = x('violet', '#c4b5fd'), gold = x('gold', '#fbbf24');
  const chip: [string, string] =
    ({
      pending: [gold, 'LoadBoot is checking your NOA with ' + ((pp && pp.factoring_company) || 'your factor') + '. Until it is verified, brokers are told nothing and keep paying your own bank.'],
      verified: [ok, (mode === 'mixed' ? 'NOA verified — brokers you set to “factor” see your FACTOR’s remit-to; the rest pay your own bank.' : 'NOA verified — every broker’s pay panel shows your FACTOR’s remit-to, except brokers you set to “direct”.') + (pp && pp.noa_verified_at ? ' Verified ' + dstr(pp.noa_verified_at) + '.' : '')],
      rejected: [x('danger', '#f87171'), 'NOA rejected — fix it and file again below'],
      released: [ink3, 'Factoring released — brokers pay your own bank again'],
      none: [ink3, 'Not using factoring — brokers pay your bank on file directly'],
    } as Record<string, [string, string]>)[status] || [ink3, ''];
  const fr: Row = (pp && pp.factor_remit) || {};
  const company = (pp && pp.factoring_company) || '';
  const err = { marginTop: 6, fontFamily: w[700], fontSize: 13.12, lineHeight: 20.3, color: x('danger', '#f87171') };
  const fi = (k: string, label: string, ph?: string) => <Inp key={k} label={label} placeholder={ph} value={f[k]} onChange={(v) => setF({ ...f, [k]: v })} />;
  const gi = (k: string, label: string, ph?: string) => <Inp key={k} label={label} placeholder={ph} value={g[k]} onChange={(v) => setG({ ...g, [k]: v })} />;
  const noaOn = !!(noa && noa.on);
  const needBank = f.mode === 'mixed' && !ownBank;

  const activate = async () => {
    setMsg('');
    if (!noaOn) return setMsg('Upload your factoring company’s NOA letter first — LoadBoot checks it with your factor before any broker is told.');
    if (needBank) return setMsg('Add your own bank account first (Account → Bank) — brokers you set to “direct” pay there.');
    setBusy('activate');
    try {
      await rpc('carrier_factoring_set', { p: { action: 'activate', mode: f.mode, factoring_company: f.factoring_company, noa_doc: (noa && noa.path) || null, remit: { account_title: f.account_title, bank_name: f.bank_name, account_number: f.account_number, routing_number: f.routing_number, remittance_email: f.remittance_email, payment_method: 'ACH', advance_pct: f.advance_pct || null, fee_pct: f.fee_pct || null, terms_days_broker: f.terms_days_broker || '30' } } });
      toast('Sent for review — LoadBoot checks the NOA with ' + (f.factoring_company.trim() || 'your factor') + '. No broker is told anything until it is verified.', 'success', 'NOA sent for review');
      reload();
    } catch (e) {
      setBusy('');
      setMsg(errOf(e, 'Failed.'));
    }
  };
  const setMode = async (m: string) => {
    if (m === mode) return;
    if (m === 'mixed' && !ownBank) return toast('Add your own bank account first (Account → Bank) — brokers you set to “direct” pay there.', 'urgent', 'Own bank needed');
    setBusy('mode');
    try {
      await rpc('carrier_factoring_set', { p: { action: 'mode', mode: m } });
      toast(m === 'mixed' ? 'Brokers you already work with keep how they pay today. A new broker pays you direct until you choose.' : 'Every broker now pays your factor, except brokers you set to “direct”. Brokers you already work with keep how they pay today.', 'success', 'Saved');
      reload();
    } catch (e) {
      setBusy('');
      toast(errOf(e, 'Failed.'), 'urgent', 'How brokers pay');
    }
  };
  const setBroker = async (b: Row, direct: boolean) => {
    setBusy('b' + b.org_id);
    try {
      const r = await rpc<Row>('carrier_factoring_broker_set', { p_broker: b.org_id, p_direct: direct });
      toast((b.name || 'Broker') + ' → ' + (direct ? 'pays you DIRECT' : 'pays ' + ((bl.d && bl.d.factoring_company) || 'your factor')) + (r && r.broker_notified ? ' — the broker was notified.' : status === 'pending' ? ' — the broker is told once LoadBoot verifies your NOA.' : '.'), 'success', 'Saved');
      reload();
    } catch (e) {
      setBusy('');
      toast(errOf(e, 'Failed.'), 'urgent', 'Switch');
    }
  };
  const saveRemit = async () => {
    setBusy('remit');
    setGmsg('');
    try {
      const r = await rpc<Row>('carrier_factoring_remit_update', { p: g });
      if (r && r.error) throw new Error(r.error);
      toast(
        r && r.brokers_keep_last4
          ? 'Saved — brokers keep paying the verified account ····' + r.brokers_keep_last4 + ' until LoadBoot confirms the new one with ' + (company || 'your factor') + '.'
          : 'Saved — LoadBoot confirms these with ' + (company || 'your factor') + ' before the first settlement.',
        'success',
        'Remit-to saved',
      );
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
      toast('Release filed — after LoadBoot verifies it, brokers pay your own bank again.', 'success', 'Release filed');
      reload();
    } catch (e) {
      setBusy('');
      setMsg(errOf(e, 'Failed.'));
    }
  };
  const showRemitForm = !fr.has_ach || remitOpen;
  const brokers: Row[] = (bl.d && bl.d.brokers) || [];
  const sub = { fontFamily: w[800], fontSize: 16, lineHeight: 24.8, color: p.ink } as const;
  return (
    <View>
      <Tag plain fg={chip[0]}>{(on ? (company || 'Factoring') + ' · ' : '') + status.toUpperCase()}</Tag>
      <RowS style={{ marginTop: 6, lineHeight: 20.6 }}>{chip[1]}</RowS>

      {!on ? (
        <View style={{ gap: 2 }}>
          <RowS style={{ lineHeight: 21.2, marginVertical: 8 }}>Use a factoring company? File it here once, with the factor’s NOA letter. LoadBoot checks the NOA with your factor — no broker is told anything until it is verified. After that, brokers who pay your factor see its remit-to on every load, with the NOA warning.</RowS>
          <Text style={[sub, { marginBottom: 6 }]}>How do brokers pay?</Text>
          <ModePick mode={f.mode} onPick={(m) => setF({ ...f, mode: m })} />
          {needBank ? (
            <Note tone="amber" style={{ marginTop: 8, paddingVertical: 9, paddingHorizontal: 12 }}>
              <RowS style={{ marginTop: 0, color: gold }}>Add your own bank account first (Account → Bank) — brokers you set to “direct” pay there.</RowS>
            </Note>
          ) : null}
          <View style={{ height: 8 }} />
          {fi('factoring_company', 'Factoring company *', 'e.g. OTR Capital')}
          {fi('account_title', 'Remit-to payee name *', 'exactly as the factor wrote it')}
          {fi('bank_name', 'Factor’s bank *')}
          {fi('account_number', 'Factor account # *', 'the full number, not the last 4')}
          {fi('routing_number', 'Factor routing (ACH)')}
          {fi('remittance_email', 'Factor remittance email', 'payments@factor.com')}
          {fi('advance_pct', 'Advance % they pay you', 'e.g. 95')}
          {fi('fee_pct', 'Factor fee %', 'e.g. 3')}
          {fi('terms_days_broker', 'Days the broker gets to pay the factor', '30')}
          <View style={{ marginTop: 10 }}>
            {noa ? <NoaPick company={null} done={noaOn} onDone={(path) => setNoa({ on: true, path })} /> : <Skel h={11} w="70%" r={5} />}
          </View>
          <CpBtn icon="check" title="Send for review — file the NOA" disabled={busy === 'activate' || !noaOn || needBank} onPress={activate} style={{ marginTop: 10 }} />
          {msg ? <Text style={err}>{msg}</Text> : null}
        </View>
      ) : null}

      {on ? (
        <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: x('line', 'rgba(255,255,255,0.08)') }}>
          <Text style={[sub, { marginBottom: 6 }]}>How do brokers pay?</Text>
          <ModePick mode={mode} onPick={setMode} busy={busy === 'mode'} />
          {!ownBank ? <RowS style={{ marginTop: 6 }}>“Some brokers factor” needs your own bank on file (Account → Bank).</RowS> : null}
        </View>
      ) : null}

      {on ? (
        <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: x('line', 'rgba(255,255,255,0.08)') }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={sub}>Factor’s remit-to (where brokers and LoadBoot send the money)</Text>
              <RowS>
                {fr.has_ach
                  ? (fr.account_title || '') + ' · ' + (fr.bank_name || '') + ' ····' + (fr.account_last4 || '') + (fr.remit_verified === false
                      ? status === 'verified'
                        ? ' · NEW — waiting for LoadBoot; brokers keep paying your verified account until then'
                        : ' · LoadBoot is confirming these with the factor'
                      : fr.remit_verified
                        ? ' · confirmed'
                        : '')
                  : fr.remit_to
                    ? 'On file: ' + fr.remit_to + ' (mailing address only — no ACH yet)'
                    : 'Not on file yet'}
              </RowS>
            </View>
            {fr.has_ach ? <CpBtn size="sm" ghost icon="pen" title="Update" onPress={() => setRemitOpen(!remitOpen)} /> : null}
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
              <CpBtn icon="check" title="Save factor remit-to details" disabled={busy === 'remit'} onPress={saveRemit} style={{ marginTop: 10 }} />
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
            <RowS>No brokers hauled for yet — as soon as you book a load, the broker appears here with a factor / direct choice.</RowS>
          ) : (
            <View>
              <Text style={[sub, { marginBottom: 4 }]}>Your brokers</Text>
              <RowS style={{ marginTop: 0, lineHeight: 20, marginBottom: 8 }}>Choose which brokers pay your FACTOR and which pay YOU directly. Use “direct” only if your factoring contract allows it AND that broker never got an NOA from your factor — otherwise keep them on factor.</RowS>
              {brokers.map((b) => {
                const m = String(b.mode || 'factor');
                const wait = busy === 'b' + b.org_id;
                const tag: [string, string, string] = m === 'direct' ? ['rgba(34,197,94,0.15)', ok, 'pays you directly'] : m === 'ask' ? ['rgba(245,158,11,0.16)', gold, 'not chosen yet — pays you direct until you choose'] : ['rgba(139,92,246,0.18)', violet, 'pays your factor'];
                return (
                  <View key={b.org_id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: x('line', 'rgba(255,255,255,0.07)') }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 13.76, lineHeight: 21.3, color: p.ink }}>{b.name || 'Broker'}</Text>
                        <RowS style={{ marginTop: 0 }}>{(b.trips || 0) + ' trips'}</RowS>
                      </View>
                      {m === 'ask' ? null : <CpBtn size="sm" ghost style={{ minWidth: 132 }} icon="refresh" title={m === 'direct' ? 'Switch to factor' : 'Switch to direct'} disabled={wait} onPress={() => setBroker(b, m !== 'direct')} />}
                    </View>
                    <Tag icon="bank" plain bg={tag[0]} fg={tag[1]} style={{ marginTop: 7 }}>{tag[2]}</Tag>
                    {m === 'ask' ? (
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                        <CpBtn size="sm" style={{ flex: 1 }} icon="bank" title="Factor" disabled={wait} onPress={() => setBroker(b, false)} />
                        <CpBtn size="sm" ghost style={{ flex: 1 }} icon="wallet" title="Direct" disabled={wait} onPress={() => setBroker(b, true)} />
                      </View>
                    ) : null}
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
          {pp && pp.release_requested_at ? (
            // bl_pay_0672: a release on a verified NOA waits for LoadBoot to confirm it with the factor
            <RowS style={{ marginTop: 7, fontFamily: w[700], color: x('gold', '#fbbf24') }}>Release sent — LoadBoot is confirming it with your factor. Brokers keep paying the factor until then; we tell you (and them) once it is confirmed.</RowS>
          ) : (
            <CpBtn ghost icon="logout" title="I left my factor — file the release" disabled={busy === 'release'} onPress={release} style={{ marginTop: 7, alignSelf: 'stretch' }} />
          )}
          {msg ? <Text style={err}>{msg}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const NOA_LINE: Record<string, string> = {
  pending: 'LoadBoot is checking your NOA with your factor — brokers are told nothing and pay your own bank until it is verified',
  verified: 'NOA verified — brokers set to “factor” pay your factor, never your bank',
  rejected: 'NOA rejected — fix it and file again',
  released: 'Factoring released — brokers pay your own bank again',
  none: 'Not using factoring — brokers pay your bank on file directly',
};

/** Money in: where broker money lands (your bank, or your factor). The forms open as a sheet. */
function BrokersPay({ reload }: { reload: () => void }) {
  const { x } = useCp();
  const [open, setOpen] = useState(false);
  const [pp, setPp] = useState<Row | null | undefined>(() => peekRpc<Row>('cc_my_payment_profile'));
  useEffect(() => {
    let on = true;
    soft<Row | null>(rpcCached('cc_my_payment_profile'), null).then((v) => on && setPp(v));
    return () => {
      on = false;
    };
  }, []);
  const status: string = (pp && pp.noa_status) || 'none';
  const on = !!(pp && pp.factoring_noa) && ['pending', 'verified'].includes(status);
  const fr: Row = (pp && pp.factor_remit) || {};
  const ok = x('ok', '#4ade80'), gold = x('gold', '#fbbf24');
  const tone: [string, string] = status === 'verified' ? ['rgba(139,92,246,0.18)', x('violet', '#c4b5fd')] : status === 'pending' ? ['rgba(245,158,11,0.16)', gold] : status === 'rejected' ? ['rgba(239,68,68,0.14)', x('danger', '#f87171')] : ['rgba(34,197,94,0.14)', ok];
  return (
    <CpCard>
      <IconHead icon="bank" tone={TONE.violet} title="Where brokers pay" sub="Your bank or your factor" right={pp === undefined ? null : <Tag plain bg={tone[0]} fg={tone[1]}>{on ? status.charAt(0).toUpperCase() + status.slice(1) : 'Direct'}</Tag>} />
      {pp === undefined ? (
        <View style={{ gap: 9 }}><Skel h={11} w="92%" r={5} /><Skel h={11} w="70%" r={5} /></View>
      ) : (
        <View>
          <RowT>{on ? ((pp && pp.factoring_company) || 'Your factor') + (pp && pp.factoring_mode === 'mixed' ? ' · some brokers direct' : '') : 'Your bank on file'}</RowT>
          <RowS style={{ lineHeight: 20 }}>{NOA_LINE[status] || NOA_LINE.none}</RowS>
          {on && !fr.has_ach ? (
            <Note tone="amber" style={{ marginTop: 8, paddingVertical: 9, paddingHorizontal: 12 }}>
              <RowS style={{ marginTop: 0, color: gold }}>Action needed: your factor’s ACH details are missing, so settlements cannot be paid electronically.</RowS>
            </Note>
          ) : null}
          <CpBtn size="sm" ghost icon={on ? 'cog' : 'handshake'} title={on ? 'Manage factoring' : 'Set up factoring'} onPress={() => setOpen(true)} style={{ marginTop: 10, alignSelf: 'stretch' }} />
        </View>
      )}
      {open ? (
        <Sheet title="Factoring — how brokers pay you" onClose={() => setOpen(false)}>
          <FactoringBody reload={() => (setOpen(false), reload())} />
        </Sheet>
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
    <Sheet title={'Factoring packet — ' + ((pk.trip && pk.trip.origin) || '') + ' → ' + ((pk.trip && pk.trip.destination) || '')} onClose={onClose}>
      <View>
        {pk.factor ? (
          <Note tone="violet" style={{ marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Icon name="bank" size={15} color={p.ink} />
              <Text style={[b, { flex: 1 }]}>{(pk.factor.company || 'Your factor') + (pk.factor.noa_status === 'verified' ? ' · NOA verified' : ' · NOA ' + (pk.factor.noa_status || ''))}</Text>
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
        {li('Invoice ' + ((pk.invoice && pk.invoice.invoice_no) || '—') + (pk.invoice ? ' · $' + Number(pk.invoice.gross || 0).toLocaleString('en-US') : ''))}
        {li('Executed rate confirmation: ' + (pk.rate_confirmation ? 'on file (signed by the broker' + (pk.rate_confirmation.submitted_at ? ' ' + dstr(pk.rate_confirmation.submitted_at) : '') + ')' : 'not yet'))}
        {(pk.documents || []).map((d: Row, i: number) => li((d.kind || '').replace(/_/g, ' ').toUpperCase() + ' — ' + (d.file_name || '') + ' · ' + dstr(d.uploaded_at) + ' (open it from the trip’s documents)', i))}
        {li('GPS proof: ' + ((pk.gps_proof && pk.gps_proof.note) || ''))}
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
            <Text style={{ fontFamily: w[800], fontSize: 14.4, letterSpacing: 0.58, color: '#fff' }}>{(copied ? 'Copied — ' : '') + (inv.invoice_no || '')}</Text>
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
              <Icon name={rulesOpen ? 'chevD' : 'chevR'} size={14} color={p.ink2} sw={2} />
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
          <CpBtn size="sm" ghost icon="folder" title="Choose file" onPress={() => pickFile().then((f) => f && (setFile(f), setMsg('')), (e) => setMsg(errOf(e, 'Could not read that file.')))} />
          <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: w[400], fontSize: 13.6, color: p.ink }}>{file ? file.name : 'No file chosen'}</Text>
        </View>
        <CpBtn icon="upload" title={busy ? 'Sending…' : 'I have paid — submit receipt'} disabled={busy} onPress={send} style={{ marginTop: 10, alignSelf: 'stretch' }} />
        {msg ? <RowS style={{ marginTop: 4 }}>{msg}</RowS> : null}
      </View>
    </View>
  );
}

type Drawer = { k: 'dispute' } | { k: 'disputed' } | { k: 'payload' } | { k: 'paytext'; t: string } | { k: 'verifying' } | { k: 'pay'; pi: Row } | null;

function Invoice({ i, reload, onPacket, auto }: { i: Row; reload: () => void; onPacket: (pk: Row) => void; /** counts up each time the card above asks this invoice to open its pay flow */ auto?: number }) {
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
  // "Pay now" on the card above opens this invoice's own pay flow
  const payRef = useRef(pay);
  useEffect(() => void (payRef.current = pay));
  useEffect(() => {
    if (auto) payRef.current();
  }, [auto]);
  const acts: ReactNode[] = [];
  if (i.status === 'sent') acts.push(<CpBtn key="pay" size="sm" fit icon="card" fill={['#16a34a']} shadow="0px 8px 18px -10px rgba(22,163,74,0.55)" title="Pay now" style={full} onPress={pay} />);
  acts.push(
    <CpBtn key="pdf" size="sm" fit ghost icon="download" title="PDF" style={full} onPress={() => openInvoicePdf({ ...i, __carrier: ov.carrier || 'Your company', __email: session?.user.email || '' })} />,
  );
  if (i.trip_id)
    acts.push(
      <CpBtn key="pk" size="sm" fit ghost icon="box" title="Packet" style={full} onPress={() => rpc<Row>('carrier_factoring_packet', { p_trip: i.trip_id }).then((pk) => onPacket(pk || {}), (e) => toast(errOf(e, 'Could not load the packet.'), 'urgent', 'Packet'))} />,
    );
  if (i.status === 'sent' || i.status === 'paid') acts.push(<CpBtn key="dis" size="sm" fit ghost icon="alert" title="Dispute" style={full} onPress={() => setDw(dw ? null : { k: 'dispute' })} />);
  return (
    <Item>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <RowT>{i.invoice_no + (i.lane ? ' · ' + i.lane : '')}</RowT>
          <RowS>{'Fee ' + money(i.fee) + ' · on ' + money(i.gross) + ' gross' + (i.status === 'sent' && i.due_at ? ' · due ' + dstr(i.due_at) : '')}</RowS>
        </View>
        <StatusPill status={i.status} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
        {acts.map((a, k) => (
          <View key={k} style={i.status === 'sent' && k === 0 ? whole : third}>
            {a}
          </View>
        ))}
      </View>
      {dw?.k === 'dispute' ? (
        <InlineForm>
          <Field placeholder="Reason for dispute" value={reason} onChangeText={setReason} />
          <CpBtn size="sm" icon="send" title={sending ? 'Sending…' : 'Send dispute'} disabled={sending} onPress={sendDispute} style={{ alignSelf: 'stretch' }} />
        </InlineForm>
      ) : dw?.k === 'disputed' ? (
        <Tag icon="check" plain bg="rgba(34,197,94,0.14)" fg={x('ok', '#4ade80')} style={{ marginTop: 8 }}>Dispute opened</Tag>
      ) : dw?.k === 'payload' ? (
        <Muted>Loading payment instructions…</Muted>
      ) : dw?.k === 'paytext' ? (
        <RowS>{dw.t}</RowS>
      ) : dw?.k === 'verifying' ? (
        <Tag bg="rgba(245,158,11,0.16)" fg={x('gold', '#fbbf24')} plain style={{ marginTop: 6, borderRadius: 14 }}>Receipt uploaded — LoadBoot is verifying. This invoice flips to PAID once confirmed.</Tag>
      ) : dw?.k === 'pay' ? (
        <PayPanel inv={i} pi={dw.pi} reload={reload} />
      ) : null}
    </Item>
  );
}
/** the action grid: two equal columns, so every icon + label fits on one line and the columns line up */
// an invoice's buttons: Pay now on its own line, then PDF · Packet · Dispute side by side (web: .fin-inv3)
const whole = { flexBasis: '100%' } as const;
const third = { flexGrow: 1, flexBasis: 0, minWidth: 0 } as const;
const full = { alignSelf: 'stretch', paddingHorizontal: 2 } as const;

/** the Fees tab: what is open right now (pay, statement), then one invoice per delivered load */
function Fees({ rows, reload }: { rows: Row[]; reload: () => void }) {
  const { p, x } = useCp();
  const [all, setAll] = useState(false);
  const [packet, setPacket] = useState<Row | null>(null);
  const [stmt, setStmt] = useState(false);
  const [auto, setAuto] = useState<{ id: string; n: number } | null>(null);
  // what is due plus the three newest; the rest sit behind one button
  const vis = all ? rows : rows.filter((i, k) => i.status === 'sent' || k < 3);
  const hid = rows.length - vis.length;
  const due = rows.filter((i) => i.status === 'sent');
  const dueAmt = due.reduce((a, i) => a + (Number(i.fee) || 0), 0);
  // the oldest one first: by its due date when the invoice carries one, else by when it was made
  const first = due.length ? [...due].sort((a, b) => String(a.due_at || a.created_at || '').localeCompare(String(b.due_at || b.created_at || '')))[0] : null;
  const warn = x('gold', '#fbbf24'), ok = x('ok', '#4ade80');
  return (
    <>
      <CpCard>
        <IconHead icon="receipt" tone={TONE.orange} title="Due to LoadBoot" sub="What is open right now" />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: w[800], fontSize: 30, lineHeight: 34, letterSpacing: -0.9, color: dueAmt > 0 ? warn : ok }}>{money(dueAmt)}</Text>
            <RowS>{due.length ? due.length + ' invoice' + (due.length === 1 ? '' : 's') + (first && first.due_at ? ' · oldest due ' + dstr(first.due_at) : '') : 'Nothing to pay — you are all settled'}</RowS>
          </View>
          {rows.length ? (
            <View style={{ width: 118 }}>
              <FeeBars rows={rows} />
              <Text style={{ fontFamily: w[400], fontSize: 11, color: p.ink2, textAlign: 'right', marginTop: 2 }}>{'last ' + Math.min(10, rows.length) + ' fees'}</Text>
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          {first ? (
            <CpBtn size="sm" fit icon="card" fill={['#16a34a']} shadow="0px 8px 18px -10px rgba(22,163,74,0.55)" title={due.length === 1 ? 'Pay ' + money(first.fee) + ' now' : 'Pay oldest · ' + money(first.fee)} style={{ flex: 1.4 }} onPress={() => setAuto((a) => ({ id: first.id, n: (a ? a.n : 0) + 1 }))} />
          ) : null}
          <CpBtn size="sm" fit ghost icon="file" title="Statement" style={{ flex: 1 }} onPress={() => setStmt(true)} />
        </View>
        <RowS style={{ marginTop: 10, lineHeight: 19.5 }}>Each delivered load gets one invoice for the flat 5% (e.g. $1,175 gross → $59). Broker freight money is separate — see Money in. Factored carriers: this fee comes from your account, not your factor.</RowS>
      </CpCard>
      <CpCard>
        <IconHead icon="docs" title="Fee invoices" sub="One per delivered load — pay, download or dispute" />
        {rows.length ? (
          <View>
            {vis.map((i, k) => (
              <Invoice key={i.id || k} i={i} reload={reload} onPacket={setPacket} auto={auto && auto.id === i.id ? auto.n : 0} />
            ))}
            {hid > 0 ? <CpBtn size="sm" ghost icon="chevD" title={'Show ' + hid + ' older invoice' + (hid === 1 ? '' : 's')} onPress={() => setAll(true)} style={{ marginTop: 4, alignSelf: 'stretch' }} /> : null}
          </View>
        ) : (
          <Muted>No invoices yet. The first one appears when your first load delivers.</Muted>
        )}
      </CpCard>
      {packet ? <PacketSheet pk={packet} onClose={() => setPacket(null)} /> : null}
      {stmt ? <StatementSheet rows={rows} onClose={() => setStmt(false)} /> : null}
    </>
  );
}

// ---------------------------------------------------------------- the three numbers on top

/** the page's purpose in three numbers; each opens its tab */
function Summary({ rows, sec, onPick, round }: { rows: Row[]; sec: string; onPick: (k: string) => void; round: number }) {
  const { p, x, dark } = useCp();
  const [from] = useState(() => new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)); // read once, so rendering stays pure
  const [net, setNet] = useState<number | null | undefined>(() => {
    const d = peekRpc<Row>('cc_carrier_earnings', { p_from: from, p_to: null });
    return d && d.totals ? Number(d.totals.net) || 0 : undefined;
  });
  const [owed, setOwed] = useState<{ amt: number; n: number } | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    rpcCached<Row>('cc_carrier_earnings', { p_from: from, p_to: null }).then((d) => on && setNet(d && d.totals ? Number(d.totals.net) || 0 : 0), () => on && setNet((v) => (v === undefined ? null : v)));
    rpc<Row>('pay_due_items', {}).then(
      (d) => {
        const l: Row[] = ((d && d.receivables) || []).filter((r: Row) => !r.transfer_status);
        if (on) setOwed({ amt: l.reduce((a, r) => a + (Number(r.amount) || 0), 0), n: l.length });
      },
      () => on && setOwed(null),
    );
    return () => {
      on = false;
    };
  }, [from, round]);
  const due = rows.filter((i) => i.status === 'sent');
  const dueAmt = due.reduce((a, i) => a + (Number(i.fee) || 0), 0);
  const val = (v: number | null | undefined) => (v === undefined ? '…' : v === null ? '—' : money(v));
  const tiles: [key: string, icon: string, k: string, v: string, sub: string, tone: string, ink: string][] = [
    ['earn', 'chart', 'NET PROFIT', val(net), 'last 30 days', TONE.ok, net != null && net < 0 ? x('danger', '#f87171') : x('ok', '#4ade80')],
    ['in', 'inbox', 'OWED YOU', val(owed === undefined ? undefined : owed === null ? null : owed.amt), owed ? owed.n + ' payment' + (owed.n === 1 ? '' : 's') : 'from brokers', TONE.blue, p.ink],
    ['fees', 'receipt', 'YOU OWE', money(dueAmt), due.length + ' invoice' + (due.length === 1 ? '' : 's'), TONE.orange, dueAmt > 0 ? x('gold', '#fbbf24') : p.ink],
  ];
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {tiles.map(([k, ic, lbl, v, sub, tone, ink]) => {
        const on = sec === k;
        return (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityLabel={lbl.toLowerCase() + ' ' + v + ', ' + sub + '. Opens that tab.'}
            onPress={() => onPick(k)}
            style={({ pressed }) => ({ flex: 1, minWidth: 0, borderRadius: 16, borderWidth: on ? 1.5 : 1, borderColor: on ? tone : dark ? 'rgba(255,255,255,0.09)' : '#E3E8EF', backgroundColor: dark ? '#121A2B' : '#FFFFFF', paddingVertical: 10, paddingLeft: 12, paddingRight: 8, overflow: 'hidden', opacity: pressed ? 0.88 : 1 })}>
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: tone }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name={ic} size={12} color={tone} sw={2.2} />
              <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: w[800], fontSize: 9.6, letterSpacing: 0.4, color: x('ink3', '#7f92b3') }}>{lbl}</Text>
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: w[800], fontSize: 19, lineHeight: 25, letterSpacing: -0.5, color: ink, marginTop: 2 }}>{v}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: w[400], fontSize: 11, color: p.ink2 }}>{sub}</Text>
              <Icon name="chevR" size={12} color={x('ink3', '#7f92b3')} sw={2} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- the page

// what the Finance page shows on arrival (Earnings, 30 days, is the default tab) — fetched together on the first visit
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
  const reload = useCallback(() => setRound((n) => n + 1), []);
  // slide tabs: a clear sideways swipe on the cards moves to the next / previous tab (an up-down drag still scrolls)
  const [swipe] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 28 && Math.abs(g.dx) > Math.abs(g.dy) * 2.2,
      onPanResponderTerminationRequest: () => true,
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) < 64) return;
        setSec((cur) => {
          const i = SECS.findIndex((q) => q[0] === cur) + (g.dx < 0 ? 1 : -1);
          return i >= 0 && i < SECS.length ? SECS[i][0] : cur;
        });
      },
    }),
  );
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
  const why = (SECS.find((q) => q[0] === sec) || SECS[0])[3];
  return (
    <ScrollView ref={scroll} contentContainerStyle={{ padding: 14, paddingBottom: 28, gap: 14 }} keyboardShouldPersistTaps="handled" refreshControl={refresh}>
      <FadeIn style={{ gap: 14 }}>
      <Summary rows={rows} sec={sec} onPick={setSec} round={round} />
      <SecTabs sec={sec} onPick={setSec} dot={rows.some((i) => i.status === 'sent') ? 'fees' : undefined} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: -2 }}>
        <Icon name="info" size={14} color="#0883F7" sw={2} />
        <Text style={{ flex: 1, fontFamily: w[700], fontSize: 12.8, lineHeight: 17, color: p.ink2 }}>{why}</Text>
      </View>
      <View key={sec + round} ref={tourRefFor('fin-summary')} collapsable={false} style={{ gap: 14 }} {...swipe.panHandlers}>
        {sec === 'earn' ? (
          <EarningsHub />
        ) : sec === 'in' ? (
          <>
            <PayFlight reload={reload} />
            <BrokersPay reload={reload} />
          </>
        ) : sec === 'fees' ? (
          <Fees rows={rows} reload={reload} />
        ) : sec === 'cost' ? (
          <Expenses reload={reload} />
        ) : sec === 'acct' ? (
          <>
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
      </FadeIn>
    </ScrollView>
  );
}
