// Guided tour + the floating "?" help button — a native copy of app/shared/ui/tour.js + tour.css at phone
// width, mounted the way app/carrier/app.js :2834 mounts it (createTour + mountHelp + autoStart).
//
//   <Tour />                         once, inside the carrier shell (after the bottom bar)
//   const ref = useTourTarget('dash-kpis');   <View ref={ref} collapsable={false}>…</View>
//   <TourTarget id="loads-list">…</TourTarget>
//
// The web spotlights a DOM element found by CSS selector. Here a screen registers a view under a target id
// (lib/tour-content.ts lists the ids); the engine measures it with measureInWindow. A stop whose target is not
// registered behaves exactly like a web stop whose selector matches nothing: `optional` stops are dropped,
// stops with empty copy show that copy, and the card is shown docked with no spotlight.
// Progress lives in AsyncStorage under the web's keys: lb_tour.carrier.v1 and lb_tour.carrier.seen.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Easing, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Line, Path, RadialGradient, Rect as SvgRect, Stop } from 'react-native-svg';

import { Grad } from '@/components/cp';
import { useCarrier } from '@/lib/carrier';
import { toggleLiveChat } from '@/lib/live-chat';
import { CARRIER_TOUR, type TourRole, type TourScreen, type TourStep } from '@/lib/tour-content';
import { registry, useTourTarget, type Entry, type TourRect, type ViewNode } from '@/lib/tour-targets';
import { useCp, w as fw } from '@/theme/cp';

// STR in tour.js :34
const STR = {
  next: 'Next', back: 'Back', skip: 'Skip tour', done: 'Finish', start: 'Show me around', later: 'Maybe later',
  gotIt: 'Got it', of: 'of', tryIt: 'Try it — tap the highlighted button', help: 'Help', helpSub: 'Guides for this screen',
  tour: 'Take the 2-minute tour', tourDone: 'Replay the welcome tour', tourResume: 'Continue the tour', screenGuide: 'How this screen works',
  tips: 'Quick tips', support: 'Contact support', keys: '← → to move · Esc to close', nudge: 'New here? See how this screen works',
  loading: 'Opening this screen…', welcomeBack: 'Welcome back', resumeText: 'You were part-way through the tour. Pick up where you left off?', resume: 'Continue', restart: 'Start over',
} as const;

const BLUE = '#0883F7';
const BLUE2 = '#1d4ed8';
const ORANGE = '#FC5305';
const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);
const SHADOW = '0px 30px 70px -24px rgba(2,6,23,0.55), 0px 2px 6px rgba(2,6,23,0.08)';
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const sleep = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));

// ---------- target registry: lib/tour-targets.tsx (re-exported for the screens that import it from here) ----------
type Found = { id: string; entry: Entry; rect: TourRect };
export { tourRefFor, TourTarget, useTourTarget, type TourRect } from '@/lib/tour-targets';

// visible() in tour.js :53 — mounted and with a size
function measure(e: Entry): Promise<TourRect | null> {
  return new Promise((res) => {
    const node = e.ref.current;
    if (!node) return res(null);
    let done = false;
    const t = setTimeout(() => {
      if (!done) {
        done = true;
        res(null);
      }
    }, 150);
    try {
      node.measureInWindow((x, y, w, h) => {
        if (done) return;
        done = true;
        clearTimeout(t);
        res(Number.isFinite(x) && Number.isFinite(y) && (w || h) ? { x, y, w, h } : null);
      });
    } catch {
      done = true;
      clearTimeout(t);
      res(null);
    }
  });
}
// find() in tour.js :61 — the first id in the list that has a visible view
async function find(ids?: string[] | null): Promise<Found | null> {
  for (const id of ids || []) {
    for (const entry of registry.get(id) || []) {
      const rect = await measure(entry);
      if (rect) return { id, entry, rect };
    }
  }
  return null;
}
async function waitFor(ids: string[], ms: number, live: () => boolean): Promise<Found | null> {
  const t0 = Date.now();
  for (;;) {
    const n = await find(ids);
    if (n) return n;
    if (!live() || Date.now() - t0 > ms) return null;
    await sleep(90);
  }
}

// ---------- storage (localStorage → AsyncStorage, same keys) ----------
function store(key: string) {
  const k = 'lb_tour.' + key;
  let mem: Record<string, any> = {};
  return {
    async load() {
      try {
        mem = JSON.parse((await AsyncStorage.getItem(k)) || 'null') || {};
      } catch {
        mem = {};
      }
    },
    get: () => mem,
    set(patch: Record<string, unknown>) {
      mem = { ...mem, ...patch, at: Date.now() };
      AsyncStorage.setItem(k, JSON.stringify(mem)).catch(() => {});
    },
  };
}

// ---------- engine: createTour() in tour.js :82 ----------
type Conf = { left: number; color: string; delay: number; dur: number };
type StepView = {
  kind: 'step'; step: TourStep; empty: boolean; idx: number; n: number; mode: 'hero' | 'spot'; rect: TourRect | null;
  loading: boolean; pass: boolean; back: boolean; last: boolean; conf: Conf[];
};
type Snap = { alive: boolean; shown: boolean; view: StepView | { kind: 'resume' } | null; shake: number; rev: number };

function confetti(): Conf[] {
  const out: Conf[] = [];
  for (let k = 0; k < 18; k++) out.push({ left: 5 + Math.random() * 90, color: ['#0883F7', '#FC5305', '#10b981', '#fbbf24', '#a78bfa'][k % 5], delay: Math.random() * 0.6, dur: 1.3 + Math.random() });
  return out;
}

