// Onboarding step 4 — Dispatch preferences, premium pass (owner's ask, 12 Dec 2026). Same answers, same save
// (preferred_lanes is still one comma list), easier to give:
//   · rate floor: − / + in 5-cent steps, quick picks, and what the floor means on a real load;
//   · where you run: a start from the home base (one tap), region cards that show their states, an exact-state picker,
//     a From → To lane, and "Your picks" with a remove on each.
// A region is saved by its name and a state by its two-letter code, because that is what the matcher reads
// (app_private.match_lane_states: region names + 2-letter codes). The old "Texas" chip saved the word, which the
// matcher did not read — it is now the state TX. Web twin: prefsStep() in app/carrier/app.js.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CpBtn, Grad, Icon } from '@/components/cp';
import { Field, FormSec } from '@/components/cpx';
import { US_CITIES } from '@/data/us-places';
import { DEADHEAD, RPM_QUICK, type Prefs, type Prof } from '@/lib/onboarding';
import { AutoTag, ChipGrid } from '@/screens/onboarding/kit';
import { useCp, w } from '@/theme/cp';

const ALL = 'All 48 states';
/** the matcher's own region lists (match_lane_states) — a card must show exactly what picking it covers */
export const RUN_REGIONS: [string, string[]][] = [
  ['Southeast', ['VA', 'NC', 'SC', 'GA', 'FL', 'AL', 'MS', 'TN', 'KY']],
  ['Midwest', ['OH', 'MI', 'IN', 'IL', 'WI', 'MN', 'IA', 'MO', 'KS', 'NE', 'SD', 'ND']],
  ['Northeast', ['ME', 'NH', 'VT', 'MA', 'RI', 'CT', 'NY', 'NJ', 'PA']],
  ['Southwest', ['AZ', 'NM', 'TX', 'OK', 'NV']],
  ['West Coast', ['CA', 'OR', 'WA']],
];
const MORE_STATES = ['AR', 'LA', 'WV', 'DE', 'MD', 'CO', 'UT', 'ID', 'MT', 'WY'];
const STATE_CODES = RUN_REGIONS.flatMap((r) => r[1]).concat(MORE_STATES);
const isRegion = (v: string) => RUN_REGIONS.some((r) => r[0] === v);
const isState = (v: string) => STATE_CODES.includes(v);
const regionOf = (st: string) => (RUN_REGIONS.find((r) => r[1].includes(st)) || [''])[0];
const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
/** the saved list as this step reads it: the old "Texas" chip is the state TX */
const picksOf = (s: string) => Array.from(new Set(list(s).map((l) => (l === 'Texas' ? 'TX' : l))));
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

/** a picked item with its own remove */
function Pick({ label, onRemove }: { label: string; onRemove: () => void }) {
  const { dark } = useCp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={'Remove ' + label} onPress={onRemove} hitSlop={4}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, borderRadius: 999, paddingLeft: 12, paddingRight: 8, backgroundColor: dark ? 'rgba(8,131,247,0.22)' : 'rgba(8,131,247,0.10)', borderWidth: 1, borderColor: dark ? 'rgba(95,176,255,0.40)' : 'rgba(8,131,247,0.28)' }}>
      <Text style={{ fontFamily: w[700], fontSize: 13.12, color: dark ? '#cfe6ff' : '#0B5CC0' }}>{label}</Text>
      <View style={{ width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(255,255,255,0.14)' : 'rgba(8,131,247,0.16)' }}>
        <Icon name="x" size={11} color={dark ? '#cfe6ff' : '#0B5CC0'} sw={2.6} />
      </View>
    </Pressable>
  );
}

