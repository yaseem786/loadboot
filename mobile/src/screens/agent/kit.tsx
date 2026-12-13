// Small building blocks for the Agent Portal screens: the agCard() card (app/carrier/app.js :1136), the kv9 row
// (:2297) and the Light/Dark/System switch (themeSeg :181). The web's emoji titles become a tinted line-icon tile.
import * as Haptics from 'expo-haptics';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { CpCard } from '@/components/cp';
import { Glyph, GlyphTile } from '@/components/glyph';
import { useCp, w } from '@/theme/cp';

// Dark mode leaves the --lbc-x-* roles unset (theme/cp.ts dark.x is empty), so the web falls back to the literal
// in var(--lbc-x-role, literal). useAx() is useAx() with those literals filled in, so p.x.<role> is always a colour.
const DX: Record<string, string> = {
  onfill: '#0A1322',
  ink: '#FFFFFF',
  ink2: '#C3D1E6',
  ink3: '#94A3B8',
  ok: '#4ADE80',
  gold: '#FBBF24',
  danger: '#F87171',
  warn: '#FB923C',
  link: '#7CC0FF',
  violet: '#C4B5FD',
  panel: 'rgba(255,255,255,0.045)',
  line: 'rgba(255,255,255,0.09)',
  field: '#0C1628',
};
export function useAx() {
  const c = useCp();
  return c.dark ? { ...c, p: { ...c.p, x: { ...DX, ...c.p.x } } } : c;
}
/** useAx() with `x` = the filled role colours (p.x), for the workspace screens */
export function useWx() {
  const a = useAx();
  return { ...a, x: a.p.x as Record<string, string> };
}

/** agCard(title, kids) — a card with its heading; `icon` stands in for the emoji in the web title */
export function AgCard({
  icon,
  title,
  children,
  style,
  tour,
  right,
  onPress,
}: {
  icon?: string;
  title: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** the web's tourTag() id */ tour?: string;
  /** something at the right end of the title row (a pill, a small button, a chevron) */ right?: ReactNode;
  /** makes the whole card a button (a folded card opening) */ onPress?: () => void;
}) {
  const { p, dark } = useAx();
  return (
    <CpCard tour={tour} onPress={onPress} style={[{ padding: 16, gap: 10 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {icon ? <GlyphTile name={icon} dark={dark} size={32} /> : null}
        <Text accessibilityRole="header" style={{ flex: 1, fontFamily: w[800], fontSize: 15.5, lineHeight: 21, color: p.ink }}>
          {title}
        </Text>
        {right}
      </View>
      {children}
    </CpCard>
  );
}

/** kv9 — label left, bold value right, hairline under; an empty value shows — */
export function KvRow({ k, v, last }: { k: string; v?: string | null; last?: boolean }) {
  const { p } = useAx();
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
  const { p } = useAx();
  return <Text style={[{ fontFamily: w[400], fontSize: 13, lineHeight: 20.8, color: p.x.ink3 }, style]}>{children}</Text>;
}

/** .cpx-seg — equal segments, the chosen one filled */
export function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  const { dark } = useAx();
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

/** a checkbox with its label — one 44 px tap row (the web's <label><input type=checkbox> …</label>) */
export function Check({ on, onChange, label, style }: { on: boolean; onChange: (v: boolean) => void; label: string; style?: StyleProp<ViewStyle> }) {
  const { p, dark } = useAx();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onChange(!on);
      }}
      style={[{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }, style]}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 6,
          borderWidth: 1.5,
          alignItems: 'center',
          justifyContent: 'center',
          borderColor: on ? '#0883F7' : dark ? 'rgba(255,255,255,0.28)' : '#B8C3D1',
          backgroundColor: on ? '#0883F7' : 'transparent',
        }}
      >
        {on ? <Glyph name="check" size={14} color="#FFFFFF" sw={2.6} /> : null}
      </View>
      <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.6, lineHeight: 19, color: p.x.ink2 }}>{label}</Text>
    </Pressable>
  );
}

/** checks(arr, exclusive) — a list of ticks; ticking `exclusive` clears the others and the others clear it */
export function Checks({ options, value, onChange, exclusive, cols }: { options: string[]; value: string[]; onChange: (v: string[]) => void; exclusive?: string; cols?: 1 | 2 }) {
  const flip = (o: string, on: boolean) => {
    if (!on) return onChange(value.filter((v) => v !== o));
    if (exclusive && o === exclusive) return onChange([o]);
    onChange(options.filter((x) => x !== exclusive && (x === o || value.includes(x))));
  };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
      {options.map((o) => (
        <Check key={o} label={o} on={value.includes(o)} onChange={(on) => flip(o, on)} style={{ width: cols === 2 ? '47%' : '100%' }} />
      ))}
    </View>
  );
}

/** fsec / <details> — a titled panel that opens on tap; `open` + `onToggle` let a form open it from outside */
export function Collapse({
  title,
  open: openIn,
  onToggle,
  defaultOpen,
  children,
}: {
  title: string;
  open?: boolean;
  onToggle?: (v: boolean) => void;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const { p } = useAx();
  const [own, setOwn] = useState(!!defaultOpen);
  const open = openIn ?? own;
  return (
    <View style={{ borderWidth: 1, borderColor: p.line, borderRadius: 13, backgroundColor: p.x.panel, overflow: 'hidden' }}>
      <Pressable
        onPress={() => {
          setOwn(!open);
          onToggle?.(!open);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 13, paddingHorizontal: 15 }}
      >
        <Text style={{ flex: 1, fontFamily: w[800], fontSize: 15.2, color: p.ink }}>{title}</Text>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
          <Glyph name="chevron" size={16} color={p.x.ink3} sw={2.2} />
        </View>
      </Pressable>
      {open ? <View style={{ paddingHorizontal: 15, paddingBottom: 15, paddingTop: 2 }}>{children}</View> : null}
    </View>
  );
}
