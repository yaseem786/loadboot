// Dashboard — a native copy of loadDashboard() in app/carrier/app.js (:3729).
// Same server calls, same order of cards, same words. Cards that live in sibling web
// modules (availability, COI trucks, phone verify, NOA upload, profile strength, break-even,
// dispatcher card, permission prompts) are in ./dash/.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import * as StoreReview from 'expo-store-review';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { alertToast } from '@/components/toast';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { BoxSvg, CardHead, CpBtn, CpCard, Grad, Icon, money, Pill, RowS, RowT, StatusPill } from '@/components/cp';
import { TourTarget } from '@/components/tour';
import { rpc, useCarrier } from '@/lib/carrier';
import { hydrate, peekRpc, rpcCached, warm } from '@/lib/rcache';
import { FadeIn, SkelCard } from '@/components/skeleton';
import { openFinanceOn } from '@/lib/finance';
import { AvailabilityCard } from '@/screens/dash/availability';
import { CoiBanner } from '@/screens/dash/coi-banner';
import { onPosted, openPostingForm, openQuickPost } from '@/screens/post-truck';
import { DispatcherCard } from '@/screens/dash/dispatcher-card';
import { BreakevenCard } from '@/screens/dash/economics';
import { NoaBanner } from '@/screens/dash/noa-banner';
import { PhoneVerifyCard } from '@/screens/dash/phone-verify';
import { onbJump, onboardingPct } from '@/lib/onboarding';
import { Prompts } from '@/screens/dash/prompts';
import { StrengthCard } from '@/screens/dash/strength';
import { tones, useCp, w } from '@/theme/cp';

type Data = { dash: any; comp: any; anns: any[]; invs: any[]; trips: any[]; rateables: any[] };
let cache: Data | null = null; // the last answer, so coming back to the tab draws at once

// Every read the dashboard's cards make. The first visit fetches them all together and reveals the page in one piece
// (a card no longer pops in on its own); later visits — and a cold start — draw from the kept answers at once and
// refresh quietly behind (lib/rcache).
const CARD_READS: [string, Record<string, unknown>?][] = [
  ['cc_pocket_get_profile'], ['pay_due_items', {}], ['cc_pocket_available_loads', { p_limit: 12, p_offset: 0 }], ['cc_pocket_field_suggestions', {}],
  ['cc_my_availability_status'], ['carrier_coi_trucks_banner'], ['carrier_dispatcher_desk', {}], ['cc_breakeven', { p_weekly_cost: null, p_rpm: null }],
  ['cc_prefs_profile_strength'], ['cc_my_payment_profile'], ['carrier_phone_status', {}],
];
/** the dashboard from the kept answers alone (null until there is one); trips to rate wait for the live read */
function fromKept(ok: boolean | undefined): Data | null {
  const dash = peekRpc('cc_carrier_dashboard');
  if (dash === undefined) return null;
  return { dash, comp: peekRpc('cc_pocket_compliance') ?? { requirements: [], mandatory_ok: ok }, anns: peekRpc('cc_pocket_announcements') ?? [], invs: peekRpc('cc_pocket_invoices', { p_limit: 50 }) ?? [], trips: peekRpc('cc_pocket_trips', { p_limit: 10 }) ?? [], rateables: [] };
}
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));

const soft = <T,>(pr: Promise<T>, fallback: T) => pr.catch(() => fallback);

async function fetchAll(complianceOk: boolean | undefined): Promise<Data> {
  const [dash, comp, anns, invs, trips, rate] = await Promise.all([
    soft(rpcCached('cc_carrier_dashboard'), null),
    soft(rpcCached('cc_pocket_compliance'), { requirements: [], mandatory_ok: complianceOk }),
    soft(rpcCached<any[]>('cc_pocket_announcements'), []),
    soft(rpcCached<any[]>('cc_pocket_invoices', { p_limit: 50 }), []),
    soft(rpcCached<any[]>('cc_pocket_trips', { p_limit: 10 }), []),
    soft(rpcCached<any[]>('cc_carrier_rateable_trips', { p_limit: 5 }), []),
  ]);
  const rateables: any[] = [];
  for (const r of rate || []) {
    const done = await AsyncStorage.getItem('lb:rated:' + r.trip_id).catch(() => null);
    if (!done) rateables.push(r);
  }
  return { dash, comp, anns: anns || [], invs: invs || [], trips: trips || [], rateables };
}