function createEngine(o: { key: string; version: number; role: string; flows: Partial<Record<string, TourStep[]>>; screens: Record<string, TourScreen>; waitMs: number }) {
  const st = store(o.key + '.v' + o.version);
  const seen = store(o.key + '.seen');
  let snap: Snap = { alive: false, shown: false, view: null, shake: 0, rev: 0 };
  const subs = new Set<() => void>();
  const put = (p: Partial<Snap>) => {
    snap = { ...snap, ...p };
    subs.forEach((f) => f());
  };
  const save = (s: ReturnType<typeof store>, patch: Record<string, unknown>) => {
    s.set(patch);
    put({ rev: snap.rev + 1 });
  };
  let navigate: (route: string) => void = () => {};
  let route: () => string = () => '';
  let reduced = false;
  let steps: TourStep[] = [];
  let i = -1;
  let mode: 'hero' | 'spot' | null = null;
  let target: Found | null = null;
  let alive = false;
  let showing = 0;
  let dir = 1;
  let curEmpty = false;
  let runMode: 'tour' | 'screen' = 'tour';
  let runScreen: string | null = null;
  let watchT: ReturnType<typeof setInterval> | undefined;
  let ticking = false;

  const allSteps = () => (o.flows[o.role] || []).slice();

  function viewOf(step: TourStep, empty: boolean, m: 'hero' | 'spot', rect: TourRect | null, loading: boolean): StepView {
    const real = steps.filter((x) => !x.hero);
    const n = real.length;
    const idx = step.hero ? (step.kind === 'done' ? n : 0) : real.findIndex((x) => x.id === step.id) + 1;
    return {
      kind: 'step', step, empty, idx, n, mode: m, rect, loading, pass: !!step.interact,
      back: i > 0 && !(steps[i - 1] && steps[i - 1].kind === 'welcome'), last: i === steps.length - 1,
      conf: step.kind === 'done' && !reduced ? confetti() : [],
    };
  }

  // Position watch (tour.js :143): the page can move under the tour; poll the target's box and follow it.
  async function watchTick() {
    if (!alive || ticking) return;
    const step = steps[i];
    if (!step) return;
    ticking = true;
    try {
      const my = showing;
      // shown without its real target (slow screen, or the empty state): if the target turns up, re-show it
      if (curEmpty && !step.hero && step.target && (await find(step.target))) {
        if (alive && my === showing) {
          curEmpty = false;
          show(i);
        }
        return;
      }
      if (mode !== 'spot' || !alive || my !== showing) return;
      let r = target ? await measure(target.entry) : null;
      if (!r && step.target) {
        const n = await find(step.target);
        if (n) {
          target = n;
          r = n.rect;
        }
      }
      if (!alive || my !== showing) return;
      const v = snap.view;
      if (!v || v.kind !== 'step') return;
      const a = v.rect;
      const same = (!a && !r) || (!!a && !!r && Math.round(a.x) === Math.round(r.x) && Math.round(a.y) === Math.round(r.y) && Math.round(a.w) === Math.round(r.w) && Math.round(a.h) === Math.round(r.h));
      if (!same) put({ view: { ...v, rect: r } });
    } finally {
      ticking = false;
    }
  }

  async function show(k: number): Promise<void> {
    if (!alive) return;
    const my = ++showing;
    i = k;
    let step = steps[i];
    if (!step) return stop('done');
    const live = () => alive && my === showing;
    put({ shown: false }); // the old card fades while the next screen loads
    let moved = false;
    if (step.route && route() !== String(step.route).replace('#', '')) {
      moved = true;
      try {
        navigate(step.route);
      } catch {}
    }
    // A screen that was just opened may still be fetching. Wait longer after a screen change, and stop
    // waiting as soon as either the target or the view's empty state shows.
    let el: Found | null = null;
    let onEmpty = false;
    if (!step.hero && step.target) {
      const all = step.target.concat(step.emptyTarget || []);
      const ms = step.wait != null ? step.wait : moved ? Math.max(o.waitMs, 7000) : o.waitMs;
      el = await waitFor(all, moved ? Math.min(1200, ms) : ms, live);
      if (!el && moved && ms > 1200 && live()) {
        // still loading: show the card now (no spotlight) with a small loading line, so the tour never looks stuck
        target = null;
        mode = 'hero';
        put({ alive: true, shown: true, view: viewOf(step, false, 'hero', null, true) });
        el = await waitFor(all, ms - 1200, live);
      }
      if (el && step.emptyTarget && !(await find(step.target))) onEmpty = true;
    }
    if (!live()) return;
    curEmpty = onEmpty || (!step.hero && !el);
    if (!step.hero && !el && step.anchor) {
      el = await find(step.anchor); // generic place to point at when the precise hook is missing (normal copy)
      if (!live()) return;
    }
    if (!step.hero && !el && step.optional) {
      // nothing to point at (empty board, setup already finished, no active load): drop the stop and move on
      steps.splice(i, 1);
      if (!steps.length) return stop('done');
      return show(dir < 0 ? Math.max(0, i - 1) : Math.min(i, steps.length - 1));
    }
    target = el;
    mode = step.hero || !el ? 'hero' : 'spot';
    let empty = false;
    if (!step.hero && (!el || onEmpty) && (step.emptyTitle || step.emptyText)) {
      step = { ...step, title: step.emptyTitle || step.title, text: step.emptyText || step.text, tip: step.emptyTip != null ? step.emptyTip : step.tip };
      empty = true;
    }
    if (el && el.entry.reveal) {
      try {
        el.entry.reveal(); // the web scrolls the target into view here
      } catch {}
    }
    const view = viewOf(step, empty, mode, el ? el.rect : null, false);
    put({ alive: true, shown: false, view });
    // settle after the scroll, then lay out and fade the card in
    const settle = el && !reduced ? 260 : 20;
    const lay = async (fadeIn: boolean) => {
      if (!live()) return;
      const r = target ? await measure(target.entry) : null;
      if (!live()) return;
      const v = snap.view;
      if (v && v.kind === 'step') put({ view: { ...v, rect: target ? r : null }, ...(fadeIn ? { shown: true } : null) });
    };
    setTimeout(() => lay(true), settle);
    setTimeout(() => lay(false), settle + 420);
    save(st, { status: 'active', step: i, total: steps.length, mode: runMode });
  }

  function next() {
    if (!alive) return;
    dir = 1;
    if (i >= steps.length - 1) return stop('done');
    show(i + 1);
  }
  function back() {
    if (!alive || i <= 0) return;
    dir = -1;
    show(i - 1);
  }
  function startWatch() {
    clearInterval(watchT);
    watchT = setInterval(watchTick, 250);
  }
  function begin(list: TourStep[], m: 'tour' | 'screen', screen: string | null, from: number) {
    if (!list.length) return false;
    alive = true;
    runMode = m;
    runScreen = screen;
    steps = list;
    startWatch();
    show(clamp(from || 0, 0, list.length - 1));
    return true;
  }
  function stop(reason: 'done' | 'skipped') {
    if (!alive) return;
    alive = false;
    showing++;
    clearInterval(watchT);
    put({ alive: false, shown: false });
    if (runMode === 'screen') {
      if (runScreen) save(seen, { [runScreen]: reason });
    } else save(st, { status: reason === 'done' ? 'done' : 'skipped', step: i, total: steps.length });
  }
  // resume: welcome-back card first when the person left part-way through
  function resumeCard(step: number) {
    alive = true;
    runMode = 'tour';
    steps = allSteps();
    mode = 'hero';
    target = null;
    i = clamp(step, 0, steps.length - 1);
    startWatch();
    put({ alive: true, shown: true, view: { kind: 'resume' } });
  }
  const start = (from?: number) => {
    if (alive) stop('skipped');
    return begin(allSteps(), 'tour', null, from || 0);
  };
  const isDone = () => {
    const s = st.get();
    return s.status === 'done' || s.status === 'skipped';
  };
  const hasScreen = (screen: string) => allSteps().some((s) => s.screen === screen && !s.hero);

  return {
    subscribe: (f: () => void) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    get: () => snap,
    load: () => Promise.all([st.load(), seen.load()]).then(() => put({ rev: snap.rev + 1 })),
    setEnv(nav: (route: string) => void, cur: () => string) {
      navigate = nav;
      route = cur;
    },
    setReduced(v: boolean) {
      reduced = v;
    },
    screens: o.screens,
    state: () => st.get(),
    isDone,
    start,
    autoStart() {
      const s = st.get();
      if (s.status === 'done' || s.status === 'skipped') return false;
      if (s.status === 'active' && s.step > 1 && s.mode !== 'screen') {
        resumeCard(s.step);
        return true;
      }
      return start();
    },
    startScreen(screen: string) {
      if (alive) stop('skipped');
      return begin(allSteps().filter((s) => s.screen === screen && !s.hero), 'screen', screen, 0);
    },
    hasScreen,
    screenSeen: (screen: string) => !!seen.get()[screen],
    markScreen: (screen: string) => save(seen, { [screen]: 'seen' }),
    next,
    back,
    stop,
    /** resume card: "Start over" / "Continue" */
    startOver: () => show(0),
    resume: () => show(i),
    /** a tap on the veil outside the target just nudges the card */
    shake: () => put({ shake: snap.shake + 1 }),
    navigate: (r: string) => navigate(r),
    /** unmount: stop silently, without recording a skip */
    dispose() {
      alive = false;
      showing++;
      clearInterval(watchT);
    },
  };
}
type Engine = ReturnType<typeof createEngine>;

