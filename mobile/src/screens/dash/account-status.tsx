// "Account status" on the Dashboard — the premium pass asked for by the owner (7 Dec 2026).
// The old card showed two raw pills ("Pending", "Docs needed"). This one answers the carrier's real
// question — "what stands between me and booking loads?" — as four checkpoints and one next step.
// Nothing new is read from the server: the same answers the dashboard already holds.
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CpBtn, CpCard, Grad, Icon } from '@/components/cp';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { useCp, w } from '@/theme/cp';

type Step = { key: string; icon: string; title: string; sub: string; state: 'done' | 'wait' | 'todo'; go: () => void };

export function AccountStatusCard(props: {
  obDone: boolean; obSubmitted: boolean; compOk: boolean; paused: boolean; reqs: any[]; pct: number; started: boolean;
  reloadKey?: unknown; onOnboarding: () => void; onDocs: () => void; onAccount: () => void;
}) {
  const { p, x, dark } = useCp();
  const { obDone, obSubmitted, compOk, paused, reqs } = props;
  // kept in state (React Compiler: a bare peek with constant args is memoised once)
  const [pay, setPay] = useState<any>(() => peekRpc('cc_my_payment_profile'));
  useEffect(() => {
    let on = true;
    rpcCached<any>('cc_my_payment_profile').then((v) => on && setPay(v ?? null), () => {});
    return () => {
      on = false;
    };
  }, [props.reloadKey]);

  const mand = reqs.filter((r) => r.mandatory);
  const st = (r: any) => String(r.status || '').toLowerCase();
  const valid = mand.filter((r) => st(r) === 'valid').length;
  const review = mand.filter((r) => st(r) === 'pending').length;
  const bad = mand.filter((r) => ['rejected', 'expired'].includes(st(r))).length;
  const approved = obDone && !!compOk;
  const profileIn = obDone || obSubmitted;
  const payOn = !!pay && !!(pay.exists || pay.factoring_noa);
  const payWait = payOn && pay.exists && pay.verified === false;

  const steps: Step[] = [
    { key: 'profile', icon: 'building', title: 'Company profile', state: profileIn ? 'done' : 'todo', go: props.onOnboarding,
      sub: profileIn ? 'Submitted' : props.started ? props.pct + '% filled in — pick up where you left off' : 'DOT, equipment and home base — about 5 minutes' },
    { key: 'docs', icon: 'docs', title: 'Documents', state: compOk ? 'done' : review && !bad && valid + review === mand.length ? 'wait' : 'todo', go: props.onDocs,
      sub: compOk ? 'All required documents verified' : !mand.length ? 'Insurance, authority, W-9 and agreement'
        : valid + ' of ' + mand.length + ' verified' + (bad ? ' · ' + bad + ' need' + (bad === 1 ? 's' : '') + ' your action' : review ? ' · ' + review + ' in review' : '') },
    { key: 'approval', icon: 'shield', title: 'LoadBoot approval', state: approved ? 'done' : profileIn ? 'wait' : 'todo', go: props.onAccount,
      sub: approved ? 'Approved — booking is unlocked' : profileIn ? (compOk ? 'Final sign-off in progress' : 'Our team is reviewing your details') : 'Starts when your profile and documents are in' },
    { key: 'payout', icon: 'bank', title: 'Payout account', state: payOn ? (payWait ? 'wait' : 'done') : 'todo', go: props.onAccount,
      sub: pay === undefined ? 'Checking…' : payOn ? (pay.factoring_noa ? 'Paid through your factoring company' : (pay.bank_name || 'Bank account') + (pay.account_last4 ? ' ••' + pay.account_last4 : '') + (payWait ? ' · being verified' : ' · verified')) : 'Where your settlements are sent' },
  ];
  const done = steps.filter((s) => s.state === 'done').length;
  const next = steps.find((s) => s.state === 'todo');

  const ok = x('ok', '#34d399'), blue = dark ? '#7CC0FF' : '#0A6FD6', red = x('danger', '#f87171');
  const tone = paused ? red : approved ? ok : blue;
  const head = paused ? 'Account paused' : approved ? (done === 4 ? 'Approved — you are all set' : 'Approved — booking is unlocked') : profileIn ? (compOk ? 'Final approval in progress' : 'Under review') : 'Finish setup to book loads';
  const cta = paused ? null
    : next?.key === 'profile' ? (props.started ? 'Resume onboarding' : 'Start onboarding')
    : next?.key === 'docs' ? (bad ? 'Fix documents' : 'Upload documents')
    : next?.key === 'payout' ? 'Add payout account' : null;

  return (
    <CpCard style={{ padding: 0, borderColor: paused ? 'rgba(239,68,68,0.4)' : approved ? 'rgba(52,211,153,0.4)' : p.line }}>
      <View style={{ padding: 16, paddingBottom: 14, overflow: 'hidden' }}>
        <Grad colors={[paused ? 'rgba(239,68,68,0.10)' : approved ? 'rgba(52,211,153,0.13)' : 'rgba(8,131,247,0.10)', 'rgba(0,0,0,0)']} angle={135} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: paused ? 'rgba(239,68,68,0.16)' : approved ? 'rgba(52,211,153,0.18)' : 'rgba(8,131,247,0.16)' }}>
            <Icon name={approved && !paused ? 'check' : 'shield'} size={22} color={tone} sw={2.2} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.1, color: tone }}>ACCOUNT STATUS</Text>
            <Text style={{ fontFamily: w[800], fontSize: 16.5, lineHeight: 23, color: p.ink }}>{head}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontFamily: w[800], fontSize: 20, lineHeight: 22, color: p.ink }}>
              {done}
              <Text style={{ fontFamily: w[700], fontSize: 13, color: p.ink2 }}>/4</Text>
            </Text>
            <Text style={{ fontFamily: w[400], fontSize: 10.88, lineHeight: 15, color: p.ink2 }}>complete</Text>
          </View>
        </View>
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 4, now: done }} style={{ flexDirection: 'row', gap: 5, marginTop: 14 }}>
          {steps.map((s) => (
            <View key={s.key} style={{ flex: 1, height: 6, borderRadius: 99, backgroundColor: s.state === 'done' ? ok : s.state === 'wait' ? '#0883F7' : dark ? 'rgba(255,255,255,0.10)' : '#E2E8F2', opacity: s.state === 'wait' ? 0.55 : 1 }} />
          ))}
        </View>
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        {steps.map((s, i) => {
          const c = s.state === 'done' ? ok : s.state === 'wait' ? blue : p.ink2;
          return (
            <Pressable key={s.key} accessibilityRole="button" accessibilityLabel={s.title + ' — ' + s.sub} onPress={s.go}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: p.line, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: s.state === 'done' ? 'rgba(52,211,153,0.16)' : s.state === 'wait' ? 'rgba(8,131,247,0.14)' : dark ? 'rgba(255,255,255,0.06)' : '#F1F5F9' }}>
                <Icon name={s.state === 'done' ? 'check' : s.state === 'wait' ? 'clock' : s.icon} size={16} color={c} sw={s.state === 'done' ? 2.6 : 1.9} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: w[700], fontSize: 14.4, lineHeight: 20.5, color: p.ink }}>{s.title}</Text>
                <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 18.4, color: s.state === 'todo' && s.key === 'docs' && bad ? red : p.ink2 }}>{s.sub}</Text>
              </View>
              <Text style={{ fontFamily: w[800], fontSize: 10.2, letterSpacing: 0.6, color: c }}>{s.state === 'done' ? 'DONE' : s.state === 'wait' ? 'IN REVIEW' : 'TO DO'}</Text>
              <Icon name="chevR" size={15} color={p.ink2} sw={2.2} />
            </Pressable>
          );
        })}
      </View>

      <View style={{ padding: 16, paddingTop: 6 }}>
        {cta && next ? (
          <CpBtn title={cta + ' →'} onPress={next.go} style={{ alignSelf: 'stretch' }} />
        ) : (
          <CpBtn ghost title="Review account" onPress={props.onAccount} style={{ alignSelf: 'stretch' }} />
        )}
        {!cta && !paused && !approved ? (
          <Text style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 18.2, color: p.ink2, marginTop: 8 }}>Nothing more is needed from you right now — we notify you the moment booking unlocks.</Text>
        ) : null}
      </View>
    </CpCard>
  );
}