const havMi = (a: number, b: number, c: number, d: number) => {
  const R = 3958.8, r = Math.PI / 180;
  const x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

// lbNotifDest() in app.js :307 — which tab a notification is about
function notifDest(n: any, p: any) {
  const TABS = ['dashboard', 'health', 'loads', 'trips', 'profile', 'fleet', 'finance', 'documents', 'rates', 'notifications', 'account', 'reinstate', 'onboarding', 'support'];
  const key = String(n?.template_key || '').toLowerCase();
  if (/^trip\.|^tracking/.test(key)) return 'trips';
  if (/^dispatcher\.load\./.test(key)) return 'loads';
  if (p?.url && p.url.indexOf('#') >= 0) {
    const t0 = (p.url.split('#')[1] || '').replace(/^\//, '').split('/')[0];
    if (TABS.includes(t0)) return t0;
  }
  const txt = ((p?.title || '') + ' ' + (n?.template_key || '')).toLowerCase();
  if (/reinstat|plan of action|poa|paused|more information/.test(txt)) return 'reinstate';
  if (/document|coi|insurance|w-?9|agreement|authority|upload/.test(txt)) return 'documents';
  if (/offer|load board|request to book/.test(txt)) return 'loads';
  if (/trip|pickup|delivery|detention|pod/.test(txt)) return 'trips';
  if (/invoice|payment|settle|payout|bank/.test(txt)) return 'finance';
  if (/health|warning|violation|strike|score/.test(txt)) return 'health';
  if (/approved|welcome|booking/.test(txt)) return 'dashboard';
  return 'notifications';
}

const teamOf = (txt?: string) => {
  const m = /FROM:\s*([A-Z][A-Z &]*TEAM)/i.exec(txt || '');
  if (!m) return null;
  const t = m[1].toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
/** money owed to you / in flight, from pay_due_items (null until it answers) */
function owedOf(r: any): { amt: number; fly: number } | null {
  if (r === undefined) return null;
  const o = ((r && r.receivables) || []).filter((v: any) => v.transfer_status !== 'received' && v.kind !== 'platform_fee');
  const sum = (a: any[]) => a.reduce((t, v) => t + (Number(v.amount) || 0), 0);
  return { amt: sum(o.filter((v: any) => !v.transfer_status)), fly: sum(o.filter((v: any) => v.transfer_status === 'sent')) };
}
const dispPost = (l: any) => {
  const d = l && (l.dispatcher_post || (l.details && l.details.dispatcher_post));
  return d && typeof d === 'object' ? d : null;
};

export default function Dashboard() {
  const { ov, refreshUnread } = useCarrier();
  const [data, setData] = useState<Data | null>(() => cache ?? fromKept(ov.compliance_ok));
  const [pulling, setPulling] = useState(false);

  const load = useCallback(async () => {
    const d = await fetchAll(ov.compliance_ok);
    cache = d;
    setData(d);
  }, [ov.compliance_ok]);
  useEffect(() => {
    let alive = true;
    (async () => {
      await hydrate();
      const kept = cache ?? fromKept(ov.compliance_ok);
      if (kept && alive) setData((cur) => cur ?? kept);
      // the cards' reads go out with the main one; the first reveal waits for them (at most 2.5 s) so it lands whole
      const [d] = await Promise.all([fetchAll(ov.compliance_ok), Promise.race([warm(CARD_READS), nap(2500)])]);
      cache = d;
      if (alive) setData(d);
    })();
    return () => {
      alive = false;
    };
  }, [ov.compliance_ok]);
  useEffect(() => onPosted(() => { load(); }), [load]); // a post made from the form redraws the dashboard

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 14, paddingBottom: 24, gap: 14 }}
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          tintColor="#0883F7"
          colors={['#0883F7']}
          onRefresh={async () => {
            setPulling(true);
            await load();
            refreshUnread();
            setPulling(false);
          }}
        />
      }>
      {data ? (
        <FadeIn style={{ gap: 14 }}>
          <Body d={data} reload={load} />
        </FadeIn>
      ) : (
        <>
          <SkelCard lines={1} tall={64} />
          <SkelCard lines={2} />
          <SkelCard lines={2} />
          <SkelCard lines={3} tall={90} />
        </>
      )}
    </ScrollView>
  );
}