// ---------- drawings ----------
// P in app/shared/ui/icons.js (24-box, stroke 2, round) — only the names the carrier tour uses
const IC: Record<string, { p?: string[]; c?: [number, number, number][]; l?: [number, number, number, number][] }> = {
  grid: { p: ['M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z'] },
  // the Agent Portal tour's icons (app/agent/tour-content.js): feather clipboard, trending-up, book-open, settings
  clipboard: { p: ['M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2', 'M9 2h6v4H9z'] },
  trend: { p: ['M23 6l-9.5 9.5-5-5L1 18', 'M17 6h6v6'] },
  book: { p: ['M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z', 'M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z'] },
  cog: { c: [[12, 12, 3]], p: ['M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z'] },
  truck: { p: ['M1 3h15v13H1zM16 8h4l3 3v5h-7zM5.5 18.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18.5 18.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'] },
  users: { p: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75'], c: [[9, 7, 4]] },
  doc: { p: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6M9 13h6M9 17h6'] },
  dollar: { l: [[12, 1, 12, 23]], p: ['M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'] },
  chat: { p: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'] },
  shield: { p: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'] },
  search: { c: [[11, 11, 8]], l: [[21, 21, 16.65, 16.65]] },
  check: { p: ['M20 6L9 17L4 12'] },
  bell: { p: ['M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0'] },
  upload: { p: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v13'] },
  alert: { p: ['M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01'] },
  route: { c: [[6, 19, 2.5], [18, 5, 2.5]], p: ['M8 19h6a4 4 0 0 0 0-8H10a4 4 0 0 1 0-8h6'] },
  handshake: { p: ['m11 17 2 2a2 2 0 0 0 3-3l-4-4', 'm14 14 2.5 2.5a2 2 0 0 0 3-3L15 9l-2-2-3 1-3-1-5 5 3 3 2-2 3 3'] },
  filter: { p: ['M3 5h18l-7 8v6l-4 2v-8z'] },
  chev: { p: ['m9 6 6 6-6 6'] },
  // SVG in tour.js :22
  x: { p: ['M18 6 6 18M6 6l12 12'] },
  tick: { p: ['M20 6 9 17l-5-5'] },
  bulb: { p: ['M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z'] },
  clock: { c: [[12, 12, 9]], p: ['M12 7v5l3 2'] },
  map: { p: ['m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z', 'M9 3v15M15 6v15'] },
};
function Ico({ name, size, color, sw = 2 }: { name: string; size: number; color: string; sw?: number }) {
  const d = IC[name] || {};
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {(d.p || []).map((p, k) => (
        <Path key={'p' + k} d={p} />
      ))}
      {(d.c || []).map(([cx, cy, r], k) => (
        <Circle key={'c' + k} cx={cx} cy={cy} r={r} />
      ))}
      {(d.l || []).map(([x1, y1, x2, y2], k) => (
        <Line key={'l' + k} x1={x1} y1={y1} x2={x2} y2={y2} />
      ))}
    </Svg>
  );
}

/** title / text / tip are the web's code-defined markup: <p>…</p> paragraphs and <b>…</b> */
function Rich({ html, style, bold }: { html: string; style: StyleProp<TextStyle>; bold: StyleProp<TextStyle> }) {
  const paras = html.includes('<p>') ? html.split(/<\/p>/).map((s) => s.replace(/^\s*<p>/, '')).filter(Boolean) : [html];
  return (
    <>
      {paras.map((p, k) => (
        <Text key={k} style={[style, k < paras.length - 1 && { marginBottom: 8 }]}>
          {p.split(/(<b>.*?<\/b>)/).map((s, j) =>
            s.startsWith('<b>') ? (
              <Text key={j} style={bold}>
                {s.slice(3, -4)}
              </Text>
            ) : (
              s
            ),
          )}
        </Text>
      ))}
    </>
  );
}
const plain = (html: string) => html.replace(/<[^>]+>/g, '');

/** mounts faded/offset and eases in (the web's .lbt-in transitions) */
function Pop({ children, style, dx = 0, dy = 0, scale = 1, ms }: { children: ReactNode; style?: StyleProp<ViewStyle>; dx?: number; dy?: number; scale?: number; ms: number }) {
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: ms, easing: EASE, useNativeDriver: true }).start();
  }, [a, ms]);
  const from = (v: number, to: number) => a.interpolate({ inputRange: [0, 1], outputRange: [v, to] });
  return <Animated.View style={[style, { opacity: a, transform: [{ translateX: from(dx, 0) }, { translateY: from(dy, 0) }, { scale: from(scale, 1) }] }]}>{children}</Animated.View>;
}

