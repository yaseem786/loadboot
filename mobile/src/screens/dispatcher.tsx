// Dispatcher — the native copy of renderDispatcherDesk() in app/carrier/dispatcher-desk.js (bl_disp_0408).
// One screen from "not verified" to "dedicated dispatcher on the line". Since 10 Dec 2026 every state uses the same navy
// card + five tabs: before assignment the card says "Not assigned yet" with the state (verify first / in review / action
// needed / assigning / taking longer → the delay card), after it the dispatcher; with the 5-step journey, what blocks the
// dispatcher today, the contact tiles (WhatsApp always; call + mailbox once LoadBoot releases them), the protect-
// yourself rule + "Report a contact", stats + call log, the shared thread with Pause / Resume and "Request a change",
// the setup card (rules + readiness ring) and the two explainer cards. Same words, same server calls
// (carrier_dispatcher_desk, carrier_dispatcher_pause, carrier_dispatcher_change_request, carrier_report_dispatcher,
// dispatcher_thread_*). Owner rules kept: the number shown is the LoadBoot line, never a personal one; no confirm step.
// Different on purpose: Settings/Account card look (navy icon tiles, line icons), the web's prompt() for a pause
// reason is an inline box, the FAQ starts folded on a phone like the web does under 560px.
import { openDeepLink } from '@/lib/deep';
import * as Linking from 'expo-linking';
import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Grad } from '@/components/cp';
import { Select } from '@/components/cpx';
import { Glyph } from '@/components/glyph';
import { FadeIn, SkelCard } from '@/components/skeleton';
import { ThreadChat } from '@/components/thread-chat';
import { TourTarget } from '@/components/tour';
import { toast } from '@/components/toast';
import { rpc, useCarrier } from '@/lib/carrier';
import { allCached, hydrate, peekRpc, rpcCached, warm } from '@/lib/rcache';
import { ACard, AInput, useAx } from '@/screens/account/kit';
import { useCp, w } from '@/theme/cp';

const DESK: [string] = ['carrier_dispatcher_desk'];
const SLA_FALLBACK = 3;

