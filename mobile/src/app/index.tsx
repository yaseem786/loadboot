// The carrier / driver portal: one frame (top bar, drawer, bottom bar) and the page of the
// chosen tab inside it — the native copy of appView() in app/carrier/app.js (:2576).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, BackHandler, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SmsOptIn, WhatsNew } from '@/components/boot-sheets';
import { CpBtn } from '@/components/cp';
import { BottomBar, Drawer, TopBar } from '@/components/shell';
import { openQuickPost, PostTruckHost } from '@/screens/post-truck';
import Fleet from '@/screens/fleet';
import { FleetFormsHost } from '@/screens/fleet-forms';
import { LiveChatHost, LiveChatTeaser } from '@/components/live-chat';
import { ToastHost } from '@/components/toast';
import { Tour, TourTarget } from '@/components/tour';
import { TrainingBanner, useDemoState } from '@/components/training-banner';
import { useAuth } from '@/lib/auth';
import { deepLinkOf, openDeepLink } from '@/lib/deep';
import { lastPortal } from '@/lib/portal';
import { onPushTap, registerPush } from '@/lib/push';
import { startPushHealth } from '@/lib/pushHealth';
import { startTicketOutbox } from '@/lib/support';
import { CarrierProvider, rpc, useCarrier } from '@/lib/carrier';
import Account from '@/screens/account';
import Settings from '@/screens/settings';
import Ratings from '@/screens/ratings';
import Rates from '@/screens/rates';
import Safety from '@/screens/safety';
import Alerts from '@/screens/alerts';
import Support from '@/screens/support';
import Reinstate from '@/screens/reinstate';
import Dispatcher from '@/screens/dispatcher';
import Profile from '@/screens/profile';
import Dashboard from '@/screens/dashboard';
import Documents from '@/screens/documents';
import Onboarding from '@/screens/onboarding';
import Finance from '@/screens/finance';
import Loads from '@/screens/loads';
import Today from '@/screens/today';
import { DriverDocs, DriverEarnings, DriverFleet, DriverMe } from '@/screens/driver';
import Trips from '@/screens/trips';
import { PartnerPortal } from '@/screens/partner/portal';
import { useCp, w } from '@/theme/cp';

export default function Portal() {
  // Which portal this sign-in belongs to: the one picked on the first page (web: lb_last_portal); a brand-new
  // partner account that arrives through its confirmation link is read from its sign-up details instead.
  const { session } = useAuth();
  const [portal, setPortal] = useState<'carrier' | 'partner' | 'agent' | null | undefined>(undefined);
  useEffect(() => {
    lastPortal().then(setPortal);
  }, []);
  if (portal === undefined) return null;
  const kind = String((session?.user.user_metadata as { partner_kind?: string } | undefined)?.partner_kind || '');
  if (portal === 'partner' || (portal === null && /^(broker|shipper|facility)$/.test(kind))) return <PartnerPortal />;
  return (
    <CarrierProvider>
      <Gate />
    </CarrierProvider>
  );
}