// .lbt-art — the welcome truck / the done check with confetti
function Art({ done, conf, reduced }: { done: boolean; conf: Conf[]; reduced: boolean }) {
  const [W, setW] = useState(0);
  const [road] = useState(() => new Animated.Value(0));
  const [bob] = useState(() => new Animated.Value(0));
  const [pop] = useState(() => new Animated.Value(0));
  const [fall] = useState(() => conf.map(() => new Animated.Value(0)));
  const H = 104;
  useEffect(() => {
    if (done) {
      Animated.timing(pop, { toValue: 1, duration: reduced ? 0 : 500, easing: EASE, useNativeDriver: true }).start();
      const all = fall.map((v, k) => Animated.timing(v, { toValue: 1, delay: conf[k].delay * 1000, duration: conf[k].dur * 1000, easing: Easing.in(Easing.ease), useNativeDriver: true }));
      all.forEach((a) => a.start());
      return () => all.forEach((a) => a.stop());
    }
    if (reduced) return;
    const a = Animated.loop(Animated.timing(road, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true }));
    const b = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [done, reduced, road, bob, pop, fall, conf]);
  const dashes = Math.ceil((W + 44) / 44);
  return (
    <View style={{ height: H, marginBottom: 14, overflow: 'hidden', backgroundColor: '#0b1220' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {W > 0 ? (
        <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="lbtArt" gradientUnits="userSpaceOnUse" cx={(done ? 0.5 : 0.2) * W} cy={-0.2 * H} rx={900} ry={260} fx={(done ? 0.5 : 0.2) * W} fy={-0.2 * H}>
              <Stop offset={0} stopColor={done ? '#065f46' : '#1e3a8a'} />
              <Stop offset={done ? 0.55 : 0.45} stopColor="#0f1f3d" />
              <Stop offset={1} stopColor="#0b1220" />
            </RadialGradient>
            <RadialGradient id="lbtGlow" cx="50%" cy="50%" r="50%">
              <Stop offset={0} stopColor="rgb(8,131,247)" stopOpacity={0.45} />
              <Stop offset={1} stopColor="rgb(8,131,247)" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <SvgRect width={W} height={H} fill="url(#lbtArt)" />
          <Circle cx={W / 2} cy={H / 2} r={110} fill="url(#lbtGlow)" />
        </Svg>
      ) : null}
      {done ? (
        <>
          <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
            <Animated.View style={[s.checkRing, { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }]}>
              <View style={s.check}>
                <Ico name="tick" size={30} color="#fff" sw={3} />
              </View>
            </Animated.View>
          </View>
          {conf.map((c, k) => (
            <Animated.View
              key={k}
              style={{
                position: 'absolute', top: -10, left: `${c.left}%`, width: 7, height: 12, borderRadius: 2, backgroundColor: c.color,
                opacity: fall[k].interpolate({ inputRange: [0, 0.001, 1], outputRange: [0, 1, 0] }),
                transform: [{ translateY: fall[k].interpolate({ inputRange: [0, 1], outputRange: [0, 150] }) }, { rotate: fall[k].interpolate({ inputRange: [0, 1], outputRange: ['0deg', '320deg'] }) }],
              }}
            />
          ))}
        </>
      ) : (
        <>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 22, height: 2, overflow: 'hidden' }}>
            <Animated.View style={{ flexDirection: 'row', width: dashes * 44, transform: [{ translateX: road.interpolate({ inputRange: [0, 1], outputRange: [0, -44] }) }] }}>
              {Array.from({ length: dashes }, (_, k) => (
                <View key={k} style={{ width: 24, height: 2, marginRight: 20, backgroundColor: 'rgba(255,255,255,0.5)' }} />
              ))}
            </Animated.View>
          </View>
          <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 20, alignItems: 'center', transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }] }}>
            <Svg width={84} height={40} viewBox="0 0 84 40" fill="none">
              <SvgRect x={2} y={6} width={50} height={24} rx={4} fill="#fff" fillOpacity={0.95} />
              <Path d="M52 12h14l10 10v8H52z" fill="#FC5305" />
              <SvgRect x={56} y={15} width={8} height={7} rx={1.5} fill="#0b1220" fillOpacity={0.8} />
              <Circle cx={16} cy={32} r={6} fill="#0b1220" stroke="#fff" strokeWidth={2} />
              <Circle cx={64} cy={32} r={6} fill="#0b1220" stroke="#fff" strokeWidth={2} />
              <Path d="M8 18h16" stroke="#0883F7" strokeWidth={3} strokeLinecap="round" />
              <Path d="M8 24h24" stroke="#0883F7" strokeWidth={3} strokeLinecap="round" opacity={0.55} />
            </Svg>
          </Animated.View>
        </>
      )}
    </View>
  );
}