function Body({ d: all, reload }: { d: Data; reload: () => unknown }) {
  const { p, x } = useCp();
  const { ov, go } = useCarrier();
  const TONE = tones(x);
  const toneOf = (t?: string) => TONE[t || ''] || TONE.info;
  const { comp, anns, invs } = all;
  const d = all.dash || {};
  const k = d.kpis || {};
  const acct = d.account || {};
  const reqs: any[] = (comp && comp.requirements) || [];

  // ---- lazy extras, each one its own request like the web ----
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});
  const [profile, setProfile] = useState<any>(() => {
    const v = peekRpc('cc_pocket_get_profile');
    return v === undefined ? undefined : v || {};
  });
  const [owed, setOwed] = useState<{ amt: number; fly: number } | null>(() => owedOf(peekRpc('pay_due_items', {})));
  const [dispLoads, setDispLoads] = useState<any[]>(() => (peekRpc<any[]>('cc_pocket_available_loads', { p_limit: 12, p_offset: 0 }) || []).filter(dispPost));
  const [sugs, setSugs] = useState<any[]>(() => (peekRpc('cc_pocket_field_suggestions', {}) || {}).rows || []);
  const [readIds, setReadIds] = useState<string[]>([]);
  // the "approved" card is a one-glance notice: once closed with × it stays closed on this phone
  const approvedKey = 'lb:approved:seen:' + (ov.org_id || '');
  const [approvedSeen, setApprovedSeen] = useState<boolean | undefined>(undefined);
  const [tourOver, setTourOver] = useState(false);

  const gapsAll: any[] = Array.isArray(d.setup_gaps) ? d.setup_gaps : [];
  const isExp = (g: any) => /^doc_expiring:/.test(String(g.key || ''));
  const expGaps = gapsAll.filter((g) => isExp(g) && !dismissed[g.key]);
  const gaps = gapsAll.filter((g) => !isExp(g));

  useEffect(() => {
    let alive = true;
    // "expires in N days" reminders hidden with × stay hidden for 2 days
    Promise.all(gapsAll.filter(isExp).map(async (g) => [g.key, Number(await AsyncStorage.getItem('lb:dismiss:' + g.key).catch(() => 0)) || 0] as const)).then((rows) => {
      if (alive) setDismissed(Object.fromEntries(rows.map(([key, t]) => [key, t > 0 && Date.now() - t < 2 * 86400000])));
    });
    // the profile question sheet must not open over the guided tour (app.js :4167)
    AsyncStorage.getItem('lb_tour.carrier.v1').then((v) => {
      let s = '';
      try {
        s = (v && JSON.parse(v).status) || '';
      } catch {}
      if (alive) setTourOver(s === 'done' || s === 'skipped');
    }, () => {});
    AsyncStorage.getItem(approvedKey).then((v) => alive && setApprovedSeen(!!v), () => alive && setApprovedSeen(false));
    rpcCached('cc_pocket_get_profile').then((v) => alive && setProfile(v || {}), () => alive && setProfile((cur: any) => (cur === undefined ? null : cur)));
    rpcCached<any>('pay_due_items', {})
      .then((r) => alive && setOwed(owedOf(r)))
      .catch(() => {});
    rpcCached<any[]>('cc_pocket_available_loads', { p_limit: 12, p_offset: 0 }).then((rows) => alive && setDispLoads((rows || []).filter(dispPost)), () => {});
    rpcCached<any>('cc_pocket_field_suggestions', {}).then((r) => alive && setSugs((r && r.rows) || []), () => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all]);

  // ---- which status hero shows (same order of precedence as the web) ----
  const obDone = !!acct.onboarding_complete;
  const obStage = String(acct.onboarding_stage || ov.onboarding_stage || '').toLowerCase();
  const obSubmitted = ['submitted', 'in_review', 'review', 'compliance_check', 'changes_requested'].includes(obStage);
  const rejReqs = reqs.filter((r) => r.mandatory && ['rejected', 'expired'].includes(String(r.status || '').toLowerCase()));
  const compOk = comp && typeof comp.mandatory_ok === 'boolean' ? comp.mandatory_ok : ov.compliance_ok;
  const ap = ov.appeal_open || null;
  const paused = ov.account_status === 'paused';
  const danger = x('danger', '#f87171'), gold = x('gold', '#fbbf24'), okc = x('ok', '#34d399');
  const prog = onboardingPct(profile, comp);

  let hero: ReactNode = null;
  if (paused)
    hero = (
      <Hero border="rgba(239,68,68,0.45)" circle={['rgba(239,68,68,0.15)', '⏸']} titleColor={danger} title={'Account paused — ' + (ov.pause_scope === 'booking' ? 'booking is blocked' : 'all services blocked')}
        sub={[ov.pause_reason ? 'Reason: ' + ov.pause_reason : 'LoadBoot has paused your account.', 'Resolve the issue above and contact dispatch — accounts are reinstated the moment the issue is fixed.']}>
        <CpBtn title="Request reinstatement →" onPress={() => go('reinstate')} />
      </Hero>
    );
  else if (obStage === 'rejected' && !rejReqs.length)
    hero = (
      <Hero border="rgba(239,68,68,0.45)" circle={['rgba(239,68,68,0.15)', '⛔']} titleColor={danger} title="Account access revoked — booking is locked"
        sub={['LoadBoot review has revoked your approval. Check your notifications for the reason — fix what was cited, or talk to support to get reinstated.']}>
        <CpBtn title="🎧 Contact support" onPress={() => go('support')} />
        <CpBtn ghost title="Review my account" onPress={() => go('account')} />
      </Hero>
    );
  else if (ap && ap.status === 'more_info')
    hero = (
      <Hero border="rgba(217,119,6,0.45)" circle={['rgba(217,119,6,0.15)', '↩']} titleColor={gold} title={(teamOf(ap.staff_note) || 'Reviewer') + ' replied — more information required'}
        sub={[ap.staff_note ? '“' + String(ap.staff_note).slice(0, 120) + '”' : 'Open your request to see exactly what is missing, then submit again.']}>
        <CpBtn title="Reply now →" onPress={() => go('reinstate')} />
        <CpBtn ghost title="💬 Conversation & status" onPress={() => go('reinstate')} />
      </Hero>
    );
  else if (ov.poa_required)
    hero = (
      <Hero border="rgba(217,119,6,0.45)" circle={['rgba(217,119,6,0.15)', '📋']} titleColor={gold} title={'Plan of action required — ' + (ov.poa_required.factor || 'account health')}
        sub={['LoadBoot review has demanded a written answer. Your account stays flagged until you respond.']}>
        <CpBtn title="Answer now →" onPress={() => go('reinstate')} />
        {ap && (ap.status === 'submitted' || ap.status === 'in_review') ? <CpBtn ghost title="⏳ Track submitted request" onPress={() => go('reinstate')} /> : null}
      </Hero>
    );
  else if (ap && (ap.status === 'submitted' || ap.status === 'in_review'))
    hero = (
      <Hero border="rgba(8,131,247,0.4)" circle={['rgba(8,131,247,0.14)', '⏳']} title={(ap.kind === 'health_poa' ? 'Plan of action' : 'Reinstatement request') + ' — ' + (ap.status === 'in_review' ? 'being reviewed right now' : 'submitted, under review')}
        sub={['Sent ' + (ap.at ? new Date(ap.at).toLocaleString() : '') + ' · decision within 24 hours · you’ll be notified here + by email.']}>
        <CpBtn ghost title="Track request →" onPress={() => go('reinstate')} />
      </Hero>
    );
  else if (rejReqs.length)
    hero = (
      <Hero border="rgba(239,68,68,0.45)" tint="rgba(239,68,68,0.08)" circle={['rgba(239,68,68,0.14)', '⚠']} circleInk={danger} title={rejReqs.length + ' document(s) need your action'}
        sub={[rejReqs.map((r) => r.name + (r.note ? ' — ' + (String(r.note).length > 96 ? String(r.note).slice(0, 96).replace(/\s+\S*$/, '') + '…' : String(r.note)) : '')).join('  ·  ')]}>
        <CpBtn title="Fix now →" fill={['#DC2626', '#F87171']} onPress={() => (onbJump(4), go('onboarding'))} />
      </Hero>
    );
  else if (obDone && compOk)
    hero = approvedSeen === false ? (
      <Approved
        onGo={() => go('loads')}
        onClose={() => {
          AsyncStorage.setItem(approvedKey, '1').catch(() => {});
          setApprovedSeen(true);
        }}
      />
    ) : null;
  else if (compOk && obSubmitted)
    hero = (
      <Hero border="rgba(59,157,255,0.35)" circle={['rgba(59,157,255,0.14)', '🔎']} title="Documents verified ✓ — final approval in progress"
        sub={['Every document passed review. Our team gives the final sign-off — you’ll be notified the moment booking unlocks.']}>
        <CpBtn ghost title="View status" onPress={() => go('account')} />
      </Hero>
    );
  else if (obDone) hero = null;
  else if (obSubmitted)
    hero = (
      <Hero border="rgba(52,211,153,0.3)" circle={['rgba(52,211,153,0.14)', '✓']} circleInk={okc} glow="rgba(52,211,153,0.5)" title="Profile submitted — under review"
        sub={['Our team is verifying your details and documents. You’ll get a notification the moment you’re approved and booking unlocks.']}>
        <CpBtn ghost title="View status" onPress={() => go('account')} />
      </Hero>
    );
  else
    hero = (
      <Hero border="rgba(59,157,255,0.28)" ring={profile === undefined ? '…' : profile === null ? 0 : prog.pct} title="Submit your profile to get loads" sub={['Enter your DOT — we auto-fill from FMCSA. ~5 minutes.']}>
        <CpBtn
          title={profile === undefined || profile === null ? 'Submit Your Profile →' : prog.started ? 'Resume onboarding →' : 'Start onboarding →'}
          fill={['#0883F7', '#3B9DFF']}
          shadow="0px 10px 26px -10px rgba(8,131,247,0.65)"
          onPress={() => go('onboarding')}
        />
      </Hero>
    );

  const dueAmt = invs.filter((i) => i.status === 'sent').reduce((a, i) => a + (Number(i.fee) || 0), 0);
  const paidAmt = invs.filter((i) => i.status === 'paid').reduce((a, i) => a + (Number(i.fee) || 0), 0);
  const activeTrip = all.trips.find((t) => ['planned', 'dispatched', 'in_transit'].includes(String(t.status || '')));

  const openDocs = () => {
    if (obDone) return go('documents');
    onbJump(4); // the onboarding Documents step (sessionStorage lb:onb:jump on the web)
    go('onboarding');
  };
  const gapGo = (g: any) => {
    const r = String(g.route || '/account').replace(/^\//, '').split('/')[0];
    const isDocs = r === 'documents' || g.key === 'compliance' || /^doc(_expiring)?:/.test(String(g.key || ''));
    const isOnb = /onboard/i.test(String(g.label || '') + String(g.key || ''));
    if (isDocs) return openDocs();
    if (isOnb) {
      if (((comp && comp.requirements) || []).some((r: any) => ['rejected', 'expired'].includes(String(r.status || '').toLowerCase()))) onbJump(4);
      return go('onboarding');
    }
    go(r);
  };

  const nd = d.notifications || {};
  const notes: any[] = (Array.isArray(nd.recent) ? nd.recent : []).filter((n: any) => !n.read_at && !readIds.includes(n.id));
  const unread = nd.unread || 0;
  const markRead = async (id: string) => {
    try {
      await rpc('cc_pocket_mark_notification_read', { p_id: id });
    } catch {
      await rpc('cc_mark_my_notification', { p_id: id });
    }
  };
  const trips: any[] = Array.isArray(d.active_trips) ? d.active_trips : [];
  const feeSeries = invs.slice(0, 12).reverse().map((i) => Number(i.fee) || 0);
  const pending = sugs.filter((v) => v.status === 'pending');
  const decide = async (s: any, ok: boolean) => {
    try {
      const r = await rpc<any>('cc_pocket_field_suggestion_decide', { p_id: s.id, p_accept: ok });
      if (!r || r.error) throw new Error((r && (r.message || r.error)) || 'failed');
      setSugs((rows) => rows.map((v) => (v.id === s.id ? { ...v, status: ok ? 'accepted' : 'rejected' } : v)));
    } catch (e) {
      alertToast((e as Error)?.message || 'Could not save.');
    }
  };

  return (
    <>
      {activeTrip ? <TripHero t={activeTrip} /> : null}
      {all.rateables.length ? <RateCard key={all.rateables[0].trip_id} r={all.rateables[0]} /> : null}
      {hero}
      <NoaBanner />
      <CoiBanner openAvail={() => openQuickPost('empty')} />

      {expGaps.map((g) => (
        <View key={g.key} style={[st.banner, { backgroundColor: p.banner.amber[0] }]}>
          <Text style={[st.bannerT, { color: p.banner.amber[1] }]}>⏳</Text>
          <Text onPress={openDocs} style={[st.bannerT, { flex: 1, color: p.banner.amber[1] }]}>
            {g.label}
          </Text>
          <Text
            accessibilityRole="button"
            accessibilityLabel="Hide this reminder for 2 days"
            onPress={() => {
              AsyncStorage.setItem('lb:dismiss:' + g.key, String(Date.now())).catch(() => {});
              setDismissed((v) => ({ ...v, [g.key]: true }));
            }}
            style={{ fontSize: 20, lineHeight: 20, color: p.banner.amber[1], paddingHorizontal: 4 }}>
            ×
          </Text>
        </View>
      ))}
      {obDone && comp && comp.mandatory_ok === false ? (
        <Banner tone="red" onPress={() => go('documents')} lead={<Icon name="alert" size={15} color={p.banner.red[1]} />} text="Please verify your compliance documents" />
      ) : null}
      {dueAmt > 0 ? <Banner tone="amber" onPress={() => go('finance')} lead="ℹ" text={money(dueAmt) + ' in dispatch fees due — pays off in Finance, clears when LoadBoot confirms your receipt'} /> : null}
      {owed && (owed.amt > 0 || owed.fly > 0) ? (
        <Pressable onPress={() => (openFinanceOn('in'), go('finance'))} style={[st.banner, { backgroundColor: 'rgba(34,197,94,0.12)', borderWidth: 1, borderColor: 'rgba(34,197,94,0.35)' }]}>
          <Icon name="inbox" size={15} color={x('ok', '#4ade80')} />
          <Text style={[st.bannerT, { flex: 1, color: x('ok', '#4ade80') }]}>
            {(owed.amt > 0 ? money(owed.amt) + ' owed to you by brokers' : '') + (owed.amt > 0 && owed.fly > 0 ? ' · ' : '') + (owed.fly > 0 ? money(owed.fly) + ' on the way — tap ✓ Received when it lands' : '')}
          </Text>
          <Text style={[st.bannerT, { fontFamily: w[800], color: x('ok', '#4ade80') }]}>›</Text>
        </Pressable>
      ) : null}
      <PhoneVerifyCard />

      {dispLoads.length ? (
        <CpCard onPress={() => go('loads')} style={{ borderLeftWidth: 4, borderLeftColor: '#FC5305', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <RowT>{'📋 ' + dispLoads.length + ' load' + (dispLoads.length === 1 ? '' : 's') + ' from your dispatcher ' + (String(dispPost(dispLoads[0]).dispatcher_name || '').trim().split(/\s+/)[0] || 'your dispatcher') + ' waiting'}</RowT>
            <RowS>
              {dispLoads.slice(0, 2).map((l) => (l.origin || '') + ' → ' + (l.destination || '') + ' · ' + money(l.rate)).join('  |  ') + (dispLoads.length > 2 ? '  |  +' + (dispLoads.length - 2) + ' more' : '') + ' — decide before they expire.'}
            </RowS>
          </View>
          <CpBtn size="sm" title="Open the board →" fill={['#FC5305']} onPress={() => go('loads')} style={{ marginTop: 10 }} />
        </CpCard>
      ) : null}

      <TourTarget id="dash-kpis" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        <StatTile label="Active trips" value={String(k.active_trips ?? ov.trips_active ?? 0)} icon="trips" tone="blue" onPress={() => go('trips')} />
        <StatTile label="Offers for you" value={String(k.open_offers ?? 0)} icon="docs" tone="violet" onPress={() => go('loads')} />
        <StatTile label="Delivered this week" value={String(k.delivered_this_week ?? 0)} icon="dash" tone="green" onPress={() => go('trips')} />
        <StatTile label="Revenue this week" value={money(k.revenue_this_week ?? 0)} icon="finance" tone="amber" onPress={() => go('finance')} />
      </TourTarget>

      <AvailabilityCard onChanged={reload} onPost={(k) => openPostingForm(null, k || 'empty')} />

      <CpCard onPress={() => go('account')} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View>
          <RowT>Account status</RowT>
          <RowS>Verification & onboarding - tap to review</RowS>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <StatusPill status={acct.onboarding_stage || ov.onboarding_stage || 'pending'} />
          <Pill label={ov.compliance_ok ? 'Compliant' : 'Docs needed'} tone={ov.compliance_ok ? 'green' : 'amber'} />
          <CpBtn size="sm" title="Review" onPress={() => go('account')} />
        </View>
      </CpCard>

      {gaps.length ? (
        <CpCard tour="dash-setup">
          <CardHead title="Complete your setup" sub={acct.onboarding_complete ? 'Almost there' : 'Action needed'} />
          {gaps.map((g, i) => {
            const t = toneOf(g.tone);
            return (
              <Pressable key={g.key || i} onPress={() => gapGo(g)} style={[st.rowbtn, { borderLeftColor: t.c, backgroundColor: t.bg }]}>
                <Text style={{ flex: 1, fontFamily: w[600], fontSize: 14.4, lineHeight: 20, color: p.ink }}>
                  <Text style={{ fontFamily: w[700], color: t.c }}>{t.label}</Text>
                  {'  ' + g.label}
                </Text>
                <Text style={{ fontFamily: w[700], fontSize: 17.6, color: t.c }}>›</Text>
              </Pressable>
            );
          })}
        </CpCard>
      ) : null}

      {pending.length ? (
        <CpCard>
          <CardHead title="Your dispatcher suggests" sub={pending.length + ' change' + (pending.length > 1 ? 's' : '') + ' waiting for your OK — nothing changes until you accept'} />
          <View style={{ gap: 8 }}>
            {pending.map((s) => (
              <View key={s.id} style={{ borderLeftWidth: 4, borderLeftColor: '#3B9DFF', paddingLeft: 10, borderRadius: 8, paddingVertical: 11, gap: 6 }}>
                <RowT>{(s.label || s.field) + (s.unit_no ? ' (unit ' + s.unit_no + ')' : '') + ': ' + s.old_text + ' → ' + s.new_text}</RowT>
                <RowS>{(s.reason ? '“' + s.reason + '”' : '') + (s.suggested_by_name ? ' — ' + s.suggested_by_name : '') + (s.source === 'call_ai' ? ' · from your call' : '')}</RowS>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <CpBtn size="sm" title="Accept" onPress={() => decide(s, true)} />
                  <CpBtn size="sm" ghost title="Keep mine" onPress={() => decide(s, false)} />
                </View>
              </View>
            ))}
          </View>
        </CpCard>
      ) : null}

      <StrengthCard reloadKey={all} autoAsk={tourOver} />
      <BreakevenCard reloadKey={all} />
      <DispatcherCard reloadKey={all} />
      <Prompts />
      {anns.map((a, i) => {
        const [bg, edge] = p.ann[a.kind] || p.ann.info;
        return (
          <View key={i} style={{ backgroundColor: bg, borderLeftWidth: 5, borderLeftColor: edge, borderRadius: 13, paddingVertical: 13, paddingHorizontal: 16 }}>
            <Text style={{ fontFamily: w[800], fontSize: 15.36, lineHeight: 23.8, color: p.ink }}>{a.title}</Text>
            {a.body ? <Text style={{ fontFamily: w[400], fontSize: 13.6, lineHeight: 21.08, color: p.annBody, marginTop: 3 }}>{a.body}</Text> : null}
          </View>
        );
      })}

      <View style={{ gap: 16 }}>
        <CpCard>
          <CardHead title="Notifications" sub={unread ? unread + ' unread' : 'All caught up'} onViewAll={() => go('notifications')} />
          {notes.length ? (
            <View>
              {notes.slice(0, 3).map((n) => {
                const pl = n.payload || {};
                const t = toneOf(pl.tone);
                return (
                  <Pressable
                    key={n.id}
                    onPress={() => {
                      markRead(n.id).catch(() => {});
                      go(notifDest(n, pl));
                    }}
                    style={[st.row, { borderLeftWidth: 4, borderLeftColor: t.c, paddingLeft: 10, backgroundColor: t.bg }]}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.c, marginRight: 6 }} />
                        <RowT style={{ flex: 1 }}>{pl.title || n.template_key || 'Notification'}</RowT>
                      </View>
                      {pl.body ? <RowS>{pl.body}</RowS> : null}
                    </View>
                    <CpBtn
                      size="sm"
                      ghost
                      title="Mark read"
                      onPress={() =>
                        markRead(n.id).then(
                          () => setReadIds((v) => [...v, n.id]),
                          (e: Error) => alertToast(e?.message || 'Could not mark read — check connection.'),
                        )
                      }
                    />
                  </Pressable>
                );
              })}
              {notes.length > 3 ? <CpBtn size="sm" ghost title={Math.max(unread || 0, notes.length) - 3 + ' more unread → Alerts'} onPress={() => go('notifications')} style={{ marginTop: 8 }} /> : null}
            </View>
          ) : (
            <Muted>All caught up — older notifications are under “View all”.</Muted>
          )}
        </CpCard>

        <CpCard>
          <CardHead title="Active trips" sub={trips.length ? trips.length + ' moving' : 'None active'} onViewAll={() => go('trips')} />
          {trips.length ? (
            trips.slice(0, 6).map((t, i) => (
              <View key={i} style={[st.row, i < Math.min(trips.length, 6) - 1 && { borderBottomWidth: 1, borderBottomColor: p.line }]}>
                <View style={{ flex: 1 }}>
                  <RowT>{(t.origin || '—') + ' → ' + (t.destination || '—')}</RowT>
                  <RowS>{[t.miles ? t.miles + ' mi' : null, t.rate ? money(t.rate) : null].filter(Boolean).join(' · ')}</RowS>
                </View>
                <StatusPill status={t.status} />
              </View>
            ))
          ) : (
            <Muted>No active trips. Browse available loads to book.</Muted>
          )}
        </CpCard>

        <CpCard>
          <CardHead title="Dispatch fees" sub="Recent invoices" onViewAll={() => go('finance')} />
          {feeSeries.length ? <MiniBars data={feeSeries} to={x('link', '#93c5fd')} /> : <Muted>No invoices yet.</Muted>}
          <View style={{ flexDirection: 'row', gap: 18, marginTop: 10 }}>
            {(
              [
                ['Due ', dueAmt],
                ['Paid ', paidAmt],
              ] as [string, number][]
            ).map(([l, v]) => (
              <Text key={l} style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 20.34, color: p.sub }}>
                {l}
                <Text style={{ fontFamily: w[700], color: p.strong }}>{money(v)}</Text>
              </Text>
            ))}
          </View>
        </CpCard>
      </View>
    </>
  );
}

