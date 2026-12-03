// The LoadBoot mark with its two "boots" sliding in every 3.2 s — the logo animation of
// the web pages (app/index.html .lb-boot1/.lb-boot2, keyframes lbBootIn). Used on the
// portal chooser and on the opening screen.
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const BOX = '16 14 68 72';

function Boot({ d, fill, delay, w, h }: { d: string; fill: string; delay: number; w: number; h: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    // lbBootIn 3.2s: slide in over the first 16 % (512 ms), then hold
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(t, { toValue: 1, duration: 512, easing: Easing.out(Easing.ease), useNativeDriver: true }),
        Animated.delay(2688 - delay),
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, delay]);
  const slide = -20 * (w / 68);
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        { opacity: t, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [slide, 0] }) }] },
      ]}>
      <Svg width={w} height={h} viewBox={BOX}>
        <Path d={d} fill={fill} />
      </Svg>
    </Animated.View>
  );
}

/** height in points; the width follows the mark's 68 x 72 box (the web page uses 54 x 58) */
export function BootMark({ height = 58, width }: { height?: number; width?: number }) {
  const h = height;
  const w = width ?? Math.round((h * 54) / 58);
  return (
    <View style={{ width: w, height: h }} accessibilityRole="image" accessibilityLabel="LoadBoot">
      <Svg width={w} height={h} viewBox={BOX}>
        <Path d="M16 14 H34 V68 H84 V86 H16 Z" fill="#FFFFFF" />
      </Svg>
      <Boot d="M34 14 H58 Q76 14 76 24 Q76 34 58 34 H34 Z" fill="#F97316" delay={0} w={w} h={h} />
      <Boot d="M34 40 H64 Q84 40 84 51 Q84 62 64 62 H34 Z" fill="#FFFFFF" delay={180} w={w} h={h} />
    </View>
  );
}
