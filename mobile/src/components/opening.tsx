// The opening screen while the app starts — a native copy of the web portal's loading
// screen (app/carrier/index.html, the `lb-loading` block): the icon flies in, the
// wordmark wipes in, a shine sweeps across, the label rises, and a bar slides under it.
// The label names the portal the person uses (like the web, which opens that portal's
// own loading screen); someone who has not chosen a portal yet sees the tag line.
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { lastPortal } from '@/lib/portal';
import { font } from '@/theme/tokens';

const LABEL = { carrier: 'Carrier Portal', partner: 'Partner Portal', agent: 'Agent Portal' } as const;
const TAGLINE = 'The Operating System for Trucking';

// sizes from the web block: icon 64 high, wordmark 46 high (1376 x 324 image), gap 14, padding 8/12
const ICON = 64;
const WORD_H = 46;
const WORD_W = Math.round((WORD_H * 1376) / 324);
const ROW_W = 12 + ICON + 14 + WORD_W + 12;
const BAR_W = 170;
const PILL_W = BAR_W * 0.4;

function run(v: Animated.Value, duration: number, delay: number, easing: (t: number) => number, native = true) {
  return Animated.timing(v, { toValue: 1, duration, delay, easing, useNativeDriver: native });
}

export function Opening({ signedIn, fontsReady, note }: { signedIn: boolean; fontsReady: boolean; note?: string | null }) {
  const { width: sw, height: sh } = useWindowDimensions();
  const [label, setLabel] = useState<string | null>(null);
  const [v] = useState(() => ({
    arrow: new Animated.Value(0),
    wipe: new Animated.Value(0),
    shine: new Animated.Value(0),
    up: new Animated.Value(0),
    bar: new Animated.Value(0),
  }));

  useEffect(() => {
    let alive = true;
    lastPortal().then((p) => {
      if (!alive) return;
      // signed in = the carrier portal is what opens (the only portal in the app so far)
      const portal = p ?? (signedIn ? 'carrier' : null);
      setLabel(portal ? LABEL[portal] : TAGLINE);
    });
    return () => {
      alive = false;
    };
  }, [signedIn]);

  useEffect(() => {
    // lbArw 1s cubic-bezier(.16,.9,.3,1.35) · lbWipe .7s .55s · lbShine 1.3s 1.15s · lbUp .6s 1s
    const intro = Animated.parallel([
      run(v.arrow, 1000, 0, Easing.bezier(0.16, 0.9, 0.3, 1.35)),
      run(v.wipe, 700, 550, Easing.bezier(0.4, 0, 0.2, 1), false),
      run(v.shine, 1300, 1150, Easing.out(Easing.ease)),
      run(v.up, 600, 1000, Easing.ease),
    ]);
    // lbSlide 1.1s ease-in-out infinite
    const bar = Animated.loop(Animated.timing(v.bar, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: true }));
    intro.start();
    bar.start();
    return () => {
      intro.stop();
      bar.stop();
    };
  }, [v]);

  const text = fontsReady ? { fontFamily: font.bold } : { fontWeight: '700' as const };

  return (
    <View style={s.wrap}>
      {/* radial-gradient(1000px 520px at 50% 34%, #13213f 0%, #0b1220 62%, #070d1a 100%) */}
      <Svg width={sw} height={sh} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="bg" gradientUnits="userSpaceOnUse" cx={sw / 2} cy={sh * 0.34} rx={1000} ry={520}>
            <Stop offset="0" stopColor="#13213f" />
            <Stop offset="0.62" stopColor="#0b1220" />
            <Stop offset="1" stopColor="#070d1a" />
          </RadialGradient>
        </Defs>
        <Rect width={sw} height={sh} fill="url(#bg)" />
      </Svg>

      <View style={{ alignItems: 'center', gap: 22 }}>
        <View style={s.row}>
          <Animated.View
            style={{
              opacity: v.arrow.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 1, 1] }),
              transform: [
                { translateX: v.arrow.interpolate({ inputRange: [0, 1], outputRange: [-72, 0] }) },
                { scale: v.arrow.interpolate({ inputRange: [0, 1], outputRange: [0.78, 1] }) },
              ],
            }}>
            <Image source={require('@/assets/images/logo-icon-dark.png')} style={{ width: ICON, height: ICON }} contentFit="contain" />
          </Animated.View>
          <Animated.View style={{ width: v.wipe.interpolate({ inputRange: [0, 1], outputRange: [0, WORD_W] }), height: WORD_H, overflow: 'hidden' }}>
            <Image source={require('@/assets/images/logo-text-dark.png')} style={{ width: WORD_W, height: WORD_H }} contentFit="contain" accessibilityLabel="LoadBoot" />
          </Animated.View>
          <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
            <Animated.View
              style={{
                position: 'absolute',
                top: -ICON * 0.2,
                bottom: -ICON * 0.2,
                width: ROW_W * 0.32,
                opacity: v.shine.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 1, 1] }),
                transform: [
                  { translateX: v.shine.interpolate({ inputRange: [0, 1], outputRange: [-ROW_W * 0.45, ROW_W * 1.35] }) },
                  { skewX: '-18deg' },
                ],
              }}>
              <Svg width="100%" height="100%" viewBox="0 0 10 10" preserveAspectRatio="none">
                <Defs>
                  <LinearGradient id="shine" x1="0" y1="0" x2="1" y2="0">
                    <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
                    <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0.35} />
                    <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
                  </LinearGradient>
                </Defs>
                <Rect width={10} height={10} fill="url(#shine)" />
              </Svg>
            </Animated.View>
          </View>
        </View>

        <Animated.Text
          style={[
            s.label,
            text,
            { opacity: v.up, transform: [{ translateY: v.up.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] },
          ]}>
          {(label ?? '').toUpperCase()}
        </Animated.Text>

        <View style={s.bar}>
          <Animated.View style={[s.pill, { transform: [{ translateX: v.bar.interpolate({ inputRange: [0, 1], outputRange: [-PILL_W * 1.2, PILL_W * 3.3] }) }] }]}>
            <Svg width={PILL_W} height={3}>
              <Defs>
                <LinearGradient id="pill" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor="#0883F7" />
                  <Stop offset="1" stopColor="#60a5fa" />
                </LinearGradient>
              </Defs>
              <Rect width={PILL_W} height={3} rx={1.5} fill="url(#pill)" />
            </Svg>
          </Animated.View>
        </View>

        {note ? <Text style={[s.note, text]}>{note}</Text> : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0b1220' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, paddingHorizontal: 12 },
  label: { fontSize: 11.84, letterSpacing: 3.08, color: '#64748b' },
  bar: { width: BAR_W, height: 3, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  pill: { width: PILL_W, height: 3, borderRadius: 99, overflow: 'hidden' },
  note: { fontSize: 12, color: '#64748b', textAlign: 'center', paddingHorizontal: 32, marginTop: 6 },
});