function Muted({ children }: { children: ReactNode }) {
  const { p } = useCp();
  return <Text style={{ fontFamily: w[400], fontSize: 14.4, lineHeight: 22.3, color: p.ink2, textAlign: 'center', padding: 26 }}>{children}</Text>;
}

/** .cpx-banner amber / red */
function Banner({ tone, lead, text, onPress }: { tone: 'amber' | 'red'; lead: ReactNode; text: string; onPress: () => void }) {
  const { p } = useCp();
  const [bg, fg] = p.banner[tone];
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[st.banner, { backgroundColor: bg }]}>
      {typeof lead === 'string' ? <Text style={[st.bannerT, { color: fg }]}>{lead}</Text> : lead}
      <Text style={[st.bannerT, { flex: 1, color: fg }]}>{text}</Text>
      <Text style={[st.bannerT, { fontFamily: w[800], color: fg }]}>›</Text>
    </Pressable>
  );
}

/** statTile() — icon box, big value, label */
function StatTile({ label, value, icon, tone, onPress }: { label: string; value: string; icon: string; tone: string; onPress: () => void }) {
  const { p } = useCp();
  const [bg, fg] = p.statIc[tone];
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label + ' ' + value} style={[st.stat, { borderColor: p.statLine }]}>
      <Grad colors={p.stat} />
      <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={20} color={fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 20, lineHeight: 22, color: p.strong, marginRight: -12 }}>
          {value}
        </Text>
        <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 18, color: p.sub, marginTop: 2 }}>{label}</Text>
      </View>
    </Pressable>
  );
}

