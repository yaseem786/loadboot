// The dispatcher dashboard (renderDispatcherHome, app/carrier/app.js :1274-1745): one read of
// dispatcher_my_status decides the page.
//   no profile / draft      → the application form
//   skills_test             → ID card + the carrier chooser once the pass is released, else the test itself
//   trial / verified / active → ID card + status + chooser (no carrier yet) + the workspace
//   anything else           → the status cards, in the web's order
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView } from 'react-native';

import { CpBtn } from '@/components/cp';
import { SkelCard } from '@/components/skeleton';
import { dispatcherMyStatus, peekDispStatus, type DispProfile, type DispStatus } from '@/lib/agent-disp';
import { useCp } from '@/theme/cp';

import { ChooseCarrier, useCarrierOptions } from './disp-choose';
import { DAcademy, DSteps } from './disp-edu';
import { DispApply } from './disp-apply';
import { AsgCards, IdVerifyCard, ReapplyCard, RejPanel, ReferralUpsell, RulesCard, StatusCard, WaitBanner } from './disp-status';
import { DispTest } from './disp-test';
import { AgCard, Seg, Sub } from './kit';

type Load = { d: DispStatus | null; err: string | null; done: boolean };

export function DispHome() {
  const [st, setSt] = useState<Load>(() => {
    const d = peekDispStatus();
    return { d: d || null, err: null, done: !!d };
  });
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    try {
      const d = await dispatcherMyStatus();
      setSt({ d, err: null, done: true });
    } catch (e) {
      setSt((s) => ({ d: s.d, err: (e as Error).message || 'could not load', done: true }));
    }
  }, []);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  const pull = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const { d, err, done } = st;
  if (!done)
    return (
      <Page>
        <SkelCard lines={2} tall={90} />
        <SkelCard lines={4} />
        <SkelCard lines={3} />
      </Page>
    );
  // native: a failed read shows a retry instead of a blank application form (the web falls through to the form)
  if (!d && err)
    return (
      <Page>
        <AgCard title="Dashboard">
          <Sub>{'Could not load your dispatcher profile (' + err + '). Check your connection and try again.'}</Sub>
          <CpBtn title="Try again" size="sm" fit onPress={load} />
        </AgCard>
      </Page>
    );
  const prof = d && d.profile;
  if (!prof || prof.status === 'applied') return <DispApply prof={prof || null} onDone={load} />;
  const status = prof.status;
  const asg = (d!.assignments || []).filter((a: any) => a.status !== 'ended');
  const refresh = <RefreshControl refreshing={refreshing} onRefresh={pull} />;

  if (status === 'skills_test') return <ChooseOrTest prof={prof} />;

  if (['trial', 'verified', 'active'].includes(status))
    return (
      <Page refresh={refresh}>
        <IdVerifyCard prof={prof} />
        <StatusCard prof={prof} />
        {!asg.length && status !== 'active' ? <InlineChooser /> : null}
        {/* the dispatcher workspace (Today, Trucks, Bookings, Brokers, Money, Messages, Board, KPIs) lands here: checklist sections 3-5 */}
        <AgCard title="Your workspace">
          <Sub>The dispatcher workspace is being moved into the app next. Until then, open it at loadboot.com/app/agent/ in your browser.</Sub>
        </AgCard>
      </Page>
    );

  // the status cards, in the web's order: ID, wait banner, referral upsell, status / rejected (+ re-apply),
  // carriers, rules; the path card goes in at index 1, the academy last
  const cards: ReactNode[] = [];
  cards.push(<IdVerifyCard key="id" prof={prof} />);
  if (['screening', 'skills_test'].includes(status)) cards.push(<WaitBanner key="wait" />);
  if (['screening', 'skills_test', 'trial'].includes(status)) cards.push(<ReferralUpsell key="ref" />);
  if (status === 'rejected') {
    cards.push(<RejPanel key="rej" prof={prof} />);
    cards.push(<ReapplyCard key="reapply" onReopened={load} />);
  } else cards.push(<StatusCard key="status" prof={prof} />);
  cards.push(<AsgCards key="asg" d={d!} prof={prof} />);
  if (status !== 'rejected') cards.push(<RulesCard key="rules" />);
  if (['screening', 'skills_test', 'trial', 'verified'].includes(status)) cards.splice(1, 0, <DSteps key="steps" status={status} />);
  cards.push(<DAcademy key="academy" />);
  return <Page refresh={refresh}>{cards}</Page>;
}

function Page({ children, refresh }: { children: ReactNode; refresh?: React.ReactElement<React.ComponentProps<typeof RefreshControl>> }) {
  const { p } = useCp();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: p.bg }} refreshControl={refresh} contentContainerStyle={{ padding: 14, paddingBottom: 110, gap: 14 }}>
      {children}
    </ScrollView>
  );
}

/** skills_test: once the pass is released the chooser comes first and the result moves one tab over (bl_disp_0442) */
function ChooseOrTest({ prof }: { prof: DispProfile }) {
  const c = useCarrierOptions();
  const [tab, setTab] = useState<'choose' | 'test'>('choose');
  const id = <IdVerifyCard prof={prof} />;
  if (!c.done)
    return (
      <Page>
        {id}
        <SkelCard lines={2} tall={90} />
        <SkelCard lines={3} />
      </Page>
    );
  if (!c.show) return <DispTest top={id} />;
  const tabs = (
    <Seg
      value={tab}
      onChange={setTab}
      options={[
        ['choose', 'Choose your carrier'],
        ['test', 'Your test result'],
      ]}
    />
  );
  if (tab === 'test')
    return (
      <DispTest
        top={
          <>
            {id}
            {tabs}
          </>
        }
      />
    );
  return (
    <Page refresh={<RefreshControl refreshing={false} onRefresh={c.reload} />}>
      {id}
      {tabs}
      <ChooseCarrier key={c.n} o={c.o!} cap={c.cap} reload={c.reload} />
    </Page>
  );
}

/** trial / verified with no carrier yet: the chooser sits above the workspace (nothing shows when there is nothing to choose) */
function InlineChooser() {
  const c = useCarrierOptions();
  if (!c.done || !c.show) return null;
  return <ChooseCarrier key={c.n} o={c.o!} cap={c.cap} reload={c.reload} />;
}
