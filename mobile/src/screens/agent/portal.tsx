// The signed-in Agent Portal (web: boot :10114-10143 and agentPortal() in app/carrier/app.js :1054-2510).
// Boot extras the carrier Gate runs for carriers run here for agents too (checklist 0.11), then the shell
// (section 1) with its tabs, then the hold / phone-gate locks over everything.
// Not released: nothing here goes out before the owner's batch release.
import { useEffect, useState } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';

import { SmsOptIn, WhatsNew } from '@/components/boot-sheets';
import { SkelCard } from '@/components/skeleton';
import { TrainingBanner } from '@/components/training-banner';
import { ToastHost } from '@/components/toast';
import { AgentProvider, useAgent } from '@/lib/agent';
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
  return (
    <ScrollView style={{ flex: 1, backgroundColor: p.bg }} contentContainerStyle={{ padding: 14, paddingTop: 80, gap: 14 }}>
      <SkelCard lines={2} tall={90} />
      <SkelCard lines={3} />
      <SkelCard lines={2} />
    </ScrollView>
  );
}

function Frame() {
  const { p } = useCp();
  const { phase, tab, go } = useAgent();
  const [menu, setMenu] = useState(false);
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