/** the one status card at the top: round badge (or the % ring), title, explanation, button(s) */
/**
 * "Approved — booking is unlocked". Native-only polish asked for by the owner (3 Dec 2026): a compact
 * card with a × so the carrier can put it away after one look (the web card has no close).
 */
function Approved({ onGo, onClose }: { onGo: () => void; onClose: () => void }) {
  const { p, x, dark } = useCp();
  const ok = x('ok', '#34d399');
  return (
    <CpCard style={{ borderColor: 'rgba(52,211,153,0.45)', padding: 16 }}>
      <Grad colors={[dark ? 'rgba(52,211,153,0.14)' : 'rgba(52,211,153,0.16)', 'rgba(52,211,153,0)']} angle={135} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 8px 20px -8px rgba(22,163,74,0.7)' }}>
          <Grad colors={['#16A34A', '#34D399']} angle={135} />
          <Icon name="check" size={22} color="#FFFFFF" sw={2.6} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.1, color: ok }}>ACCOUNT APPROVED</Text>
          <RowT style={{ fontSize: 16.5, lineHeight: 23 }}>Booking is unlocked</RowT>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={onClose}
          style={({ pressed }) => ({ width: 30, height: 30, borderRadius: 15, alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? 'rgba(52,211,153,0.28)' : 'rgba(52,211,153,0.14)' })}>
          <Text style={{ fontFamily: w[700], fontSize: 18, lineHeight: 20, color: p.ink2 }}>×</Text>
        </Pressable>
      </View>
      <RowS style={{ marginTop: 10 }}>Your documents are verified and your account is live. Direct broker requests and the load board are open for you.</RowS>
      <CpBtn title="Start booking loads →" fill={['#16A34A', '#34D399']} shadow="0px 10px 22px -10px rgba(22,163,74,0.7)" onPress={onGo} style={{ marginTop: 14, alignSelf: 'stretch' }} />
    </CpCard>
  );
}

