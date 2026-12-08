// The trip-map sheet pieces the web map has (app/carrier/trip-map.js): the 5-step journey tracker,
// the one-time "this trip mostly drives itself" coach banner, and the external navigation row
// (Google Maps / Waze / other apps). Plain views, no map engine — so the browser preview can draw them.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';

import { brand, font, useTheme } from '@/theme/tokens';

const STEPS: [string, string][] = [['🚗', 'Start'], ['📍', 'Pickup'], ['🛣️', 'Drive'], ['🏁', 'Deliver'], ['💰', 'Paid']];

/** Start → Pickup → Drive → Deliver → Paid; `at` is the current step (0..4), earlier ones are ticked. */
export function Journey({ at }: { at: number }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={'Trip step ' + (at + 1) + ' of 5: ' + STEPS[Math.min(at, 4)][1]} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      {STEPS.map(([ic, label], i) => {
        const done = i < at;
        const cur = i === at;
        return (
          <View key={label} style={{ flex: 1, alignItems: 'center' }}>
            {i > 0 ? <View style={{ position: 'absolute', left: '-50%', top: 13, width: '100%', height: 2, backgroundColor: done || cur ? c.ok : c.border }} /> : null}
            <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, backgroundColor: done ? c.ok : cur ? brand.orange : c.surface2, borderColor: done ? c.ok : cur ? brand.orange : c.border2 }}>
              <Text style={{ fontSize: done ? 15 : 12.8, lineHeight: 18, color: '#FFFFFF', fontFamily: font.extrabold }}>{done ? '✓' : ic}</Text>
            </View>
            <Text style={{ marginTop: 4, fontFamily: font.extrabold, fontSize: 9.6, letterSpacing: 0.4, color: done ? c.okText : cur ? c.text : c.text3 }}>{label.toUpperCase()}</Text>
          </View>
        );
      })}
    </View>
  );
}

const COACH = 'lb:trip:coach';
/** Shown once per phone, until "Got it". */
export function Coach() {
  const { c } = useTheme();
  const [show, setShow] = useState(false);
  useEffect(() => {
    let on = true;
    AsyncStorage.getItem(COACH).then((v) => on && setShow(!v), () => {});
    return () => {
      on = false;
    };
  }, []);
  if (!show) return null;
  return (
    <View style={{ borderWidth: 1, borderColor: 'rgba(8,131,247,0.35)', backgroundColor: 'rgba(8,131,247,0.10)', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 13 }}>
      <Text style={{ fontFamily: font.extrabold, fontSize: 14, color: c.text, marginBottom: 4 }}>💡 This trip mostly drives itself</Text>
      <Text style={{ fontFamily: font.regular, fontSize: 12.6, lineHeight: 19.5, color: c.text2 }}>
        Just drive — LoadBoot checks you in automatically at pickup and delivery, starts your detention clock at the dock, and records departure. Your only taps: “I am on my way” at the start, “Mark delivered” at the end, then upload the POD to get paid.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setShow(false);
          AsyncStorage.setItem(COACH, '1').catch(() => {});
        }}
        style={{ alignSelf: 'flex-start', marginTop: 9, minHeight: 36, justifyContent: 'center', borderRadius: 10, paddingHorizontal: 16, backgroundColor: brand.blue }}>
        <Text style={{ fontFamily: font.extrabold, fontSize: 12.5, color: '#FFFFFF' }}>Got it ✓</Text>
      </Pressable>
    </View>
  );
}

/** Where the outside map app should take the driver: the pin when we have it, else the address text. */
export function NavRow({ to, text }: { to: [number, number] | null; text?: string | null }) {
  const { c } = useTheme();
  const q = to ? to[1] + ',' + to[0] : encodeURIComponent(text || '');
  if (!q) return null;
  const open = (url: string, fallback?: string) => Linking.openURL(url).catch(() => (fallback ? Linking.openURL(fallback).catch(() => {}) : undefined));
  const google = 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + q;
  const btn = (label: string, run: () => void) => (
    <Pressable key={label} accessibilityRole="button" onPress={run} style={({ pressed }) => ({ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 6, borderWidth: 1, borderColor: c.border, backgroundColor: pressed ? c.border : c.surface2 })}>
      <Text numberOfLines={1} style={{ fontFamily: font.extrabold, fontSize: 12.5, color: c.text }}>{label}</Text>
    </Pressable>
  );
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {btn('🧭 Google Maps', () => open(google))}
        {btn('🟦 Waze', () => open('https://waze.com/ul?ll=' + q + '&navigate=yes'))}
        {btn('📱 Other apps', () => (Platform.OS === 'ios' ? open('https://maps.apple.com/?daddr=' + q + '&dirflg=d') : open('geo:0,0?q=' + q, google)))}
      </View>
      <Text style={{ marginTop: 7, textAlign: 'center', fontFamily: font.regular, fontSize: 11.5, lineHeight: 16, color: c.text3 }}>Navigate with any app — check-ins and proof stay in LoadBoot automatically.</Text>
    </View>
  );
}
