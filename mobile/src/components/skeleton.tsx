// Loading that feels calm: soft placeholder blocks that breathe in the shape of the cards to come, and a FadeIn that
// brings the real page in as one piece (no card popping in on its own).
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, View, type StyleProp, type ViewStyle } from 'react-native';

import { useCp } from '@/theme/cp';

function usePulse() {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);
  return t;
}

/** one placeholder block */
export function Skel({ h, w, r = 10, style }: { h: number; w?: number | `${number}%`; r?: number; style?: StyleProp<ViewStyle> }) {
  const { dark } = useCp();
  const t = usePulse();
  return <Animated.View style={[{ height: h, width: w ?? '100%', borderRadius: r, backgroundColor: dark ? 'rgba(255,255,255,0.07)' : '#E4EBF4', opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }, style]} />;
}

/** a placeholder card: a title line, a sub line and `lines` rows, in a card frame */
export function SkelCard({ lines = 2, tall = 0 }: { lines?: number; tall?: number }) {
  const { dark } = useCp();
  return (
    <View style={{ padding: 16, borderRadius: 18, borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.06)' : '#EAF0F7', backgroundColor: dark ? 'rgba(255,255,255,0.025)' : '#FFFFFF', gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
        <Skel h={36} w={36} r={12} />
        <View style={{ flex: 1, gap: 7 }}>
          <Skel h={13} w="55%" r={6} />
          <Skel h={10} w="80%" r={5} />
        </View>
      </View>
      {tall ? <Skel h={tall} r={12} /> : null}
      {Array.from({ length: lines }, (_, i) => (
        <Skel key={i} h={11} w={i % 2 ? '70%' : '92%'} r={5} />
      ))}
    </View>
  );
}

/** the page arrives as one piece: fades and rises 10px */
export function FadeIn({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 280, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  }, [t]);
  return <Animated.View style={[{ opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }, style]}>{children}</Animated.View>;
}
