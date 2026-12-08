// Profile strength — a native copy of app/carrier/prefs-strength.js (v2, LinkedIn-style).
// Ring card (the whole card opens the checklist; a chip opens that one section) → checklist sheet of
// all sections → section sheet PREFILLED from the saved answers → Save moves on to the next missing
// section (chain) → 🎉 when nothing is missing.
// Backend: cc_prefs_profile_strength() + cc_prefs_save_section() + cc_get_dispatch_prefs().
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps, type TextStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Grad, Icon } from '@/components/cp';
import { Sheet } from '@/components/cpx';
import { rpc, useCarrier } from '@/lib/carrier';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { useCp, w } from '@/theme/cp';

export const SEC: Record<string, { icon: string; title: string; sub: string; pct: number }> = {
  lanes: { icon: 'trips', title: 'Your favorite lanes', sub: 'We push loads on these lanes to the top of your board.', pct: 15 },
  home_base: { icon: 'pin', title: 'Home base & radius', sub: 'How far from home do you want to run?', pct: 15 },
  equipment: { icon: 'truck', title: 'Your equipment', sub: 'Only see loads your trailer can actually haul.', pct: 15 },
  rate_floor: { icon: 'wallet', title: 'Your minimum rate', sub: 'We flag anything under your floor before you waste a call.', pct: 10 },
  home_time: { icon: 'dash', title: 'Home time', sub: 'Matches plan your reloads around getting you home.', pct: 10 },
  load_size: { icon: 'loads', title: 'Load size', sub: 'Full truckload, partials, or both?', pct: 10 },
  facility: { icon: 'building', title: 'Facility likes & dislikes', sub: 'We remember which docks treat drivers right.', pct: 10 },
  weekends: { icon: 'clock', title: 'Weekend driving', sub: 'Should we offer Saturday/Sunday pickups?', pct: 5 },
  boards: { icon: 'clipboard', title: 'Load board access', sub: 'Optional — if you run DAT or Truckstop, your dedicated dispatcher can work those boards for you too.', pct: 10 },
};
export const ORDER = ['lanes', 'home_base', 'equipment', 'rate_floor', 'home_time', 'load_size', 'facility', 'weekends', 'boards'];
const EQUIP = ['Dry Van', 'Reefer', 'Flatbed', 'Step Deck', 'Power Only', 'Hotshot', 'Box Truck', 'Cargo Van', 'Sprinter Van'];
const FAC_LIKES = ['Drop & hook', 'Fast loading', 'Overnight parking', 'Flexible appointment', 'Driver restrooms'];
const FAC_DISLIKES = ['Long detention', 'No parking', 'Strict appointments', 'Heavy lumper use', 'No overnight'];
const RPM_STD = ['1.75', '2.00', '2.25', '2.50', '3.00'];
const LAST_KEY = 'lb:psx:last'; // same key as the web's localStorage

// The web keeps the last answer for the life of the page; here it is kept per carrier so a second
// account on the same phone never sees the first one's ring.
let cache: { org?: string; s: any } | null = null;

/** a section's icon: a white line icon on the brand-blue tile (was an emoji) */
export function SecIcon({ name, size }: { name: string; size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', boxShadow: '0px 8px 16px -9px rgba(8,131,247,0.75)' }}>
      <Grad colors={['#0883F7', '#0A6FD6']} angle={135} />
      <Icon name={name} size={size * 0.5} color="#FFFFFF" sw={2} />
    </View>
  );
}

/** ringSVG(score, size) */
function Ring({ score, size = 84 }: { score: number; size?: number }) {
  const { x } = useCp();
  const R = 34, C = 2 * Math.PI * R, off = C * (1 - Math.max(0, Math.min(100, score)) / 100);
  const col = score >= 80 ? x('ok', '#34d399') : score >= 40 ? '#0883F7' : '#FC5305';
  return (
    <View accessibilityRole="image" accessibilityLabel={'Profile strength ' + score + '%'} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg viewBox="0 0 84 84" width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={42} cy={42} r={R} fill="none" stroke={x('line', 'rgba(255,255,255,0.09)')} strokeWidth={8} />
        <Circle cx={42} cy={42} r={R} fill="none" stroke={col} strokeWidth={8} strokeLinecap="round" strokeDasharray={`${C.toFixed(1)}`} strokeDashoffset={Number(off.toFixed(1))} transform="rotate(-90 42 42)" />
      </Svg>
      <Text style={{ fontFamily: w[800], fontSize: (20 * size) / 84, color: x('ink', '#eaf1fb') }}>{score + '%'}</Text>
    </View>
  );
}

