// The opening screen while the app starts. Layout and background are the web portal's
// loading screen (app/carrier/index.html, the `lb-loading` block); at the owner's ask
// (3 Dec 2026) its only movement is the boots of the mark sliding in, as on the portal
// chooser — no fly-in, wipe, shine or loading bar.
// The label names the portal the person uses (like the web, which opens that portal's
// own loading screen); someone who has not chosen a portal yet sees the tag line.
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { BootMark } from '@/components/mark';

import { lastPortal } from '@/lib/portal';
import { font } from '@/theme/tokens';

const LABEL = { carrier: 'Carrier Portal', partner: 'Partner Portal', agent: 'Agent Portal' } as const;
const TAGLINE = 'The Operating System for Trucking';

// sizes from the web block: mark 64 high, wordmark 46 high (1376 x 324 image), gap 14, padding 8/12
const ICON = 64;
const WORD_H = 46;
const WORD_W = Math.round((WORD_H * 1376) / 324);

export function Opening({ signedIn, fontsReady, note }: { signedIn: boolean; fontsReady: boolean; note?: string | null }) {
  const { width: sw, height: sh } = useWindowDimensions();
  const [label, setLabel] = useState<string | null>(null);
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
          <BootMark height={ICON} />
          <Image source={require('@/assets/images/logo-text-dark.png')} style={{ width: WORD_W, height: WORD_H }} contentFit="contain" accessibilityLabel="LoadBoot" />
        </View>

        <Text style={[s.label, text]}>{(label ?? '').toUpperCase()}</Text>

        {note ? <Text style={[s.note, text]}>{note}</Text> : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0b1220' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, paddingHorizontal: 12 },
  label: { fontSize: 11.84, letterSpacing: 3.08, color: '#64748b' },
  note: { fontSize: 12, color: '#64748b', textAlign: 'center', paddingHorizontal: 32, marginTop: 6 },
});
