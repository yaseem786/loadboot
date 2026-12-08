// Turn-by-turn on the trip map (web: app/carrier/trip-map.js buildNav / navTick / navBox): the hook that keeps the
// road to the next stop, speaks the turns and asks for a new road when the truck leaves it, and the banner that
// shows the turn. The sums are in lib/trip-nav.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { OFF_ROUTE_M, navRoutes, navView, sayDist, turnIcon, turnPath, turnText, type NavRoute, type NavView } from '@/lib/trip-nav';
import { fmtMiles, type LngLat } from '@/lib/trips';
import { font } from '@/theme/tokens';

// expo-speech is a native module: an app built before it was added does not have it. Then the map stays silent
// instead of crashing (the module throws when it is loaded, not when it is called).
let speech: typeof import('expo-speech') | null | undefined;
function say(txt: string): boolean {
  if (speech === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      speech = require('expo-speech');
    } catch {
      speech = null;
    }
  }
  if (!speech) return false;
  try {
    // iPhone: the app's own audio session is hushed by the ring/silent switch; with `false` the phone gives speech
    // a session of its own that lowers music while it talks (expo-speech SpeechOptions; Android ignores it).
    // No stop() first: it is asynchronous and can cut the sentence that follows it; turns are far enough apart.
    speech.speak(txt, { language: 'en-US', rate: 1.02, useApplicationAudioSession: false });
    return true;
  } catch {
    return false;
  }
}

const VOICE = 'lb:voice';
/** 🔊 / 🔇 — kept on the phone (web: localStorage lb:voice), on until switched off */
export function useVoice(flash: (msg: string, bad?: boolean) => void): [boolean, () => void] {
  const [on, setOn] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem(VOICE).then((v) => v === '0' && setOn(false), () => {});
  }, []);
  // switching it on says so out loud — the driver hears at once whether this phone speaks
  const flip = () => {
    const next = !on;
    setOn(next);
    AsyncStorage.setItem(VOICE, next ? '1' : '0').catch(() => {});
    if (!next) speech?.stop().catch(() => {});
    else if (say('Voice directions on')) flash('🔊 Voice directions on — turn the phone volume up');
    else flash('This copy of the app has no voice yet. Install the newest LoadBoot build.', true);
  };
  return [on, flip];
}

export type TurnNav = { route: NavRoute | null; alts: { i: number; rt: NavRoute }[]; view: NavView | null; pick: (i: number) => void };

/**
 * The road from the truck to `target` while `on`. `leg` names the part of the trip: a new leg asks for a new road.
 * Speaks "In a quarter mile, …" under 450 m and the turn itself under 90 m (the web's two calls); 100 m off the
 * road on two fixes running → "Rerouting" and a new road from where the truck is.
 */
