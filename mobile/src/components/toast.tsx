// Toasts — a native copy of lbToast(msg, tone, title) in app/carrier/app.js (:371–384) and of the
// alert() shadow at :367 that routes every alert(...) of the web portal to it.
// Mount <ToastHost /> once in the shell; call toast(...) / alertToast(...) from anywhere.
import * as Haptics from 'expo-haptics';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tones, useCp, w } from '@/theme/cp';

export type ToastTone = 'urgent' | 'warning' | 'action' | 'success' | 'info';
type Item = { id: number; msg: string; tone?: string; title?: string };

// module-level emitter: the list lives here so a toast fired before the host mounts is not lost
let items: Item[] = [];
let seq = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const snapshot = () => items;
const drop = (id: number) => {
  items = items.filter((i) => i.id !== id);
  emit();
};

/** lbToast(msg, tone, title) — tone defaults to 'urgent', title to 'Done' (success) / 'Action needed' */
export function toast(msg: string, tone?: ToastTone | string, title?: string) {
  // haptic(tone === 'success' ? 'success' : tone === 'action' ? 'tap' : 'warn') in app/shared/ux.js
  try {
    (tone === 'success'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : tone === 'action'
        ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    ).catch(() => {});
  } catch {}
  items = [...items, { id: ++seq, msg, tone, title }];
  emit();
}

/** the web's alert(msg) shadow (app.js :367): every alert becomes the default (urgent) toast */
export function alertToast(msg?: unknown) {
  toast(String(msg == null ? 'Something went wrong.' : msg));
}

function Card({ it }: { it: Item }) {
  const { x } = useCp();
  const t = tones(x)[it.tone || 'urgent'] || tones(x).info; // toneOf(tone || 'urgent')
  const [a] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 250, useNativeDriver: true }).start();
    const out = setTimeout(() => {
      Animated.timing(a, { toValue: 0, duration: 250, useNativeDriver: true }).start();
    }, 7000);
    const gone = setTimeout(() => drop(it.id), 7250);
    return () => {
      clearTimeout(out);
      clearTimeout(gone);
    };
  }, [a, it.id]);

  const icon = it.tone === 'success' ? '✓' : it.tone === 'action' ? 'ℹ' : '!';
  return (
    <Animated.View
      accessibilityRole="alert"
      style={[
        s.card,
        { backgroundColor: x('field', '#111c31'), borderColor: x('line', 'rgba(255,255,255,0.12)'), borderLeftColor: t.c },
        { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] },
      ]}>
      <View style={[s.ic, { backgroundColor: t.bg }]}>
        <Text style={{ fontFamily: w[800], fontSize: 14, color: t.c }}>{icon}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: w[800], fontSize: 14.72, color: x('ink', '#eaf1fb') }}>{it.title || (it.tone === 'success' ? 'Done' : 'Action needed')}</Text>
        <Text style={{ fontFamily: w[400], fontSize: 13.44, lineHeight: 19.49, color: x('ink2', '#b9c6db'), marginTop: 2 }}>{it.msg}</Text>
      </View>
      <Pressable onPress={() => drop(it.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Dismiss" style={{ paddingHorizontal: 2 }}>
        <Text style={{ fontFamily: w[400], fontSize: 18, lineHeight: 18, color: x('ink3', '#8ea2c3') }}>{'×'}</Text>
      </Pressable>
    </Animated.View>
  );
}

/** the fixed top-centre column (top:14px, width min(480px, 92vw), gap 10, newest last) */
export function ToastHost() {
  const list = useSyncExternalStore(subscribe, snapshot, snapshot);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  if (!list.length) return null;
  return (
    <View pointerEvents="box-none" style={[s.host, { top: 14 + insets.top }]}>
      <View pointerEvents="box-none" style={{ width: Math.min(480, width * 0.92), gap: 10 }}>
        {list.map((it) => (
          <Card key={it.id} it={it} />
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 3000, elevation: 30 },
  card: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderWidth: 1, borderLeftWidth: 4, borderRadius: 14,
    paddingVertical: 13, paddingHorizontal: 14, boxShadow: '0px 18px 44px -14px rgba(0,0,0,0.7)',
  },
  ic: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