/** the full-page notices before the portal (.cp-auth-card): unlinked driver, paused driver, no carrier, could not load */
function Notice({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  const { p } = useCp();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  return (
    <View style={{ flex: 1, backgroundColor: p.authCard, paddingTop: 42 + insets.top, paddingHorizontal: 22, paddingBottom: 28 }}>
      <Text style={{ fontFamily: w[700], fontSize: 24, lineHeight: 28.32, letterSpacing: -0.48, color: p.ink, marginBottom: 2 }}>{title}</Text>
      <Text style={{ fontFamily: w[400], fontSize: 14.72, lineHeight: 22.82, color: '#64748B', marginBottom: 10 }}>{body}</Text>
      {children}
      <Text style={{ fontFamily: w[400], fontSize: 12.48, color: '#64748B', marginTop: 14 }}>{session?.user.email || ''}</Text>
    </View>
  );
}

function Gate() {
  const { phase, reload } = useCarrier();
  const { p } = useCp();
  const { session, signOut } = useAuth();
  // the signed-in phone keeps its push token saved (no-op until notifications are allowed)
  const uid = session?.user.id;
  // ... then reports the phone's health and learns whether pushes reach it when closed (bl_comm_0632, lib/pushHealth)
  useEffect(() => {
    if (!uid) return;
    let stop: (() => void) | null = null;
    let alive = true;
    registerPush().finally(() => {
      if (alive) stop = startPushHealth();
    });
    return () => {
      alive = false;
      stop?.();
    };
  }, [uid]);
  // support tickets raised offline go out by themselves (app.js flushTicketOutbox9)
  useEffect(() => (uid ? startTicketOutbox() : undefined), [uid]);
  // the signup form's SMS box goes into the dispatcher-side consent registry (app.js boot() :9603, bl_dial_0390)
  useEffect(() => {
    if (uid) rpc('sms_consent_self_sync').catch(() => {});
  }, [uid]);
  const [leaving, setLeaving] = useState(false);
  const out = (
    <CpBtn
      size="lg"
      ghost={phase.k === 'blocked' || (phase.k === 'unlinked' && !!phase.ctx.invite)}
      title={leaving ? 'Signing out…' : 'Sign out'}
      disabled={leaving}
      onPress={() => {
        setLeaving(true);
        signOut();
      }}
      style={{ marginTop: 10 }}
    />
  );

  if (phase.k === 'loading')
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: p.bg }}>
        <ActivityIndicator size="large" color="#0883F7" />
      </View>
    );
  if (phase.k === 'unlinked') {
    const inv = phase.ctx.invite;
    const who = phase.ctx.email || session?.user.email || 'this login';
    return inv ? (
      <Notice title={'Join ' + (inv.carrier || 'your carrier')} body={(inv.carrier || 'Your carrier') + ' invited ' + who + ' to drive on LoadBoot. Tap below to finish joining. There is nothing else to fill in.'}>
        {/* web: location.href = driver-invite.html?t=… — that page sees the session and joins by itself */}
        <CpBtn size="lg" title="Join now" onPress={() => router.push({ pathname: '/invite', params: { t: inv.token || '' } })} style={{ marginTop: 18 }} />
        {out}
      </Notice>
    ) : (
      <Notice
        title="Your login isn’t linked to a carrier yet"
        body={'You’re signed in as ' + who + ', but no carrier has an open invite for it. Open the newest invite email from your carrier and tap its button. Older links stop working when a new invite is sent. No email? Ask your carrier to send a new invite from their Fleet page, to this address.'}>
        {out}
      </Notice>
    );
  }
  if (phase.k === 'blocked') {
    const paused = phase.ctx.membership_status === 'suspended';
    const carrier = phase.ctx.carrier;
    return (
      <Notice
        title={paused ? 'Access paused' : 'Almost there'}
        body={
          paused
            ? (carrier || 'Your carrier') + ' paused your app access. Nothing is lost — call the owner to resume it, and this screen updates by itself.'
            : 'Your login is not linked to a driver record at ' + (carrier || 'your carrier') + ' yet. Ask the owner to send you a fresh invite from Fleet → Invite to app.'
        }>
        <CpBtn size="lg" title="Check again" onPress={reload} style={{ marginTop: 18 }} />
        {out}
      </Notice>
    );
  }
  if (phase.k === 'notcarrier')
    return (
      <Notice title="No carrier account" body="This sign-in isn’t linked to a carrier. Contact your dispatcher if you think this is an error.">
        {out}
      </Notice>
    );
  if (phase.k === 'error')
    return (
      <Notice title="Could not load" body="Please refresh and try again.">
        <CpBtn size="lg" title="Retry" onPress={reload} style={{ marginTop: 18 }} />
      </Notice>
    );
  return <Shell />;
}

// tabs that are not in the menu but have a page (EXTRA_TITLES in lib/carrier.tsx)
const OFF_MENU = ['notifications', 'onboarding', 'settings', 'reinstate'];