function Hero(props: { border: string; tint?: string; circle?: [string, string]; circleInk?: string; glow?: string; ring?: number | string; title: string; titleColor?: string; sub: string[]; children: ReactNode }) {
  const { p, x } = useCp();
  const pct = typeof props.ring === 'number' ? props.ring : 0;
  const C = 2 * Math.PI * 29;
  return (
    <CpCard style={{ borderColor: props.border, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 18 }}>
      {props.tint ? <Grad colors={[props.tint, 'rgba(0,0,0,0)']} angle={135} /> : null}
      {props.ring !== undefined ? (
        <View style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center', borderRadius: 32, boxShadow: '0px 0px 26px -6px rgba(8,131,247,0.55)' }}>
          <Svg width={64} height={64} style={StyleSheet.absoluteFill}>
            <Circle cx={32} cy={32} r={29} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={6} />
            <Circle cx={32} cy={32} r={29} fill="none" stroke="#0883F7" strokeWidth={6} strokeDasharray={`${(pct / 100) * C} ${C}`} transform="rotate(-90 32 32)" />
          </Svg>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: x('field', '#111c31'), alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: w[800], fontSize: 13, color: p.ink }}>{typeof props.ring === 'number' ? props.ring + '%' : props.ring}</Text>
          </View>
        </View>
      ) : props.circle ? (
        <View style={[{ width: 64, height: 64, borderRadius: 32, backgroundColor: props.circle[0], alignItems: 'center', justifyContent: 'center' }, props.glow ? { boxShadow: `0px 0px 26px -8px ${props.glow}` } : null]}>
          <Text style={{ fontFamily: w[800], fontSize: 26, color: props.circleInk ?? p.ink }}>{props.circle[1]}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 220 }}>
        <RowT style={[{ fontSize: 17.28, lineHeight: 26.8 }, props.titleColor ? { color: props.titleColor } : null]}>{props.title}</RowT>
        {props.sub.map((t, i) => (
          <RowS key={i} style={i ? { marginTop: 4 } : null}>
            {t}
          </RowS>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{props.children}</View>
    </CpCard>
  );
}

/** the navy "ACTIVE TRIP" card with the pickup countdown */
function TripHero({ t }: { t: any }) {
  const inTr = t.status === 'in_transit';
  const stTxt = inTr ? '🛰 ON THE ROAD — tracking live' : t.status === 'dispatched' ? '📭 At pickup — check in / load' : '▶ Booked — ready to start';
  const [now, setNow] = useState(() => Date.now());
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const counting = t.status === 'planned' && !!t.scheduled_pickup;

  useEffect(() => {
    if (!counting) return;
    const id = setInterval(() => setNow(Date.now()), 30000);
    // the "leave by" hint needs where the truck is; only if location is already allowed (never asks here)
    Location.getForegroundPermissionsAsync()
      .then((pm) => (pm.granted ? Location.getLastKnownPositionAsync() : null))
      .then((l) => l && setPos({ lat: l.coords.latitude, lng: l.coords.longitude }))
      .catch(() => {});
    return () => clearInterval(id);
  }, [counting]);

  let cnt = '';
  let cntDanger = false;
  if (counting) {
    const due = new Date(t.scheduled_pickup).getTime();
    const ms = due - now;
    if (ms <= 0) {
      cnt = '⚠ PICKUP OVERDUE — roll now';
      cntDanger = true;
    } else {
      const hh = Math.floor(ms / 3600000), mm = Math.floor((ms % 3600000) / 60000);
      cnt = '⏱ Pickup in ' + (hh > 0 ? hh + 'h ' : '') + mm + 'm · due ' + new Date(due).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
      if (pos && t.pickup_lat != null && t.pickup_lng != null) {
        const dh = havMi(pos.lat, pos.lng, t.pickup_lat, t.pickup_lng) * 1.2;
        const leaveAt = due - (dh / 52) * 3600000 - 20 * 60000; // 20 min buffer
        const hrs = Math.round((dh / 52) * 10) / 10;
        if (now >= leaveAt) {
          cnt += '  ·  🔴 ROLL NOW — ~' + hrs + 'h drive (' + Math.round(dh) + ' mi), leave immediately to make it';
          cntDanger = true;
        } else cnt += '  ·  🚛 leave by ' + new Date(leaveAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + ' (~' + hrs + 'h drive · ' + Math.round(dh) + ' mi)';
      }
    }
  }
  // The web sends this to the Load Board tab, where its trip panel lives; here the native trip map already exists.
  const open = () => router.push({ pathname: '/trip-map', params: { id: t.id } });

  return (
    <Pressable onPress={open} style={st.trip}>
      <BoxSvg>
        <Defs>
          <LinearGradient id="th" x1="0" y1="0.25" x2="1" y2="0.75">
            <Stop offset="0" stopColor="#0b1a33" />
            <Stop offset="0.55" stopColor="#10305e" />
            <Stop offset="1" stopColor="#0883F7" />
          </LinearGradient>
          <RadialGradient id="tg" cx="85%" cy="-20%" rx="180%" ry="120%" gradientUnits="objectBoundingBox">
            <Stop offset="0" stopColor="#FC5305" stopOpacity={0.25} />
            <Stop offset="0.6" stopColor="#FC5305" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#th)" />
        <Rect width="100%" height="100%" fill="url(#tg)" />
      </BoxSvg>
      <View style={st.tripChip}>
        <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: inTr ? 'rgba(34,197,94,0.25)' : 'rgba(252,83,5,0.25)', alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: inTr ? '#22C55E' : '#FC5305' }} />
        </View>
        <Text style={{ flexShrink: 1, fontFamily: w[800], fontSize: 11.2, letterSpacing: 0.67, color: '#FFFFFF' }}>{'ACTIVE TRIP · ' + stTxt}</Text>
      </View>
      <Text style={{ fontFamily: w[800], fontSize: 17.92, lineHeight: 27.8, color: '#FFFFFF', marginTop: 9 }}>{(t.origin || '—') + ' → ' + (t.destination || '—')}</Text>
      <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: '#BCD3F2', marginTop: 3 }}>
        {[t.rate ? '$' + Number(t.rate).toLocaleString('en-US') : null, t.miles ? Number(t.miles).toLocaleString('en-US') + ' mi' : null].filter(Boolean).join(' · ')}
      </Text>
      {cnt ? <Text style={{ fontFamily: w[800], fontSize: 13.76, lineHeight: 21.3, color: cntDanger ? '#FECACA' : '#FFD7C2', marginTop: 6 }}>{cnt}</Text> : null}
      {t.status === 'planned' ? (
        <Text style={[st.tripNote, { backgroundColor: 'rgba(34,197,94,0.12)', borderColor: 'rgba(34,197,94,0.38)', color: '#BBF7D0', fontFamily: w[700], lineHeight: 18.24 }]}>
          🛰 Tracking is ON since booking — your GPS proof records automatically (keep the app open while working this load). Tap “Start your trip” when you roll: it opens turn-by-turn navigation and the status then updates on its own from your movement.
        </Text>
      ) : null}
      {inTr ? (
        <Text style={[st.tripNote, { paddingVertical: 7, backgroundColor: 'rgba(34,197,94,0.13)', borderColor: 'rgba(34,197,94,0.4)', color: '#86EFAC', fontFamily: w[800] }]}>
          🛰 Tracking LIVE — locked on until delivery. Your GPS is your evidence.
        </Text>
      ) : null}
      <Pressable onPress={open} accessibilityRole="button" style={st.tripBtn}>
        <Text style={{ fontFamily: w[800], fontSize: 14.4, color: '#FFFFFF' }}>{inTr ? '🗺 Open trip map' : '▶ ' + (t.status === 'planned' ? 'Start your trip' : 'Continue trip')}</Text>
      </Pressable>
    </Pressable>
  );
}

