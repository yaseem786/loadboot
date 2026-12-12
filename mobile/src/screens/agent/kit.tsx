// Small building blocks for the Agent Portal screens: the agCard() card (app/carrier/app.js :1136), the kv9 row
// (:2297) and the Light/Dark/System switch (themeSeg :181). The web's emoji titles become a tinted line-icon tile.
import * as Haptics from 'expo-haptics';
import { type ReactNode } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { CpCard } from '@/components/cp';
import { GlyphTile } from '@/components/glyph';
import { useCp, w } from '@/theme/cp';

/** agCard(title, kids) — a card with its heading; `icon` stands in for the emoji in the web title */
export function AgCard({ icon, title, children, style }: { icon?: string; title: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { p, dark } = useCp();
  return (
    <CpCard style={[{ padding: 16, gap: 10 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {icon ? <GlyphTile name={icon} dark={dark} size={32} /> : null}
        <Text accessibilityRole="header" style={{ flex: 1, fontFamily: w[800], fontSize: 15.5, lineHeight: 21, color: p.ink }}>
          {title}
        </Text>
      </View>
      {children}
    </CpCard>
  );
}

/** kv9 — label left, bold value right, hairline under; an empty value shows — */
export function KvRow({ k, v, last }: { k: string; v?: string | null; last?: boolean }) {
  const { p } = useCp();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderBottomWidth: last ? 0 : 1, borderBottomColor: p.line }}>
      <Text style={{ fontFamily: w[400], fontSize: 13.8, lineHeight: 20, color: p.x.ink3 }}>{k}</Text>
      <Text selectable style={{ flexShrink: 1, fontFamily: w[700], fontSize: 13.8, lineHeight: 20, color: p.ink, textAlign: 'right' }}>
        {v || '—'}
      </Text>
    </View>
  );
}

/** .cp-row-s */
export function Sub({ children, style }: { children: ReactNode; style?: object }) {
  const { p } = useCp();
  return <Text style={[{ fontFamily: w[400], fontSize: 13, lineHeight: 20.8, color: p.x.ink3 }, style]}>{children}</Text>;
}

/** .cpx-seg — equal segments, the chosen one filled */
export function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  const { dark } = useCp();
  return (
    <View
      accessibilityRole="radiogroup"
      style={{
        flexDirection: 'row',
        padding: 4,
        borderRadius: 14,
        backgroundColor: dark ? 'rgba(255,255,255,0.06)' : '#EEF2F7',
        borderWidth: 1,
        borderColor: dark ? 'rgba(255,255,255,0.08)' : '#E3E8EF',
      }}
    >
      {options.map(([v, l]) => {
        const on = v === value;
        return (
          <Pressable
            key={v}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onChange(v);
            }}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: 11,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? (dark ? '#EAF1FB' : '#0F172A') : 'transparent',
            }}
          >
            <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 13.5, color: on ? (dark ? '#0A1322' : '#FFFFFF') : dark ? '#B9C6DB' : '#4B5A6E' }}>
              {l}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
