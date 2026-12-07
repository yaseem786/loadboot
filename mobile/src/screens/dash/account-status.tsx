// "Account status" on the Dashboard — the premium pass asked for by the owner (7 Dec 2026).
// The old card showed two raw pills ("Pending", "Docs needed"). This one answers the carrier's real
// question — "what stands between me and booking loads?" — as four checkpoints and one next step.
// Nothing new is read from the server: the same answers the dashboard already holds.
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { CpBtn, CpCard, Grad, Icon } from '@/components/cp';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { useCp, w } from '@/theme/cp';

const RING = 2 * Math.PI * 20;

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
  const badDoc = mand.find((r) => ['rejected', 'expired'].includes(st(r)));
  const alarm = paused || (!!bad && !approved);
  const tone = alarm ? red : approved ? ok : blue;
  const head = paused ? 'Account paused' : approved ? (done === 4 ? 'Approved — all set' : 'Approved — booking open') : bad ? (bad === 1 ? '1 document needs you' : bad + ' documents need you') : profileIn ? (compOk ? 'Final approval in progress' : 'Under review') : 'Finish your setup';
  const cta = paused ? null
    : next?.key === 'profile' ? (props.started ? 'Resume onboarding' : 'Start onboarding')
    : next?.key === 'docs' ? (bad ? 'Fix documents' : 'Upload documents')
    : next?.key === 'payout' ? 'Add payout account' : null;

  return (
    <CpCard style={{ padding: 0, borderColor: alarm ? 'rgba(239,68,68,0.4)' : approved ? 'rgba(52,211,153,0.4)' : p.line }}>
      <View style={{ padding: 16, paddingBottom: 16, overflow: 'hidden', borderBottomWidth: 1, borderBottomColor: p.line }}>
        <Grad colors={[alarm ? 'rgba(239,68,68,0.10)' : approved ? 'rgba(52,211,153,0.13)' : 'rgba(8,131,247,0.10)', 'rgba(0,0,0,0)']} angle={135} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: alarm ? 'rgba(239,68,68,0.16)' : approved ? 'rgba(52,211,153,0.18)' : 'rgba(8,131,247,0.16)' }}>
            <Icon name={alarm ? 'alert' : approved ? 'check' : 'shield'} size={22} color={tone} sw={2.2} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.1, color: tone }}>ACCOUNT STATUS</Text>
            <Text style={{ fontFamily: w[800], fontSize: 16.5, lineHeight: 23, color: p.ink }}>{head}</Text>
          </View>
          <View accessibilityRole="progressbar" accessibilityLabel={done + ' of 4 complete'} accessibilityValue={{ min: 0, max: 4, now: done }} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={48} height={48} style={{ position: 'absolute' }}>
              <Circle cx={24} cy={24} r={20} fill="none" stroke={dark ? 'rgba(255,255,255,0.12)' : '#DCE5F0'} strokeWidth={5} />
              <Circle cx={24} cy={24} r={20} fill="none" stroke={paused ? red : done === 4 ? ok : '#0883F7'} strokeWidth={5} strokeLinecap="round" strokeDasharray={`${(done / 4) * RING} ${RING}`} transform="rotate(-90 24 24)" />
            </Svg>
            <Text style={{ fontFamily: w[800], fontSize: 13.5, color: p.ink }}>{done + '/4'}</Text>
          </View>
        </View>
        {badDoc && !approved ? (
          <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19, color: p.ink, opacity: 0.85, marginTop: 10 }}>
            <Text style={{ fontFamily: w[700] }}>{badDoc.name}</Text>
            {badDoc.note ? ' — ' + (String(badDoc.note).length > 110 ? String(badDoc.note).slice(0, 110).replace(/\s+\S*$/, '') + '…' : String(badDoc.note)) : st(badDoc) === 'expired' ? ' has expired — upload the new one.' : ' was not accepted — upload it again.'}
          </Text>
        ) : profileIn && !approved && !paused ? (
          <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19, color: p.ink, opacity: 0.8, marginTop: 10 }}>{compOk ? 'Every document passed review. Our team gives the final sign-off.' : 'Our team is checking your details and documents.'} You get a notification the moment booking unlocks.</Text>
        ) : null}
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
        {steps.map((s, i) => {
          const c = s.state === 'done' ? ok : s.state === 'wait' ? blue : p.ink2;
          const chipBg = s.state === 'done' ? 'rgba(52,211,153,0.16)' : s.state === 'wait' ? 'rgba(8,131,247,0.14)' : dark ? 'rgba(255,255,255,0.07)' : '#EEF2F7';
          const isNext = next?.key === s.key && !paused;
          return (
            <Pressable key={s.key} accessibilityRole="button" accessibilityLabel={s.title + ' — ' + s.sub} onPress={s.go}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'stretch', gap: 12, opacity: pressed ? 0.7 : 1 })}>
              {/* the rail: a numbered dot and the line down to the next step */}
              <View style={{ width: 34, alignItems: 'center' }}>
                <View style={{ width: 2, height: 9, backgroundColor: i ? (steps[i - 1].state === 'done' ? ok : p.line) : 'transparent' }} />
                <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: s.state === 'done' ? ok : isNext ? '#0883F7' : chipBg, borderWidth: s.state === 'todo' && !isNext ? 1 : 0, borderColor: p.line }}>
                  {s.state === 'done' ? <Icon name="check" size={16} color={dark ? '#06281B' : '#FFFFFF'} sw={3} /> : s.state === 'wait' ? <Icon name="clock" size={16} color={blue} sw={2} /> : <Icon name={s.icon} size={16} color={isNext ? '#FFFFFF' : p.ink2} sw={1.9} />}
                </View>
                <View style={{ width: 2, flex: 1, minHeight: 9, backgroundColor: i < steps.length - 1 ? (s.state === 'done' ? ok : p.line) : 'transparent' }} />
              </View>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: w[700], fontSize: 14.4, lineHeight: 20.5, color: p.ink }}>{s.title}</Text>
                  <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 18, color: s.state === 'todo' && s.key === 'docs' && bad ? red : p.ink2 }}>{s.sub}</Text>
                </View>
                <View style={{ borderRadius: 99, paddingVertical: 3, paddingHorizontal: 8, backgroundColor: isNext ? 'rgba(8,131,247,0.14)' : chipBg }}>
                  <Text style={{ fontFamily: w[800], fontSize: 9.8, letterSpacing: 0.5, color: isNext ? blue : c }}>{s.state === 'done' ? 'DONE' : s.state === 'wait' ? 'IN REVIEW' : isNext ? 'NEXT' : 'TO DO'}</Text>
                </View>
                <Icon name="chevR" size={15} color={p.ink2} sw={2.2} />
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={{ padding: 16, paddingTop: 10 }}>
        {cta && next ? (
          <CpBtn title={cta + ' →'} fill={bad && next.key === 'docs' ? ['#DC2626', '#F87171'] : undefined} onPress={next.go} style={{ alignSelf: 'stretch' }} />
        ) : (
          <CpBtn ghost title="Review account" onPress={props.onAccount} style={{ alignSelf: 'stretch' }} />
        )}
      </View>
    </CpCard>
  );
}