export function useTurnNav(on: boolean, leg: string, me: LngLat | null, target: LngLat | null, voice: boolean, flash: (msg: string, bad?: boolean) => void): TurnNav {
  const [got, setGot] = useState<{ leg: string; routes: NavRoute[]; use: number } | null>(null);
  const meRef = useRef(me);
  useEffect(() => {
    meRef.current = me;
  }, [me]);
  const hasMe = !!me;
  const tx = target?.[0], ty = target?.[1];
  const refetch = useRef<() => void>(() => {});
  useEffect(() => {
    if (!on || !hasMe || tx == null || ty == null) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ask = () => {
      const at = meRef.current;
      if (!alive || !at) return;
      if (timer) clearTimeout(timer);
      navRoutes(at, [tx, ty]).then((routes) => {
        if (!alive) return;
        if (routes.length) setGot({ leg, routes, use: 0 });
        else timer = setTimeout(ask, 15000); // no server answered: the dashed line stays, try again
      });
    };
    refetch.current = ask;
    ask();
    return () => {
      alive = false;
      refetch.current = () => {};
      if (timer) clearTimeout(timer);
    };
  }, [on, hasMe, tx, ty, leg]);

  const cur = on && got && got.leg === leg ? got : null;
  const route = cur ? cur.routes[cur.use] : null;
  const view = useMemo(() => (route && me ? navView(route, me) : null), [route, me]);
  const alts = useMemo(() => (cur ? cur.routes.map((rt, i) => ({ i, rt })).filter((a) => a.i !== cur.use) : []), [cur]);

  const spoke = useRef<{ rt: NavRoute | null; idx: number; far: boolean; near: boolean }>({ rt: null, idx: -1, far: false, near: false });
  const off = useRef({ n: 0, at: 0 });
  useEffect(() => {
    if (!view || !route) return;
    if (spoke.current.rt !== route || spoke.current.idx !== view.idx) spoke.current = { rt: route, idx: view.idx, far: false, near: false };
    const k = spoke.current;
    if (view.off > OFF_ROUTE_M) {
      if (++off.current.n >= 2 && Date.now() - off.current.at > 15000) {
        off.current = { n: 0, at: Date.now() };
        if (voice) say('Rerouting');
        flash('↻ Rerouting…');
        refetch.current();
      }
      return;
    }
    off.current.n = 0;
    const s = view.step, nx = view.next;
    if (view.dist < 90 && !k.near) {
      k.near = k.far = true;
      if (voice) say(turnText(s.type, s.mod, s.name) + (nx ? '. Then ' + turnText(nx.type, nx.mod, nx.name) : ''));
    } else if (view.dist < 450 && !k.far) {
      k.far = true;
      if (voice) say('In ' + sayDist(view.dist) + ', ' + turnText(s.type, s.mod, s.name));
    }
  }, [view, route, voice, flash]);

  const pick = useCallback(
    (i: number) => {
      setGot((g) => (g && g.routes[i] ? { ...g, use: i } : g));
      const rt = got?.routes[i];
      if (rt) flash(`Route switched — ${rt.min} min · ${fmtMiles(rt.km * 1000)}`);
    },
    [got, flash],
  );
  return { route, alts, view, pick };
}

/** The dark banner over the map: the arrow, "turn right onto" + the road, how far, and the turn after it (web: navBox). */
export function NavBox({ view, speed, top, onLayout }: { view: NavView; speed: number | null; top: number; onLayout?: (e: LayoutChangeEvent) => void }) {
  const { step: s, next: nx, dist } = view;
  const secs = Math.round(dist / Math.max(speed || 12, 6));
  const act = turnText(s.type, s.mod, '');
  const d = turnPath(s.type, s.mod);
  return (
    <View pointerEvents="none" onLayout={onLayout} style={{ position: 'absolute', top, left: 10, right: 10, zIndex: 10, backgroundColor: '#10223B', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', borderRadius: 18, paddingVertical: 13, paddingHorizontal: 16, elevation: 8, boxShadow: '0px 12px 34px rgba(0,0,0,0.55)' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          {s.type === 'arrive' ? (
            <Text style={{ fontSize: 30 }}>🏁</Text>
          ) : (
            <Svg width={40} height={40} viewBox="0 0 36 36" fill="none" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
              {d ? <Path d={d} /> : (
                <>
                  <Circle cx={18} cy={20} r={8} />
                  <Path d="M18 12 V4 M14 8 L18 4 L22 8" />
                </>
              )}
            </Svg>
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          {s.name ? <Text style={{ fontFamily: font.bold, fontSize: 13.6, color: '#9fc0e8' }}>{act.toLowerCase() + ' onto'}</Text> : null}
          <Text numberOfLines={2} style={{ fontFamily: font.extrabold, fontSize: 20, lineHeight: 25, color: '#FFFFFF' }}>{s.name || act}</Text>
          <Text style={{ fontFamily: font.bold, fontSize: 14.5, color: '#9fc0e8', marginTop: 3 }}>{fmtMiles(dist) + ' · ' + (secs < 60 ? secs + ' sec' : Math.round(secs / 60) + ' min') + ' ahead'}</Text>
        </View>
      </View>
      {nx ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 9, paddingTop: 9, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)' }}>
          <Text style={{ fontFamily: font.extrabold, fontSize: 12.5, letterSpacing: 1, color: '#8fa6c4' }}>THEN</Text>
          <Text style={{ fontSize: 19, color: '#dbe7f8' }}>{turnIcon(nx.type, nx.mod)}</Text>
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.extrabold, fontSize: 16, color: '#dbe7f8' }}>{turnText(nx.type, nx.mod, nx.name)}</Text>
        </View>
      ) : null}
    </View>
  );
}
