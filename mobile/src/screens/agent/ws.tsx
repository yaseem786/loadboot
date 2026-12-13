// The dispatcher workspace frame (mountDispatcherWorkspace, app/agent/dispatcher-workspace.js :386-760): one read of
// dispatcher_workspace_feed, the ET / Pakistan clock, the tab the dispatcher is on, deep links into a tab, the trial
// report's help / feedback / mood links, and the phone chrome (header, bottom bar, drawer, More) the web paints over
// the shell while the workspace is open. Each tab's page lives in its own file (ws-today, ws-trucks, ...).
import { Component, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Grad } from '@/components/cp';
import { Sheet } from '@/components/cpx';
import { toast } from '@/components/toast';
import { useAgent } from '@/lib/agent';
import { A, clock, demoOrgs, ET, loadFeed, money, peekFeed, PKT, queue, trialFeedback, type Feed } from '@/lib/agent-ws';
import { liveJoin, liveName, liveTab, setLive } from '@/lib/agent-live';
import { dialerLiveCall } from '@/lib/agent-dialer';
import { useAuth } from '@/lib/auth';
import { rpc } from '@/lib/carrier';
import { w } from '@/theme/cp';

import { useWx } from './kit';
import { WsChromeCtx } from './shell';
import { DialerDock } from './dialer';
import { Ic, T, useAsk, WCard } from './ws-kit';
import { WsBookings } from './ws-bookings';
import { WsBrokers, WsMoney } from './ws-brokers';
import { WsBoard } from './ws-board';
import { WsKpis, WsPacket } from './ws-more';
import { WsMail } from './ws-mail';
import { WsMessages } from './ws-messages';
import { WsToday } from './ws-today';
import { WsTrucks } from './ws-trucks';

// ---------------------------------------------------------------- deep targets (:420-470)
const DW_TABS = ['today', 'board', 'trucks', 'bookings', 'brokers', 'money', 'messages', 'email', 'packet', 'kpis'];
const DW_ALIAS: Record<string, string> = {
  queue: 'today',
  home: 'today',
  loads: 'board',
  search: 'board',
  post: 'board',
  postload: 'board',
  fleet: 'trucks',
  truck: 'trucks',
  availability: 'trucks',
  booking: 'bookings',
  rc: 'bookings',
  thread: 'messages',
  chat: 'messages',
  message: 'messages',
  commission: 'money',
  pay: 'money',
  docs: 'packet',
  documents: 'packet',
  packet: 'packet',
  broker: 'brokers',
  kpi: 'kpis',
};
/** where a link asked to land: the card to open / flash and the form to open once (dwGo's open* variables) */
export type Target = { n: number; truck?: string; thread?: string; board?: string; booking?: string; action?: 'new-booking' | 'post-load' | 'new-broker' | 'availability' };
/** dwGo(tab, target) → the tab and the target, or null for an unknown tab (old links keep working: nothing happens) */
export function resolveGo(tabId: unknown, target: unknown, n: number): { tab: string; t: Target } | null {
  const key = String(tabId == null ? '' : tabId).toLowerCase();
  const t9 = DW_ALIAS[key] || key;
  if (DW_TABS.indexOf(t9) < 0) return null;
  const id = String(target == null ? '' : target).trim();
  const t: Target = { n };
  if (t9 === 'bookings') {
    const m9 = /^(new|log|add)(?:\/(.+))?$/i.exec(id);
    if (m9) {
      t.action = 'new-booking';
      if (m9[2]) t.truck = m9[2]; // "Log a booking for this truck" (openLogForm(t))
    } else if (id) t.booking = id;
  } else if (t9 === 'messages') {
    if (id) t.thread = id;
  } else if (t9 === 'board') {
    if (/^(post|new|postload)$/i.test(id)) t.action = 'post-load';
    else if (id) t.board = id;
  } else if (t9 === 'brokers') {
    if (/^(new|add)$/i.test(id)) t.action = 'new-broker';
  } else if (t9 === 'trucks') {
    const p9 = id.split('/');
    if (p9[0] && !/^availability$/i.test(p9[0])) t.truck = p9[0];
    else if (p9[1]) t.truck = p9[1];
    if (key === 'availability' || /(^|\/)availability$/i.test(id)) t.action = 'availability';
  }
  return { tab: t9, t };
}
/**
 * A link into the workspace — "#dashboard/trucks/<id>/availability", "bookings/new", "trial/mood/stuck" … (dwReadHash :471).
 * Push routing can call this; the open workspace (or the next one to open) takes it once.
 */
