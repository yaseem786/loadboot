// Account → Dispatch: the "match profile" (owner's design, 8 Dec 2026). One dark card says how strong the profile
// is and asks ONE next question; under it every section is a row that opens its own small sheet. When a dispatcher
// is assigned and still needs answers, the same card turns orange and asks for those first.
// The score, the sections and the sheets are the Profile-strength engine the dashboard already uses
// (screens/dash/strength.tsx → cc_prefs_profile_strength / cc_prefs_save_section) — one truth, two doors.
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import AsyncStorage from '@react-native-async-storage/async-storage';

import { Grad } from '@/components/cp';
import { Glyph } from '@/components/glyph';
import { PREF_FIELDS } from '@/lib/account';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { ORDER, SEC, SecIcon, useStrength } from '@/screens/dash/strength';
import { useAx } from '@/screens/account/kit';
import { useCp, w } from '@/theme/cp';

/** What the dispatcher needs is the server's own list (carrier_dispatcher_desk → readiness, the Dispatcher screen's
 *  checklist). Three of its items are preferences; each opens the section that answers it. */
const NEEDS: Record<string, string> = { floor: 'rate_floor', lanes: 'home_base', hometime: 'home_time' };
/** the row's short name, and which saved answers it shows */
const ROW: Record<string, { name: string; fields: string[] }> = {
  lanes: { name: 'Favorite lanes', fields: ['preferred_lanes'] },
  home_base: { name: 'Home base', fields: ['home_base', 'operating_radius_miles'] },
  equipment: { name: 'Equipment', fields: ['preferred_equipment'] },
  rate_floor: { name: 'Minimum rate', fields: ['min_rpm'] },
  home_time: { name: 'Home time', fields: ['home_time'] },
  load_size: { name: 'Load size', fields: ['load_size'] },
  facility: { name: 'Facility types', fields: ['facility_likes', 'facility_dislikes'] },
  weekends: { name: 'Weekends', fields: ['weekend_ok'] },
  boards: { name: 'Load boards', fields: [] },
};
const answerOf = (key: string, dp: Record<string, any>) =>
  ROW[key].fields
    .map((f) => PREF_FIELDS.find((x) => x[0] === f)?.[2](dp))
    .filter(Boolean)
    .join(' · ');
const LEVELS = ['Basic', 'Good', 'Strong', 'Complete'];
const levelOf = (score: number) => (score >= 100 ? 3 : score >= 70 ? 2 : score >= 40 ? 1 : 0);
const initials = (n?: string | null) => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]!.toUpperCase()).join('') || 'D';

