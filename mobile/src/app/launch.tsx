// The first page of the app: choose your portal. A native copy of app/index.html —
// same sizes, colours, words and icons (the numbers below are that page's CSS).
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Animated, Easing, Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { lastPortal, rememberPortal, type Portal } from '@/lib/portal';
import { font } from '@/theme/tokens';

const BG = '#0B1220';
const MUT = '#8FA3C0';
const LINE = 'rgba(255,255,255,0.08)';

/** the page background: two soft glows over the dark navy */
function Backdrop() {
  const { width: w, height: h } = useWindowDimensions();
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id="top" gradientUnits="userSpaceOnUse" cx={w * 0.5} cy={h * -0.12} rx={1100} ry={600}>
          <Stop offset="0" stopColor="#16294a" stopOpacity={1} />
          <Stop offset="0.62" stopColor="#16294a" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="corner" gradientUnits="userSpaceOnUse" cx={w * 0.88} cy={h * 1.08} rx={900} ry={520}>
          <Stop offset="0" stopColor="#FC5305" stopOpacity={0.07} />
          <Stop offset="0.55" stopColor="#FC5305" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={w} height={h} fill={BG} />
      <Rect width={w} height={h} fill="url(#top)" />
      <Rect width={w} height={h} fill="url(#corner)" />
    </Svg>
  );
}

// The logo mark, 54 x 58, with the two "boots" sliding in every 3.2 s like the web page.
const MARK = { w: 54, h: 58, box: '16 14 68 72' };
const SLIDE = -20 * (MARK.w / 68);

function Boot({ d, fill, delay }: { d: string; fill: string; delay: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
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
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        { opacity: t, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [SLIDE, 0] }) }] },
      ]}>
      <Svg width={MARK.w} height={MARK.h} viewBox={MARK.box}>
        <Path d={d} fill={fill} />
      </Svg>
    </Animated.View>
  );
}

function Mark() {
  return (
    <View style={{ width: MARK.w, height: MARK.h }} accessibilityRole="image" accessibilityLabel="LoadBoot">
      <Svg width={MARK.w} height={MARK.h} viewBox={MARK.box}>
        <Path d="M16 14 H34 V68 H84 V86 H16 Z" fill="#FFFFFF" />
      </Svg>
      <Boot d="M34 14 H58 Q76 14 76 24 Q76 34 58 34 H34 Z" fill="#F97316" delay={0} />
      <Boot d="M34 40 H64 Q84 40 84 51 Q84 62 64 62 H34 Z" fill="#FFFFFF" delay={180} />
    </View>
  );
}