type SheetState =
  | null
  | { k: 'list' }
  | { k: 'ask'; n: number; sec: string; back: boolean; /** opened on its own (Account's rows): Save just closes it */ solo?: boolean; prefs: any; prev: number; gain?: string }
  | { k: 'done' };

/**
 * The card + its sheets.
 * `autoAsk` — the web's maybeShowMicroAsk(): 1.6 s after the dashboard draws, open the next missing
 * section by itself, at most once every 6 hours. Pass false while a guided tour is on screen.
 * `reloadKey` — change it (e.g. on pull-to-refresh) to read the score again.
 */
export function StrengthCard({ autoAsk = true, reloadKey }: { autoAsk?: boolean; reloadKey?: unknown }) {
  const { x } = useCp();
  const { s, modal, show, openAsk } = useStrength(autoAsk, reloadKey);
  const ink = x('ink', '#eaf1fb');
  const ink3 = x('ink3', '#8ea2c3');
  const link = x('link', '#7cc0ff');
  const warn = x('warn', '#ff8a50');
  const okc = x('ok', '#34d399');
  // ---------- the card ----------
  if (!s || s.error || typeof s.score !== 'number') return modal ? <>{modal}</> : null;
  const missing: any[] = (s.sections || []).filter((v: any) => !v.filled);
  const chipT: TextStyle = { fontFamily: w[700], fontSize: 12.8, lineHeight: 19.8 };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => show({ k: 'list' })}
        style={({ pressed }) => ({ backgroundColor: x('field', '#111c31'), borderWidth: 1, borderColor: pressed ? 'rgba(8,131,247,0.45)' : x('line', 'rgba(255,255,255,0.09)'), borderRadius: 16, paddingVertical: 16, paddingHorizontal: 18, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 })}>
        <Ring score={s.score} />
        <View style={{ flex: 1, minWidth: 220 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontFamily: w[800], fontSize: 16.32, lineHeight: 25.3, color: ink }}>Profile strength</Text>
            {missing.length ? (
              <View style={{ backgroundColor: 'rgba(252,83,5,0.15)', borderWidth: 1, borderColor: 'rgba(252,83,5,0.4)', borderRadius: 999, paddingVertical: 2, paddingHorizontal: 9 }}>
                <Text style={{ fontFamily: w[800], fontSize: 11.52, lineHeight: 17.9, color: warn }}>{missing.length + ' missing'}</Text>
              </View>
            ) : null}
          </View>
          <Text style={{ fontFamily: w[400], fontSize: 13.76, lineHeight: 21.3, color: ink3, marginTop: 2, marginBottom: 8 }}>
            {s.score >= 100 ? 'Fully tuned — you get our best-matched loads first.' : 'Stronger profile = better-matched loads, first. Tap to complete.'}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {missing.slice(0, 3).map((m) => (
              <Pressable key={m.key} accessibilityRole="button" onPress={() => openAsk(m.key, {})} style={{ backgroundColor: 'rgba(8,131,247,0.14)', borderWidth: 1, borderColor: 'rgba(8,131,247,0.35)', borderRadius: 999, paddingVertical: 5, paddingHorizontal: 12 }}>
                <Text style={[chipT, { color: link }]}>{'+' + m.weight + '% · ' + ((SEC[m.key] && SEC[m.key].title) || m.label)}</Text>
              </Pressable>
            ))}
            {missing.length > 3 ? (
              <View style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: x('line', 'rgba(255,255,255,0.25)'), borderRadius: 999, paddingVertical: 5, paddingHorizontal: 12 }}>
                <Text style={[chipT, { color: ink3 }]}>{'+' + (missing.length - 3) + ' more ›'}</Text>
              </View>
            ) : null}
            {missing.length === 0 ? <Text style={{ fontFamily: w[700], fontSize: 13.6, lineHeight: 21, color: okc }}>✓ All set — matching runs on your full profile · tap to review</Text> : null}
          </View>
        </View>
        <Text style={{ fontFamily: w[800], fontSize: 20.8, color: '#3d5375' }}>›</Text>
      </Pressable>
      {modal}
    </>
  );
}

