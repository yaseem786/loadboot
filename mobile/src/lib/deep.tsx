// Deep links "#tab/target" — the native copy of LB_DEEP + lbRunDeepLink() in app/carrier/app.js (:226-276).
// A notification whose url says "#documents/insurance" should land on the insurance row, not on a tab the carrier
// then has to read. openDeepLink() keeps the target and switches the tab; the screen's <DeepScroll> and the
// <DeepTarget> around the card take it from there: scroll the card to the middle of the screen, a 2 px blue outline
// for 3.5 s, and for the web's "!" targets (Add truck / Add driver / W-9 / agreement) open what that button opens
// 0.5 s later. A target nothing on screen claims is dropped after 8 s, like the web, so an old link or a typo still
// lands on the right tab and nowhere else.
// The ids are the web's LB_DEEP keys; each <DeepTarget> lists the ones that name it (see docDeep() for documents).
import { createContext, use, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';

import { onbJump } from '@/lib/onboarding';
import type { ViewNode } from '@/lib/tour-targets';

const BLUE = '#0883F7';
const LIFE = 8000; // 40 x 200 ms on the web, then it gives up quietly

let pending: { tab: string; id: string; at: number } | null = null;
const subs = new Set<() => void>();

/**
 * "#documents/insurance" / "/app/carrier/#documents/insurance" / "documents/insurance" → keeps the target for that tab
 * and returns the tab to open; null when the link names no target (the caller then opens its own tab as before).
 */
export function deepLinkOf(url?: string | null): { tab: string; id: string } | null {
  if (!url) return null;
  const h = (url.indexOf('#') >= 0 ? url.split('#')[1] : url).replace(/^\//, '');
  const [tab, id] = h.split('/');
  return tab && id ? { tab, id: id.toLowerCase() } : null;
}
export function openDeepLink(tab: string, id: string) {
  pending = { tab, id: id.toLowerCase(), at: Date.now() };
  // every onboarding target is a row of the Documents step: open the wizard there (sessionStorage lb:onb:jump)
  if (tab === 'onboarding') onbJump(4);
  subs.forEach((f) => f());
}

/** a screen hands a waiting link for its tab to `take`; `take` returns true when it used the link */
export function useDeepLink(tab: string, take: (id: string) => boolean) {
  const fn = useRef(take);
  useEffect(() => {
    fn.current = take;
  });
  useEffect(() => {
    const check = () => {
      if (!pending || pending.tab !== tab) return;
      if (Date.now() - pending.at > LIFE) {
        pending = null;
        return;
      }
      if (fn.current(pending.id)) pending = null;
    };
    check();
    subs.add(check);
    return () => {
      subs.delete(check);
    };
  }, [tab]);
}

// ---------------------------------------------------------------- the screen's scroller
type Scroller = { reveal: (node: ViewNode | null) => void };
const Ctx = createContext<Scroller | null>(null);

/** a ScrollView that can bring a <DeepTarget> into the middle of the screen (the web's scrollIntoView block:center) */
export function DeepScroll({ ref, onScroll, children, ...rest }: ScrollViewProps & { ref?: Ref<ScrollViewInstance>; children?: ReactNode }) {
  const inner = useRef<ScrollViewInstance | null>(null);
  const y = useRef(0);
  const [api] = useState<Scroller>(() => ({
    reveal: (node) => {
      const sv = inner.current as unknown as ViewNode | null;
      if (!node || !sv) return;
      node.measureInWindow((_x, ty, _w, th) => {
        sv.measureInWindow((_sx, sy, _sw, sh) => {
          if (![ty, th, sy, sh].every(Number.isFinite)) return;
          inner.current?.scrollTo({ y: Math.max(0, y.current + ty + th / 2 - (sy + sh / 2)), animated: true });
        });
      });
    },
  }));
  const setRef = (n: ScrollViewInstance | null) => {
    inner.current = n;
    if (typeof ref === 'function') ref(n);
    else if (ref) (ref as { current: ScrollViewInstance | null }).current = n;
  };
  return (
    <Ctx value={api}>
      <ScrollView
        ref={setRef}
        scrollEventThrottle={rest.scrollEventThrottle ?? 64}
        onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
          y.current = e.nativeEvent.contentOffset.y;
          onScroll?.(e);
        }}
        {...rest}>
        {children}
      </ScrollView>
    </Ctx>
  );
}

/** reveal a view now (scroll it into sight); the outline is the caller's — see <DeepTarget> and Account's sections */
export function useDeepReveal() {
  const sc = use(Ctx);
  return (node: ViewNode | null) => sc?.reveal(node);
}

/** the outline the web draws: 2 px #0883F7, 3 px away from the box, for 3.5 s */
export function DeepRing({ radius = 18 }: { radius?: number }) {
  return <View pointerEvents="none" style={{ position: 'absolute', top: -5, left: -5, right: -5, bottom: -5, borderWidth: 2, borderColor: BLUE, borderRadius: radius + 5 }} />;
}

/**
 * Wrap a card / row / button. `ids` = the link ids that name it; `open` = those that also press it (the web's "!"),
 * which calls `onOpen`. The wrapper is a plain View: give it the margins the child had (`style`).
 */
export function DeepTarget({ tab, ids, open, onOpen, radius, style, children }: { tab: string; ids: string[]; open?: string[]; onOpen?: () => void; radius?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const node = useRef<ViewNode | null>(null);
  const reveal = useDeepReveal();
  const [lit, setLit] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useDeepLink(tab, (id) => {
    if (!ids.includes(id)) return false;
    const press = !!(open && open.includes(id) && onOpen);
    // views mount and lay out after their data arrives — give the layout a moment, then scroll, light, press
    timers.current.push(
      setTimeout(() => {
        reveal(node.current);
        setLit(true);
        timers.current.push(setTimeout(() => setLit(false), 3500));
        if (press) timers.current.push(setTimeout(() => onOpen && onOpen(), 500));
      }, 350),
    );
    return true;
  });
  return (
    <View ref={node} collapsable={false} style={style}>
      {children}
      {lit ? <DeepRing radius={radius} /> : null}
    </View>
  );
}

/** the LB_DEEP.documents ids that name a document row of this doc_type, and the ones that also press its button */
export function docDeep(docType: string): { ids: string[]; open: string[] } {
  const t = String(docType || '').toLowerCase();
  const ids = [t];
  const open: string[] = [];
  if (t === 'insurance') ids.push('coi');
  if (t === 'authority') ids.push('mc');
  if (t === 'bank_check') ids.push('bank');
  if (t === 'w9') open.push('w9');
  if (t === 'dispatch_agreement' || t === 'agreement') {
    ids.push('dispatch_agreement', 'agreement');
    open.push('agreement');
  }
  return { ids, open };
}
