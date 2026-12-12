// Onboarding step 4 — Dispatch preferences, premium pass (owner's ask, 12 Dec 2026). Same answers, same save
// (preferred_lanes is still one comma list), easier to give:
//   · rate floor: − / + in 5-cent steps, quick picks, and what the floor means on a real load;
//   · where you run: a start from the home base (one tap), region cards that show their states, an exact-state picker,
//     a From → To lane, and "Your picks" with a remove on each.
// A region is saved by its name and a state by its two-letter code, because that is what the matcher reads
// (app_private.match_lane_states: region names + 2-letter codes). The old "Texas" chip saved the word, which the
// matcher did not read — it is now the state TX. The where/lane picker itself is components/run-picker.tsx (shared with
// Account → Dispatch). Web twin: prefsStep() in app/carrier/app.js.
import { Pressable, Text, View } from 'react-native';

import { Grad, Icon } from '@/components/cp';
import { Field, FormSec } from '@/components/cpx';
import { LanePicker, WherePicker, runPicks, runSummary } from '@/components/run-picker';
import { DEADHEAD, type Prefs, type Prof } from '@/lib/onboarding';
import { BadMark, ChipGrid, useBad } from '@/screens/onboarding/kit';
import { useCp, w } from '@/theme/cp';

const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

function Stepper({ sign, label, off, onPress }: { sign: string; label: string; off: boolean; onPress: () => void }) {
  const { p, dark } = useCp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={off} onPress={onPress}
      style={({ pressed }) => ({ width: 50, height: 54, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: p.line, backgroundColor: pressed ? p.line : dark ? 'rgba(255,255,255,0.05)' : '#FFFFFF', opacity: off ? 0.4 : 1 })}>
      <Text style={{ fontFamily: w[800], fontSize: 24, lineHeight: 28, color: p.ink }}>{sign}</Text>
    </Pressable>
  );
}

