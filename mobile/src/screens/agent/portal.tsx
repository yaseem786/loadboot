// The signed-in Agent Portal (web: boot :10114-10143 and agentPortal() in app/carrier/app.js :1054-2510).
// Boot extras the carrier Gate runs for carriers run here for agents too (checklist 0.11), then the shell
// (section 1) with its tabs, then the hold / phone-gate locks over everything.
// Not released: nothing here goes out before the owner's batch release.
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';

import { SmsOptIn, WhatsNew } from '@/components/boot-sheets';
import { CpBtn } from '@/components/cp';
import { SkelCard } from '@/components/skeleton';
import { TrainingBanner } from '@/components/training-banner';
import { TourView } from '@/components/tour';
import { ToastHost } from '@/components/toast';
import { AgentProvider, useAgent } from '@/lib/agent';
import { AGENT_TOUR } from '@/lib/agent-tour';
import { useAuth } from '@/lib/auth';
import { rpc } from '@/lib/carrier';
import { registerPush } from '@/lib/push';
import { startPushHealth } from '@/lib/pushHealth';
import { startTicketOutbox } from '@/lib/support';
import { useCp } from '@/theme/cp';

import { DispHome } from './disp-home';
import { AgentGates } from './gates';
import { AgCard, Sub } from './kit';
import AgSettings from './settings';
import { AgBottomBar, AgDrawer, AgTopBar, WsBar, WsChromeCtx, type WsChrome } from './shell';
import { NotLinked, TrackChooser } from './track-chooser';

export default function AgentPortal() {
  const { session } = useAuth();
  const uid = session?.user.id;
  // 0.11 — push sign-up + health, the offline ticket outbox, the SMS consent sync (all silent)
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
  useEffect(() => (uid ? startTicketOutbox() : undefined), [uid]);
  useEffect(() => {
    if (uid) rpc('sms_consent_self_sync').catch(() => {});
  }, [uid]);
  return (
    <AgentProvider>
      <Frame />
      <WhatsNew driver={false} />
      <SmsOptIn />
      {/* web boot :10141 — the portal draws first, then the hold check, then the phone gate */}
      <AgentGates />
      <ToastHost />
    </AgentProvider>
  );
}

function Loading() {
  const { p } = useCp();
  const { restart } = useAgent();
  // boot watchdog (index.html :35-55): still loading after 20 s → the same card and "Try again"; a late answer replaces it
  const [slow, setSlow] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 20000);
    return () => clearTimeout(t);
  }, [tries]);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: p.bg }} contentContainerStyle={{ padding: 14, paddingTop: 80, gap: 14 }}>
      {slow ? (
        <AgCard icon="clock" title="Agent Portal">
          <Sub>This is taking longer than usual. Our server may be busy — your account is fine.</Sub>
          <CpBtn
            title="Try again"
            onPress={() => {
              setSlow(false);
              setTries((n) => n + 1);
              restart();
            }}
          />
        </AgCard>
      ) : null}
      <SkelCard lines={2} tall={90} />
      <SkelCard lines={3} />
      <SkelCard lines={2} />
    </ScrollView>
  );
}

function Frame() {
  const { p } = useCp();
  const { phase, tab, go, nav, noTrack, refOnly } = useAgent();
  const [menu, setMenu] = useState(false);
  // tourNav (:2498): a route the portal has no tab for opens the dashboard
  const tourGo = useCallback((id: string) => go(nav.some((n) => n[0] === id) ? id : 'dashboard'), [go, nav]);
  // the dispatcher workspace's header and bottom bar while it is open (paintChrome / restoreChrome)
  const [ws, setWs] = useState<WsChrome | null>(null);
  // Android back: Dashboard first, then leave (initBackNav :2348)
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
  if (phase.k === 'loading') return <Loading />;
  if (phase.k === 'none') return <NotLinked />;
  return (
    <WsChromeCtx.Provider value={setWs}>
      <View style={{ flex: 1, backgroundColor: p.bg }}>
        {ws?.banner ? <TrainingBanner state={{ is_demo: true }} text={ws.banner} /> : null}
        <AgTopBar onMenu={() => setMenu(true)} ws={ws} noInset={!!ws?.banner} />
        <View style={{ flex: 1 }}>
          <Page />
        </View>
        {ws ? <WsBar c={ws} /> : <AgBottomBar />}
        <AgDrawer open={menu} onClose={() => setMenu(false)} />
        {/* guided tour + "?" help (:2493): not before a track is chosen; dispatcher track only (the referral flows are out of scope) */}
        {!noTrack && !refOnly ? <TourView tab={tab} go={tourGo} cfg={{ key: 'agent', role: 'dispatcher', ...AGENT_TOUR }} supportRoute="#settings" chat={false} /> : null}
      </View>
    </WsChromeCtx.Provider>
  );
}

/** render() :1764 — one page per tab */
function Page() {
  const { tab, noTrack, refOnly } = useAgent();
  if (tab === 'settings') return <AgSettings />;
  if (tab === 'dashboard') {
    if (noTrack) return <TrackChooser />;
    if (!refOnly) return <DispHome />;
  }
  // Referral-partner pages (referral, chain, earnings, payouts, verify) are outside the dispatcher track this
  // build covers; the owner decides whether a dispatcher should see them here (checklist: Decisions for the owner).
  return <Later title="Partner portal" text="This page is part of the referral-partner program. For now, please open it at loadboot.com/app/agent/ in your browser." />;
}

function Later({ title, text }: { title: string; text: string }) {
  return (
    <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 110 }}>
      <AgCard icon="info" title={title}>
        <Sub>{text}</Sub>
      </AgCard>
    </ScrollView>
  );
}