let pendingLink: string | null = null;
let linkSink: ((path: string) => void) | null = null;
export function openWorkspaceLink(path: string) {
  if (linkSink) linkSink(path);
  else pendingLink = path;
}

// the tab survives leaving the workspace (sessionStorage dw_tab)
let lastTab = 'today';
const NAMES: Record<string, string> = {
  today: 'Today',
  board: 'Board',
  trucks: 'Trucks',
  bookings: 'Bookings',
  brokers: 'Brokers',
  money: 'Money',
  messages: 'Messages',
  email: 'Email',
  packet: 'Packet',
  kpis: 'My KPIs',
};
const initialsOf = (nm: string) =>
  nm
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x.charAt(0).toUpperCase())
    .join('');

export function Workspace({ top, onPull }: { top: ReactNode; /** reload what sits above the workspace too */ onPull?: () => Promise<void> }) {
  const { p, x } = useWx();
  const setChrome = useContext(WsChromeCtx);
  const ag = useAgent();
  const [feed, setFeed] = useState<Feed | null>(() => peekFeed() || null);
  const [err, setErr] = useState<string | null>(null);
  const has = useRef(!!feed);
  const [tab, setTabS] = useState(lastTab);
  const [tgt, setTgt] = useState<Target>({ n: 0 });
  const [mail, setMail] = useState({ on: false, unread: 0 });
  // the mailbox reports its unread count on every poll; only a change repaints the tab badge
  const onUnread = useCallback((n: number) => setMail((m) => (m.unread === n ? m : { ...m, unread: n })), []);
  const [demo, setDemo] = useState<string[]>([]);
  const [focusOrg, setFocusOrg] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [more, setMore] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [askNode, ask] = useAsk();
  const sv = useRef<ComponentRef<typeof ScrollView>>(null);
  const bodyY = useRef(0);

  const load = useCallback(async () => {
    try {
      const f = await loadFeed();
      has.current = true;
      setFeed(f);
      setErr(null);
    } catch (e) {
      const m = (e as Error).message || 'Could not load your workspace.';
      // native: a failed refresh keeps the workspace on screen and says so (the web swaps in the error card)
      if (has.current) toast(m, 'urgent');
      else setErr(m);
    }
  }, []);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  // the realtime wire to the Command Center (dispatchLiveJoin :424): hints only, the reloads stay the source of truth
  useEffect(() => {
    const h = liveJoin({
      role: 'dispatcher',
      name: '',
      tab: lastTab,
      onEvent: (e) => {
        if (['approved', 'rejected', 'message', 'status_change'].includes(e.type)) load();
      },
    });
    setLive(h);
    return () => {
      setLive(null);
      h.leave();
    };
  }, [load]);
  const liveNm = (feed && feed.profile && (feed.profile.name || feed.profile.full_name)) || '';
  useEffect(() => {
    liveName(String(liveNm));
  }, [liveNm]);
  // the clock repaints every 30 s (:403)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  // bl_train_0548: which carriers are practice carriers; the e-mail tab exists once LoadBoot assigned a mailbox (:653)
  useEffect(() => {
    demoOrgs()
      .then((st) => setDemo((st && st.demo_orgs) || []))
      .catch(() => {});
    rpc<any>('dmail_bootstrap', { p_account: null })
      .then((b) => {
        if (b && (b.enabled || b.reason === 'paused')) setMail({ on: true, unread: Number((b.counts || {}).inbox || 0) });
      })
      .catch(() => {});
  }, []);

  const toTop = useCallback(() => sv.current?.scrollTo({ y: 0, animated: false }), []);
  const setTab = useCallback(
    (id: string) => {
      lastTab = id;
      setTabS(id);
      liveTab(id);
      if (id !== 'board' && id !== 'messages') setFocusOrg(null);
      toTop();
    },
    [toTop],
  );
  const go = useCallback(
    (tabId: string, target?: string) => {
      const r = resolveGo(tabId, target, Date.now());
      if (!r) return false;
      lastTab = r.tab;
      setTabS(r.tab);
      liveTab(r.tab);
      setTgt(r.t);
      if (r.tab !== 'board' && r.tab !== 'messages') setFocusOrg(null);
      toTop();
      return true;
    },
    [toTop],
  );
  /** a card a link asked for: scroll it to the top of the page (the 3.5 s blue outline is drawn by the card) */
  const scrollToY = useCallback((y: number) => {
    setTimeout(() => sv.current?.scrollTo({ y: Math.max(0, bodyY.current + y - 8), animated: true }), 60);
  }, []);

  // bl_disp_0484 — the daily trial report's buttons (:497)
  const trialAsk = useCallback(
    async (kind: string, mood: string) => {
      const send = async (k: string, m: string | null, note: string | null) => {
        try {
          const r = await trialFeedback(k, m, note);
          if (!r || r.ok === false) {
            toast((r && r.error) || 'Could not send. Try again, or use Messages.', 'urgent');
            return false;
          }
          toast(
            k === 'help'
              ? 'Sent. A LoadBoot coordinator will get back to you today.'
              : k === 'feedback'
                ? 'Thanks. Your feedback reached LoadBoot.'
                : m === 'stuck'
                  ? 'Got it. LoadBoot will call you today.'
                  : 'Thanks. Noted for today.',
            'success',
          );
          return true;
        } catch (e) {
          toast((e as Error)?.message || 'Could not send. Try again, or use Messages.', 'urgent');
          return false;
        }
      };
      if (kind === 'mood' && ['smooth', 'mixed', 'stuck'].includes(mood)) {
        if (!(await send('mood', mood, null))) return;
        if (mood === 'stuck') {
          const v = await ask({
            title: 'What is blocking you?',
            text: 'Optional. A line or two helps the coordinator call you with the answer ready.',
            fields: [{ key: 'note', label: 'What happened', type: 'textarea', rows: 4, placeholder: 'e.g. The carrier has not answered about the truck length since Tuesday.' }],
            ok: 'Send',
            cancel: 'Skip',
          });
          if (v && String(v.note || '').trim()) await send('help', null, v.note);
        }
        return;
      }
      if (kind === 'help' || kind === 'feedback') {
        const help = kind === 'help';
        const v = await ask({
          title: help ? 'I need help' : 'Send feedback',
          text: help
            ? 'Tell us what is in the way. A LoadBoot coordinator reads this the same day, usually within the hour during US business hours.'
            : 'What is working, what is not, what would make your day easier. It goes straight to LoadBoot.',
          fields: [
            {
              key: 'note',
              label: help ? 'What do you need help with?' : 'Your feedback',
              type: 'textarea',
              rows: 5,
              required: true,
              placeholder: help ? 'e.g. I cannot reach the carrier, the dialer drops calls, I am not sure about a rate…' : '',
            },
          ],
          ok: 'Send',
        });
        if (v) await send(kind, null, v.note);
      }
    },
    [ask],
  );
  // dwReadHash (:471): a trial link, else the first part that names a workspace tab
  const readLink = useCallback(
    (raw0: string) => {
      const raw = String(raw0 || '')
        .replace(/^#/, '')
        .split('?')[0];
      if (!raw) return;
      let parts: string[];
      try {
        parts = raw.split('/').filter(Boolean).map(decodeURIComponent);
      } catch {
        parts = raw.split('/').filter(Boolean);
      }
      const ti = parts.findIndex((v) => String(v).toLowerCase() === 'trial');
      if (ti >= 0) {
        trialAsk(String(parts[ti + 1] || '').toLowerCase(), String(parts[ti + 2] || '').toLowerCase());
        return;
      }
      for (let i = 0; i < parts.length; i++) {
        const key = parts[i].toLowerCase();
        if (DW_TABS.indexOf(DW_ALIAS[key] || key) < 0) continue;
        go(key, parts.slice(i + 1).join('/'));
        return;
      }
    },
    [go, trialAsk],
  );
  useEffect(() => {
    linkSink = readLink;
    if (pendingLink) {
      const l = pendingLink;
      pendingLink = null;
      Promise.resolve().then(() => readLink(l));
    }
    return () => {
      if (linkSink === readLink) linkSink = null;
    };
  }, [readLink]);

  // ---------------------------------------------------------------- the tabs and the phone chrome (render :658, paintChrome :739)
  const ok = !!feed && !feed.error;
  const k = (feed && feed.kpi) || {};
  const as = A(feed);
  const unread = as.reduce((s, a) => s + Number(a.unread || 0), 0);
  const hot = ok ? queue(feed!).filter((q) => q.hot).length : 0;
  const TABS: [string, string, string, number][] = [
    ['today', 'Today', 'clipboard', hot],
    ['board', 'Board', 'search', 0],
    ['trucks', 'Trucks', 'truck', 0],
    ['bookings', 'Bookings', 'package', Number(k.awaiting_rc || 0) + Number(k.approved || 0)],
    ['brokers', 'Brokers', 'phone', 0],
    ['money', 'Money', 'dollar', 0],
    ['messages', 'Messages', 'chat', unread],
    ...(mail.on ? [['email', 'Email', 'mail', mail.unread] as [string, string, string, number]] : []),
    ['packet', 'Packet', 'paperclip', 0],
    ['kpis', 'My KPIs', 'chart', 0],
  ];
  // syncTrain (:536): the TRAINING strip while the carrier being worked is a practice carrier
  const org = focusOrg || (as.length === 1 ? as[0].carrier_org_id : null);
  const trainA = org && demo.includes(org) ? as.find((a) => a.carrier_org_id === org) : null;
  const banner = trainA
    ? {
        title: 'TRAINING ACCOUNT — nothing here is real',
        sub: ((trainA.carrier && trainA.carrier.name) || 'This carrier') + ' is a practice carrier — calls, SMS, WhatsApp and emails to it are switched off',
      }
    : null;
  const prof = (feed && feed.profile) || {};
  const chromeData = ok
    ? JSON.stringify({ title: (TABS.find((t) => t[0] === tab) || [])[1] || 'Today', initials: initialsOf(String(prof.full_name || 'D')) || 'D', tab, tabs: TABS, banner })
    : '';
  const act = useCallback(
    (kind: 'tab' | 'log' | 'more' | 'menu', id?: string) => {
      if (kind === 'tab' && id) setTab(id);
      else if (kind === 'log') go('bookings', 'new');
      else if (kind === 'more') setMore(true);
      else setDrawer(true);
    },
    [go, setTab],
  );
  useEffect(() => {
    setChrome(chromeData ? { ...JSON.parse(chromeData), act } : null);
  }, [chromeData, act, setChrome]);
  useEffect(() => () => setChrome(null), [setChrome]);

  const pull = useCallback(async () => {
    setPulling(true);
    await Promise.all([load(), onPull ? onPull() : Promise.resolve()]);
    setPulling(false);
  }, [load, onPull]);

  // ---------------------------------------------------------------- the page
  let body: ReactNode;
  if (!feed && err) body = <Unavailable msg={err} />;
  else if (!ok)
    body = (
      <WCard title="Dispatcher workspace">
        <T tone={x.ink3}>{(feed && feed.error) || 'Loading…'}</T>
      </WCard>
    );
  else if (tab === 'trucks') body = <WsTrucks feed={feed!} load={load} go={go} tgt={tgt} scrollToY={scrollToY} demo={demo} />;
  else if (tab === 'bookings') body = <WsBookings feed={feed!} load={load} go={go} tgt={tgt} />;
  else if (tab === 'brokers') body = <WsBrokers feed={feed!} load={load} tgt={tgt} />;
  else if (tab === 'money') body = <WsMoney feed={feed!} />;
  else if (tab === 'board') body = <WsBoard feed={feed!} go={go} tgt={tgt} setFocusOrg={setFocusOrg} />;
  else if (tab === 'kpis') body = <WsKpis feed={feed!} />;
  else if (tab === 'packet') body = <WsPacket feed={feed!} />;
  else if (tab === 'messages') body = <WsMessages feed={feed!} tgt={tgt} setFocusOrg={setFocusOrg} />;
  else if (tab === 'email')
    body = null; // the mailbox stays mounted below, so drafts and timers survive tab switches (vEmail :644)
  else if (tab === 'today' || !NAMES[tab]) body = <WsToday feed={feed!} load={load} go={go} />;
  else body = <Later label={NAMES[tab]} />;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={sv}
        style={{ flex: 1, backgroundColor: p.bg }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} />}
        contentContainerStyle={{ padding: 14, paddingBottom: 110, gap: 14 }}
        keyboardShouldPersistTaps="handled"
      >
        {top}
        <View style={{ gap: 12 }}>
          {/* .dw-clock (:402, ≤760: two pills, the note hidden) */}
          <View style={s.clock}>
            <View style={[s.pill, { backgroundColor: 'rgba(8,131,247,0.12)', borderColor: 'rgba(8,131,247,0.3)' }]}>
              <Ic name="globe" size={13} color={x.link} />
              <Text style={[s.pillT, { color: x.link }]}>
                {' US Eastern '}
                <Text style={{ color: x.ink }}>{now ? clock(ET) : ''}</Text>
              </Text>
            </View>
            <View style={[s.pill, { backgroundColor: x.panel, borderColor: x.line }]}>
              <Text style={[s.pillT, { color: x.ink3 }]}>
                {'Pakistan '}
                <Text style={{ color: x.ink }}>{now ? clock(PKT) : ''}</Text>
              </Text>
            </View>
          </View>
          <View onLayout={(e) => (bodyY.current = e.nativeEvent.layout.y)} style={{ gap: 14 }}>
            <WsBoundary key={tab}>{body}</WsBoundary>
            {ok && mail.on ? (
              <View style={{ display: tab === 'email' ? 'flex' : 'none' }}>
                <WsBoundary>
                  <WsMail onUnread={onUnread} />
                </WsBoundary>
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>
      {/* mountDialer() once the workspace is up (:390): the pill shows only when a line is assigned */}
      {ok ? <DialerDock /> : null}
      {ok ? <WsDrawer open={drawer} onClose={() => setDrawer(false)} feed={feed!} tabs={TABS} tab={tab} setTab={setTab} /> : null}
      {more ? (
        <Sheet title="More" onClose={() => setMore(false)}>
          <MoreRows
            tabs={TABS.filter(([id]) => !['today', 'board', 'bookings'].includes(id))}
            account={ag.tabbar.filter(([, label]) => !/^(Home|Dashboard)$/i.test(label))}
            pick={(id, shell) => {
              setMore(false);
              if (shell) ag.go(id);
              else setTab(id);
            }}
          />
        </Sheet>
      ) : null}
      {askNode}
    </View>
  );
}

/** a tab this build has not moved over yet (sections 4-5 of the checklist) */
function Later({ label }: { label: string }) {
  const { x } = useWx();
  return (
    <WCard title={label}>
      <T tone={x.ink3}>{'This part of the workspace is being moved into the app next. Until then, open ' + label + ' at loadboot.com/app/agent/ in your browser.'}</T>
    </WCard>
  );
}

/** openMore (:722): the tabs the bar does not carry, then the portal's own links */
function MoreRows({ tabs, account, pick }: { tabs: [string, string, string, number][]; account: [string, string, string][]; pick: (id: string, shell: boolean) => void }) {
  const { x } = useWx();
  const row = (key: string, icon: string, label: string, n: number, run: () => void) => (
    <Pressable key={key} onPress={run} accessibilityRole="button" style={({ pressed }) => [s.moreRow, { borderColor: x.line, backgroundColor: pressed ? x.panel : 'transparent' }]}>
      <View style={[s.moreI, { backgroundColor: x.panel }]}>
        <Ic name={icon} size={20} color={x.link} />
      </View>
      <Text style={{ flex: 1, fontFamily: w[700], fontSize: 15, color: x.ink }}>{label}</Text>
      {n ? (
        <View style={s.moreN}>
          <Text style={{ fontFamily: w[800], fontSize: 11.5, color: '#FFFFFF' }}>{String(n)}</Text>
        </View>
      ) : null}
      <Text style={{ fontFamily: w[700], fontSize: 20, color: x.ink3 }}>›</Text>
    </Pressable>
  );
  const head = (t: string) => <Text style={[s.moreH, { color: x.ink3 }]}>{t}</Text>;
  return (
    <View style={{ gap: 6 }}>
      {head('Workspace')}
      {tabs.map(([id, label, icon, n]) => row(id, icon, label, n, () => pick(id, false)))}
      {account.length ? head('Your account') : null}
      {account.map(([id, label]) => row('_' + id, 'user', label, 0, () => pick(id, true)))}
    </View>
  );
}

/** openDrawer (:678): the dispatcher's menu — who, three numbers, the workspace tabs, the account links, sign out */
function WsDrawer({
  open,
  onClose,
  feed,
  tabs,
  tab,
  setTab,
}: {
  open: boolean;
  onClose: () => void;
  feed: Feed;
  tabs: [string, string, string, number][];
  tab: string;
  setTab: (id: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const W = Math.min(340, width * 0.86);
  const ag = useAgent();
  const { signOut } = useAuth();
  const [shown, setShown] = useState(false);
  const [t] = useState(() => new Animated.Value(0));
  if (open && !shown) setShown(true);
  useEffect(() => {
    Animated.timing(t, { toValue: open ? 1 : 0, duration: 240, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start(() => {
      if (!open) setShown(false);
    });
  }, [open, t]);
  const pr = feed.profile || {};
  const k = feed.kpi || {};
  const c = feed.commission || {};
  const nm = String(pr.full_name || 'Dispatcher');
  const ini = initialsOf(nm) || 'D';
  const close = (then?: () => void) => {
    onClose();
    if (then) setTimeout(then, 240);
  };
  const it = (key: string, icon: string, label: string, n: number, on: boolean, run: () => void) => (
    <Pressable
      key={key}
      onPress={() => close(run)}
      accessibilityRole="button"
      style={({ pressed }) => [s.dIt, (on || pressed) && { backgroundColor: on ? 'rgba(8,131,247,0.16)' : 'rgba(255,255,255,0.07)' }]}
    >
      <View style={s.dItI}>
        <Ic name={icon} size={19} color={on ? '#7CC0FF' : '#94A3B8'} />
      </View>
      <Text style={[s.dItT, on && { color: '#FFFFFF' }]}>{label}</Text>
      {n ? (
        <View style={s.moreN}>
          <Text style={{ fontFamily: w[800], fontSize: 11, color: '#FFFFFF' }}>{String(n)}</Text>
        </View>
      ) : null}
    </Pressable>
  );
  const acct = ag.nav.slice(1);
  return (
    <Modal visible={shown} transparent statusBarTranslucent navigationBarTranslucent onRequestClose={() => close()}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(2,6,23,0.62)', opacity: t }]}>
        <Pressable style={{ flex: 1 }} onPress={() => close()} accessibilityLabel="Close menu" />
      </Animated.View>
      <Animated.View accessibilityViewIsModal style={[s.dr, { width: W, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-W * 1.02, 0] }) }] }]}>
        <Grad colors={['#10223B', '#0b1220', '#080e1a']} angle={180} />
        <View style={[s.dHead, { paddingTop: 20 + insets.top }]}>
          <View style={s.dWho}>
            <View style={s.dAva}>
              <Grad colors={['#0883F7', '#0a5fc0']} angle={135} />
              <Text style={{ fontFamily: w[800], fontSize: 18.4, color: '#FFFFFF' }}>{ini}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0, paddingRight: 40 }}>
              <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 16.6, lineHeight: 20, color: '#FFFFFF' }}>
                {nm}
              </Text>
              <View style={s.dRole}>
                <View style={s.dRoleDot} />
                <Text style={{ fontFamily: w[800], fontSize: 9.9, letterSpacing: 1.2, color: '#86EFAC' }}>
                  {('Dispatcher' + (pr.status ? ' · ' + pr.status : '')).toUpperCase()}
                </Text>
              </View>
            </View>
          </View>
          <View style={s.dStats}>
            {(
              [
                ['Loads moving', k.active == null ? '—' : String(k.active)],
                ['Awaiting RC', k.awaiting_rc == null ? '—' : String(k.awaiting_rc)],
                ['Commission pending', money(Number(c.pending || 0) + Number(c.approved || 0))],
              ] as const
            ).map(([l, v]) => (
              <View key={l} style={s.dStat}>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: w[800], fontSize: 16, color: '#FFFFFF' }}>
                  {v}
                </Text>
                <Text style={{ fontFamily: w[800], fontSize: 8.6, lineHeight: 11, letterSpacing: 0.7, color: '#7F92B3', textAlign: 'center', marginTop: 2 }}>
                  {l.toUpperCase()}
                </Text>
              </View>
            ))}
          </View>
          <Pressable onPress={() => close()} accessibilityRole="button" accessibilityLabel="Close menu" style={[s.dX, { top: 12 + insets.top }]}>
            <Ic name="x" size={16} color="#FFFFFF" />
          </Pressable>
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 8, paddingHorizontal: 10, gap: 2 }}>
          <Text style={s.dH}>Workspace</Text>
          {tabs.map(([id, label, icon, n]) => it(id, icon, label, n, tab === id, () => setTab(id)))}
          {acct.length ? <Text style={s.dH}>Your account</Text> : null}
          {acct.map(([id, label]) =>
            it('_' + id, /setting/i.test(label) ? 'cog' : /verif/i.test(label) ? 'shield' : /earn|payout/i.test(label) ? 'dollar' : 'user', label, 0, false, () => ag.go(id)),
          )}
        </ScrollView>
        <View style={[s.dFoot, { paddingBottom: 8 + insets.bottom }]}>
          <Pressable
            onPress={() => (dialerLiveCall() ? toast('Finish the current call first.', 'urgent') : close(() => signOut()))}
            accessibilityRole="button"
            style={({ pressed }) => [s.dOut, pressed && { backgroundColor: 'rgba(248,113,113,0.12)' }]}
          >
            <Ic name="logout" size={16} color="#FCA5A5" />
            <Text style={{ fontFamily: w[800], fontSize: 14, color: '#FCA5A5' }}>Sign out</Text>
          </Pressable>
          <Text style={{ fontFamily: w[600], fontSize: 10, lineHeight: 15.5, letterSpacing: 0.2, color: '#475569', textAlign: 'center', marginTop: 9 }}>
            loadboot.com · The Operating System for Trucking
          </Text>
        </View>
      </Animated.View>
    </Modal>
  );
}