const when = (v: unknown, o?: Intl.DateTimeFormatOptions) => {
  if (!v) return '';
  const d = new Date(v as string);
  return isNaN(d.getTime()) ? '' : d.toLocaleString('en-US', o || { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};
const day = (v: unknown) => when(v, { weekday: 'short', month: 'short', day: 'numeric' });
const money = (v: unknown) => '$' + Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
const mins = (s: unknown) => {
  const n = Number(s || 0);
  if (n < 60) return n + 's';
  return Math.floor(n / 60) + 'm ' + (n % 60) + 's';
};
const initials = (n?: string) =>
  (n || 'LB')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('') || 'LB';

// ---------- what a carrier gets from a LoadBoot dispatcher (industry standard, plain words) ----------
const YOU_GET: [string, string][] = [
  ['Load sourcing, every day', 'DAT / Truckstop / 123Loadboard, broker e-mail blasts and direct shippers — matched to your truck, lanes and rate floor.'],
  ['Rate negotiation', 'Every load is negotiated against live market rates and your cost per mile. Never below your floor.'],
  ['Broker vetting', 'MC/authority, credit and days-to-pay checked before a rate confirmation is signed. Double-brokering set-ups are refused.'],
  ['Paperwork handled', 'Carrier packet, rate confirmations, BOL flow — LoadBoot approves every RC before your driver moves.'],
  ['Check-calls and tracking', 'Pickup, in-transit and delivery updates to the broker, so you are not the one answering the phone.'],
  ['Detention, TONU, layover, lumper', 'Accessorials are claimed and chased for you — with the proof attached.'],
  ['Weekly plan and home time', 'The last load of the week ends where you live. Availability planned a day ahead.'],
  ['Invoicing support', 'Delivered-load paperwork bundled for your invoice or your factoring company.'],
  ['Compliance awareness', 'HOS-legal planning only. No illegal driving advice, ever.'],
  ['One shared thread', 'You, your dispatcher and LoadBoot in one place — nothing happens that LoadBoot cannot see.'],
];
// the web's dollar / globe / award / shield icons
const HOW: [string, string, string][] = [
  ['wallet', 'Who pays your dispatcher?', "LoadBoot does. Your only fee is the flat 5% of line haul on loads you deliver — your dispatcher's pay comes out of LoadBoot's side and is never added to your invoice. No base fee, no per-truck charge, nothing out of your pocket."],
  ['globe', 'Where do we hire from?', 'Experienced US-freight dispatchers, hired remotely from a global pool and working US hours. Every one must already source and book loads themselves — their own load-board access or a live broker network — before they are even tested.'],
  ['medal', 'How are they screened?', 'Government photo ID on file · an 18-question written skills test (75 minutes; at least 70% overall and 60% on compliance; must catch a double-brokering set-up and refuse an illegal-hours plan) · a spoken broker-negotiation drill · a signed Independent Dispatcher Agreement · then a 10-working-day monitored trial before they are confirmed.'],
  ['shield', 'Who supervises them?', 'LoadBoot dispatch. Calls go through a LoadBoot line and messages through the shared thread, so everything is logged and read. Every rate confirmation is approved by LoadBoot before your driver moves. Your dispatcher books under YOUR authority as your agent (FMCSA 88 FR 39368): never touches your money, never re-brokers, never books below your floor.'],
];

// ---------- why a match is taking longer than the promised window (reason set by CC; honest default otherwise) ----------
const DELAY_COPY: Record<string, { title: string; body: string; why: [string, string][] }> = {
  authority_new: {
    title: 'Your authority is new — brokers are the bottleneck, not you',
    body: 'Most brokers will not tender freight to an MC younger than 90–180 days, and a dispatcher cannot book what brokers will not release. We are matching you with a dispatcher who works the brokers that do take new authorities, and that pool is smaller — so the match takes longer.',
    why: [['What we are doing', 'Placing you with a dispatcher who has active new-authority broker relationships and DAT/Truckstop access.'], ['What helps most', 'Keep insurance, W-9 and availability current — a complete packet is what those brokers check first.']],
  },
  capacity: {
    title: 'All our dispatchers are at full load right now',
    body: 'Every LoadBoot dispatcher carries a fixed number of trucks so your truck gets real attention, and every seat is taken this week. New dispatchers are in the final stage of screening.',
    why: [['What we are doing', 'Onboarding the next screened dispatchers and freeing a seat for you first.'], ['What helps most', 'Nothing on your side — you are next in line.']],
  },
  docs_pending: {
    title: 'One of your documents is still being verified',
    body: 'A dispatcher is assigned only once the packet brokers ask for is approved. One item is still with compliance; the countdown resumes the moment it clears.',
    why: [['What we are doing', 'Compliance is reviewing it now.'], ['What helps most', 'Check the Documents page — if something was sent back, a corrected copy clears it same day.']],
  },
  working: {
    title: 'We are working on it',
    body: 'Your match is taking longer than our usual window. Some matches need more time — the right dispatcher for your equipment and lanes is worth a day or two more than the wrong one.',
    why: [['What we are doing', 'LoadBoot dispatch is matching you by hand and checks in daily.'], ['What helps most', 'Keep availability current so the dispatcher can start the day they are assigned.']],
  },
  other: {
    title: 'Your match is taking longer than planned',
    body: 'LoadBoot dispatch has a specific reason on file for your account — it is in the note below.',
    why: [['What we are doing', 'Matching you by hand.'], ['What helps most', 'Reply on WhatsApp if anything on your side has changed.']],
  },
};

export default function Dispatcher() {
  const [ready, setReady] = useState(() => allCached([DESK]));
  const [round, setRound] = useState(0);
  const [pulling, setPulling] = useState(false);
  const load = async (quiet: boolean) => {
    await hydrate();
    if (quiet && allCached([DESK])) setReady(true);
    await warm([DESK]);
    setReady(true);
    setPulling(false);
    setRound((n) => n + 1);
  };
  useEffect(() => {
    load(true);
  }, []);
  if (!ready)
    return (
      <View style={{ paddingTop: 16, paddingHorizontal: 14, gap: 14 }}>
        <SkelCard lines={2} tall={120} />
        <SkelCard lines={3} />
        <SkelCard lines={3} />
      </View>
    );
  return (
    <FadeIn style={{ flex: 1 }}>
      <Desk
        round={round}
        pulling={pulling}
        onPull={() => {
          setPulling(true);
          load(false);
        }}
      />
    </FadeIn>
  );
}

function Desk({ pulling, onPull }: { round: number; pulling: boolean; onPull: () => void }) {
  const a0 = useAx();
  const { x, dark } = useCp();
  const { go } = useCarrier();
  const [fold, setFold] = useState<Record<number, boolean>>({});
  const [pauseBox, setPauseBox] = useState<string | null>(null);
  const [chg, setChg] = useState<'closed' | 'open' | 'sent'>('closed');
  const [chgText, setChgText] = useState('');
  const [rep, setRep] = useState<'closed' | 'open' | 'sent'>('closed');
  const [repKind, setRepKind] = useState('off_platform_contact');
  const [repChan, setRepChan] = useState('call');
  const [repSeen, setRepSeen] = useState('');
  const [repText, setRepText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<Record<string, string>>({});
  const [seg, setSeg] = useState<'home' | 'chat' | 'setup' | 'calls' | 'info'>('home');
  const [full, setFull] = useState(false); // the shared thread, full screen
  const [chatKey, setChatKey] = useState(0); // the card's chat reloads after the full-screen one closes
  const insets = useSafeAreaInsets();

  const ink = x('ink', '#fff');
  const ink2 = x('ink2', '#b9c8e2');
  const ink3 = x('ink3', '#8ea2c3');
  const okc = x('ok', '#6ee7b7');
  const gold = x('gold', '#fcd34d');
  const red = x('danger', '#fca5a5');
  const link = x('link', '#8ec5ff');
  const warnc = x('warn', '#f8c9b0');
  const panel = x('panel', 'rgba(255,255,255,0.04)');
  const line = x('line', 'rgba(255,255,255,0.1)');

  const nav = (t: string) => {
    // "fleet/add-truck", "documents/insurance", "account/dispatch": keep the target, so the tab opens ON that card or
    // form (lib/deep.tsx) - 10 Dec 2026: the target used to be dropped, so "Fix now" only switched the tab
    const [tab0, id0] = String(t || 'account').split('/');
    const tab = tab0 === 'availability' ? 'dashboard' : tab0; // the web's #availability lands on the dashboard's availability card
    // availability: land on the card AND open the post sheet - the carrier came here to post, not to read the card
    const id = tab0 === 'availability' || (tab === 'dashboard' && id0 === 'availability') ? 'post-availability' : id0 || '';
    if (id) openDeepLink(tab, id);
    go(tab);
  };
  const refresh = () => rpcCached(DESK[0]).then(onPull, onPull);

  const d = peekRpc<any>(DESK[0]);
  if (!d || d.error)
    return (
      <ScrollView refreshControl={<RefreshControl refreshing={pulling} onRefresh={onPull} />} contentContainerStyle={{ paddingTop: 3, paddingHorizontal: 14, paddingBottom: 110 }}>
        <ACard icon="handshake" title="Dispatcher">
          <Text style={{ fontFamily: w[400], fontSize: 13, color: red }}>{d && d.error ? d.error : 'Could not load.'}</Text>
        </ACard>
      </ScrollView>
    );

  const ob = d.onboarding || {};
  const sla = d.sla || {};
  const a = d.assignment;
  const dp = (a && a.dispatcher) || {};
  const released = !!(a && a.contact_released);
  const c = d.contact || {};
  const perf = d.performance || null;
  const calls = d.calls || null;
  const stage: string = ob.stage || 'not_started';
  const slaDays: number = sla.business_days || SLA_FALLBACK;
  const ready: any[] = Array.isArray(d.readiness) ? d.readiness : [];
  const readyDone = ready.filter((r) => r.done).length;
  const readyPct = ready.length ? Math.round((100 * readyDone) / ready.length) : 0;
  const firstLoad = !!(perf && perf.loads_total > 0);
  const fname = dp.first_name || 'your dispatcher';

  // ---------- small parts ----------
  const pill = (t: string, k?: 'ok' | 'warn' | 'bad' | 'blue') => {
    const tone = {
      ok: ['rgba(52,211,153,0.14)', 'rgba(52,211,153,0.4)', okc],
      warn: ['rgba(245,158,11,0.14)', 'rgba(245,158,11,0.45)', gold],
      bad: ['rgba(239,68,68,0.14)', 'rgba(239,68,68,0.45)', red],
      blue: ['rgba(8,131,247,0.16)', 'rgba(8,131,247,0.5)', link],
      n: [x('panel', 'rgba(255,255,255,0.06)'), x('line', 'rgba(255,255,255,0.14)'), x('ink', '#dfe9fb')],
    }[k || 'n'];
    return (
      <View key={t} style={{ borderRadius: 999, borderWidth: 1, paddingVertical: 4, paddingHorizontal: 9, backgroundColor: tone[0], borderColor: tone[1], alignSelf: 'flex-start' }}>
        <Text style={{ fontFamily: w[800], fontSize: 10.56, letterSpacing: 0.63, textTransform: 'uppercase', color: tone[2] }}>{t}</Text>
      </View>
    );
  };
  const cta = (kind: 'main' | 'ghost' | 'danger', label: string, onPress: () => void, ic?: string, opts?: { busy?: boolean; flex?: boolean }) => {
    const fg = kind === 'main' ? '#fff' : kind === 'danger' ? red : ink;
    const box: ViewStyle =
      kind === 'main'
        ? { backgroundColor: '#0883F7', boxShadow: '0px 12px 26px -12px rgba(8,131,247,0.9)' }
        : kind === 'ghost'
          ? { backgroundColor: x('panel', 'rgba(255,255,255,0.07)'), borderWidth: 1, borderColor: x('line', 'rgba(255,255,255,0.14)') }
          : { backgroundColor: 'rgba(239,68,68,0.14)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.4)' };
    return (
      <Pressable
        key={label}
        accessibilityRole="button"
        disabled={!!opts?.busy}
        onPress={onPress}
        style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: opts?.flex ? 10 : 16, borderRadius: 14, opacity: opts?.busy ? 0.6 : pressed ? 0.9 : 1 }, opts?.flex ? { flex: 1 } : { alignSelf: 'stretch' }, box]}>
        {ic ? <Glyph name={ic} size={15} color={fg} sw={2} fill={0.2} /> : null}
        <Text style={{ fontFamily: w[800], fontSize: 14.72, lineHeight: 20, color: fg, textAlign: 'center', flexShrink: 1 }}>{label}</Text>
      </Pressable>
    );
  };
  const field = { fontFamily: w[400], fontSize: 13.6, color: a0.inInk, borderWidth: 1, borderColor: a0.inLine, borderRadius: 11, paddingHorizontal: 11, paddingVertical: 9, backgroundColor: a0.inBg, minHeight: 74, textAlignVertical: 'top' as const };
  const errLine = (k: string) => (err[k] ? <Text style={{ marginTop: 6, fontFamily: w[600], fontSize: 12.5, color: red }}>{err[k]}</Text> : null);

  // ---------- journey ----------
  const inReview = ['submitted', 'docs_review', 'compliance_check', 'info_needed'].includes(stage);
  const approved = stage === 'approved';
  const steps: [string, boolean, boolean][] = [
    ['Verification', stage !== 'not_started', stage === 'not_started' || inReview],
    ['Approved', approved, false],
    ['Dispatcher assigned', !!a, approved && !a],
    ['Direct line released', released, !!a && !released],
    ['First load booked', firstLoad, released && !firstLoad],
  ];
  const stepper = (
    <View accessibilityRole="list" style={{ flexDirection: 'row', gap: 5, marginTop: 18 }}>
      {steps.map((s) => (
        <View key={s[0]} accessibilityRole="none" style={{ flex: 1, paddingTop: 10 }}>
          <View style={{ height: 4, borderRadius: 4, marginBottom: 8, backgroundColor: s[1] ? '#34d399' : s[2] ? '#0883F7' : 'rgba(255,255,255,0.14)', boxShadow: s[2] && !s[1] ? '0px 0px 0px 3px rgba(8,131,247,0.25)' : undefined }} />
          <Text style={{ fontFamily: s[1] || s[2] ? w[700] : w[400], fontSize: 9.3, lineHeight: 12, letterSpacing: -0.1, textAlign: 'center', color: s[1] || s[2] ? '#EAF1FB' : '#8EA2C3' }}>{s[0]}</Text>
        </View>
      ))}
    </View>
  );

  // ---------- hero ----------
  const waNum = (d.program && d.program.whatsapp) || c.whatsapp || '';
  const waDigits = String(waNum).replace(/[^\d]/g, '');
  const unread: number = (d.thread && d.thread.unread) || 0;
  const open = (url: string) => Linking.openURL(url).catch(() => {});
  /** one action under the dispatcher's name — a glass button on the navy card */
  const act = (ic: string, label: string, tint: string, onPress: () => void, o?: { locked?: boolean; badge?: number }) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label + (o?.locked ? ' (locked)' : '')} onPress={onPress} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 7, paddingTop: 11, paddingBottom: 9, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.13)', backgroundColor: pressed ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.08)' })}>
      <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: o?.locked ? 'rgba(255,255,255,0.1)' : tint, boxShadow: o?.locked ? undefined : '0px 8px 16px -8px ' + tint }}>
        <Glyph name={o?.locked ? 'lock' : ic} size={18} color={o?.locked ? '#9DB4D9' : '#fff'} sw={2} fill={0.25} />
        {o?.badge ? (
          <View style={{ position: 'absolute', top: -5, right: -7, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EF4444', borderWidth: 2, borderColor: '#0C2B63' }}>
            <Text style={{ fontFamily: w[800], fontSize: 10, color: '#fff' }}>{String(o.badge)}</Text>
          </View>
        ) : null}
      </View>
      <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 11.5, color: o?.locked ? '#9DB4D9' : '#FFFFFF' }}>{label}</Text>
    </Pressable>
  );
  // locked buttons say why: after assignment they wait for LoadBoot's compliance check, before it for the assignment itself
  const lockedTip = () => toast(a ? "Unlocks after LoadBoot's compliance check — WhatsApp and Message work now." : 'Opens the day your dispatcher is assigned — WhatsApp LoadBoot works now.');

  // ---------- blockers: what stops the dispatcher from working today, each with its exact deep link ----------
  const missing = ready.filter((r) => !r.done);
  const hard = missing.filter((r) => r.blocker !== false);
  const soft = missing.filter((r) => r.blocker === false);
  const linkOf = (r: any) => r.link || r.tab || 'account';
  const softLinks = (color: string) =>
    soft.map((r, i) => (
      <Text key={r.key || i}>
        {i ? ' · ' : ''}
        <Text onPress={() => nav(linkOf(r))} style={{ fontFamily: w[700], color }}>
          {r.label}
        </Text>
      </Text>
    ));
  let blockers: ReactNode = null;
  if (stage !== 'not_started' && stage !== 'rejected') {
    blockers = hard.length ? (
      <View style={{ marginTop: 13, borderRadius: 20, paddingVertical: 16, paddingHorizontal: 16, borderWidth: 1, borderColor: 'rgba(252,83,5,0.45)', overflow: 'hidden' }}>
        <Grad colors={['rgba(252,83,5,0.16)', 'rgba(252,83,5,0.05)', dark ? 'rgba(255,255,255,0.02)' : 'rgba(252,83,5,0.02)']} angle={135} stops={[0, 0.6, 1]} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <Glyph name="alert" size={18} color={dark ? '#FC8A4E' : '#C2410C'} sw={2} />
          <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.76, lineHeight: 20, color: warnc }}>
            <Text style={{ fontFamily: w[800], fontSize: 16.3, color: ink }}>{hard.length === 1 ? '1 thing is stopping your dispatcher from booking' : hard.length + ' things are stopping your dispatcher from booking'}</Text>
            {' — each link opens the exact field'}
          </Text>
        </View>
        <View style={{ gap: 10, marginTop: 12 }}>
          {hard.map((r, i) => (
            <Pressable key={r.key || i} accessibilityRole="link" onPress={() => nav(linkOf(r))} style={({ pressed }) => ({ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: pressed ? '#FC5305' : 'rgba(252,83,5,0.35)', backgroundColor: x('panel', 'rgba(10,19,34,0.55)') })}>
              <View style={{ width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FC5305' }}>
                <Text style={{ fontFamily: w[800], fontSize: 12.8, color: '#fff' }}>{String(i + 1)}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: w[700], fontSize: 14.4, lineHeight: 19, color: x('ink', '#eaf1fb') }}>{r.label}</Text>
                <Text style={{ marginTop: 1, fontFamily: w[400], fontSize: 12.16, lineHeight: 17, color: warnc }}>{r.detail || r.why || ''}</Text>
              </View>
              <Text style={{ fontFamily: w[800], fontSize: 13.1, color: x('warn', '#ffb38a') }}>Fix now →</Text>
            </Pressable>
          ))}
        </View>
        {soft.length ? (
          <Text style={{ marginTop: 10, fontFamily: w[400], fontSize: 12.8, lineHeight: 19, color: warnc }}>
            {'Also worth setting: '}
            {softLinks(x('warn', '#ffb38a'))}
          </Text>
        ) : null}
      </View>
    ) : (
      <View style={{ marginTop: 13, flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(52,211,153,0.4)', backgroundColor: 'rgba(52,211,153,0.1)' }}>
        <Glyph name="check" size={18} color={okc} sw={2.2} />
        <Text style={{ flex: 1, fontFamily: w[400], fontSize: 14.4, lineHeight: 21, color: dark ? '#d1fae5' : okc }}>
          <Text style={{ fontFamily: w[800], color: ink }}>Nothing is blocking your dispatcher. </Text>
          {soft.length ? (
            <>
              {'Optional: '}
              {softLinks(okc)}
            </>
          ) : (
            'Every item on the checklist is done.'
          )}
        </Text>
      </View>
    );
  }

  // ---------- contact: WhatsApp (the LoadBoot line) in EVERY state; dispatcher line + mailbox after release ----------
  const tile = (kind: 'wa' | 'call' | 'mail', ic: string, label: string, lines: string[], url?: string) => {
    const tc = kind === 'call' ? link : kind === 'wa' ? okc : gold;
    return (
      <Pressable
        key={kind}
        accessibilityRole={url ? 'link' : 'none'}
        disabled={!url}
        onPress={url ? () => Linking.openURL(url).catch(() => {}) : undefined}
        style={({ pressed }) => ({ gap: 4, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: line, backgroundColor: panel, opacity: url ? (pressed ? 0.85 : 1) : 0.55 })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Glyph name={ic} size={15} color={tc} sw={2} fill={0.2} />
          <Text style={{ fontFamily: w[800], fontSize: 14.72, color: tc }}>{label}</Text>
        </View>
        {lines.map((l, i) => (
          <Text key={i} style={{ fontFamily: w[400], fontSize: i ? 11.2 : 12.48, lineHeight: i ? 16 : 18, color: ink2 }}>
            {l}
          </Text>
        ))}
      </Pressable>
    );
  };
  const waTile = waDigits
    ? tile('wa', 'chat', 'WhatsApp LoadBoot', [waNum, a ? 'Goes straight to ' + (dp.first_name || 'your dispatcher') + ' · LoadBoot reads it' : 'LoadBoot dispatch desk · answered by a person'], 'https://wa.me/' + waDigits + '?text=' + encodeURIComponent('Hi LoadBoot dispatch — '))
    : tile('wa', 'chat', 'WhatsApp LoadBoot', ['Number not set yet']);
  const lockNote = a ? "Unlocks after LoadBoot's compliance check" : '';
  const callTile =
    a && released
      ? c.phone
        ? tile('call', 'phone', 'Call or text ' + (dp.first_name || ''), [c.phone, c.phone_label || 'LoadBoot line'], 'tel:' + c.phone)
        : tile('call', 'phone', 'Call or text', ['Line being provisioned — use WhatsApp or the thread'])
      : tile('call', 'phone', 'Call or text', [lockNote || "Your dispatcher's LoadBoot line appears here once assigned"]);
  const mailTile =
    a && released
      ? c.email
        ? tile('mail', 'mail', 'E-mail ' + (dp.first_name || ''), [c.email, 'Company mailbox'], 'mailto:' + c.email)
        : tile('mail', 'mail', 'E-mail', ['Mailbox being set up'])
      : tile('mail', 'mail', 'E-mail', [lockNote || "Your dispatcher's company mailbox appears here once assigned"]);
  const contactSub =
    a && released
      ? 'Company line and mailbox — every call and message is logged with LoadBoot'
      : a
        ? "WhatsApp works now · direct line and mailbox unlock after LoadBoot's compliance check (usually the first working day)"
        : 'One WhatsApp number for the whole company — write any time, before or after your dispatcher is assigned';
  const contact = (
    <ACard icon="phone" title={a ? 'Reach ' + fname : 'Reach LoadBoot dispatch'} sub={contactSub}>
      <View style={{ gap: 10 }}>{[waTile, callTile, mailTile]}</View>
      {a && released ? (
        <Text style={{ marginTop: 10, fontFamily: w[400], fontSize: 12.16, lineHeight: 18.85, color: a0.rs }}>
          {'Released by LoadBoot compliance ' + when(a.contact_released_at)}
          {c.escalation_email ? (
            <>
              {' · Not happy? Escalate to '}
              <Text onPress={() => Linking.openURL('mailto:' + c.escalation_email).catch(() => {})} style={{ color: link }}>
                {c.escalation_email}
              </Text>
            </>
          ) : null}
        </Text>
      ) : null}
    </ACard>
  );

  // ---------- stats + call log ----------
  let stats: ReactNode = null;
  let callLog: ReactNode = null;
  if (a && released) {
    const st: [string, unknown, string][] = [
      ['Loads booked', perf ? perf.loads_total : 0, perf && perf.loads_delivered ? perf.loads_delivered + ' delivered' : 'under your MC'],
      ['Gross this month', money(perf && perf.gross_month), 'booked, before the 5% fee'],
      ['Avg rate', perf && perf.avg_rpm ? '$' + Number(perf.avg_rpm).toFixed(2) + '/mi' : '—', 'all loads booked for you'],
      ['Reply time', perf && perf.reply_minutes_median != null ? Math.round(perf.reply_minutes_median) + ' min' : '—', 'median, last 30 days'],
      ['Calls (30 d)', calls ? calls.count_30d : 0, calls ? (calls.minutes_30d || 0) + ' min on the line' : ''],
    ];
    stats = (
      <View style={{ marginTop: 13, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {st.map(([k, v, s], i) => (
          <View key={k} style={{ flexBasis: i === st.length - 1 && st.length % 2 ? '100%' : '46%', flexGrow: 1, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: a0.line, overflow: 'hidden', boxShadow: a0.shadow }}>
            <Grad colors={a0.card} />
            <Text style={{ fontFamily: w[800], fontSize: 11.2, letterSpacing: 0.9, textTransform: 'uppercase', color: ink3 }}>{k}</Text>
            <Text style={{ marginTop: 4, fontFamily: w[800], fontSize: 21.6, letterSpacing: -0.43, color: a0.ink }}>{String(v == null ? '—' : v)}</Text>
            {s ? <Text style={{ marginTop: 2, fontFamily: w[400], fontSize: 11.84, color: ink3 }}>{s}</Text> : null}
          </View>
        ))}
      </View>
    );
    const rows: any[] = (calls && calls.recent) || [];
    callLog = (
      <ACard icon="phone" title="Call log" sub="Calls your dispatcher made and took for your trucks on the LoadBoot line">
        {rows.length ? (
          rows.map((r, i) => {
            const inb = r.direction === 'inbound';
            return (
              <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 9, paddingHorizontal: 4, borderTopWidth: i ? 1 : 0, borderTopColor: a0.rule }}>
                <View style={{ width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: panel }}>
                  <Glyph name={inb ? 'callin' : 'callout'} size={14} color={inb ? okc : link} sw={2.2} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 13.76, color: a0.ink }}>
                    {(r.who || 'Unknown') + (r.kind ? ' · ' + r.kind : '')}
                  </Text>
                  <Text style={{ fontFamily: w[400], fontSize: 11.84, color: ink3 }}>{when(r.at) + (r.outcome ? ' · ' + r.outcome : r.status ? ' · ' + r.status : '')}</Text>
                </View>
                <Text style={{ fontFamily: w[400], fontSize: 12.48, color: ink2 }}>{r.answered ? mins(r.duration_sec) : 'no answer'}</Text>
              </View>
            );
          })
        ) : (
          <Text style={{ fontFamily: w[400], fontSize: 13, lineHeight: 19, color: a0.rs }}>No calls logged yet. Broker and shipper calls for your trucks will show here, with duration and outcome.</Text>
        )}
      </ACard>
    );
  }

  // ---------- setup card: rules (if assigned) + readiness ----------
  const row = (key: string, on: boolean, label: string, why?: string, fixTab?: string, first?: boolean) => (
    <View key={key} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 2, borderTopWidth: first ? 0 : 1, borderTopColor: a0.rule }}>
      <View style={{ width: 26, height: 26, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? 'rgba(52,211,153,0.5)' : x('line', 'rgba(255,255,255,0.14)'), backgroundColor: on ? 'rgba(52,211,153,0.16)' : 'transparent' }}>
        {on ? <Glyph name="check" size={13} color={okc} sw={2.4} /> : <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: ink3 }} />}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: w[700], fontSize: 13.76, lineHeight: 19, color: a0.ink }}>{label}</Text>
        {why ? <Text style={{ marginTop: 1, fontFamily: w[400], fontSize: 12.16, lineHeight: 17.5, color: ink3 }}>{why}</Text> : null}
      </View>
      {on || !fixTab ? null : (
        <Text accessibilityRole="link" onPress={() => nav(fixTab)} style={{ fontFamily: w[800], fontSize: 12.48, color: link }}>
          Fix →
        </Text>
      )}
    </View>
  );
  const secHead = (t: string, color?: string) => <Text style={{ marginTop: 14, marginBottom: 4, fontFamily: w[800], fontSize: 11.2, letterSpacing: 1.12, textTransform: 'uppercase', color: color || x('link', '#7fb4ff') }}>{t}</Text>;
  const sopRows: [string, string][] = [];
  if (a && a.sop && Object.keys(a.sop).length) {
    const s = a.sop;
    if (s.min_rate) sopRows.push(['Rate floor', '$' + s.min_rate + '/mi' + (s.min_rate_note ? ' · ' + s.min_rate_note : '')]);
    if (s.home_time) sopRows.push(['Home time', s.home_time]);
    if (s.truck) sopRows.push(['Trucks covered', s.truck]);
    if (s.scope || s.scope_basis) sopRows.push(['Scope', s.scope || s.scope_basis]);
    sopRows.push(['Before the driver moves', 'RC goes to LoadBoot first' + (s.driver_moves_only_after_approval === false ? '' : ' · driver moves only after approval')]);
  }
  const gate = d.availability_gate;
  const gateOn = !!(gate && gate.assigned && !gate.fresh);
  const setup = (
    <ACard icon="clipboard" title={a ? 'Your setup with ' + fname : 'What your dispatcher needs from you'} sub={readyDone + ' of ' + ready.length + ' ready — every missing item is a load you cannot take'} badge={<Ring pct={readyPct} />}>
      {sopRows.length ? (
        <>
          {secHead('Rules your dispatcher works to · change them in Account → Dispatch')}
          {sopRows.map((r, i) => row('s' + i, true, r[0], r[1], undefined, i === 0))}
          {secHead('What your dispatcher needs from you')}
        </>
      ) : null}
      {gateOn ? (
        <>
          {secHead((gate.blocked ? '⛔ Your load board is hidden until you post availability' : '⚠ Post today’s availability — ' + fname + ' hunts loads only for trucks you mark available') + ' · last post: ' + (gate.last_label || 'never') + ' · ', gate.blocked ? '#fca5a5' : '#fcd34d')}
          <Text accessibilityRole="link" onPress={() => nav('availability')} style={{ marginBottom: 8, fontFamily: w[800], fontSize: 12.48, color: link }}>
            Post availability →
          </Text>
        </>
      ) : null}
      {ready.map((r, i) => row('r' + (r.key || i), !!r.done, r.label, r.detail ? r.detail + ' · ' + (r.why || '') : r.why, linkOf(r), i === 0))}
    </ACard>
  );

  // ---------- thread + actions ----------
  let thread: ReactNode = null;
  let manage: ReactNode = null;
  let fullView: ReactNode = null;
  if (a) {
    const paused = a.status === 'paused';
    const doPause = async (pausing: boolean, reason: string | null) => {
      setBusy('pause');
      try {
        const r = await rpc<any>('carrier_dispatcher_pause', { p_assignment: a.assignment_id, p_pause: pausing, p_reason: reason || null });
        if (r && r.error) throw new Error(r.error);
        toast(pausing ? 'Dispatcher paused — nothing is booked until you resume.' : 'Dispatcher resumed.');
        setPauseBox(null);
        await refresh();
      } catch (e: any) {
        toast((e && e.message) || 'Could not update.', 'error');
      }
      setBusy(null);
    };
    const sendChange = async () => {
      setBusy('chg');
      setErr((o) => ({ ...o, chg: '' }));
      try {
        const r = await rpc<any>('carrier_dispatcher_change_request', { p_reason: chgText || null });
        if (r && r.error) throw new Error(r.error);
        setChg('sent');
      } catch (e: any) {
        setErr((o) => ({ ...o, chg: (e && e.message) || 'Could not send.' }));
      }
      setBusy(null);
    };
    const redBox: ViewStyle = { marginTop: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)', backgroundColor: 'rgba(239,68,68,0.06)' };
    const boxTitle = (t: string) => <Text style={{ marginBottom: 6, fontFamily: w[800], fontSize: 14.4, color: red }}>{t}</Text>;
    const QUICK = ['My truck is empty from ', 'What is the rate on this load?', 'Call me before booking', 'Send me the rate con', 'Driver is off this weekend'];
    const fsBtn = (
      <Pressable accessibilityRole="button" accessibilityLabel="Open the thread full screen" hitSlop={6} onPress={() => setFull(true)} style={({ pressed }) => ({ borderRadius: 999, overflow: 'hidden', transform: [{ scale: pressed ? 0.96 : 1 }] })}>
        <Grad colors={['#0883F7', '#1257C9']} angle={135} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12 }}>
          <Glyph name="expand" size={14} color="#fff" sw={2.2} />
          <Text style={{ fontFamily: w[800], fontSize: 12.2, color: '#fff' }}>Full screen</Text>
        </View>
      </Pressable>
    );
    thread = (
      <ACard icon="chat" title="Shared thread" sub={'You · ' + fname + ' · LoadBoot'} badge={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{d.thread && d.thread.unread ? <View accessibilityLabel={d.thread.unread + ' new messages'} style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: '#EF4444', alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: w[800], fontSize: 12, lineHeight: 16, color: '#fff' }}>{d.thread.unread > 99 ? '99+' : String(d.thread.unread)}</Text></View> : null}{fsBtn}</View>}>
        <ThreadChat
          key={'card' + chatKey}
          assignmentId={a.assignment_id}
          placeholder={'Message ' + fname + '…'}
          emptyText="No messages yet. Pickup details, availability and rate questions all live here — LoadBoot reads along."
          chips={QUICK.slice(0, 4)}
          quick={QUICK}
        />
      </ACard>
    );
    const closeFull = () => { setFull(false); setChatKey((k) => k + 1); };
    const hbtn = (g: 'x' | 'chat' | 'phone', label: string, on: () => void) => (
      <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={on} style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', backgroundColor: pressed ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.1)' })}>
        <Glyph name={g} size={18} color="#fff" sw={2.1} />
      </Pressable>
    );
    // iOS: a Modal lives in a holder that is always mounted (never a conditional child of a card)
    fullView = (
      <View collapsable={false}>
        <Modal visible={full} animationType="slide" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={closeFull}>
          <View style={{ flex: 1, backgroundColor: dark ? '#0b1728' : '#eef2f7' }}>
            <View style={{ paddingTop: insets.top + 10, paddingBottom: 10, paddingHorizontal: 12, overflow: 'hidden' }}>
              <Grad colors={['#07162F', '#0B2A62', '#1257C9']} angle={150} stops={[0, 0.58, 1]} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {hbtn('x', 'Close full screen', closeFull)}
                <View style={{ width: 40, height: 40, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                  <Grad colors={['#0883F7', '#FC5305']} angle={135} />
                  <Text style={{ fontFamily: w[800], fontSize: 14, color: '#fff' }}>{initials(dp.name)}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 15.5, color: '#fff' }}>{dp.name || 'Your LoadBoot dispatcher'}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: paused ? '#FBBF24' : '#34D399' }} />
                    <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 11.5, color: '#C4D4EE' }}>{'You · ' + fname + ' · LoadBoot'}</Text>
                  </View>
                </View>
                {waDigits ? hbtn('chat', 'WhatsApp', () => Linking.openURL('https://wa.me/' + waDigits)) : null}
                {released && c.phone ? hbtn('phone', 'Call', () => Linking.openURL('tel:' + c.phone)) : null}
              </View>
            </View>
            {/* the box you type in rides above the keyboard */}
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              {full ? (
                <ThreadChat
                  fill
                  assignmentId={a.assignment_id}
                  placeholder={'Message ' + fname + '…'}
                  emptyText="No messages yet. Pickup details, availability and rate questions all live here — LoadBoot reads along."
                  chips={QUICK.slice(0, 4)}
                  quick={QUICK}
                />
              ) : null}
              <View style={{ height: insets.bottom, backgroundColor: dark ? '#0f1f35' : '#ffffff' }} />
            </KeyboardAvoidingView>
          </View>
        </Modal>
      </View>
    );
    manage = (
      <ACard icon="sliders" title={'Manage ' + fname} sub="Pause bookings any time, or ask LoadBoot for a different dispatcher">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {cta('ghost', paused ? 'Resume dispatcher' : 'Pause bookings', () => (paused ? doPause(false, null) : setPauseBox(pauseBox == null ? '' : null)), paused ? 'play' : 'pause', { busy: busy === 'pause', flex: true })}
          {cta('danger', 'Request a change', () => setChg(chg === 'open' ? 'closed' : 'open'), undefined, { flex: true })}
        </View>
        {pauseBox != null && !paused ? (
          <View style={{ ...redBox, borderColor: 'rgba(245,158,11,0.45)', backgroundColor: 'rgba(245,158,11,0.08)' }}>
            <Text style={{ marginBottom: 6, fontFamily: w[800], fontSize: 14.4, color: gold }}>Pause your dispatcher — tell them why (truck down, home time, …):</Text>
            <TextInput value={pauseBox} onChangeText={setPauseBox} multiline placeholder="Truck down, home time, …" placeholderTextColor={a0.place} style={field} />
            <View style={{ gap: 8, marginTop: 10 }}>
              {cta('main', 'Pause bookings', () => doPause(true, pauseBox), 'pause', { busy: busy === 'pause' })}
              {cta('ghost', 'Cancel', () => setPauseBox(null))}
            </View>
          </View>
        ) : null}
        {chg === 'open' ? (
          <View style={redBox}>
            {boxTitle('Ask LoadBoot for a different dispatcher')}
            <TextInput value={chgText} onChangeText={setChgText} multiline placeholder="What went wrong? One line is enough — LoadBoot dispatch reads it today." placeholderTextColor={a0.place} style={field} />
            {errLine('chg')}
            <View style={{ gap: 8, marginTop: 10 }}>
              {cta('danger', 'Send request', sendChange, undefined, { busy: busy === 'chg' })}
              {cta('ghost', 'Cancel', () => setChg('closed'))}
            </View>
          </View>
        ) : chg === 'sent' ? (
          <Text style={{ marginTop: 8, fontFamily: w[400], fontSize: 12.8, color: okc }}>✓ Sent to LoadBoot dispatch. We reply in the thread, usually the same day.</Text>
        ) : null}
      </ACard>
    );
  }

  // ---------- bl_disp_0443: the ONE rule that protects the carrier, and the report form behind it ----------
  let protect: ReactNode = null;
  if (a) {
    const lineTxt = released && c.phone ? 'the LoadBoot line ' + c.phone : 'the LoadBoot line shown on this page';
    const sendReport = async () => {
      setBusy('rep');
      setErr((o) => ({ ...o, rep: '' }));
      try {
        const r = await rpc<any>('carrier_report_dispatcher', { p_kind: repKind, p_channel: repChan || null, p_contact: repSeen || null, p_detail: repText || null });
        if (r && r.error) throw new Error(r.error);
        setRep('sent');
        toast('Report sent — LoadBoot is reviewing it', 'ok');
      } catch (e: any) {
        setErr((o) => ({ ...o, rep: (e && e.message) || 'Could not send the report.' }));
      }
      setBusy(null);
    };
    const rule = (key: string, ic: string, bg: string, fg: string, bold: string, rest: string, first?: boolean) => (
      <View key={key} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 10, paddingHorizontal: 2, borderTopWidth: first ? 0 : 1, borderTopColor: a0.rule }}>
        <View style={{ width: 26, height: 26, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderWidth: 1, borderColor: bg }}>
          <Glyph name={ic} size={13} color={fg} sw={2.2} />
        </View>
        <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.6, lineHeight: 20, color: a0.label }}>
          <Text style={{ fontFamily: w[700], color: a0.ink }}>{bold}</Text>
          {rest}
        </Text>
      </View>
    );
    protect = (
      <ACard icon="shield" title="Protect yourself — one rule" sub="Standard on every dispatcher marketplace: nothing outside the platform is covered">
        {rule('a', 'check', 'rgba(52,211,153,0.16)', okc, (dp.first_name || 'Your dispatcher') + ' reaches you only from ' + lineTxt + ' and your LoadBoot WhatsApp group.', ' Every call and message there is logged with LoadBoot.', true)}
        {rule('b', 'alert', 'rgba(239,68,68,0.18)', red, 'Any other number, WhatsApp, e-mail or social account claiming to be your dispatcher: do not respond — report it here.', ' LoadBoot reviews every report. A dispatcher who breaks this rule is blocked from LoadBoot permanently.')}
        {rule('c', 'shield', 'rgba(245,158,11,0.18)', gold, 'Work arranged outside LoadBoot channels is not covered by LoadBoot', ' — no logged calls, no rate confirmation in your name, no LoadBoot support if it goes wrong.')}
        <View style={{ marginTop: 10 }}>{cta('danger', 'Report a contact', () => setRep(rep === 'open' ? 'closed' : 'open'), 'alert')}</View>
        {rep === 'open' ? (
          <View style={{ marginTop: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)', backgroundColor: 'rgba(239,68,68,0.06)' }}>
            <Text style={{ marginBottom: 6, fontFamily: w[800], fontSize: 14.4, color: red }}>Report a contact outside LoadBoot</Text>
            <Text style={{ marginBottom: 8, fontFamily: w[400], fontSize: 12.16, lineHeight: 18, color: a0.rs }}>Only LoadBoot sees this. The dispatcher is not told who reported.</Text>
            <View style={{ gap: 8 }}>
              <Select
                title="What happened"
                style={{ height: 40, borderColor: a0.inLine, backgroundColor: a0.inBg }}
                value={repKind}
                onChange={setRepKind}
                options={[
                  ['off_platform_contact', 'Contacted me from a number / account that is not LoadBoot'],
                  ['asked_personal_contact', 'Asked for my personal number, WhatsApp or e-mail'],
                  ['off_platform_offer', 'Offered to work outside LoadBoot'],
                  ['other', 'Something else'],
                ]}
              />
              <Select
                title="How they reached you"
                style={{ height: 40, borderColor: a0.inLine, backgroundColor: a0.inBg }}
                value={repChan}
                onChange={setRepChan}
                options={[
                  ['call', 'Call'],
                  ['sms', 'Text / SMS'],
                  ['whatsapp', 'Whatsapp'],
                  ['email', 'E-mail'],
                  ['social', 'Facebook / Instagram / other social'],
                  ['other', 'Other'],
                ]}
              />
              <AInput value={repSeen} onChangeText={setRepSeen} placeholder="The number, WhatsApp or address they used (e.g. +1 555 010 0199)" />
              <TextInput value={repText} onChangeText={setRepText} multiline placeholder="What happened, in one or two lines. Screenshots can be sent to LoadBoot afterwards." placeholderTextColor={a0.place} style={field} />
            </View>
            {errLine('rep')}
            <View style={{ gap: 8, marginTop: 10 }}>
              {cta('danger', 'Send report to LoadBoot', sendReport, 'alert', { busy: busy === 'rep' })}
              {cta('ghost', 'Cancel', () => setRep('closed'))}
            </View>
          </View>
        ) : rep === 'sent' ? (
          <View style={{ marginTop: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(52,211,153,0.4)', backgroundColor: 'rgba(52,211,153,0.08)' }}>
            <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19, color: a0.label }}>
              <Text style={{ fontFamily: w[800], color: okc }}>✓ Report sent to LoadBoot. </Text>
              Do not respond to that contact. We review every report, usually within one working day, and come back to you here and by e-mail.
            </Text>
          </View>
        ) : null}
      </ACard>
    );
  }

  // ---------- what you get + how it works ----------
  const youGet = (
    <ACard icon="handshake" title="What your dispatcher does for you" sub="The standard every LoadBoot dispatcher is held to">
      {YOU_GET.map((r, i) => row('y' + i, true, r[0], r[1], undefined, i === 0))}
    </ACard>
  );
  const how = (
    <ACard icon="info" title="How the LoadBoot dispatcher program works" sub="Plain answers to the four questions every carrier asks">
      {HOW.map((r, i) => {
        const open = !!fold[i];
        return (
          <View key={i} style={{ borderTopWidth: 1, borderTopColor: a0.rule }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setFold((f) => ({ ...f, [i]: !open }))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 2 }}>
              <View style={{ width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,131,247,0.14)' }}>
                <Glyph name={r[0]} size={15} color={link} sw={2} fill={0.2} />
              </View>
              <Text style={{ flex: 1, fontFamily: w[800], fontSize: 14.72, lineHeight: 20, color: a0.ink }}>{r[1]}</Text>
              <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
                <Glyph name="chevron" size={16} color={ink3} sw={2} />
              </View>
            </Pressable>
            {open ? <Text style={{ marginBottom: 12, fontFamily: w[400], fontSize: 13.76, lineHeight: 21.3, color: a0.label }}>{r[2]}</Text> : null}
          </View>
        );
      })}
    </ACard>
  );

  // ---------- 10 Dec 2026: the assigned desk is five short pages behind one bar, not one 5,000-px scroll ----------
  const cardBg = dark ? 'rgba(255,255,255,0.045)' : '#FFFFFF';
  /** one tile of "what is happening": a number, what it is, and the page it opens */
  const jump = (ic: string, tint: string, value: string, label: string, hint: string, onPress: () => void, o?: { alert?: boolean; pct?: number }) => (
    <Pressable key={label} accessibilityRole="link" accessibilityLabel={label + ': ' + value + '. ' + hint} onPress={onPress} style={({ pressed }) => ({ flexBasis: '46%', flexGrow: 1, minWidth: 0, padding: 13, borderRadius: 20, borderWidth: 1, borderColor: o?.alert ? 'rgba(252,83,5,0.55)' : line, backgroundColor: cardBg, boxShadow: a0.shadow, overflow: 'hidden', transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      {o?.alert ? <Grad colors={['rgba(252,83,5,0.13)', 'rgba(252,83,5,0)']} angle={160} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: tint + '22' }}>
          <Glyph name={ic} size={18} color={tint} sw={2} fill={0.2} />
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ flex: 1, fontFamily: w[700], fontSize: 12.5, color: ink2 }}>{label}</Text>
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 11, fontFamily: w[800], fontSize: 22, lineHeight: 27, letterSpacing: -0.5, color: a0.ink }}>{value}</Text>
      {o?.pct != null ? (
        <View style={{ marginTop: 6, height: 5, borderRadius: 3, backgroundColor: dark ? 'rgba(255,255,255,0.1)' : '#E4EBF4', overflow: 'hidden' }}>
          <View style={{ width: `${o.pct}%`, height: 5, borderRadius: 3, backgroundColor: tint }} />
        </View>
      ) : null}
      <Text numberOfLines={1} style={{ marginTop: o?.pct != null ? 6 : 2, fontFamily: w[500], fontSize: 11.3, lineHeight: 15, color: o?.alert ? x('warn', '#C2410C') : ink3 }}>{hint}</Text>
    </Pressable>
  );
  const head = (t: string, right?: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 20, marginBottom: 9, paddingHorizontal: 2 }}>
      <Text style={{ fontFamily: w[800], fontSize: 16, letterSpacing: -0.2, color: a0.ink }}>{t}</Text>
      {right ? <Text style={{ fontFamily: w[600], fontSize: 11.5, color: ink3 }}>{right}</Text> : null}
    </View>
  );

  // ---------- the navy card, the same in every state (10 Dec 2026, owner: one design before and after assignment) ----------
  // Assigned: who they are, proof, three numbers, four ways to reach them. Not yet assigned: the same card says plainly
  // that no dispatcher is assigned yet, when one will be (3 business days from approval), what to do now, and the same
  // four buttons - WhatsApp works, the other three unlock with the assignment.
  // bl_disp_0654: a Carrier 360 hold / hide is no longer silent — the carrier reads it here, with the reason, and is sent to WhatsApp
  const hold: { since?: string; reason?: string } | null = !a && approved && d.dispatch_hold ? d.dispatch_hold : null;
  const waPretty = /^1\d{10}$/.test(waDigits) ? '+1 (' + waDigits.slice(1, 4) + ') ' + waDigits.slice(4, 7) + '-' + waDigits.slice(7) : waNum;
  const holdWa = () => (waDigits ? open('https://wa.me/' + waDigits + '?text=' + encodeURIComponent('Hi LoadBoot — my account is on hold for dispatch. Please activate it.')) : toast('WhatsApp number not set yet.'));
  const overdue = !a && approved && !hold && !!sla.overdue;
  const stageWord = approved ? 'Approved' : stage === 'rejected' ? 'Not approved' : stage === 'info_needed' ? 'Fix needed' : inReview ? 'In review' : 'Not started';
  type Pre = { state: string; tone: 'blue' | 'warn' | 'bad' | 'off'; role: string; since: string; title: string; body: string; ctas: [string, string, boolean, string?][] };
  const pre: Pre | null = a
    ? null
    : hold
      ? { state: 'ON HOLD', tone: 'warn', role: 'No dispatcher is being matched right now', since: 'Details below', title: '', body: '', ctas: [] }
    : overdue
      ? { state: 'TAKING LONGER', tone: 'warn', role: 'Past the usual ' + slaDays + '-business-day window', since: sla.assign_by ? 'Was due ' + day(sla.assign_by) : '', title: 'Your match is taking longer than ' + slaDays + ' business days', body: 'The usual window (' + slaDays + ' business days from approval) has passed. The reason, and what happens next, is right below.', ctas: [] }
      : approved
        ? { state: 'ASSIGNING', tone: 'blue', role: 'Assigned within ' + slaDays + ' business days of approval', since: sla.assign_by ? 'Due by ' + day(sla.assign_by) : '', title: 'No dispatcher yet — yours is being matched', body: 'You are verified. A screened LoadBoot dispatcher is assigned to your trucks within ' + slaDays + ' business days of approval — you will get an e-mail and an in-app notice the moment it happens. Until then, WhatsApp LoadBoot dispatch with anything.', ctas: [] }
        : stage === 'rejected'
          ? { state: 'NOT APPROVED', tone: 'bad', role: 'A dispatcher is assigned only after approval', since: '', title: 'Verification was not approved', body: ob.note || 'Contact support and we will tell you exactly what to fix.', ctas: [['Talk to support', 'support', true]] }
          : stage === 'info_needed'
            ? { state: 'ACTION NEEDED', tone: 'bad', role: 'Assigned within ' + slaDays + ' business days of approval', since: '', title: 'One thing is needed before we continue', body: ob.note || 'LoadBoot asked for a document fix — check your Documents page.', ctas: [['Open Documents', 'documents', true, 'doc']] }
            : inReview
              ? { state: 'IN REVIEW', tone: 'warn', role: 'Assigned within ' + slaDays + ' business days of approval', since: ob.submitted_at ? 'Submitted ' + when(ob.submitted_at) : '', title: 'No dispatcher yet — verification in progress', body: 'LoadBoot is reviewing your documents (usually under 24 hours). The moment you are approved, the ' + slaDays + '-business-day clock starts and your dispatcher is assigned.', ctas: [] }
              : { state: 'VERIFY FIRST', tone: 'off', role: 'Assigned within ' + slaDays + ' business days of approval', since: '', title: 'A dedicated dispatcher is waiting for your trucks', body: 'Finish verification and LoadBoot assigns a screened, supervised dispatcher to you within ' + slaDays + ' business days. LoadBoot pays them — your only fee is the flat 5% on loads you deliver.', ctas: [['Start verification', 'onboarding', true, 'shield'], ['Upload documents', 'documents', false]] };
  const TONE = { blue: ['rgba(8,131,247,0.24)', '#BFDBFE', '#5AB0FF'], warn: ['rgba(245,158,11,0.18)', '#FDE68A', '#FBBF24'], bad: ['rgba(239,68,68,0.2)', '#FECACA', '#F87171'], off: ['rgba(255,255,255,0.12)', '#DCE8FB', '#9DB4D9'] };
  const chips: [string, boolean][] = a
    ? ([
        dp.skills_test_passed ? ['Skills test ' + (dp.skills_test_pct ? dp.skills_test_pct + '%' : 'passed'), true] : null,
        dp.id_verified ? ['ID verified', true] : null,
        ['LoadBoot-supervised', true], // owner call 22 Sep: trial vs permanent is never shown to the carrier
        dp.us_hours ? ['US hours', false] : null,
        dp.years_exp ? [dp.years_exp + ' yrs US freight', false] : null,
        dp.english_level ? ['English · ' + dp.english_level, false] : null,
      ].filter(Boolean) as [string, boolean][])
    : [['ID verified', true], ['Skills-tested', true], ['LoadBoot-supervised', true], ['US hours', false], ['LoadBoot pays them', false]]; // what every LoadBoot dispatcher is
  const num = (value: string, label: string, onPress: () => void, first?: boolean) => (
    <Pressable key={label} accessibilityRole="link" accessibilityLabel={label + ': ' + value} onPress={onPress} style={({ pressed }) => ({ flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 11, borderLeftWidth: first ? 0 : 1, borderLeftColor: 'rgba(255,255,255,0.12)', backgroundColor: pressed ? 'rgba(255,255,255,0.08)' : 'transparent' })}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: w[800], fontSize: 19, lineHeight: 24, letterSpacing: -0.4, color: '#FFFFFF' }}>{value}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ marginTop: 1, fontFamily: w[600], fontSize: 10.5, lineHeight: 14, color: '#9DB4D9' }}>{label}</Text>
    </Pressable>
  );
  const heroBtn = (label: string, onPress: () => void, main: boolean, ic?: string) => (
    <Pressable key={label} accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 14, borderWidth: main ? 0 : 1, borderColor: 'rgba(255,255,255,0.2)', backgroundColor: main ? '#0883F7' : 'rgba(255,255,255,0.1)', boxShadow: main ? '0px 12px 24px -12px rgba(8,131,247,0.95)' : undefined, opacity: pressed ? 0.88 : 1 })}>
      {ic ? <Glyph name={ic} size={15} color="#fff" sw={2} fill={0.25} /> : null}
      <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 14, color: '#fff' }}>{label}</Text>
    </Pressable>
  );
  const paused0 = !!(a && a.status === 'paused');
  const tone = pre ? TONE[pre.tone] : paused0 ? TONE.warn : ['rgba(52,211,153,0.16)', '#A7F3D0', '#34D399'];
  const left = sla.business_days_left;
  const heroCard = (
    <TourTarget id="disp-hero">
      <View style={{ marginTop: 13, borderRadius: 26, padding: 16, overflow: 'hidden', boxShadow: '0px 22px 40px -22px rgba(8,40,110,0.75)' }}>
        <Grad colors={['#07162F', '#0B2A62', '#1257C9']} angle={150} stops={[0, 0.58, 1]} />
        <View pointerEvents="none" style={{ position: 'absolute', top: -150, right: -130, width: 380, height: 380 }}>
          <Svg width={380} height={380}>
            <Defs>
              <RadialGradient id="ddglow2" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor="#5AB0FF" stopOpacity={0.45} />
                <Stop offset="1" stopColor="#5AB0FF" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width={380} height={380} fill="url(#ddglow2)" />
          </Svg>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.5, textTransform: 'uppercase', color: '#8EC5FF' }}>Your dedicated dispatcher</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 999, backgroundColor: tone[0] }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: tone[2] }} />
            <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 0.5, color: tone[1] }}>{pre ? pre.state : paused0 ? 'PAUSED BY YOU' : 'ACTIVE'}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', marginTop: 14 }}>
          <View accessibilityElementsHidden style={{ width: 64, height: 64, borderRadius: 32, padding: 3, backgroundColor: 'rgba(255,255,255,0.18)' }}>
            {a ? (
              <View style={{ flex: 1, borderRadius: 30, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                <Grad colors={['#0883F7', '#FC5305']} angle={135} />
                <Text style={{ fontFamily: w[800], fontSize: 20, color: '#fff' }}>{initials(dp.name)}</Text>
              </View>
            ) : (
              <View style={{ flex: 1, borderRadius: 30, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.45)', backgroundColor: 'rgba(3,12,30,0.35)' }}>
                <Glyph name="user" size={26} color="#C4D4EE" sw={1.8} fill={0.18} />
              </View>
            )}
            <View style={{ position: 'absolute', right: 1, bottom: 1, width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: '#0B2A62', backgroundColor: tone[2] }} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: w[800], fontSize: 22, lineHeight: 27, letterSpacing: -0.4, color: '#FFFFFF' }}>{a ? dp.name || 'Your LoadBoot dispatcher' : 'Not assigned yet'}</Text>
              {a && dp.id_verified ? <Glyph name="shield" size={17} color="#6EE7B7" sw={2} fill={0.3} /> : null}
            </View>
            <Text numberOfLines={2} style={{ marginTop: 2, fontFamily: w[500], fontSize: 13, lineHeight: 18, color: '#C4D4EE' }}>{pre ? pre.role : 'LoadBoot dispatcher'}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: w[400], fontSize: 12, lineHeight: 17, color: '#9DB4D9' }}>
              {pre ? pre.since : [[dp.city, dp.country].filter(Boolean).join(', '), a.assigned_at ? 'since ' + when(a.assigned_at, { month: 'short', day: 'numeric' }) : ''].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>
        {hold ? (
          // bl_disp_0654: the hold card — the reason is the staff's own words from Carrier 360, shown exactly as written (web: .dx-hold)
          <View style={{ marginTop: 14, padding: 15, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(251,191,36,0.38)', backgroundColor: 'rgba(3,12,30,0.38)', overflow: 'hidden', boxShadow: '0px 18px 34px -24px rgba(245,158,11,0.7)' }}>
            <Grad colors={['rgba(245,158,11,0.16)', 'rgba(245,158,11,0)']} angle={160} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(245,158,11,0.22)' }}>
                <Glyph name="alert" size={21} color="#FDE68A" sw={2} fill={0.2} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.26, color: '#FCD34D' }}>ACCOUNT ON HOLD</Text>
                <Text style={{ marginTop: 2, fontFamily: w[800], fontSize: 16.5, lineHeight: 21, color: '#FFFFFF' }}>Dispatch is on hold for your account</Text>
                {hold.since ? <Text style={{ marginTop: 2, fontFamily: w[400], fontSize: 12, lineHeight: 16, color: '#9DB4D9' }}>{'Since ' + day(hold.since)}</Text> : null}
              </View>
            </View>
            {hold.reason ? (
              <View style={{ marginTop: 13, paddingVertical: 12, paddingRight: 13, paddingLeft: 14, borderRadius: 13, borderLeftWidth: 3, borderLeftColor: '#FBBF24', backgroundColor: 'rgba(3,12,30,0.5)' }}>
                <Text style={{ fontFamily: w[800], fontSize: 10, letterSpacing: 1.2, color: '#9DB4D9' }}>REASON FROM LOADBOOT</Text>
                <Text selectable style={{ marginTop: 5, fontFamily: w[600], fontSize: 14.5, lineHeight: 21, color: '#FFFFFF' }}>{hold.reason}</Text>
              </View>
            ) : null}
            <Text style={{ marginTop: 12, fontFamily: w[400], fontSize: 13, lineHeight: 19, color: '#C4D4EE' }}>No dispatcher is matched to your trucks while the hold is on. Message LoadBoot on WhatsApp to be activated again.</Text>
            <Pressable accessibilityRole="button" onPress={holdWa} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 13, paddingVertical: 13, paddingHorizontal: 10, borderRadius: 14, backgroundColor: '#16A34A', boxShadow: '0px 14px 26px -14px rgba(22,163,74,0.95)', opacity: pressed ? 0.88 : 1 })}>
              <Glyph name="chat" size={17} color="#fff" sw={2} fill={0.25} />
              <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 14.5, color: '#fff' }}>Activate on WhatsApp</Text>
            </Pressable>
            {waNum ? <Text style={{ marginTop: 8, textAlign: 'center', fontFamily: w[400], fontSize: 11.5, lineHeight: 15, color: '#9DB4D9' }}>{waPretty + ' · a person answers'}</Text> : null}
          </View>
        ) : pre ? (
          <View style={{ flexDirection: 'row', gap: 11, marginTop: 14, padding: 13, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.13)', backgroundColor: 'rgba(3,12,30,0.32)' }}>
            <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: tone[0] }}>
              <Glyph name={pre.tone === 'bad' ? 'alert' : pre.tone === 'off' ? 'shield' : 'clock'} size={18} color={tone[1]} sw={2} fill={0.2} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: w[800], fontSize: 15.5, lineHeight: 20, color: '#FFFFFF' }}>{pre.title}</Text>
              <Text style={{ marginTop: 3, fontFamily: w[400], fontSize: 13.4, lineHeight: 19.5, color: '#C4D4EE' }}>{pre.body}</Text>
            </View>
          </View>
        ) : null}
        {pre && pre.ctas.length ? <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>{pre.ctas.map(([l, t, m, ic]) => heroBtn(l, () => nav(t), m, ic))}</View> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 }}>
          {chips.map(([t, ok]) => (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 999, backgroundColor: ok ? 'rgba(52,211,153,0.14)' : 'rgba(255,255,255,0.09)' }}>
              {ok ? <Glyph name="check" size={11} color="#6EE7B7" sw={2.6} /> : null}
              <Text style={{ fontFamily: w[700], fontSize: 10.8, color: ok ? '#BBF7D0' : '#DCE8FB' }}>{t}</Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', marginTop: 14, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.13)', backgroundColor: 'rgba(3,12,30,0.32)', overflow: 'hidden' }}>
          {a ? (
            <>
              {num(String(perf ? perf.loads_total || 0 : 0), 'Loads booked', () => go('trips'), true)}
              {num(money(perf && perf.gross_month), 'Gross this month', () => go('finance'))}
              {num(perf && perf.avg_rpm ? '$' + Number(perf.avg_rpm).toFixed(2) : '—', 'Avg rate / mi', () => go('loads'))}
            </>
          ) : hold ? (
            <>
              {num('On hold', 'Dispatch', holdWa, true)}
              {num(hold.since ? when(hold.since, { month: 'short', day: 'numeric' }) : '—', 'Since', holdWa)}
              {num(readyPct + '%', 'Your setup', () => setSeg('setup'))}
            </>
          ) : (
            <>
              {overdue
                ? num(sla.delay && sla.delay.eta_days ? String(sla.delay.eta_days) : '—', 'New estimate · days', () => setSeg('home'), true)
                : approved
                  ? num(String(left == null ? slaDays : left), left === 1 ? 'Business day left' : 'Business days left', () => setSeg('home'), true)
                  : num(String(slaDays), 'Days after approval', () => setSeg('info'), true)}
              {approved ? num(sla.assign_by ? when(sla.assign_by, { month: 'short', day: 'numeric' }) : '—', overdue ? 'Was due' : 'Assigned by', () => setSeg('home')) : num(stageWord, 'Verification', () => nav(stage === 'info_needed' ? 'documents' : stage === 'rejected' ? 'support' : 'onboarding'))}
              {num(readyPct + '%', 'Your setup', () => setSeg('setup'))}
            </>
          )}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          {act('chat', 'WhatsApp', '#16A34A', () => (waDigits ? open('https://wa.me/' + waDigits + '?text=' + encodeURIComponent('Hi LoadBoot dispatch — ')) : toast('WhatsApp number not set yet.')))}
          {act('phone', 'Call', '#0883F7', () => (released && c.phone ? open('tel:' + c.phone) : lockedTip()), { locked: !(released && c.phone) })}
          {act('send', 'Message', '#FC5305', () => setSeg('chat'), { badge: unread, locked: !a })}
          {act('mail', 'E-mail', '#7C3AED', () => (released && c.email ? open('mailto:' + c.email) : lockedTip()), { locked: !(released && c.email) })}
        </View>
        {steps.every((st) => st[1]) ? null : stepper}
      </View>
    </TourTarget>
  );

  // ---------- one bar, five pages - the same before and after assignment ----------
  const segs: ['home' | 'chat' | 'setup' | 'calls' | 'info', string, string, number][] = [
    ['home', 'Overview', 'grid', 0],
    ['chat', 'Messages', 'chat', unread],
    ['setup', 'Setup', 'clipboard', hard.length],
    ['calls', 'Calls', 'phone', 0],
    ['info', a ? 'Safety' : 'About', a ? 'shield' : 'info', 0],
  ];
  const bar = (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', marginTop: 12, padding: 4, borderRadius: 20, borderWidth: 1, borderColor: line, backgroundColor: cardBg, boxShadow: a0.shadow }}>
      {segs.map(([k, label, ic, n]) => {
        const on = seg === k;
        return (
          <Pressable key={k} accessibilityRole="tab" accessibilityLabel={label + (n ? ', ' + n + ' new' : '')} accessibilityState={{ selected: on }} onPress={() => setSeg(k)} style={{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 8, borderRadius: 16, overflow: 'hidden' }}>
            {on ? <Grad colors={['#0883F7', '#1257C9']} angle={135} /> : null}
            <View>
              <Glyph name={ic} size={18} color={on ? '#fff' : ink3} sw={2} fill={on ? 0.3 : 0} />
              {n ? (
                <View style={{ position: 'absolute', top: -5, right: -11, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: k === 'setup' ? '#FC5305' : '#EF4444' }}>
                  <Text style={{ fontFamily: w[800], fontSize: 9.5, color: '#fff' }}>{String(n)}</Text>
                </View>
              ) : null}
            </View>
            <Text numberOfLines={1} style={{ fontFamily: on ? w[800] : w[600], fontSize: 10.8, color: on ? '#fff' : ink2 }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
  const gate2 = d.availability_gate;
  const posted = !!(gate2 && gate2.fresh);
  const home = (
    <>
      {overdue ? <DelayCard sla={sla} program={d.program} /> : null}
      {blockers}
      {head('Your desk today', 'tap to open')}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {jump('cal', posted ? '#16A34A' : '#FC5305', posted ? 'Posted' : 'Not posted', 'Availability', posted ? 'fresh · tap to update' : gate2 && gate2.last_label ? 'last posted ' + gate2.last_label : 'post so loads can be hunted', () => nav('availability'), { alert: !posted })}
        {a
          ? jump('chat', '#FC5305', unread ? unread + ' new' : perf && perf.reply_minutes_median != null ? Math.round(perf.reply_minutes_median) + ' min' : '—', unread ? 'Messages' : 'Reply time', unread ? 'open the shared thread' : 'median · open messages', () => setSeg('chat'), { alert: !!unread })
          : jump('shield', approved ? '#16A34A' : '#FC5305', stageWord, 'Verification', hold ? 'done · dispatch on hold' : approved ? 'done · dispatcher next' : 'tap to continue', () => nav(stage === 'info_needed' ? 'documents' : stage === 'rejected' ? 'support' : 'onboarding'), { alert: !approved })}
        {jump('clipboard', '#0883F7', readyPct + '%', 'Setup', readyDone + ' of ' + ready.length + ' done', () => setSeg('setup'), { pct: readyPct })}
        {a
          ? jump('phone', '#7C3AED', String(calls ? calls.count_30d || 0 : 0), 'Calls · 30 d', calls ? (calls.minutes_30d || 0) + ' min on the line' : 'open the call log', () => setSeg('calls'))
          : jump('chat', '#16A34A', 'WhatsApp', 'LoadBoot dispatch', 'a person answers', () => (waDigits ? open('https://wa.me/' + waDigits + '?text=' + encodeURIComponent('Hi LoadBoot dispatch — ')) : toast('WhatsApp number not set yet.')))}
        {jump('bolt', '#F59E0B', 'Offers', 'Load Board', 'loads for your trucks', () => go('loads'))}
        {jump('doc', '#0EA5E9', 'Packet', 'Documents', 'insurance · W-9', () => go('documents'))}
      </View>
      {manage}
    </>
  );
  const callsPage = callLog || (
    <ACard icon="phone" title="Call log" sub="Calls your dispatcher makes and takes for your trucks on the LoadBoot line">
      <Text style={{ fontFamily: w[400], fontSize: 13, lineHeight: 19, color: a0.rs }}>
        {a ? 'The call log opens once LoadBoot releases your dispatcher’s direct line (after the compliance check). Until then, WhatsApp and the shared thread work.' : 'The call log starts once your dispatcher is assigned and LoadBoot releases their direct line. Every broker and shipper call for your trucks will show here, with duration and outcome.'}
      </Text>
    </ACard>
  );
  // before assignment there is no thread yet: the Messages page says so and offers WhatsApp
  const chatPage = thread || (
    <ACard icon="chat" title="Shared thread" sub="You · your dispatcher · LoadBoot">
      <View style={{ alignItems: 'center', paddingVertical: 10, gap: 10 }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,131,247,0.14)' }}>
          <Glyph name="lock" size={22} color={link} sw={2} fill={0.2} />
        </View>
        <Text style={{ fontFamily: w[400], fontSize: 13.6, lineHeight: 20, color: a0.label, textAlign: 'center' }}>Your shared thread with your dispatcher opens the day they are assigned — you, your dispatcher and LoadBoot, in one place. Until then, WhatsApp LoadBoot dispatch: a person answers.</Text>
        {waDigits ? cta('main', 'WhatsApp LoadBoot', () => open('https://wa.me/' + waDigits + '?text=' + encodeURIComponent('Hi LoadBoot dispatch — ')), 'chat') : null}
      </View>
    </ACard>
  );
  return (
    <>
    <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={pulling} onRefresh={onPull} />} contentContainerStyle={{ paddingTop: 3, paddingHorizontal: 14, paddingBottom: 110 }}>
      {heroCard}
      {bar}
      {seg === 'home' ? home : null}
      {seg === 'chat' ? chatPage : null}
      {seg === 'setup' ? setup : null}
      {seg === 'calls' ? (
        <>
          {stats}
          {callsPage}
        </>
      ) : null}
      {seg === 'info' ? (
        <>
          {contact}
          {protect}
          {youGet}
          {how}
        </>
      ) : null}
    </ScrollView>
    {fullView}
    </>
  );
}

/** delayCard() — why the match is past the promised window (reason set in CC; an honest default otherwise) */
function DelayCard({ sla, program }: { sla: any; program: any }) {
  const { x } = useCp();
  const dl = sla.delay || {};
  const c = DELAY_COPY[dl.reason] || DELAY_COPY.working;
  const gold = x('gold', '#fcd34d');
  const esc = (program && program.escalation_email) || 'dispatch@loadboot.com';
  return (
    <View style={{ marginTop: 16, paddingVertical: 16, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(245,158,11,0.45)', backgroundColor: x('panel', 'rgba(10,19,34,0.55)'), gap: 14 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(245,158,11,0.16)' }}>
        <Glyph name="clock" size={22} color={gold} sw={2} />
      </View>
      <View>
        <Text style={{ marginBottom: 4, fontFamily: w[800], fontSize: 16, lineHeight: 21, color: x('ink', '#fff') }}>{c.title}</Text>
        <Text style={{ fontFamily: w[400], fontSize: 14.4, lineHeight: 22.3, color: x('ink', '#dfe9fb') }}>{c.body}</Text>
        <View style={{ marginTop: 10, gap: 6 }}>
          {c.why.map((r) => (
            <Text key={r[0]} style={{ fontFamily: w[400], fontSize: 13.44, lineHeight: 20, color: x('ink2', '#b9c8e2') }}>
              <Text style={{ fontFamily: w[700], color: gold }}>{r[0] + ': '}</Text>
              {r[1]}
            </Text>
          ))}
        </View>
        {dl.note ? (
          <View style={{ marginTop: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(245,158,11,0.4)', backgroundColor: 'rgba(245,158,11,0.08)' }}>
            <Text style={{ fontFamily: w[400], fontSize: 13.76, lineHeight: 20, color: x('gold', '#fde68a') }}>{'From LoadBoot dispatch: ' + dl.note}</Text>
          </View>
        ) : null}
        {dl.eta_days ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
            <Glyph name="cal" size={14} color={x('ink', '#fff')} sw={2} />
            <Text style={{ fontFamily: w[800], fontSize: 14.4, color: x('ink', '#fff') }}>{'We expect to match you within ' + dl.eta_days + ' business day' + (dl.eta_days === 1 ? '' : 's')}</Text>
          </View>
        ) : null}
        <Text style={{ marginTop: 8, fontFamily: w[400], fontSize: 12.16, lineHeight: 18.85, color: x('ink3', '#8ea2c3') }}>
          {'Questions? WhatsApp us or write to '}
          <Text onPress={() => Linking.openURL('mailto:' + esc).catch(() => {})} style={{ color: x('link', '#8ec5ff') }}>
            {esc}
          </Text>
          {' — a person answers the same day.'}
        </Text>
      </View>
    </View>
  );
}

/** .dd-ring — the readiness percentage beside the setup card's title */
function Ring({ pct }: { pct: number }) {
  const { x, dark } = useCp();
  const r = 23;
  const len = 2 * Math.PI * r;
  return (
    <View style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={52} height={52} style={{ position: 'absolute' }}>
        <Circle cx={26} cy={26} r={r} stroke={dark ? 'rgba(255,255,255,0.08)' : '#E4EBF4'} strokeWidth={6} fill="none" />
        <Circle cx={26} cy={26} r={r} stroke="#0883F7" strokeWidth={6} fill="none" strokeDasharray={`${(len * pct) / 100} ${len}`} transform="rotate(-90 26 26)" />
      </Svg>
      <Text style={{ fontFamily: w[800], fontSize: 12.48, color: x('ink', '#fff') }}>{pct + '%'}</Text>
    </View>
  );
}