export function PrefsStep({ f, dpf, setP, edit }: { f: Prof; dpf: Prefs; setP: (p: Partial<Prefs>) => void; auto: Record<string, string>; edit: (n: number) => void }) {
  const { p, x, dark } = useCp();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<'' | 'from' | 'to'>(''); // which lane box is being filled: its city list shows under the pair
  const picks = picksOf(dpf.preferred_lanes);
  const all = picks.includes(ALL);
  const save = (next: string[]) => setP({ preferred_lanes: next.join(', ') });
  const has = (v: string) => picks.includes(v);
  const toggle = (v: string) => save(has(v) ? picks.filter((c) => c !== v) : [...picks.filter((c) => c !== ALL), v]);
  /** a state inside a picked region: tapping it keeps the rest of that region, state by state */
  const tapState = (st: string) => {
    const rg = regionOf(st);
    if (rg && has(rg)) {
      const rest = (RUN_REGIONS.find((r) => r[0] === rg) as [string, string[]])[1].filter((s) => s !== st && !has(s));
      return save([...picks.filter((c) => c !== rg), ...rest]);
    }
    toggle(st);
  };
  const tapRegion = (rg: string, sts: string[]) => (has(rg) ? save(picks.filter((c) => c !== rg)) : save([...picks.filter((c) => c !== ALL && !sts.includes(c)), rg]));
  const covered = new Set<string>(all ? STATE_CODES : picks.flatMap((v) => (isState(v) ? [v] : (RUN_REGIONS.find((r) => r[0] === v) || ['', []])[1])));
  const lanes = picks.filter((v) => v !== ALL && !isRegion(v) && !isState(v));
  const places = picks.filter((v) => !lanes.includes(v));

  const rpm = Number(dpf.min_rpm) || 0;
  const step = (d: number) => setP({ min_rpm: Math.max(0.5, Math.min(15, Math.round(((rpm || 2.25 - d) + d) * 100) / 100)).toFixed(2) });

  const homeSt = (String(f.home_base || '').match(/,\s*([A-Za-z]{2})\b/) || ['', ''])[1].toUpperCase();
  const home = isState(homeSt) ? homeSt : '';
  const homeRg = home ? regionOf(home) : '';
  const homeDone = !home || all || covered.has(home);
  const addHome = () => save([...picks.filter((c) => c !== ALL && !(homeRg && (RUN_REGIONS.find((r) => r[0] === homeRg) as [string, string[]])[1].includes(c))), homeRg || home]);

  const addLane = () => {
    // the saved list is comma-separated, so a lane carries no comma: "Dallas TX → Atlanta GA" (the matcher still reads TX and GA)
    const a = from.replace(/,/g, ' ').replace(/\s+/g, ' ').trim(), b = to.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
    const v = a && b ? a + ' → ' + b : a || b;
    if (v && !has(v)) save([...picks.filter((c) => c !== ALL), v]);
    setFrom('');
    setTo('');
  };

  // the open box's cities: what was typed (a city or a state code), else the home city, then the home state's cities
  const q = (side === 'from' ? from : side === 'to' ? to : '').trim().toLowerCase();
  const hits = !side ? [] : (q
    ? US_CITIES.filter((c) => c.toLowerCase().startsWith(q)).concat(US_CITIES.filter((c) => !c.toLowerCase().startsWith(q) && (c.toLowerCase().includes(q) || c.slice(-2).toLowerCase() === q)))
    : US_CITIES.filter((c) => c === f.home_base).concat(US_CITIES.filter((c) => c !== f.home_base && home && c.endsWith(', ' + home)), US_CITIES.filter((c) => !home || !c.endsWith(', ' + home)))
  ).filter((c) => c.toLowerCase() !== q).slice(0, 7);

  const soft = dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF';
  const ink3 = x('ink3', '#94a3b8');
  const joined = { flex: 1, minWidth: 0, height: 50, minHeight: 50, borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', paddingHorizontal: 12, boxShadow: 'none', outlineStyle: 'none' as 'solid' } as const;
  const where = all ? 'all 48 states' : covered.size ? covered.size + (covered.size === 1 ? ' state' : ' states') + (lanes.length ? ' + ' + lanes.length + (lanes.length === 1 ? ' lane' : ' lanes') : '') : lanes.length ? lanes.length + (lanes.length === 1 ? ' lane' : ' lanes') : '';

  return (
    <View>
      <FormSec icon="tag" title="Your rate floor *" sub="We never offer you a load that pays less per mile than this.">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Stepper sign="−" label="5 cents less" off={rpm <= 0.5} onPress={() => step(-0.05)} />
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, height: 54, borderRadius: 15, borderWidth: 1.5, borderColor: rpm ? '#0883F7' : p.line, paddingHorizontal: 12, backgroundColor: soft }}>
            <Text style={{ fontFamily: w[800], fontSize: 22, color: p.ink }}>$</Text>
            <Field accessibilityLabel="Minimum rate, dollars per mile" value={dpf.min_rpm} onChangeText={(v) => setP({ min_rpm: v.replace(/[^0-9.]/g, '') })} placeholder="2.25" keyboardType="decimal-pad"
              style={{ flex: 1, minWidth: 0, borderWidth: 0, boxShadow: 'none', outlineStyle: 'none' as 'solid', backgroundColor: 'transparent', paddingHorizontal: 0, fontFamily: w[800], fontSize: 22, minHeight: 48 }} />
            <Text style={{ fontFamily: w[700], fontSize: 13.12, color: ink3 }}>/ mile</Text>
          </View>
          <Stepper sign="+" label="5 cents more" off={rpm >= 15} onPress={() => step(0.05)} />
        </View>
        <ChipGrid min={52} items={RPM_QUICK.map((r) => ({ key: r, label: '$' + r, on: rpm === Number(r), onPress: () => setP({ min_rpm: r }) }))} />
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
          <Text style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 17, color: ink3 }}>Tap a rate, or use − / + to set it to the cent. You can change it any time in Account.</Text>
        )}
      </FormSec>

      <FormSec icon="nav" title="Where you like to run *" sub="One tap is enough. Add as many as you like.">
        {home && !homeDone ? (
          <View style={{ borderRadius: 15, borderWidth: 1, borderColor: 'rgba(16,185,129,0.34)', padding: 12, gap: 9, backgroundColor: dark ? 'rgba(16,185,129,0.09)' : 'rgba(16,185,129,0.06)' }}>
            <AutoTag from="From your home base" />
            <Text style={{ fontFamily: w[800], fontSize: 14.4, color: p.ink }}>Start around home</Text>
            <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 18, color: p.ink2 }}>
              {'You are based in ' + f.home_base + '. ' + (homeRg ? 'That is the ' + homeRg + ' region (' + (RUN_REGIONS.find((r) => r[0] === homeRg) as [string, string[]])[1].join(', ') + ').' : 'Start with ' + home + ' and add more below.')}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <CpBtn size="sm" title={'Add ' + (homeRg || home)} onPress={addHome} style={{ flex: 1 }} />
              {homeRg ? <CpBtn size="sm" ghost title={'Only ' + home} onPress={() => toggle(home)} style={{ flex: 1 }} /> : null}
            </View>
          </View>
        ) : null}

        <Pressable accessibilityRole="switch" accessibilityState={{ checked: all }} onPress={() => save(all ? picks.filter((c) => c !== ALL) : [ALL, ...lanes])}
          style={{ borderRadius: 16, overflow: 'hidden', borderWidth: all ? 0 : 1, borderColor: p.line, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: all ? 'transparent' : soft }}>
          {all ? <Grad colors={['#0B2A62', '#1257C9', '#0883F7']} angle={120} stops={[0, 0.6, 1]} /> : null}
          <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: all ? 'rgba(255,255,255,0.18)' : dark ? 'rgba(255,255,255,0.07)' : '#EEF3FA' }}>
            <Icon name="nav" size={18} color={all ? '#FFFFFF' : dark ? '#b9c6db' : '#475569'} sw={2} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: w[800], fontSize: 14.4, lineHeight: 19, color: all ? '#FFFFFF' : p.ink }}>All 48 states</Text>
            <Text style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 17, color: all ? 'rgba(255,255,255,0.82)' : ink3 }}>{all ? 'You see loads everywhere. Tap to pick regions instead.' : 'I run anywhere — show me every load.'}</Text>
          </View>
          <View style={{ width: 46, height: 28, borderRadius: 14, padding: 3, backgroundColor: all ? '#34d399' : dark ? 'rgba(255,255,255,0.14)' : '#cbd5e1', alignItems: all ? 'flex-end' : 'flex-start' }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' }} />
          </View>
        </Pressable>

        {all ? null : (
          <View style={{ gap: 9 }}>
            <Text style={{ fontFamily: w[800], fontSize: 11.2, letterSpacing: 1.1, color: ink3, marginTop: 2 }}>REGIONS</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {RUN_REGIONS.map(([rg, sts]) => {
                const on = has(rg);
                const some = on ? sts.length : sts.filter((s) => has(s)).length;
                return (
                  <Pressable key={rg} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={rg + ', ' + sts.length + ' states'} onPress={() => tapRegion(rg, sts)}
                    style={({ pressed }) => ({ flexBasis: '47%', flexGrow: 1, minHeight: 74, borderRadius: 16, borderWidth: on ? 2 : 1, borderColor: on ? '#0883F7' : some ? 'rgba(8,131,247,0.45)' : p.line, paddingVertical: on ? 10 : 11, paddingHorizontal: on ? 11 : 12, backgroundColor: on ? (dark ? 'rgba(8,131,247,0.16)' : 'rgba(8,131,247,0.07)') : pressed ? p.line : soft })}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <Text style={{ flexShrink: 1, fontFamily: w[800], fontSize: 14.08, color: p.ink }}>{rg}</Text>
                      <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 0 : 1.5, borderColor: dark ? 'rgba(255,255,255,0.25)' : '#cbd5e1', backgroundColor: on ? '#0883F7' : 'transparent' }}>
                        {on ? <Icon name="check" size={13} color="#FFFFFF" sw={3} /> : null}
                      </View>
                    </View>
                    <Text style={{ fontFamily: w[700], fontSize: 11.52, color: on || some ? (dark ? '#5fb0ff' : '#0883F7') : ink3, marginTop: 2 }}>{on ? 'All ' + sts.length + ' states' : some ? some + ' of ' + sts.length + ' states' : sts.length + ' states'}</Text>
                    <Text style={{ fontFamily: w[500], fontSize: 11.52, lineHeight: 16, color: ink3, marginTop: 1 }}>{sts.join(' · ')}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: open ? '#0883F7' : p.line, paddingHorizontal: 13, backgroundColor: soft }}>
              <Icon name="pin" size={16} color={dark ? '#5fb0ff' : '#0883F7'} sw={2} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: w[800], fontSize: 13.76, color: p.ink }}>Pick exact states</Text>
                <Text style={{ fontFamily: w[400], fontSize: 11.84, color: ink3 }}>{covered.size ? covered.size + ' of 48 chosen' : 'Choose state by state'}</Text>
              </View>
              <Text style={{ fontFamily: w[800], fontSize: 13.12, color: x('link', '#0883F7') }}>{open ? 'Done' : 'Open'}</Text>
            </Pressable>
            {open ? (
              <View style={{ borderRadius: 15, borderWidth: 1, borderColor: p.line, padding: 12, gap: 11, backgroundColor: soft }}>
                {RUN_REGIONS.concat([['More states', MORE_STATES]]).map(([rg, sts]) => (
                  <View key={rg} style={{ gap: 6 }}>
                    <Text style={{ fontFamily: w[800], fontSize: 11.2, letterSpacing: 1, color: ink3 }}>{rg.toUpperCase()}</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {sts.map((st) => {
                        const on = covered.has(st);
                        return (
                          <Pressable key={st} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={st} onPress={() => tapState(st)} hitSlop={2}
                            style={{ width: 46, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? '#0883F7' : dark ? 'rgba(255,255,255,0.12)' : '#e2e8f2', backgroundColor: on ? '#0883F7' : dark ? 'rgba(255,255,255,0.05)' : '#f1f5f9' }}>
                            <Text style={{ fontFamily: w[800], fontSize: 12.8, color: on ? '#FFFFFF' : dark ? '#b9c6db' : '#475569' }}>{st}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        )}

        {places.length ? (
          <View style={{ borderRadius: 15, borderWidth: 1, borderColor: p.line, padding: 12, gap: 9, backgroundColor: soft }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: w[800], fontSize: 13.44, color: p.ink }}>{'Your picks · ' + places.length}</Text>
              <Text accessibilityRole="button" onPress={() => save(lanes)} style={{ fontFamily: w[800], fontSize: 12.8, color: x('link', '#0883F7'), paddingVertical: 6, paddingLeft: 10 }}>Clear all</Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {places.map((v) => (
                <Pick key={v} label={v} onRemove={() => save(picks.filter((c) => c !== v))} />
              ))}
            </View>
          </View>
        ) : null}
      </FormSec>

      <FormSec icon="send" title="A lane you run often" sub="Optional. From → To, or just one city.">
        <View style={{ flexDirection: 'row', alignItems: 'center', height: 52, borderRadius: 15, borderWidth: 1, borderColor: from || to ? '#0883F7' : p.line, backgroundColor: soft, overflow: 'hidden' }}>
          <Field accessibilityLabel="Lane from" value={from} onChangeText={setFrom} placeholder="From: Dallas, TX" returnKeyType="next" style={joined} onFocus={() => setSide('from')} onBlur={() => setTimeout(() => setSide((v) => (v === 'from' ? '' : v)), 180)} />
          <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(59,157,255,0.16)' : 'rgba(8,131,247,0.10)' }}>
            <Text style={{ fontFamily: w[800], fontSize: 15, lineHeight: 18, color: dark ? '#5fb0ff' : '#0883F7' }}>→</Text>
          </View>
          <Field accessibilityLabel="Lane to" value={to} onChangeText={setTo} onSubmitEditing={addLane} placeholder="To: Chicago, IL" returnKeyType="done" style={joined} onFocus={() => setSide('to')} onBlur={() => setTimeout(() => setSide((v) => (v === 'to' ? '' : v)), 180)} />
        </View>
        {hits.length ? (
          <View style={{ borderWidth: 1, borderColor: p.line, borderRadius: 14, backgroundColor: soft, overflow: 'hidden' }}>
            <Text style={{ fontFamily: w[800], fontSize: 11.2, letterSpacing: 1, color: ink3, paddingTop: 10, paddingHorizontal: 12 }}>{side === 'from' ? 'FROM — PICK A CITY' : 'TO — PICK A CITY'}</Text>
            {hits.map((c, i) => (
              <Pressable key={c} accessibilityRole="button" accessibilityLabel={c} onPress={() => ((side === 'from' ? setFrom : setTo)(c), setSide(''))}
                style={({ pressed }) => ({ minHeight: 46, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: p.line, backgroundColor: pressed ? p.line : 'transparent', flexDirection: 'row', alignItems: 'center', gap: 9 })}>
                <Icon name="pin" size={14} color={dark ? '#5fb0ff' : '#0883F7'} sw={2} />
                <Text style={{ flex: 1, fontFamily: w[700], fontSize: 14.08, color: p.ink }}>{c.split(', ')[0]}</Text>
                <View style={{ borderRadius: 8, paddingVertical: 3, paddingHorizontal: 8, backgroundColor: dark ? 'rgba(255,255,255,0.08)' : '#EEF3FA' }}>
                  <Text style={{ fontFamily: w[800], fontSize: 12.16, color: p.ink2 }}>{c.split(', ')[1]}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}
        <CpBtn size="sm" icon="plus" title="Add lane" onPress={addLane} disabled={!from.trim() && !to.trim()} />
        {lanes.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {lanes.map((v) => (
              <Pick key={v} label={v} onRemove={() => save(picks.filter((c) => c !== v))} />
            ))}
          </View>
        ) : null}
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