const s = StyleSheet.create({
  clock: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 99, borderWidth: 1 },
  pillT: { fontFamily: w[800], fontSize: 10.5 },
  moreH: { fontFamily: w[800], fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase', marginTop: 6, marginBottom: 2 },
  moreRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1 },
  moreI: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  moreN: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: '#FC5305', alignItems: 'center', justifyContent: 'center' },
  dr: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.09)',
    boxShadow: '30px 0px 80px -20px rgba(0,0,0,0.8)',
  },
  dHead: { paddingHorizontal: 18, paddingBottom: 16, borderBottomWidth: 1.5, borderBottomColor: 'rgba(8,131,247,0.45)' },
  dWho: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  dAva: { width: 54, height: 54, borderRadius: 27, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(8,131,247,0.5)' },
  dRole: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 5,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(34,197,94,0.35)',
    backgroundColor: 'rgba(34,197,94,0.12)',
  },
  dRoleDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#22C55E' },
  dStats: { flexDirection: 'row', gap: 8, marginTop: 14 },
  dStat: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.055)',
  },
  dX: {
    position: 'absolute',
    right: 12,
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dH: { fontFamily: w[800], fontSize: 10.4, letterSpacing: 1.6, textTransform: 'uppercase', color: '#7F92B3', marginTop: 12, marginBottom: 4, marginLeft: 8 },
  dIt: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingHorizontal: 10, borderRadius: 12 },
  dItI: { width: 32, alignItems: 'center' },
  dItT: { flex: 1, fontFamily: w[700], fontSize: 14.5, color: '#E2E8F0' },
  dFoot: { paddingTop: 10, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
  dOut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(248,113,113,0.3)' },
});

/** app.js:1707 — the card the web shows when the workspace could not be opened */
function Unavailable({ msg }: { msg: string }) {
  const { x } = useWx();
  return (
    <WCard title="Workspace unavailable">
      <T tone={x.ink2}>{'Could not open the dispatcher workspace (' + (msg || 'load error') + '). Pull to refresh, or clear the app cache and sign in again.'}</T>
    </WCard>
  );
}
/** a screen that throws while drawing shows the same card instead of a blank page; changing tab tries again */
class WsBoundary extends Component<{ children: ReactNode }, { e: Error | null }> {
  state: { e: Error | null } = { e: null };
  static getDerivedStateFromError(e: Error) {
    return { e };
  }
  render() {
    return this.state.e ? <Unavailable msg={this.state.e.message} /> : this.props.children;
  }
}