/**
 * The score, the sheets and how to open them — shared by the dashboard card above and Account → Dispatch
 * (screens/account/match.tsx). `onSaved` runs after every saved section.
 */
export function useStrength(autoAsk: boolean, reloadKey?: unknown, onSaved?: () => void) {
  const { x } = useCp();
  const { ov } = useCarrier();
  const org = ov.org_id;
  const [s, setS0] = useState<any>(() => (cache && cache.org === org ? cache.s : (peekRpc('cc_prefs_profile_strength') ?? null)));
  const sRef = useRef<any>(s);
  const prefsRef = useRef<any>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const sheetRef = useRef<SheetState>(null);
  const nRef = useRef(0);
  const show = useCallback((v: SheetState) => {
    sheetRef.current = v;
    setSheet(v);
  }, []);
  const setS = useCallback(
    (v: any) => {
      sRef.current = v;
      cache = { org, s: v };
      setS0(v);
    },
    [org],
  );

  const fetchPrefs = async () => {
    if (prefsRef.current) return prefsRef.current;
    try {
      prefsRef.current = await rpc('cc_get_dispatch_prefs');
    } catch {
      prefsRef.current = prefsRef.current || {};
    }
    return prefsRef.current || {};
  };

  const openAsk = useCallback(async (sec: string, opts: { back?: boolean; solo?: boolean }) => {
    if (!SEC[sec]) return;
    const prev = (sRef.current && sRef.current.score) || 0;
    const p = await fetchPrefs();
    show({ k: 'ask', n: ++nRef.current, sec, back: !!opts.back, solo: !!opts.solo, prefs: p, prev });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    prefsRef.current = null; // the answers may have changed elsewhere: the next popup reads them afresh
    const got: Promise<any> = rpcCached('cc_prefs_profile_strength').then(
      (v) => v,
      () => null,
    );
    got.then((v) => alive && setS(v));
    if (autoAsk)
      timer = setTimeout(async () => {
        const v = await got;
        if (!alive || sheetRef.current || !v || v.error || !v.next || !v.next.key) return;
        let last = 0;
        try {
          last = +((await AsyncStorage.getItem(LAST_KEY)) || 0);
        } catch {}
        if (!alive || sheetRef.current || Date.now() - last < 6 * 60 * 60 * 1000) return;
        AsyncStorage.setItem(LAST_KEY, String(Date.now())).catch(() => {});
        openAsk(v.next.key, {});
      }, 1600);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey, org]);

  const ink = x('ink', '#eaf1fb');
  const ink3 = x('ink3', '#8ea2c3');
  const warn = x('warn', '#ff8a50');
  const okc = x('ok', '#34d399');

  // ---------- sheets ----------
  let modal: ReactNode = null;
  if (sheet && sheet.k === 'list' && s && !s.error) {
    const bykey: Record<string, any> = {};
    (s.sections || []).forEach((v: any) => {
      bykey[v.key] = v;
    });
    modal = (
      <Sheet title="Complete your profile" onClose={() => show(null)}>
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Ring score={s.score} size={64} />
            <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.6, lineHeight: 21, color: ink3 }}>Each answer sharpens your load matches — edit any time.</Text>
          </View>
          <View style={{ marginTop: 14 }}>
            {ORDER.map((key) => {
              const m = SEC[key], st = bykey[key] || {};
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  onPress={() => openAsk(key, { back: true })}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: pressed ? 'rgba(8,131,247,0.25)' : 'transparent', backgroundColor: pressed ? 'rgba(8,131,247,0.08)' : 'transparent' })}>
                  <SecIcon name={m.icon} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: w[700], fontSize: 15.04, lineHeight: 23.3, color: ink }}>{m.title}</Text>
                    <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 19.3, color: ink3 }}>{m.sub}</Text>
                  </View>
                  {st.filled ? (
                    <Text style={{ fontFamily: w[800], fontSize: 13.12, color: okc }}>✓ Added</Text>
                  ) : (
                    <View style={{ backgroundColor: 'rgba(252,83,5,0.15)', borderWidth: 1, borderColor: 'rgba(252,83,5,0.4)', borderRadius: 999, paddingVertical: 4, paddingHorizontal: 11 }}>
                      <Text style={{ fontFamily: w[800], fontSize: 12.48, color: warn }}>{'+' + (st.weight || m.pct) + '%'}</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      </Sheet>
    );
  } else if (sheet && sheet.k === 'ask') {
    const cur = sheet;
    modal = (
      <Ask
        key={cur.n}
        sec={cur.sec}
        back={cur.back}
        prefs={cur.prefs}
        gain={cur.gain}
        score={(s && s.score) || 0}
        onClose={() => show(null)}
        onBack={() => show({ k: 'list' })}
        onSkip={async () => {
          show(null);
          try {
            setS(await rpc('cc_prefs_save_section', { p_section: cur.sec, p: { _skip: true } }));
          } catch {}
        }}
        onSave={async (payload) => {
          const r = await rpc<any>('cc_prefs_save_section', { p_section: cur.sec, p: payload });
          const was = cur.prev;
          setS(r);
          prefsRef.current = null; // re-fetch next time (data changed)
          onSaved?.();
          const ns = r && r.next;
          if (cur.solo) return show(null);
          if (cur.back) return show({ k: 'list' });
          if (ns && ns.key && SEC[ns.key]) {
            // LinkedIn-style chain: straight to the next missing section, with a gain banner.
            const p = await fetchPrefs();
            return show({ k: 'ask', n: ++nRef.current, sec: ns.key, back: false, prefs: p, prev: (r && r.score) || 0, gain: String(was) });
          }
          show({ k: 'done' }); // nothing missing → celebration
        }}
      />
    );
  } else if (sheet && sheet.k === 'done') {
    modal = (
      <Sheet title="Profile fully tuned" onClose={() => show(null)}>
        <View style={{ alignItems: 'center', paddingVertical: 18, paddingHorizontal: 6 }}>
          <Text style={{ fontSize: 41.6 }}>🎉</Text>
          <View style={{ marginVertical: 10 }}>
            <Ring score={(s && s.score) || 100} size={96} />
          </View>
          <Text style={{ fontFamily: w[400], fontSize: 14.4, lineHeight: 22.3, color: ink3, textAlign: 'center', maxWidth: 380, marginBottom: 16 }}>
            Matching now runs on your complete profile — best-fit loads reach you first. Edit any answer from the Profile strength card.
          </Text>
          <Pressable accessibilityRole="button" onPress={() => show(null)} style={({ pressed }) => ({ backgroundColor: '#0883F7', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 30, opacity: pressed ? 0.9 : 1 })}>
            <Text style={{ fontFamily: w[800], fontSize: 13.33, color: '#fff' }}>Done</Text>
          </Pressable>
        </View>
      </Sheet>
    );
  }

  return { s, modal, show, openAsk };
}

