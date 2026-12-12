// "Where you like to run" + "A lane you run often" — one picker, used by onboarding step 4
// (screens/onboarding/prefs-step.tsx) and by Account → Dispatch → Your favorite lanes (screens/dash/strength.tsx).
// A region is saved by its name and a state by its two-letter code, because that is what the matcher reads
// (app_private.match_lane_states: region names + 2-letter codes). The old "Texas" chip saved the word, which the
// matcher did not read — it is now the state TX. Web twin: app/carrier/run-picker.js.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CpBtn, Grad, Icon } from '@/components/cp';
import { Field } from '@/components/cpx';
import { US_CITIES } from '@/data/us-places';
import { AutoTag } from '@/screens/onboarding/kit';
import { useCp, w } from '@/theme/cp';

export const RUN_ALL = 'All 48 states';
const ALL = RUN_ALL;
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
/** the saved list as the picker reads it: trimmed, no repeats, and the old "Texas" chip is the state TX */
export const runPicks = (saved: string[]) => Array.from(new Set(saved.map((l) => String(l).trim()).filter(Boolean).map((l) => (l === 'Texas' ? 'TX' : l))));
const coveredOf = (picks: string[]) => new Set<string>(picks.includes(ALL) ? STATE_CODES : picks.flatMap((v) => (isState(v) ? [v] : (RUN_REGIONS.find((r) => r[0] === v) || ['', []])[1])));
const lanesOf = (picks: string[]) => picks.filter((v) => v !== ALL && !isRegion(v) && !isState(v));
/** the picks in a few words: "all 48 states", "9 states + 1 lane", "2 lanes", or '' when nothing is picked */
export function runSummary(picks: string[]) {
  const n = coveredOf(picks).size, l = lanesOf(picks).length;
  const lt = l + (l === 1 ? ' lane' : ' lanes');
  return picks.includes(ALL) ? 'all 48 states' : n ? n + (n === 1 ? ' state' : ' states') + (l ? ' + ' + lt : '') : l ? lt : '';
}
const homeState = (homeBase: string) => {
  const st = (String(homeBase || '').match(/,\s*([A-Za-z]{2})\b/) || ['', ''])[1].toUpperCase();
  return isState(st) ? st : '';
};

type RunProps = { picks: string[]; save: (next: string[]) => void; homeBase: string };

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

/** all 48 / region cards / exact states / "Your picks" — returns its blocks bare, so the parent sets the gap */
export function WherePicker({ picks, save, homeBase }: RunProps) {
  const { p, x, dark } = useCp();
  const [open, setOpen] = useState(false);
  const all = picks.includes(ALL);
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
  const covered = coveredOf(picks);
  const lanes = lanesOf(picks);
  const places = picks.filter((v) => !lanes.includes(v));

  const home = homeState(homeBase);
  const homeRg = home ? regionOf(home) : '';
  const homeDone = !home || all || covered.has(home);
  const addHome = () => save([...picks.filter((c) => c !== ALL && !(homeRg && (RUN_REGIONS.find((r) => r[0] === homeRg) as [string, string[]])[1].includes(c))), homeRg || home]);

  const soft = dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF';
  const ink3 = x('ink3', '#94a3b8');
  return (
    <>
        {home && !homeDone ? (
          <View style={{ borderRadius: 15, borderWidth: 1, borderColor: 'rgba(16,185,129,0.34)', padding: 12, gap: 9, backgroundColor: dark ? 'rgba(16,185,129,0.09)' : 'rgba(16,185,129,0.06)' }}>
            <AutoTag from="From your home base" />
            <Text style={{ fontFamily: w[800], fontSize: 14.4, color: p.ink }}>Start around home</Text>
            <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 18, color: p.ink2 }}>
              {'You are based in ' + homeBase + '. ' + (homeRg ? 'That is the ' + homeRg + ' region (' + (RUN_REGIONS.find((r) => r[0] === homeRg) as [string, string[]])[1].join(', ') + ').' : 'Start with ' + home + ' and add more below.')}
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
    </>
  );
}

/** From → To in one box (the open side lists 'City, ST' under it), the Add button, and the saved lanes */
export function LanePicker({ picks, save, homeBase }: RunProps) {
  const { p, x, dark } = useCp();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [side, setSide] = useState<'' | 'from' | 'to'>(''); // which lane box is being filled: its city list shows under the pair
  const has = (v: string) => picks.includes(v);
  const lanes = lanesOf(picks);
  const home = homeState(homeBase);

  const addLane = () => {
    // the saved list is read comma-separated in onboarding, so a lane carries no comma: "Dallas TX → Atlanta GA" (the matcher still reads TX and GA)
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
    : US_CITIES.filter((c) => c === homeBase).concat(US_CITIES.filter((c) => c !== homeBase && home && c.endsWith(', ' + home)), US_CITIES.filter((c) => !home || !c.endsWith(', ' + home)))
  ).filter((c) => c.toLowerCase() !== q).slice(0, 7);

  const soft = dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF';
  const ink3 = x('ink3', '#94a3b8');
  const joined = { flex: 1, minWidth: 0, height: 50, minHeight: 50, borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', paddingHorizontal: 12, boxShadow: 'none', outlineStyle: 'none' as 'solid' } as const;
  return (
    <>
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
    </>
  );
}