function Ring({ score, hot }: { score: number; hot: boolean }) {
  const R = 36, C = 2 * Math.PI * R;
  return (
    <View accessibilityRole="image" accessibilityLabel={'Match profile ' + score + '%'} style={{ width: 86, height: 86, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={86} height={86} viewBox="0 0 86 86" style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id="mring" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={hot ? '#FFA257' : '#62D2FF'} />
            <Stop offset="1" stopColor={hot ? '#FC5305' : '#0883F7'} />
          </LinearGradient>
        </Defs>
        <Circle cx={43} cy={43} r={R} stroke="rgba(255,255,255,0.12)" strokeWidth={8} fill="none" />
        <Circle cx={43} cy={43} r={R} stroke="url(#mring)" strokeWidth={8} fill="none" strokeLinecap="round" strokeDasharray={`${C.toFixed(1)}`} strokeDashoffset={Number((C * (1 - Math.max(0, Math.min(100, score)) / 100)).toFixed(1))} transform="rotate(-90 43 43)" />
      </Svg>
      <Text style={{ fontFamily: w[800], fontSize: 21, letterSpacing: -0.4, color: '#FFFFFF' }}>{score + '%'}</Text>
    </View>
  );
}

/** Everything the card says, worked out once from the score and the dispatcher desk — the same sums on Account and on the dashboard. */
export function matchOf(s: any, desk: any) {
  const by: Record<string, any> = {};
  (s.sections || []).forEach((v: any) => (by[v.key] = v));
  const missing = ORDER.filter((k) => by[k] && !by[k].filled);
  const disp = desk && desk.assignment ? desk.assignment.dispatcher || {} : null;
  const needed: string[] = disp && Array.isArray(desk.readiness) ? desk.readiness.filter((r: any) => r && !r.done && NEEDS[r.key] && by[NEEDS[r.key]]).map((r: any) => NEEDS[r.key]) : [];
  const hot = needed.length > 0;
  const next = hot ? needed[0] : s.next && SEC[s.next.key] ? s.next.key : missing[0];
  const lv = levelOf(s.score);
  const first = (disp && (disp.first_name || String(disp.name || '').split(' ')[0])) || 'Your dispatcher';
  const k1 = hot ? '#FFB27D' : '#7CC0FF';
  const sub = '#9DB0CB';
  return { s, by, missing, disp, needed, hot, next, lv, first, k1, sub };
}
type Match = ReturnType<typeof matchOf>;

/** The dark card itself: ring (or the dispatcher's initials), level, the one next answer. `extra` sits under it inside the card. */
export function Hero({ m, pending, onReview, onAsk, extra, top = 8 }: { m: Match; pending?: number; onReview?: () => void; onAsk: (sec: string) => void; extra?: ReactNode; top?: number }) {
  const { s, by, missing, disp, needed, hot, next, lv, first, k1, sub } = m;
  return (
    <View style={{ marginTop: top, borderRadius: 22, overflow: 'hidden', backgroundColor: '#0D1930', boxShadow: '0px 22px 40px -24px rgba(15,30,54,0.9)' }}>
      <Grad colors={hot ? ['#2E1A10', '#0A1020'] : ['#14305A', '#0A1020']} angle={135} />
      <View style={{ padding: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {hot ? (
            <View style={{ width: 86, height: 86 }}>
              <View style={{ width: 86, height: 86, borderRadius: 26, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                <Grad colors={['#FC5305', '#FF9A4D']} angle={135} />
                <Text style={{ fontFamily: w[800], fontSize: 30, color: '#FFFFFF' }}>{initials(disp && disp.name)}</Text>
              </View>
              <View style={{ position: 'absolute', right: -6, bottom: -6, backgroundColor: '#FFFFFF', borderRadius: 99, paddingVertical: 3, paddingHorizontal: 8, boxShadow: '0px 4px 10px rgba(0,0,0,0.3)' }}>
                <Text style={{ fontFamily: w[800], fontSize: 11, color: '#C2410C' }}>{needed.length + ' left'}</Text>
              </View>
            </View>
          ) : (
            <Ring score={s.score} hot={false} />
          )}
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.1, color: k1 }}>{hot ? 'YOUR DISPATCHER IS READY' : 'MATCH PROFILE'}</Text>
            <Text style={{ fontFamily: w[800], fontSize: 20, lineHeight: 25, letterSpacing: -0.4, color: '#FFFFFF', marginTop: 2 }}>
              {hot ? `${first} needs ${needed.length} answer${needed.length > 1 ? 's' : ''}` : s.score >= 100 ? 'Fully tuned' : lv === 0 ? 'Just getting started' : lv === 1 ? 'Good start' : 'Almost there'}
            </Text>
            <Text style={{ fontFamily: w[600], fontSize: 12.4, lineHeight: 17.5, color: sub, marginTop: 3 }}>
              {hot ? 'Loads get booked for you once these are in.' : s.score >= 100 ? 'Matching runs on your full profile — best-fit loads reach you first.' : 'The more you answer, the closer the loads fit you.'}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 5, marginTop: 14 }}>
          {LEVELS.map((l, i) => (
            <View key={l} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= lv ? (hot ? '#FC7A2B' : '#3B9DFF') : 'rgba(255,255,255,0.12)' }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', marginTop: 5 }}>
          {LEVELS.map((l, i) => (
            <Text key={l} style={{ flex: 1, textAlign: i === 0 ? 'left' : i === 3 ? 'right' : 'center', fontFamily: i === lv ? w[800] : w[700], fontSize: 10.5, color: i === lv ? '#FFFFFF' : '#7F92B3' }}>{l}</Text>
          ))}
        </View>

        {next && SEC[next] ? (
          <Pressable accessibilityRole="button" onPress={() => onAsk(next)} style={({ pressed }) => ({ marginTop: 14, borderRadius: 16, padding: 13, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)', backgroundColor: pressed ? 'rgba(255,255,255,0.11)' : 'rgba(255,255,255,0.07)' })}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 0.9, color: sub }}>{hot ? 'NEEDED FIRST' : 'NEXT ANSWER'}</Text>
              <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 0.9, color: sub }}>{(hot ? needed.length : missing.length) + ' LEFT'}</Text>
            </View>
            <Text style={{ fontFamily: w[800], fontSize: 15.5, lineHeight: 21, letterSpacing: -0.2, color: '#FFFFFF', marginTop: 6 }}>{SEC[next].title}</Text>
            <Text style={{ fontFamily: w[600], fontSize: 12.2, lineHeight: 17.5, color: sub, marginTop: 2 }}>{SEC[next].sub}</Text>
            <View style={{ alignSelf: 'flex-start', marginTop: 10, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 14, overflow: 'hidden', backgroundColor: hot ? '#FC5305' : '#0883F7' }}>
              <Text style={{ fontFamily: w[800], fontSize: 13.5, color: '#FFFFFF' }}>{'Answer now  ·  +' + ((by[next] && by[next].weight) || SEC[next].pct) + '%'}</Text>
            </View>
          </Pressable>
        ) : null}
        {pending ? (
          <Pressable accessibilityRole="button" onPress={onReview} style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: 'rgba(252,83,5,0.16)', borderWidth: 1, borderColor: 'rgba(252,83,5,0.4)' }}>
            <Text style={{ flex: 1, fontFamily: w[700], fontSize: 12.8, lineHeight: 18, color: '#FFB27D' }}>{pending + ' suggestion' + (pending > 1 ? 's' : '') + ' from your dispatcher'}</Text>
            <Text style={{ fontFamily: w[800], fontSize: 12.8, color: '#FFFFFF' }}>Review ›</Text>
          </Pressable>
        ) : null}
        {extra}
      </View>
    </View>
  );
}

export function MatchProfile({ dp, pending, onSaved, onReview }: { dp: Record<string, any>; /** dispatcher suggestions waiting for a yes/no */ pending: number; onSaved: () => void; onReview: () => void }) {
  const a = useAx();
  const { s, modal, openAsk } = useStrength(false, dp.updated_at, onSaved);
  // who the dispatcher is, if one is assigned (the Dispatcher screen's own read, kept by the cache)
  const [desk, setDesk] = useState<any>(() => peekRpc('carrier_dispatcher_desk') ?? null);
  useEffect(() => {
    let on = true;
    rpcCached<any>('carrier_dispatcher_desk').then((v) => on && setDesk(v), () => {});
    return () => {
      on = false;
    };
  }, []);
  if (!s || s.error || typeof s.score !== 'number') return modal ? <>{modal}</> : null;

  const m = matchOf(s, desk);
  const { by, needed, hot } = m;

  return (
    <>
      <Hero m={m} pending={pending} onReview={onReview} onAsk={(k) => openAsk(k, {})} />

      <View style={{ marginTop: 4 }}>
        {ORDER.filter((k) => by[k]).map((k) => {
          const filled = !!by[k].filled;
          const ans = filled ? answerOf(k, dp) : '';
          const need = hot && needed.includes(k);
          return (
            <Pressable
              key={k}
              accessibilityRole="button"
              accessibilityLabel={ROW[k].name + (filled ? ', answered' : ', not answered')}
              onPress={() => openAsk(k, { solo: true })}
              style={({ pressed }) => ({ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 1, borderColor: pressed ? 'rgba(8,131,247,0.45)' : a.line, backgroundColor: a.inBg, paddingVertical: 11, paddingHorizontal: 12 })}>
              <SecIcon name={SEC[k].icon} size={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={2} style={{ fontFamily: w[800], fontSize: 14.5, lineHeight: 20, color: a.ink }}>{ROW[k].name}</Text>
                <Text numberOfLines={1} style={{ fontFamily: w[600], fontSize: 12.3, lineHeight: 17.5, color: a.rs }}>{ans || (filled ? 'Answered' : 'Not set yet')}</Text>
              </View>
              {filled ? (
                <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: a.dark ? 'rgba(52,211,153,0.16)' : '#E4F7EC' }}>
                  <Glyph name="check" size={14} color={a.dark ? '#34D399' : '#15803D'} sw={2.6} />
                </View>
              ) : (
                <View style={{ borderRadius: 99, paddingVertical: 4, paddingHorizontal: 9, backgroundColor: need ? (a.dark ? 'rgba(252,83,5,0.18)' : '#FFF0E3') : a.dark ? 'rgba(8,131,247,0.16)' : '#EEF5FF' }}>
                  <Text style={{ fontFamily: w[800], fontSize: 11.5, color: need ? (a.dark ? '#FF9A5C' : '#C2410C') : a.dark ? '#7CC0FF' : '#0A6FD6' }}>{need ? 'Needed' : '+' + (by[k].weight || SEC[k].pct) + '%'}</Text>
                </View>
              )}
              <Glyph name="chevron" size={14} color={a.rs} sw={2.2} />
            </Pressable>
          );
        })}
      </View>
      {modal}
    </>
  );
}

/** how long the "complete" line stays on the dashboard once the profile reaches 100% */
const DONE_KEY = 'lb:match:done';
const DONE_DAYS = 7;

/**
 * The dashboard's door to the same match profile: the same dark card, but only what is still missing — the next
 * answer, then the other open sections as chips. An answered section leaves the dashboard (it lives on in
 * Account → Dispatch). At 100% the card gives way to one slim line, which goes too after a week.
 */
export function DashMatch({ autoAsk = true, reloadKey, onAccount }: { autoAsk?: boolean; reloadKey?: unknown; onAccount: () => void }) {
  const { x, dark } = useCp();
  const { s, modal, openAsk } = useStrength(autoAsk, reloadKey);
  const [desk, setDesk] = useState<any>(() => peekRpc('carrier_dispatcher_desk', {}) ?? null);
  useEffect(() => {
    let on = true;
    rpcCached<any>('carrier_dispatcher_desk', {}).then((v) => on && setDesk(v), () => {});
    return () => {
      on = false;
    };
  }, [reloadKey]);
  const full = !!s && !s.error && typeof s.score === 'number' && !(s.sections || []).some((v: any) => !v.filled);
  // null = not known yet (draw nothing rather than flash the line)
  const [doneLine, setDoneLine] = useState<boolean | null>(null);
  useEffect(() => {
    if (!full) return;
    let on = true;
    AsyncStorage.getItem(DONE_KEY)
      .then((v) => {
        const at = +(v || 0) || Date.now();
        if (!v) AsyncStorage.setItem(DONE_KEY, String(at)).catch(() => {});
        if (on) setDoneLine(Date.now() - at < DONE_DAYS * 86400e3);
      })
      .catch(() => on && setDoneLine(true));
    return () => {
      on = false;
    };
  }, [full]);
  useEffect(() => {
    // an answer was taken away again: the week starts afresh the next time the profile is complete
    if (s && !s.error && typeof s.score === 'number' && !full) AsyncStorage.removeItem(DONE_KEY).catch(() => {});
  }, [s, full]);
  if (!s || s.error || typeof s.score !== 'number') return modal ? <>{modal}</> : null;

  if (full)
    return (
      <>
        {doneLine ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Match profile complete. Edit in Account"
            onPress={onAccount}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 16, borderWidth: 1, borderColor: pressed ? 'rgba(8,131,247,0.45)' : dark ? 'rgba(52,211,153,0.28)' : '#D6F1E4', backgroundColor: x('field', '#111c31'), paddingVertical: 11, paddingHorizontal: 12 })}>
            <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(52,211,153,0.16)' : '#E3F8EE' }}>
              <Glyph name="check" size={16} color={dark ? '#34D399' : '#0E9F6E'} sw={2.6} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: w[800], fontSize: 13.8, lineHeight: 19, color: x('ink', '#eaf1fb') }}>Match profile complete</Text>
              <Text style={{ fontFamily: w[600], fontSize: 11.8, lineHeight: 16.5, color: x('ink3', '#8ea2c3') }}>Loads are matched on your full profile</Text>
            </View>
            <Text style={{ fontFamily: w[800], fontSize: 12.5, color: x('link', '#7cc0ff') }}>Edit ›</Text>
          </Pressable>
        ) : null}
        {modal}
      </>
    );

  const m = matchOf(s, desk);
  // the open sections other than the one the card already asks: needed ones first
  const rest = [...m.needed, ...m.missing.filter((k) => !m.needed.includes(k))].filter((k, i, all) => k !== m.next && all.indexOf(k) === i);
  const answered = ORDER.filter((k) => m.by[k] && m.by[k].filled).length;
  return (
    <>
      <Hero
        m={m}
        top={0}
        onAsk={(k) => openAsk(k, {})}
        extra={
          <>
            {rest.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 12 }}>
                {rest.slice(0, 3).map((k) => {
                  const need = m.needed.includes(k);
                  return (
                    <Pressable
                      key={k}
                      accessibilityRole="button"
                      accessibilityLabel={ROW[k].name + (need ? ', needed by your dispatcher' : '')}
                      onPress={() => openAsk(k, {})}
                      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 99, paddingVertical: 5, paddingLeft: 6, paddingRight: 11, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', backgroundColor: pressed ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.08)' })}>
                      <SecIcon name={SEC[k].icon} size={22} />
                      <Text style={{ fontFamily: w[700], fontSize: 12.2, color: '#FFFFFF' }}>{ROW[k].name}</Text>
                      <Text style={{ fontFamily: w[800], fontSize: 12.2, color: m.k1 }}>{need ? 'Needed' : '+' + (m.by[k].weight || SEC[k].pct) + '%'}</Text>
                    </Pressable>
                  );
                })}
                {rest.length > 3 ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={rest.length - 3 + ' more, in Account'} onPress={onAccount} style={{ borderRadius: 99, paddingVertical: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', backgroundColor: 'rgba(255,255,255,0.08)' }}>
                    <Text style={{ fontFamily: w[700], fontSize: 12.2, color: '#FFFFFF' }}>{'+' + (rest.length - 3) + ' more'}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <Pressable accessibilityRole="button" onPress={onAccount} style={{ marginTop: 12, paddingTop: 11, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.10)', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontFamily: w[800], fontSize: 12.5, color: '#7CC0FF' }}>{answered ? answered + ' answered · see or edit in Account' : 'See all answers in Account'}</Text>
              <Glyph name="chevron" size={13} color="#7CC0FF" sw={2.4} />
            </Pressable>
          </>
        }
      />
      {modal}
    </>
  );
}