/** "⭐ Rate this broker" */
function RateCard({ r }: { r: any }) {
  const { p, x } = useCp();
  const [gone, setGone] = useState(false);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  if (gone) return null;
  const key = 'lb:rated:' + r.trip_id;
  const send = async () => {
    if (!stars) return alertToast('Tap the stars first — 1 to 5.');
    setBusy(true);
    try {
      await rpc('cc_rate_counterparty', { p_trip: r.trip_id, p_stars: stars, p_comment: comment.trim() || null });
      if (stars >= 5) StoreReview.isAvailableAsync().then((ok) => { if (ok) StoreReview.requestReview(); }).catch(() => {});
      AsyncStorage.setItem(key, String(stars)).catch(() => {});
      setDone(true);
      setTimeout(() => setGone(true), 3500);
    } catch (e) {
      setBusy(false);
      alertToast((e as Error)?.message || 'Could not submit.');
    }
  };
  return (
    <CpCard hero style={{ borderWidth: 1.5, borderColor: 'rgba(245,158,11,0.45)' }}>
      {done ? (
        <View style={{ alignItems: 'center', paddingVertical: 8 }}>
          <Text style={{ fontSize: 25.6 }}>✅</Text>
          <RowT>{'Thanks — rated ' + stars + '★'}</RowT>
          <RowS>{'Your rating updates ' + (r.broker || 'the broker') + '’s live score for every carrier.'}</RowS>
        </View>
      ) : (
        <>
          <RowT style={{ fontSize: 16.32, lineHeight: 25.3, paddingRight: 28 }}>{'⭐ Rate this broker — ' + (r.broker || 'your broker')}</RowT>
          <RowS>{'Trip-verified: ' + (r.origin || '') + ' → ' + (r.destination || '') + ' · your stars go on the broker’s public score — payment speed, dock experience, communication'}</RowS>
          <View style={{ flexDirection: 'row', marginTop: 6 }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Pressable key={i} onPress={() => setStars(i)} accessibilityRole="button" accessibilityLabel={i + ' star' + (i > 1 ? 's' : '')} style={{ paddingVertical: 2, paddingHorizontal: 4 }}>
                <Text style={{ fontSize: 30.4, lineHeight: 40, color: x('gold', '#fbbf24'), transform: [{ scale: i <= stars ? 1.12 : 1 }] }}>{i <= stars ? '⭐' : '☆'}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder="Optional — one line about this broker (payment, dock, communication)"
            placeholderTextColor={p.placeholder}
            style={{ height: 44, marginTop: 8, borderWidth: 1, borderColor: p.fieldLine, borderRadius: 13, paddingHorizontal: 14, paddingVertical: 0, backgroundColor: p.field, color: p.fieldInk, fontFamily: w[400], fontSize: 14.72 }}
          />
          <CpBtn size="sm" title={busy ? 'Sending…' : 'Submit rating'} disabled={busy} onPress={send} style={{ marginTop: 10 }} />
          <Text
            accessibilityRole="button"
            accessibilityLabel="Not now"
            onPress={() => {
              AsyncStorage.setItem(key, 'skip').catch(() => {});
              setGone(true);
            }}
            style={{ position: 'absolute', top: 10, right: 12, padding: 4, fontFamily: w[800], fontSize: 16.8, color: x('ink3', '#94a3b8') }}>
            ✕
          </Text>
        </>
      )}
    </CpCard>
  );
}

/** miniBars() — the small bar chart of recent dispatch fees */
function MiniBars({ data, to }: { data: number[]; to: string }) {
  const [wide, setWide] = useState(0);
  const max = Math.max(1, ...data);
  const W = 100, H = 40, gap = 1.6, n = data.length || 1, bw = (W - gap * (n - 1)) / n;
  // Android gives an SVG no size from "100%", so the chart is drawn at its measured width (see BoxSvg).
  return (
    <View style={{ height: 70 }} onLayout={(e) => setWide(e.nativeEvent.layout.width)}>
      {wide ? (
        <Svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width={wide} height={70}>
          <Defs>
            <LinearGradient id="cpg" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#0883F7" />
              <Stop offset="1" stopColor={to} />
            </LinearGradient>
          </Defs>
          {data.map((v, i) => {
            const hh = (v / max) * (H - 4);
            return <Rect key={i} x={i * (bw + gap)} y={H - hh} width={bw} height={Math.max(hh, 0.8)} rx={1} fill="url(#cpg)" />;
          })}
        </Svg>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, paddingHorizontal: 16, borderRadius: 14 },
  bannerT: { fontFamily: w[700], fontSize: 14.72, lineHeight: 20 },
  stat: { flexGrow: 1, flexBasis: '40%', flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 16, borderWidth: 1, overflow: 'hidden', boxShadow: '0px 1px 2px rgba(16,24,40,0.04)' },
  rowbtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderLeftWidth: 4, borderRadius: 11, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 11 },
  trip: { borderRadius: 18, paddingVertical: 18, paddingHorizontal: 20, overflow: 'hidden', borderWidth: 1.5, borderColor: 'rgba(8,131,247,0.55)', boxShadow: '0px 18px 44px -18px rgba(8,131,247,0.5)' },
  tripChip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', borderRadius: 999, paddingVertical: 4, paddingHorizontal: 12 },
  tripNote: { marginTop: 8, borderWidth: 1, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, fontSize: 12.16, overflow: 'hidden' },
  tripBtn: { alignSelf: 'flex-start', marginTop: 20, minHeight: 44, justifyContent: 'center', paddingVertical: 11, paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#FC5305', boxShadow: '0px 10px 26px -10px rgba(252,83,5,0.8)' },
});