function Shell() {
  const { p } = useCp();
  const { tab, go, drv, title, nav, refreshUnread } = useCarrier();
  // a tapped phone notification opens the page its url names, and the card for "#tab/target" (the web's service worker
  // opens the same url); a url without a page this login has lands on Alerts, where the notification is listed
  const navRef = useRef(nav);
  useEffect(() => {
    navRef.current = nav;
  });
  useEffect(
    () =>
      onPushTap((url) => {
        refreshUnread();
        const h = url.indexOf('#') >= 0 ? url.split('#')[1].replace(/^\//, '') : '';
        const t0 = h.split('/')[0];
        if (!t0) return go('dashboard');
        if (!navRef.current.some((n) => n[0] === t0) && !OFF_MENU.includes(t0)) return go('notifications');
        const deep = deepLinkOf(url);
        if (deep && deep.tab === t0) openDeepLink(deep.tab, deep.id);
        go(t0);
      }),
    [go, refreshUnread],
  );
  const [drawer, setDrawer] = useState(false);
  // demo / training strip above the top bar (app.js :2820)
  const demo = useDemoState();
  const [stripH, setStripH] = useState(0);
  const [barH, setBarH] = useState(0);
  // the chat teaser must not pop over the guided tour (liveChatCore.js :650) — only once the tour is done or skipped
  const [tourOver, setTourOver] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem('lb_tour.carrier.v1').then((v) => {
      let s = '';
      try {
        s = (v && JSON.parse(v).status) || '';
      } catch {}
      setTourOver(s === 'done' || s === 'skipped');
    }, () => {});
  }, []);

  // Android back: from any tab → Dashboard first; only from Dashboard does it leave the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tab !== 'dashboard') {
        go('dashboard');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [tab, go]);

  let page: ReactNode;
  // driver login: the web draws the Today page for these four tabs (app.js :2869)
  if (drv && ['dashboard', 'onboarding', 'reinstate', 'health'].includes(tab)) page = <Today />;
  // …and its own pages for these (app.js :2870-2873)
  else if (drv && ['account', 'settings', 'profile'].includes(tab)) page = <DriverMe />;
  else if (drv && tab === 'finance') page = <DriverEarnings />;
  else if (drv && tab === 'documents') page = <DriverDocs />;
  else if (drv && tab === 'fleet') page = <DriverFleet />;
  else if (tab === 'dashboard') page = <Dashboard />;
  else if (tab === 'loads') page = <Loads />;
  else if (tab === 'trips') page = <Trips />;
  else if (tab === 'fleet' && !drv) page = <Fleet />;
  else if (tab === 'finance' && !drv) page = <Finance />;
  else if (tab === 'documents' && !drv) page = <Documents />;
  else if (tab === 'onboarding' && !drv) page = <Onboarding />;
  else if (tab === 'account') page = <Account />;
  else if (tab === 'settings') page = <Settings />;
  else if (tab === 'health') page = <Ratings />;
  else if (tab === 'reinstate') page = <Reinstate />;
  else if (tab === 'rates') page = <Rates />;
  else if (tab === 'support') page = <Support />;
  else if (tab === 'safety') page = <Safety />;
  else if (tab === 'notifications') page = <Alerts />;
  else if (tab === 'dispatcher' && !drv) page = <Dispatcher />;
  else if (tab === 'profile' && !drv) page = <Profile />; // a driver's My Profile is driver-mode Me (2.19)
  else page = <Pending title={title} />;

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <View onLayout={(e) => setStripH(e.nativeEvent.layout.height)}>
        <TrainingBanner state={demo} />
      </View>
      <TopBar onMenu={() => setDrawer(true)} above={demo?.is_demo ? stripH : 0} />
      <TourTarget id="content" key={tab} style={{ flex: 1 }}>
        {page}
      </TourTarget>
      <View onLayout={(e) => setBarH(e.nativeEvent.layout.height)}>
        <BottomBar onPost={() => openQuickPost('empty')} />
      </View>
      {tourOver ? <LiveChatTeaser tabBarHeight={barH} /> : null}
      <Drawer open={drawer} onClose={() => setDrawer(false)} />
      <PostTruckHost />
      <FleetFormsHost />
      <LiveChatHost />
      <WhatsNew driver={!!drv} />
      <SmsOptIn />
      <Tour />
      <ToastHost />
    </View>
  );
}

/** a tab whose page has not been copied from the web portal yet (temporary; never ships in a store build) */
function Pending({ title }: { title: string }) {
  const { p } = useCp();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 }}>
      <Text style={{ fontFamily: w[800], fontSize: 17.6, color: p.ink }}>{title}</Text>
      <Text style={{ fontFamily: w[400], fontSize: 14.4, lineHeight: 22.3, color: p.ink2, textAlign: 'center' }}>
        This page is still being moved into the new app. For now, please use it at loadboot.com/app in your browser.
      </Text>
    </View>
  );
}