export function PrefsStep({ f, dpf, setP, edit }: { f: Prof; dpf: Prefs; setP: (p: Partial<Prefs>) => void; auto: Record<string, string>; edit: (n: number) => void }) {
  const { p, x, dark } = useCp();
  const picks = runPicks(dpf.preferred_lanes.split(','));
  const save = (next: string[]) => setP({ preferred_lanes: next.join(', ') });

  const rpm = Number(dpf.min_rpm) || 0;
  const step = (d: number) => setP({ min_rpm: Math.max(0.5, Math.min(15, Math.round(((rpm || 2.25 - d) + d) * 100) / 100)).toFixed(2) });

  const soft = dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF';
  const ink3 = x('ink3', '#94a3b8');
  const where = runSummary(picks);
  const badRate = useBad('min_rpm');

  return (
    <View>
      <FormSec icon="tag" title="Your rate floor *" sub="We never offer you a load that pays less per mile than this.">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Stepper sign="−" label="5 cents less" off={rpm <= 0.5} onPress={() => step(-0.05)} />
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, height: 54, borderRadius: 15, borderWidth: 1.5, borderColor: badRate ? '#dc2626' : rpm ? '#0883F7' : p.line, paddingHorizontal: 12, backgroundColor: soft }}>
            <Text style={{ fontFamily: w[800], fontSize: 22, color: p.ink }}>$</Text>
            <Field accessibilityLabel="Minimum rate, dollars per mile" value={dpf.min_rpm} onChangeText={(v) => setP({ min_rpm: v.replace(/[^0-9.]/g, '') })} placeholder="2.25" keyboardType="decimal-pad"
              style={{ flex: 1, minWidth: 0, borderWidth: 0, boxShadow: 'none', outlineStyle: 'none' as 'solid', backgroundColor: 'transparent', paddingHorizontal: 0, fontFamily: w[800], fontSize: 22, minHeight: 48 }} />
            <Text style={{ fontFamily: w[700], fontSize: 13.12, color: ink3 }}>/ mile</Text>
          </View>
          <Stepper sign="+" label="5 cents more" off={rpm >= 15} onPress={() => step(0.05)} />
        </View>
        <BadMark k="min_rpm" />
        {rpm ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[500, 1000].map((mi) => (
              <View key={mi} style={{ flex: 1, borderRadius: 13, borderWidth: 1, borderColor: p.line, paddingVertical: 9, paddingHorizontal: 12, backgroundColor: soft }}>
                <Text style={{ fontFamily: w[500], fontSize: 11.84, color: ink3 }}>{mi.toLocaleString('en-US') + ' miles · at least'}</Text>
                <Text style={{ fontFamily: w[800], fontSize: 17.6, lineHeight: 24, color: p.ink, fontVariant: ['tabular-nums'] }}>{money(rpm * mi)}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 17, color: ink3 }}>Type your rate, or use − / + to set it to the cent. You can change it any time in Account.</Text>
        )}
      </FormSec>

      <FormSec icon="nav" title="Where you like to run *" sub="One tap is enough. Add as many as you like.">
        <WherePicker picks={picks} save={save} homeBase={f.home_base} />
        <BadMark k="preferred_lanes" text="Required — pick at least one to continue" />
      </FormSec>

      <FormSec icon="send" title="A lane you run often" sub="Optional. From → To, or just one city.">
        <LanePicker picks={picks} save={save} homeBase={f.home_base} />
      </FormSec>

      <FormSec icon="gps" title="Max deadhead" sub="Empty miles you accept to reach a pickup.">
        <ChipGrid min={64} items={DEADHEAD.map((r) => ({ key: r, label: r + ' mi', on: dpf.max_deadhead_miles === r, onPress: () => setP({ max_deadhead_miles: dpf.max_deadhead_miles === r ? '' : r }) }))} />
      </FormSec>

      {rpm && where ? (
        <View style={{ marginTop: 12, borderRadius: 18, overflow: 'hidden', padding: 15 }}>
          <Grad colors={['#07162F', '#0B2A62', '#1257C9']} angle={150} stops={[0, 0.58, 1]} />
          <Text style={{ fontFamily: w[800], fontSize: 11.2, letterSpacing: 1.3, color: 'rgba(255,255,255,0.72)' }}>YOUR DISPATCH RULE</Text>
          <Text style={{ fontFamily: w[800], fontSize: 15.36, lineHeight: 22, color: '#FFFFFF', marginTop: 5 }}>
            {'Loads at $' + rpm.toFixed(2) + '/mile or better, in ' + where + (dpf.max_deadhead_miles ? ', within ' + dpf.max_deadhead_miles + ' empty miles' : '') + '.'}
          </Text>
          <Text style={{ fontFamily: w[500], fontSize: 12.16, lineHeight: 17, color: 'rgba(255,255,255,0.78)', marginTop: 3 }}>Your dispatcher works from this. Change it any time in Account.</Text>
        </View>
      ) : null}

      <View style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, borderColor: p.line, padding: 12, backgroundColor: soft }}>
        <Icon name="pin" size={16} color="#10b981" sw={2} />
        <Text style={{ flex: 1, fontFamily: w[500], fontSize: 13.12, lineHeight: 19, color: p.ink2 }}>
          {'Home base '}
          <Text style={{ fontFamily: w[800], color: p.ink }}>{f.home_base || '—'}</Text>
          {f.radius_miles ? ' · ' + f.radius_miles + ' mi' : ''}
          {' · equipment '}
          <Text style={{ fontFamily: w[800], color: p.ink }}>{f.equipment_types.join(', ') || '—'}</Text>
          {' — already saved from step 2.'}
        </Text>
        <Text accessibilityRole="button" onPress={() => edit(1)} style={{ fontFamily: w[800], fontSize: 13.12, color: x('link', '#0883F7'), paddingVertical: 8 }}>
          Edit
        </Text>
      </View>
    </View>
  );
}
