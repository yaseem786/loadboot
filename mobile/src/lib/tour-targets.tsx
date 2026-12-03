// Tour target registry — the native stand-in for document.querySelectorAll('[data-tour=…]').
// Kept apart from components/tour.tsx so that components/cp.tsx (CpCard's `tour` prop) can register a card without
// importing the tour itself (that import made the cycle cp.tsx → tour.tsx → cp.tsx that Metro warned about).
import { useEffect, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

export type TourRect = { x: number; y: number; w: number; h: number };
export type ViewNode = ComponentRef<typeof View>;
export type Entry = { ref: RefObject<ViewNode | null>; reveal?: () => void };
export const registry = new Map<string, Set<Entry>>();

/**
 * Register a view as a tour target. Put the returned ref on a <View collapsable={false}>.
 * `reveal` (optional) is called just before the stop is shown, so a screen can scroll the view into sight
 * (the web calls scrollIntoView there).
 */
export function useTourTarget(id: string, reveal?: () => void) {
  const ref = useRef<ViewNode>(null);
  useEffect(() => {
    const e: Entry = { ref, reveal };
    let set = registry.get(id);
    if (!set) registry.set(id, (set = new Set()));
    set.add(e);
    return () => {
      set.delete(e);
      if (!set.size) registry.delete(id);
    };
  }, [id, reveal]);
  return ref;
}

/**
 * The same registration as a ref callback, for places a hook cannot go (a list item, a card prop):
 * <Pressable ref={tourRefFor('tabbar-safety')}>. One mounted view per id.
 */
const refCbs = new Map<string, (n: ViewNode | null) => void>();
export function tourRefFor(id: string) {
  let cb = refCbs.get(id);
  if (!cb) {
    const e: Entry = { ref: { current: null } };
    cb = (n) => {
      e.ref.current = n;
      let set = registry.get(id);
      if (n) {
        if (!set) registry.set(id, (set = new Set()));
        set.add(e);
      } else if (set) {
        set.delete(e);
        if (!set.size) registry.delete(id);
      }
    };
    refCbs.set(id, cb);
  }
  return cb;
}

/** A plain View registered as a tour target. */
export function TourTarget({ id, reveal, style, children }: { id: string; reveal?: () => void; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const ref = useTourTarget(id, reveal);
  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}