// the spotlight rectangle glides to its next place (.lbt-hole: top/left/width/height .42s)
function useTween(has: boolean, x: number, y: number, w: number, h: number, reduced: boolean) {
  const [cur, setCur] = useState<TourRect | null>(null);
  const last = useRef<TourRect | null>(null);
  useEffect(() => {
    if (!has) return; // keep the last box while the dim fades out
    const from = last.current;
    const to = { x, y, w, h };
    const dur = from && !reduced ? 420 : 0;
    const t0 = Date.now();
    let raf = 0;
    const tick = () => {
      const t = dur ? Math.min(1, (Date.now() - t0) / dur) : 1;
      const k = EASE(t);
      const r = from && t < 1 ? { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, w: from.w + (to.w - from.w) * k, h: from.h + (to.h - from.h) * k } : to;
      last.current = r;
      setCur(r);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [has, x, y, w, h, reduced]);
  return cur;
}

// .lbt-veil + .lbt-hole + .lbt-ring: blocks every tap; dims everything except the target
function Veil({ on, hole, radius, dark, vw, vh, reduced, onTap }: { on: boolean; hole: TourRect | null; radius: number; dark: boolean; vw: number; vh: number; reduced: boolean; onTap: (x: number, y: number) => void }) {
  const lit = on && !!hole;
  const cur = useTween(lit, hole ? hole.x : 0, hole ? hole.y : 0, hole ? hole.w : 0, hole ? hole.h : 0, reduced);
  const [fade] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(fade, { toValue: lit ? 1 : 0, duration: reduced ? 0 : 300, useNativeDriver: true }).start();
  }, [lit, fade, reduced]);
  useEffect(() => {
    if (!lit || reduced) return;
    pulse.setValue(0);
    const a = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.bezier(0, 0, 0.58, 1), useNativeDriver: false }));
    a.start();
    return () => a.stop();
  }, [lit, reduced, pulse]);

  let dim: ReactNode = null;
  if (cur && vw > 0 && vh > 0) {
    const { x, y } = cur;
    const cw = Math.max(0, cur.w);
    const ch = Math.max(0, cur.h);
    const r = Math.max(0, Math.min(radius, cw / 2, ch / 2));
    const d =
      `M0 0H${vw}V${vh}H0Z` +
      (cw > 0 && ch > 0
        ? `M${x + r} ${y}H${x + cw - r}A${r} ${r} 0 0 1 ${x + cw} ${y + r}V${y + ch - r}A${r} ${r} 0 0 1 ${x + cw - r} ${y + ch}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + ch - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
        : '');
    const grow = (a: number, b: number) => pulse.interpolate({ inputRange: [0, 0.7, 1], outputRange: [a, b, b] });
    dim = (
      <>
        <Svg width={vw} height={vh} style={StyleSheet.absoluteFill}>
          <Path d={d} fill={dark ? 'rgb(0,0,0)' : 'rgb(3,8,20)'} fillOpacity={dark ? 0.7 : 0.62} fillRule="evenodd" />
        </Svg>
        {reduced ? (
          <View style={{ position: 'absolute', left: x - 12, top: y - 12, width: cw + 24, height: ch + 24, borderRadius: radius + 6, borderWidth: 6, borderColor: 'rgba(8,131,247,0.18)' }} />
        ) : (
          <Animated.View
            style={{
              position: 'absolute', left: grow(x - 6, x - 18), top: grow(y - 6, y - 18), width: grow(cw + 12, cw + 36), height: grow(ch + 12, ch + 36),
              borderRadius: grow(radius, radius + 12), borderWidth: grow(0, 12),
              borderColor: pulse.interpolate({ inputRange: [0, 0.7, 1], outputRange: ['rgba(8,131,247,0.45)', 'rgba(8,131,247,0)', 'rgba(8,131,247,0)'] }),
            }}
          />
        )}
        <View style={{ position: 'absolute', left: x - 6, top: y - 6, width: cw + 12, height: ch + 12, borderRadius: radius, borderWidth: 2, borderColor: 'rgba(8,131,247,0.9)' }} />
      </>
    );
  }
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={on ? 'auto' : 'none'}>
      {on ? <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={(e) => onTap(e.nativeEvent.pageX, e.nativeEvent.pageY)} /> : null}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        {dim}
      </Animated.View>
    </View>
  );
}

type Tone = { ink: string; sub: string; line: string; surface: string };

// .lbt-btn
function Btn({ label, onPress, kind, big, hero, lead, trail, grow, t }: { label: string; onPress: () => void; kind: 'pri' | 'ghost'; big?: boolean; hero?: boolean; lead?: ReactNode; trail?: ReactNode; grow?: boolean; t: Tone }) {
  const pri = kind === 'pri';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', justifyContent: hero ? 'center' : 'flex-start', gap: 6, borderRadius: big ? 13 : 11, minHeight: hero ? 44 : 38 },
        big ? { paddingVertical: 13, paddingHorizontal: 20 } : hero ? { paddingVertical: 10, paddingHorizontal: pri ? 18 : 12 } : { paddingVertical: 7, paddingHorizontal: pri ? 16 : 10 },
        pri && { backgroundColor: BLUE, boxShadow: '0px 8px 20px -10px rgba(8,131,247,0.9)' },
        grow && { flex: 1 },
        pressed && { transform: [{ scale: 0.97 }] },
      ]}>
      {lead}
      <Text style={{ fontFamily: fw[800], fontSize: big ? 15.2 : hero ? 14.72 : 13.76, color: pri ? '#fff' : t.sub }}>{label}</Text>
      {trail}
    </Pressable>
  );
}

// .lbt-card — at phone width: a slim sheet docked above the tab bar (or under the header when the target is low)
function Card({ snap, eng, t, top, topY, bottomY, vw, vh, reduced, onHeight }: { snap: Snap; eng: Engine; t: Tone; top: boolean; topY: number; bottomY: number; vw: number; vh: number; reduced: boolean; onHeight: (h: number) => void }) {
  const v = snap.view;
  const [inA] = useState(() => new Animated.Value(0));
  const [shakeX] = useState(() => new Animated.Value(0));
  const [drag] = useState(() => new Animated.Value(0));
  const [bar] = useState(() => new Animated.Value(0));
  // touch: swipe the card left for next, right for back (tour.js :117)
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderMove: (_e, g) => drag.setValue(Math.round(g.dx * 0.35)),
      onPanResponderRelease: (_e, g) => {
        drag.setValue(0);
        const cur = eng.get().view;
        if (cur && cur.kind === 'step' && (cur.step.kind === 'welcome' || cur.step.kind === 'done')) return;
        if (g.dx < -60) eng.next();
        else if (g.dx > 60) eng.back();
      },
      onPanResponderTerminate: () => drag.setValue(0),
    }),
  );
  const shown = snap.shown;
  useEffect(() => {
    Animated.timing(inA, { toValue: shown ? 1 : 0, duration: reduced ? 0 : 280, easing: EASE, useNativeDriver: true }).start();
  }, [shown, inA, reduced]);
  const shake = snap.shake;
  useEffect(() => {
    if (!shake) return;
    Animated.sequence([
      Animated.timing(shakeX, { toValue: -5, duration: 105, easing: EASE, useNativeDriver: true }),
      Animated.timing(shakeX, { toValue: 5, duration: 105, easing: EASE, useNativeDriver: true }),
      Animated.timing(shakeX, { toValue: 0, duration: 140, easing: EASE, useNativeDriver: true }),
    ]).start();
  }, [shake, shakeX]);
  const pct = v && v.kind === 'step' && v.n ? Math.round((v.idx / v.n) * 100) : 0;
  useEffect(() => {
    Animated.timing(bar, { toValue: pct, duration: reduced ? 0 : 500, easing: EASE, useNativeDriver: false }).start();
  }, [pct, bar, reduced]);
  if (!v) return null;

  const narrow = vw <= 380;
  const step = v.kind === 'step' ? v.step : null;
  const hero = !step || !!step.hero;
  const title = step ? step.title : STR.welcomeBack;
  const chev = <Ico name="chev" size={16} color="#fff" sw={2.2} />;
  const closeAs = step && step.kind === 'done' ? 'done' : 'skipped';

  let body: ReactNode;
  let foot: ReactNode;
  if (hero) {
    const px = narrow ? 14 : 20;
    body = (
      <ScrollView style={{ maxHeight: Math.min(0.62 * vh, 520) }} bounces={false}>
        <Art key={step ? step.id : 'resume'} done={!!step && step.kind === 'done'} conf={v.kind === 'step' ? v.conf : []} reduced={reduced} />
        <View style={{ paddingHorizontal: px, paddingBottom: 14 }}>
          <Text accessibilityRole="header" style={{ fontFamily: fw[800], fontSize: 21.12, lineHeight: 26.4, letterSpacing: -0.21, color: t.ink, marginBottom: 6 }}>
            {plain(title)}
          </Text>
          <Rich html={step ? step.text : STR.resumeText} style={{ fontFamily: fw[400], fontSize: 15.2, lineHeight: 22.8, color: t.sub }} bold={{ fontFamily: fw[700], color: t.ink }} />
          {step && step.kind === 'welcome' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
              <Ico name="clock" size={14} color={BLUE} sw={2.2} />
              <Text style={{ flex: 1, fontFamily: fw[400], fontSize: 12.48, lineHeight: 18.72, color: t.sub }}>{step.meta || '2 minutes · ' + (v.kind === 'step' ? v.n : 0) + ' stops · skip any time'}</Text>
            </View>
          ) : null}
          {step && step.kind === 'done' && step.actions ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              {step.actions.map((a) => (
                <Pressable
                  key={a.label}
                  accessibilityRole="button"
                  onPress={() => {
                    eng.stop('done');
                    if (a.route) eng.navigate(a.route);
                  }}
                  style={{ flexGrow: 1, flexBasis: narrow ? '100%' : '40%', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderWidth: 1, borderColor: t.line, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>
                  <Ico name={a.icon || 'chev'} size={16} color={BLUE} />
                  <Text style={{ flexShrink: 1, fontFamily: fw[700], fontSize: 13.44, color: t.ink }}>{a.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
    );
    // .lbt-hero .lbt-foot: buttons side by side (primary first); stacked, primary on top, at ≤380px
    const two = (ghostLabel: string, onGhost: () => void, priLabel: string, onPri: () => void) => (
      <View style={{ flexDirection: narrow ? 'column' : 'row', alignItems: 'stretch', gap: 8 }}>
        <Btn t={t} kind="pri" big hero grow={!narrow} label={priLabel} onPress={onPri} trail={chev} />
        <Btn t={t} kind="ghost" hero grow={!narrow} label={ghostLabel} onPress={onGhost} />
      </View>
    );
    foot = (
      <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
        {!step
          ? two(STR.restart, eng.startOver, STR.resume, eng.resume)
          : step.kind === 'welcome'
            ? two(STR.later, () => eng.stop('skipped'), STR.start, eng.next)
            : <Btn t={t} kind="pri" big hero label={STR.done} onPress={() => eng.stop('done')} lead={<Ico name="tick" size={14} color="#fff" sw={2.6} />} />}
      </View>
    );
  } else {
    const sv = v as StepView;
    const tone = sv.empty ? ['#334155', '#0f172a'] : step.tone === 'orange' ? ['#fb923c', ORANGE] : step.tone === 'green' ? ['#34d399', '#059669'] : [BLUE, BLUE2];
    body = (
      <ScrollView style={{ maxHeight: 0.38 * vh }} contentContainerStyle={{ paddingTop: 12, paddingHorizontal: 16, paddingBottom: 4 }} bounces={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 26, marginBottom: 6, paddingLeft: 34, paddingRight: 30 }}>
          <Text style={{ flexShrink: 1, fontFamily: fw[800], fontSize: 10.24, lineHeight: 15.36, letterSpacing: 1.024, textTransform: 'uppercase', color: BLUE }}>{step.chapter || ' '}</Text>
          <Text numberOfLines={1} style={{ fontFamily: fw[700], fontSize: 11.2, lineHeight: 16.8, color: t.sub }}>{`${sv.idx} ${STR.of} ${sv.n}`}</Text>
        </View>
        {step.icon ? (
          <View style={{ position: 'absolute', left: 16, top: 12, width: 26, height: 26, borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            <Grad colors={tone} angle={135} />
            <Ico name={step.icon} size={15} color="#fff" />
          </View>
        ) : null}
        <Text accessibilityRole="header" style={{ fontFamily: fw[800], fontSize: 15.68, lineHeight: 19.6, letterSpacing: -0.157, color: t.ink, marginBottom: 3 }}>
          {plain(title)}
        </Text>
        <Rich html={step.text} style={{ fontFamily: fw[400], fontSize: 13.44, lineHeight: 19.08, color: t.sub }} bold={{ fontFamily: fw[700], color: t.ink }} />
        {step.tip ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 7 }}>
            <View style={{ marginTop: 1 }}>
              <Ico name="bulb" size={13} color={step.tipKind === 'warn' ? ORANGE : BLUE} />
            </View>
            <View style={{ flex: 1 }}>
              <Rich html={step.tip} style={{ fontFamily: fw[400], fontSize: 12.16, lineHeight: 16.78, color: t.sub }} bold={{ fontFamily: fw[700], color: t.ink }} />
            </View>
          </View>
        ) : null}
        {sv.loading ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <Spinner reduced={reduced} />
            <Text style={{ fontFamily: fw[700], fontSize: 12.48, color: BLUE }}>{STR.loading}</Text>
          </View>
        ) : null}
      </ScrollView>
    );
    foot = (
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, paddingTop: 8, paddingHorizontal: 14, paddingBottom: 11 }}>
        {sv.back ? <Btn t={t} kind="ghost" label={STR.back} onPress={eng.back} /> : null}
        <Btn t={t} kind="pri" label={sv.last ? STR.gotIt : STR.next} onPress={eng.next} trail={chev} />
      </View>
    );
  }

  const side = hero ? (narrow ? 6 : 10) : 12;
  return (
    <Animated.View
      {...pan.panHandlers}
      pointerEvents={shown ? 'auto' : 'none'}
      accessibilityViewIsModal
      accessibilityLabel={plain(title)}
      onLayout={(e) => onHeight(e.nativeEvent.layout.height)}
      style={[
        { position: 'absolute', left: side, right: side, backgroundColor: t.surface, borderWidth: 1, borderColor: t.line, borderRadius: hero ? 22 : 18, overflow: 'hidden' },
        { boxShadow: hero ? SHADOW : '0px 18px 44px -12px rgba(2,8,23,0.55), 0px 2px 8px rgba(2,8,23,0.18)' },
        top ? { top: topY } : { bottom: bottomY },
        { opacity: inA, transform: [{ translateY: inA.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }, { translateX: Animated.add(shakeX, drag) }] },
      ]}>
      {step ? (
        <View style={{ height: hero ? 4 : 3, backgroundColor: t.line }}>
          <Animated.View style={{ height: '100%', overflow: 'hidden', width: bar.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }}>
            <Grad colors={[BLUE, '#60a5fa']} angle={90} />
          </Animated.View>
        </View>
      ) : null}
      {body}
      <Pressable
        onPress={() => eng.stop(closeAs)}
        accessibilityRole="button"
        accessibilityLabel={STR.skip}
        style={[{ position: 'absolute', right: 8, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }, hero ? { top: 8, width: 40, height: 40 } : { top: 11, width: 32, height: 32 }]}>
        <Ico name="x" size={16} color={t.sub} sw={2.4} />
      </Pressable>
      {foot}
    </Animated.View>
  );
}

// .lbt-loading > i
function Spinner({ reduced }: { reduced: boolean }) {
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return;
    const l = Animated.loop(Animated.timing(a, { toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: true }));
    l.start();
    return () => l.stop();
  }, [a, reduced]);
  return <Animated.View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: 'rgba(8,131,247,0.25)', borderTopColor: BLUE, transform: [{ rotate: a.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }} />;
}

// sheet docking: placeCard() in tour.js :201, phone branch
function placeSheet(R: TourRect, ch: number, vh: number, topH: number, barH: number) {
  const hole = { ...R };
  const sheetTop = vh - ch - barH;
  const below = sheetTop - 8 - (R.y + R.h);
  const above = R.y - (topH + ch + 8);
  let top = false;
  if (below >= 0) top = false;
  else if (above >= 0) top = true;
  else {
    // neither side fits: keep the sheet at the bottom and light only the part of the target it leaves visible
    const cut = sheetTop - 10 - R.y;
    if (cut > 40) hole.h = cut;
  }
  if (top) {
    const cut = R.y + R.h - (topH + ch + 10);
    if (cut > 40 && R.y < topH + ch + 10) {
      hole.y = topH + ch + 10;
      hole.h = cut;
    }
  }
  return { top, hole };
}

// every driver login gets the driver flow — the web's tourRole (app.js :2842), fixed there the same day (4 Dec 2026): the
// dispatcher flow it used to pick for a driver with loads.view_board talks to a fleet owner (assign, post a truck, add a driver)
const roleOf = (drv: { perms?: string[] } | null): TourRole => (drv ? 'driver' : 'owner');

/**
 * The guided tour and the floating "?" help button. Mount once inside the carrier shell, as the LAST child of
 * the full-screen shell view (it lays itself over the top bar and the bottom bar).
 * `topInset` = the bottom edge of the top bar in px from the top of the screen; defaults to the size of
 * components/shell.tsx TopBar (safe-area top + 69).
 */
export function Tour({ topInset }: { topInset?: number }) {
  const { tab, go, drv } = useCarrier();
  return <TourView tab={tab} go={go} topInset={topInset} cfg={{ key: 'carrier', role: roleOf(drv), flows: CARRIER_TOUR.flows, screens: CARRIER_TOUR.screens }} />;
}

/** what a portal's tour is made of — the web's createTour({ key, version: 1, role, flows, screens }) */
export type TourCfg = { key: string; role: string; flows: Partial<Record<string, TourStep[]>>; screens: Record<string, TourScreen> };

/**
 * The tour and the "?" help button for any portal (the carrier's <Tour> and the Agent Portal both use it).
 * `supportRoute` = the help panel's "Contact support" route (web mountHelp's supportRoute; default '#support').
 * `chat` = show the Live chat row in the help panel (the carrier portal's owner decision of 3 Dec 2026; default on).
 */
export function TourView({
  tab,
  go,
  cfg,
  topInset,
  supportRoute = '#support',
  chat = true,
}: {
  tab: string;
  go: (id: string) => void;
  cfg: TourCfg;
  topInset?: number;
  supportRoute?: string;
  chat?: boolean;
}) {
  const { dark } = useCp();
  const insets = useSafeAreaInsets();
  const [eng] = useState(() => createEngine({ key: cfg.key, version: 1, role: cfg.role, flows: cfg.flows, screens: cfg.screens, waitMs: 3000 }));
  const snap = useSyncExternalStore(eng.subscribe, eng.get, eng.get);
  const root = useRef<ViewNode>(null);
  const [box, setBox] = useState({ w: 0, h: 0, ox: 0, oy: 0 });
  const [cardH, setCardH] = useState(0);
  const [open, setOpen] = useState(false);
  const [nudge, setNudge] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(false);
  const helpRef = useTourTarget('help');

  // routes come as '#loads' (tourNav in app.js :2841)
  useEffect(() => {
    eng.setEnv((r) => go(String(r || '').replace(/^#/, '').split('/')[0] || 'dashboard'), () => tab);
  }, [eng, go, tab]);

  // first visit only; remembers progress (app.js :9553 — autoStart 500 ms after the shell's first screen)
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (!live) return;
        eng.setReduced(v);
        setReduced(v);
      })
      .catch(() => {});
    eng.load().then(() => {
      if (!live) return;
      setReady(true);
      timer = setTimeout(() => {
        try {
          eng.autoStart();
        } catch {}
      }, 500);
    });
    return () => {
      live = false;
      clearTimeout(timer);
      eng.dispose();
    };
  }, [eng]);

  // help.onRoute(tab) (tour.js :441): nudge once per screen, after the main tour
  useEffect(() => {
    if (!ready) return;
    const scr = eng.screens[tab];
    const text = scr && eng.isDone() && !eng.get().alive && !eng.screenSeen(tab) && eng.hasScreen(tab) ? scr.nudge || STR.nudge : null;
    const a = setTimeout(() => setNudge(text), 0);
    const b = text ? setTimeout(() => setNudge(null), 9000) : undefined;
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [tab, ready, eng]);

  // Android back = the web's Esc: leave the tour, or close the help panel
  const alive = snap.alive;
  useEffect(() => {
    if (!alive && !open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (alive) eng.stop('skipped');
      else setOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [alive, open, eng]);

  const t: Tone = dark ? { ink: '#f1f5f9', sub: '#94a3b8', line: 'rgba(255,255,255,0.1)', surface: '#0f1a2e' } : { ink: '#0b1220', sub: '#64748b', line: '#e2e8f0', surface: '#fff' };
  const v = snap.view;
  const topH = topInset ?? insets.top + 69;
  const barH = 76 + insets.bottom; // the web's "above the tab bar"

  // geometry: layout() in tour.js :160
  let placed: { top: boolean; hole: TourRect } | null = null;
  let radius = 14;
  if (alive && v && v.kind === 'step' && v.mode === 'spot' && v.rect && box.w > 0) {
    const pad = v.step.padding != null ? v.step.padding : 8;
    const x = clamp(v.rect.x - box.ox - pad, 0, box.w);
    const y = clamp(v.rect.y - box.oy - pad, 0, box.h);
    placed = placeSheet({ x, y, w: Math.min(v.rect.w + pad * 2, box.w - x), h: Math.min(v.rect.h + pad * 2, box.h - y) }, cardH, box.h, topH, barH);
    radius = v.step.radius != null ? v.step.radius : 14;
  }
  const hole = placed ? placed.hole : null;
  const pass = !!v && v.kind === 'step' && v.pass;

  // "?" panel: paint() in tour.js :405
  const st = eng.state();
  const done = eng.isDone();
  const scr = eng.screens[tab] || null;
  const scrTitle = scr ? scr.title : '';
  const partWay = !done && st.status === 'active' && st.step > 1;
  const close = () => setOpen(false);
  const item = (icon: ReactNode, label: string, sub: string, run: () => void) => (
    <Pressable key={label} onPress={run} accessibilityRole="button" style={({ pressed }) => [s.item, pressed && { backgroundColor: 'rgba(8,131,247,0.07)' }]}>
      <View style={s.itemIc}>{icon}</View>
      <View style={{ flexShrink: 1 }}>
        <Text style={{ fontFamily: fw[800], fontSize: 14.08, color: t.ink }}>{label}</Text>
        <Text style={{ fontFamily: fw[400], fontSize: 12.16, color: t.sub }}>{sub}</Text>
      </View>
      <View style={{ marginLeft: 'auto' }}>
        <Ico name="chev" size={16} color={t.sub} sw={2.2} />
      </View>
    </Pressable>
  );

  return (
    <View
      ref={root}
      collapsable={false}
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        const node = root.current;
        if (!node) return setBox({ w: width, h: height, ox: 0, oy: 0 });
        node.measureInWindow((x, y) => setBox({ w: width, h: height, ox: x || 0, oy: y || 0 }));
      }}>
      {/* .lbt-help — 14px from the right, just above the bottom bar */}
      <View ref={helpRef} collapsable={false} style={[s.help, { bottom: 78 + insets.bottom }]}>
        <Pressable
          onPress={() => {
            if (open) return close();
            setOpen(true);
            setNudge(null);
            if (tab) eng.markScreen(tab);
          }}
          accessibilityRole="button"
          accessibilityLabel={STR.help}
          accessibilityState={{ expanded: open }}
          style={({ pressed }) => [s.helpBtn, pressed && { transform: [{ scale: 0.96 }] }]}>
          <Grad colors={[BLUE, BLUE2]} angle={135} />
          <Text style={{ fontFamily: fw[800], fontSize: 16.8, color: '#fff' }}>?</Text>
        </Pressable>
        {!done ? <View pointerEvents="none" style={[s.helpDot, { borderColor: t.surface }]} /> : null}
      </View>

      {/* .lbt-nudge — small pill that points at the help button */}
      {nudge && !open ? (
        <Pop ms={reduced ? 0 : 250} dx={8} style={[s.nudge, { bottom: 84 + insets.bottom, maxWidth: Math.max(0, box.w - 100), backgroundColor: dark ? '#1e293b' : '#0b1220' }]}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setNudge(null);
              eng.markScreen(tab);
              eng.startScreen(tab);
            }}
            style={{ flexShrink: 1 }}>
            <Text style={{ fontFamily: fw[700], fontSize: 12.8, color: '#fff' }}>{nudge}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
            onPress={() => {
              setNudge(null);
              eng.markScreen(tab);
            }}
            style={{ marginLeft: 2, opacity: 0.7 }}>
            <Ico name="x" size={16} color="#fff" sw={2.4} />
          </Pressable>
          <View pointerEvents="none" style={[s.nudgeTip, { borderLeftColor: dark ? '#1e293b' : '#0b1220' }]} />
        </Pop>
      ) : null}

      {/* .lbt-panel — replay the tour, this screen's guide, quick tips, support */}
      {open ? (
        <>
          <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
          <Pop ms={reduced ? 0 : 200} dy={8} scale={0.98} style={[s.panel, { bottom: 132 + insets.bottom, backgroundColor: t.surface, borderColor: t.line }]}>
            <View style={s.panelHead}>
              <View style={{ flexShrink: 1 }}>
                <Text accessibilityRole="header" style={{ fontFamily: fw[800], fontSize: 16, color: t.ink }}>{STR.help}</Text>
                <Text style={{ fontFamily: fw[400], fontSize: 12.16, color: t.sub }}>{scrTitle ? `${STR.helpSub}: ${scrTitle}` : STR.helpSub}</Text>
              </View>
              <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
                <Ico name="x" size={16} color={t.sub} sw={2.4} />
              </Pressable>
            </View>
            <View style={{ paddingTop: 4, paddingHorizontal: 8, paddingBottom: 10, gap: 2 }}>
              {item(
                <Svg width={18} height={18} viewBox="0 0 24 24">
                  <Path d="M8 5v14l11-7z" fill={BLUE} />
                </Svg>,
                done ? STR.tourDone : partWay ? STR.tourResume : STR.tour,
                done ? 'Every screen, start to finish' : 'Two minutes, skip any time',
                () => {
                  close();
                  if (partWay) eng.start(st.step);
                  else eng.start();
                },
              )}
              {scr && eng.hasScreen(tab)
                ? item(<Ico name="map" size={18} color={BLUE} />, STR.screenGuide, scrTitle, () => {
                    close();
                    eng.startScreen(tab);
                  })
                : null}
              {/* owner decision 3 Dec 2026: the live chat opens from here, not from its own top-bar button */}
              {chat
                ? item(
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={BLUE} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M21 11.5a8.4 8.4 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.4 8.4 0 01-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.4 8.4 0 013.8-.9h.5a8.5 8.5 0 018 8v.5z" />
                </Svg>,
                'Live chat',
                'Instant answers, 24/7 · person on request',
                () => {
                  close();
                  toggleLiveChat(true);
                },
                  )
                : null}
            </View>
            {scr && scr.tips && scr.tips.length ? (
              <View style={{ paddingTop: 4, paddingHorizontal: 18, paddingBottom: 16 }}>
                <Text style={{ marginTop: 8, marginBottom: 6, fontFamily: fw[800], fontSize: 12.8, letterSpacing: 1.024, textTransform: 'uppercase', color: t.sub }}>{STR.tips}</Text>
                <View style={{ gap: 6 }}>
                  {scr.tips.map((tip) => (
                    <View key={tip} style={{ flexDirection: 'row', gap: 9 }}>
                      <View style={{ marginTop: 3 }}>
                        <Ico name="tick" size={14} color={BLUE} sw={2.6} />
                      </View>
                      <Text style={{ flex: 1, fontFamily: fw[400], fontSize: 13.76, color: t.ink }}>{tip}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
            <View style={[s.panelFoot, { borderTopColor: t.line }]}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  close();
                  eng.navigate(supportRoute);
                }}>
                <Text style={{ fontFamily: fw[700], fontSize: 12.16, color: BLUE }}>{STR.support} ›</Text>
              </Pressable>
            </View>
          </Pop>
        </>
      ) : null}

      {/* the tour itself: veil above the help button, card above the veil */}
      <Veil
        on={alive}
        hole={hole}
        radius={radius}
        dark={dark}
        vw={box.w}
        vh={box.h}
        reduced={reduced}
        onTap={(px, py) => {
          // taps never reach the page; outside the target the card shakes (not on "interact" stops)
          const x = px - box.ox;
          const y = py - box.oy;
          const inside = !!hole && x >= hole.x && x <= hole.x + hole.w && y >= hole.y && y <= hole.y + hole.h;
          if (!inside && !pass) eng.shake();
        }}
      />
      <Card snap={snap} eng={eng} t={t} top={!!placed && placed.top} topY={topH + 8} bottomY={barH} vw={box.w} vh={box.h} reduced={reduced} onHeight={(h) => setCardH((c) => (Math.abs(c - h) < 0.5 ? c : h))} />
    </View>
  );
}

const s = StyleSheet.create({
  help: { position: 'absolute', right: 14, width: 44, height: 44, borderRadius: 22, boxShadow: '0px 14px 30px -12px rgba(8,131,247,0.9), 0px 2px 6px rgba(2,6,23,0.15)' },
  helpBtn: { width: 44, height: 44, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  helpDot: { position: 'absolute', top: 1, right: 1, width: 12, height: 12, borderRadius: 6, borderWidth: 2, backgroundColor: ORANGE },
  nudge: { position: 'absolute', right: 66, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 999, paddingTop: 8, paddingRight: 10, paddingBottom: 8, paddingLeft: 12, boxShadow: '0px 14px 30px -12px rgba(2,6,23,0.7)' },
  nudgeTip: { position: 'absolute', right: -6, top: '50%', marginTop: -6, width: 0, height: 0, borderTopWidth: 6, borderBottomWidth: 6, borderLeftWidth: 6, borderTopColor: 'transparent', borderBottomColor: 'transparent' },
  panel: { position: 'absolute', left: 12, right: 12, borderRadius: 18, borderWidth: 1, overflow: 'hidden', boxShadow: SHADOW },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 16, paddingHorizontal: 18, paddingBottom: 10 },
  panelFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, paddingHorizontal: 18, paddingBottom: 14, borderTopWidth: 1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 10, borderRadius: 12, minHeight: 52 },
  itemIc: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,131,247,0.1)' },
  checkRing: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(16,185,129,0.2)' },
  check: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: '#10b981', boxShadow: '0px 18px 40px -16px rgba(16,185,129,0.9)' },
});