const stroke = { fill: 'none', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const ICONS: Record<Portal, (color: string) => ReactNode> = {
  carrier: (c) => (
    <Svg width={24} height={24} viewBox="0 0 24 24" stroke={c} {...stroke}>
      <Path d="M1 8h13v8H1zM14 10h4l3 3v3h-7z" />
      <Circle cx={5.5} cy={18} r={1.8} />
      <Circle cx={17.5} cy={18} r={1.8} />
    </Svg>
  ),
  partner: (c) => (
    <Svg width={24} height={24} viewBox="0 0 24 24" stroke={c} {...stroke}>
      <Path d="M21 8.5 12 4 3 8.5v7L12 20l9-4.5v-7Z" />
      <Path d="M3 8.5 12 13l9-4.5M12 13v7" />
    </Svg>
  ),
  agent: (c) => (
    <Svg width={24} height={24} viewBox="0 0 24 24" stroke={c} {...stroke}>
      <Path d="M4 13a8 8 0 0 1 16 0" />
      <Path d="M3 15a2 2 0 0 1 2-2h1v5H5a2 2 0 0 1-2-2v-1ZM21 15a2 2 0 0 0-2-2h-1v5h1a2 2 0 0 0 2-2v-1Z" />
      <Path d="M18 18.5c0 1.4-1.8 2.5-4 2.5" />
    </Svg>
  ),
};

const PORTALS: { id: Portal; title: string; sub: string; tint: string; color: string }[] = [
  { id: 'carrier', title: 'Carrier Portal', sub: 'Loads, trips, fleet, documents & finance', tint: 'rgba(252,83,5,0.13)', color: '#FF8A4C' },
  { id: 'partner', title: 'Partner Portal', sub: 'Brokers, shippers & facilities', tint: 'rgba(8,131,247,0.13)', color: '#5FB2FF' },
  { id: 'agent', title: 'Agent Portal', sub: 'Dispatchers & referral partners — chain, earnings & payouts', tint: 'rgba(52,211,153,0.11)', color: '#4ADE80' },
];

/** a top-to-bottom or diagonal gradient painted behind a rounded box */
function Fill({ id, from, to, diagonal }: { id: string; from: [string, number]; to: [string, number]; diagonal?: boolean }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2={diagonal ? '1' : '0'} y2="1">
          <Stop offset="0" stopColor={from[0]} stopOpacity={from[1]} />
          <Stop offset="1" stopColor={to[0]} stopOpacity={to[1]} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

// Portals and pages that have not been copied into the native app yet. This notice goes
// away portal by portal as each one arrives; it never ships in a store build.
function notYet(what: string) {
  Alert.alert(what, 'This part is still being moved into the new app. For now, please use it at loadboot.com/app in your browser.');
}

export default function Launch() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [ready, setReady] = useState(false);

  // Like the web: someone who used a portal before goes straight to its sign-in.
  // Coming BACK from there shows this page (it stays mounted, so this runs once).
  useEffect(() => {
    let alive = true;
    lastPortal().then((p) => {
      if (!alive) return;
      setReady(true);
      if (p === 'carrier') router.push('/auth');
    });
    return () => {
      alive = false;
    };
  }, []);

  function open(p: Portal) {
    if (p !== 'carrier') return notYet(p === 'partner' ? 'Partner Portal' : 'Agent Portal');
    rememberPortal(p);
    router.push('/auth');
  }

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <Backdrop />
      {ready ? (
        <ScrollView
          contentContainerStyle={{
            minHeight: height,
            justifyContent: 'center',
            alignItems: 'center',
            paddingTop: Math.max(20, insets.top),
            paddingBottom: Math.max(28, insets.bottom),
            paddingHorizontal: 20,
          }}>
          <View style={{ width: '100%', maxWidth: 430 }}>
            <View style={s.lockup}>
              <Mark />
              <Image source={require('@/assets/images/logo-text-dark.png')} style={{ height: 32, width: 136 }} contentFit="contain" accessibilityLabel="LoadBoot" />
            </View>
            <Text style={s.tag}>THE OPERATING SYSTEM FOR TRUCKING</Text>

            <Text style={s.h}>SIGN IN TO YOUR PORTAL</Text>
            <View style={{ gap: 12 }}>
              {PORTALS.map((p) => (
                <Pressable key={p.id} onPress={() => open(p.id)} accessibilityRole="button" accessibilityLabel={p.title} style={({ pressed }) => [s.portal, pressed && s.pressed]}>
                  <Fill id={`card-${p.id}`} from={['#FFFFFF', 0.055]} to={['#FFFFFF', 0.028]} />
                  <View style={[s.ic, { backgroundColor: p.tint }]}>{ICONS[p.id](p.color)}</View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.t}>{p.title}</Text>
                    <Text style={s.s}>{p.sub}</Text>
                  </View>
                  <View>
                    <Svg width={18} height={18} viewBox="0 0 24 24" stroke="#5A6E8F" {...stroke} strokeWidth={2.2}>
                      <Path d="m9 6 6 6-6 6" />
                    </Svg>
                  </View>
                </Pressable>
              ))}
            </View>

            <Pressable onPress={() => router.push({ pathname: '/auth', params: { signup: '1' } })} accessibilityRole="button" style={({ pressed }) => [s.cta, pressed && s.pressed]}>
              <Fill id="cta" from={['#FC5305', 1]} to={['#E34A02', 1]} diagonal />
              <Text style={s.ctaText}>Create an account</Text>
              <View>
                <Svg width={18} height={18} viewBox="0 0 24 24" stroke="#FFFFFF" {...stroke} strokeWidth={2.4}>
                  <Path d="M5 12h14M13 6l6 6-6 6" />
                </Svg>
              </View>
            </Pressable>
            <Text style={s.ctasub}>Free to join · takes under 2 minutes</Text>

            <View style={s.foot}>
              <Text style={s.link} onPress={() => notYet('Developers & API')}>
                Developers & API
              </Text>
              <Text style={s.dot}>·</Text>
              <Text style={s.link} onPress={() => Linking.openURL('https://loadboot.com/app/command-center/')}>
                Staff sign-in
              </Text>
              <Text style={s.dot}>·</Text>
              <Text style={s.link} onPress={() => Linking.openURL('https://loadboot.com/')}>
                loadboot.com
              </Text>
            </View>
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  lockup: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 22, marginTop: 6 },
  tag: { marginTop: 14, marginBottom: 30, textAlign: 'center', fontFamily: font.semibold, fontSize: 12.5, color: MUT, letterSpacing: 1.75 },
  h: { fontFamily: font.extrabold, fontSize: 13, color: MUT, letterSpacing: 0.65, marginHorizontal: 2, marginBottom: 10 },
  portal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
    borderWidth: 1,
    borderColor: LINE,
    borderRadius: 18,
    paddingVertical: 17,
    paddingHorizontal: 18,
    overflow: 'hidden',
  },
  pressed: { transform: [{ scale: 0.985 }] },
  ic: { width: 46, height: 46, borderRadius: 14, borderWidth: 1, borderColor: LINE, alignItems: 'center', justifyContent: 'center' },
  t: { fontFamily: font.extrabold, fontSize: 15.5, letterSpacing: -0.155, color: '#FFFFFF' },
  s: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 20, color: MUT, marginTop: 3 },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 22,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 20,
    overflow: 'hidden',
  },
  ctaText: { fontFamily: font.extrabold, fontSize: 15.5, letterSpacing: -0.155, color: '#FFFFFF' },
  ctasub: { marginTop: 10, textAlign: 'center', fontFamily: font.semibold, fontSize: 12, color: MUT },
  foot: { marginTop: 30, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  link: { fontFamily: font.semibold, fontSize: 11.5, color: '#7E93B4', paddingVertical: 6, paddingHorizontal: 4 },
  dot: { fontFamily: font.semibold, fontSize: 11.5, color: '#5A6E8F', opacity: 0.5 },
});