/** .mx-in — the text box inside a section sheet */
function MxIn({ style, ref, ...rest }: TextInputProps & { ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const { x } = useCp();
  return (
    <TextInput
      ref={ref}
      placeholderTextColor={x('ink3', '#8ea2c3')}
      {...rest}
      style={[{ backgroundColor: x('field', '#0a1322'), borderWidth: 1.5, borderColor: x('line', 'rgba(255,255,255,0.14)'), borderRadius: 10, color: x('ink', '#eaf1fb'), paddingVertical: 10, paddingHorizontal: 12, fontFamily: w[400], fontSize: 14.72 }, style]}
    />
  );
}

/** one section popup — openMicroAsk(key) with bodyFor() + collect() */
function Ask(props: {
  sec: string;
  back: boolean;
  prefs: any;
  /** the score before the save that led here; set only when this sheet follows a save (chain) */
  gain?: string;
  score: number;
  onClose: () => void;
  onBack: () => void;
  onSkip: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const { x } = useCp();
  const { sec } = props;
  const meta = SEC[sec];
  const p = props.prefs || {};
  const eb = p.external_boards || {};
  const rpmCur = p.min_rpm != null ? Number(p.min_rpm).toFixed(2) : '';

  // which chips are on, per group — prefilled exactly as bodyFor() does
  const [sel, setSel] = useState<Record<string, string[]>>(() => {
    const rad = p.operating_radius_miles;
    return {
      radius: [100, 250, 500, 750, 1000].includes(rad) ? [String(rad)] : p.home_base && !rad ? [''] : [],
      equip: (p.preferred_equipment || []).map(String),
      rpm: RPM_STD.includes(rpmCur) ? [rpmCur] : [],
      ht: p.home_time ? [String(p.home_time)] : [],
      wk: p.weekend_ok === true ? ['true'] : p.weekend_ok === false ? ['false'] : [],
      ls: p.load_size ? [String(p.load_size)] : [],
      flike: (p.facility_likes || []).map(String),
      fdis: (p.facility_dislikes || []).map(String),
      dat: eb.dat ? [String(eb.dat)] : [],
      ts: eb.truckstop ? [String(eb.truckstop)] : [],
    };
  });
  const [lanes, setLanes] = useState<string[]>(Array.isArray(p.preferred_lanes) ? p.preferred_lanes.map(String) : []);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [city, setCity] = useState(String(p.home_base || ''));
  const [eqDetail, setEqDetail] = useState(String((p.equipment_detail && p.equipment_detail.note) || ''));
  const [rpm, setRpm] = useState(rpmCur && !RPM_STD.includes(rpmCur) ? rpmCur : '');
  const [btn, setBtn] = useState<'Save' | 'Pick one first' | 'Saving…' | 'Retry'>('Save');
  const fromRef = useRef<ComponentRef<typeof TextInput>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const ink3 = x('ink3', '#8ea2c3');
  const link = x('link', '#7cc0ff');
  const warn = x('warn', '#ff8a50');
  const okc = x('ok', '#34d399');

  const tap = (g: string, v: string, multi: boolean) =>
    setSel((cur) => {
      const on = cur[g] || [];
      return { ...cur, [g]: multi ? (on.includes(v) ? on.filter((o) => o !== v) : [...on, v]) : [v] };
    });
  const chips = (g: string, opts: [value: string, label: string][], multi = false) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {opts.map(([v, label]) => {
        const on = (sel[g] || []).includes(v);
        return (
          <Pressable
            key={v}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => tap(g, v, multi)}
            style={{ backgroundColor: on ? 'rgba(8,131,247,0.2)' : x('field', '#0a1322'), borderWidth: 1.5, borderColor: on ? '#0883F7' : x('line', 'rgba(255,255,255,0.14)'), borderRadius: 999, paddingVertical: 9, paddingHorizontal: 16 }}>
            <Text style={{ fontFamily: w[700], fontSize: 14.4, lineHeight: 22.3, color: on ? link : x('ink2', '#c7d5ea') }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
  const subT = (t: string, top = 0) => <Text style={{ fontFamily: w[400], fontSize: 13.44, lineHeight: 20.8, color: ink3, marginBottom: 6, marginTop: top }}>{t}</Text>;
  const same = (list: string[]): [string, string][] => list.map((v) => [v, v]);
  // the chips that are on, in the order they are drawn (the web reads them from the page, not in tap order)
  const picked = (g: string, order: string[]) => order.filter((v) => (sel[g] || []).includes(v));
  const one = (g: string) => (sel[g] || [])[0];

  const equipAll = EQUIP.concat((p.preferred_equipment || []).map(String).filter((e: string) => EQUIP.indexOf(e) < 0));
  const likesAll = FAC_LIKES.concat((p.facility_likes || []).map(String).filter((f: string) => FAC_LIKES.indexOf(f) < 0));
  const dislikesAll = FAC_DISLIKES.concat((p.facility_dislikes || []).map(String).filter((f: string) => FAC_DISLIKES.indexOf(f) < 0));

  const addLane = () => {
    if (!from.trim() || !to.trim()) return;
    setLanes((l) => [...l, from.trim() + ' → ' + to.trim()]);
    setFrom('');
    setTo('');
    fromRef.current?.focus();
  };

  let body: ReactNode = null;
  switch (sec) {
    case 'lanes':
      body = (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <MxIn ref={fromRef} value={from} onChangeText={setFrom} placeholder="From (City, ST)" style={{ flex: 1, minWidth: 0 }} />
            <Text style={{ fontFamily: w[800], fontSize: 15, color: ink3 }}>→</Text>
            <MxIn value={to} onChangeText={setTo} placeholder="To (City, ST)" style={{ flex: 1, minWidth: 0 }} onSubmitEditing={addLane} />
          </View>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !from.trim() || !to.trim() }} onPress={addLane}
            style={({ pressed }) => ({ height: 46, marginTop: 8, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#0883F7', backgroundColor: pressed ? 'rgba(8,131,247,0.24)' : 'rgba(8,131,247,0.12)', opacity: from.trim() && to.trim() ? 1 : 0.55 })}>
            <Text style={{ fontFamily: w[800], fontSize: 14.08, color: link }}>+ Add this lane</Text>
          </Pressable>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {lanes.map((lane, i) => (
              <Pressable key={i + lane} accessibilityRole="button" accessibilityLabel={'Remove ' + lane} onPress={() => setLanes((l) => l.filter((_, j) => j !== i))} style={{ backgroundColor: 'rgba(8,131,247,0.14)', borderWidth: 1, borderColor: 'rgba(8,131,247,0.35)', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 }}>
                <Text style={{ fontFamily: w[700], fontSize: 13.44, lineHeight: 20.8, color: link }}>{lane + '  ✕'}</Text>
              </Pressable>
            ))}
          </View>
        </>
      );
      break;
    case 'home_base':
      body = (
        <>
          <MxIn value={city} onChangeText={setCity} placeholder="Home city (City, ST)" style={{ marginBottom: 10 }} />
          {subT('How far out will you run?')}
          {chips('radius', [...[100, 250, 500, 750, 1000].map((r): [string, string] => [String(r), r + ' mi']), ['', 'Anywhere']])}
        </>
      );
      break;
    case 'equipment':
      body = (
        <>
          {chips('equip', same(equipAll), true)}
          <MxIn value={eqDetail} onChangeText={setEqDetail} placeholder="Detail (optional): 53ft, air-ride, tarps, temp range…" style={{ marginTop: 10 }} />
        </>
      );
      break;
    case 'rate_floor':
      body = (
        <>
          {subT('Never show me below…')}
          {chips('rpm', RPM_STD.map((r): [string, string] => [r, '$' + r + '/mi']))}
          <MxIn value={rpm} onChangeText={setRpm} placeholder="Custom $/mi" keyboardType="decimal-pad" inputMode="decimal" style={{ width: 160, marginTop: 10 }} />
        </>
      );
      break;
    case 'home_time':
      body = chips('ht', [['daily', 'Home daily'], ['weekly', 'Home weekly'], ['biweekly', 'Every 2 weeks'], ['flexible', 'Flexible'], ['otr', 'OTR — out long']]);
      break;
    case 'weekends':
      body = chips('wk', [['true', 'Weekends OK'], ['false', 'Keep my weekends']]);
      break;
    case 'load_size':
      body = chips('ls', [['full', 'Full truckload'], ['partial', 'Partials'], ['both', 'Both']]);
      break;
    case 'facility':
      body = (
        <>
          {subT('Love to see:')}
          {chips('flike', same(likesAll), true)}
          {subT('Avoid:', 12)}
          {chips('fdis', same(dislikesAll), true)}
        </>
      );
      break;
    case 'boards':
      body = (
        <>
          {subT('DAT:')}
          {chips('dat', [['active', 'I have DAT'], ['interested', 'Want it'], ['none', 'No']])}
          {subT('Truckstop:', 12)}
          {chips('ts', [['active', 'I have Truckstop'], ['interested', 'Want it'], ['none', 'No']])}
        </>
      );
      break;
  }

  // collect(modal, key)
  const collect = (): Record<string, unknown> | null => {
    switch (sec) {
      case 'lanes':
        return lanes.length ? { preferred_lanes: lanes } : null;
      case 'home_base': {
        const c = city.trim(), r = one('radius');
        if (!c) return null;
        const out: Record<string, unknown> = { home_base: c };
        if (r) out.operating_radius_miles = +r;
        return out;
      }
      case 'equipment': {
        const eq = picked('equip', equipAll);
        if (!eq.length) return null;
        const d = eqDetail.trim();
        return { preferred_equipment: eq, equipment_detail: d ? { note: d } : {} };
      }
      case 'rate_floor': {
        const v = rpm.trim() || one('rpm');
        if (!v || isNaN(+v)) return null;
        return { min_rpm: v };
      }
      case 'home_time': {
        const v = one('ht');
        return v ? { home_time: v } : null;
      }
      case 'weekends': {
        const v = one('wk');
        return v ? { weekend_ok: v === 'true' } : null;
      }
      case 'load_size': {
        const v = one('ls');
        return v ? { load_size: v } : null;
      }
      case 'facility': {
        const l = picked('flike', likesAll), d = picked('fdis', dislikesAll);
        if (!l.length && !d.length) return null;
        return { facility_likes: l, facility_dislikes: d };
      }
      case 'boards': {
        const dat = one('dat'), ts = one('ts');
        if (!dat && !ts) return null;
        const out: Record<string, string> = {};
        if (dat) out.dat = dat;
        if (ts) out.truckstop = ts;
        return { external_boards: out };
      }
    }
    return null;
  };

  const save = async () => {
    const payload = collect();
    if (!payload) {
      setBtn('Pick one first');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setBtn('Save'), 1400);
      return;
    }
    setBtn('Saving…');
    try {
      await props.onSave(payload);
    } catch {
      setBtn('Retry');
    }
  };

  const flat: TextStyle = { fontFamily: w[700], fontSize: 13.33, padding: 10 };
  return (
    <Sheet title={meta.title} onClose={props.onClose}>
      <View>
        {props.gain !== undefined ? (
          <View style={{ backgroundColor: 'rgba(52,211,153,0.12)', borderWidth: 1, borderColor: 'rgba(52,211,153,0.35)', borderRadius: 11, paddingVertical: 9, paddingHorizontal: 13, marginBottom: 12 }}>
            <Text style={{ fontFamily: w[800], fontSize: 13.6, lineHeight: 21, color: okc }}>{'✓ Saved — profile now ' + props.score + '% (was ' + props.gain + '%)'}</Text>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <SecIcon name={meta.icon} size={44} />
          <View style={{ backgroundColor: 'rgba(252,83,5,0.15)', borderWidth: 1, borderColor: 'rgba(252,83,5,0.4)', borderRadius: 999, paddingVertical: 3, paddingHorizontal: 10 }}>
            <Text style={{ fontFamily: w[800], fontSize: 12, lineHeight: 18.6, color: warn }}>{'+' + meta.pct + '% better matches'}</Text>
          </View>
        </View>
        <Text style={{ fontFamily: w[400], fontSize: 13.76, lineHeight: 21.3, color: ink3, marginTop: 6 }}>{meta.sub}</Text>
        <View style={{ marginTop: 16, marginBottom: 18 }}>{body}</View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          {props.back ? (
            <Text accessibilityRole="button" onPress={props.onBack} style={[flat, { color: link }]}>
              ‹ All sections
            </Text>
          ) : (
            <View />
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text accessibilityRole="button" onPress={props.onSkip} style={[flat, { color: ink3 }]}>
              Ask me later
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: btn === 'Saving…' }}
              disabled={btn === 'Saving…'}
              onPress={save}
              style={({ pressed }) => ({ backgroundColor: '#FC5305', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 26, opacity: pressed ? 0.9 : 1 })}>
              <Text style={{ fontFamily: w[800], fontSize: 15.2, color: '#fff' }}>{btn}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Sheet>
  );
}
