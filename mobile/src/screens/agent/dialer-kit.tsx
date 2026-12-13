// The phone's own small parts: the line icons of dialer.js (its SVG map, drawn with react-native-svg), the 44 px icon
// button, the uppercase field label, the chip, the list row, the pill / badge and the note box — in light and dark.
import { type ReactNode } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Line, Path, Polygon, Polyline, Rect } from 'react-native-svg';

import { w } from '@/theme/cp';

import { useWx } from './kit';

export const BLUE = '#0883F7';
export const ORANGE = '#FC5305';
export const GREEN = '#22C55E';
export const RED = '#EF4444';

type El = [string, Record<string, string | number>];
// dialer.js SVG (:44-63) — same paths, same 24-unit box, stroke 2
const SVGS: Record<string, El[]> = {
  phone: [
    [
      'path',
      {
        d: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z',
      },
    ],
  ],
  hang: [
    ['path', { d: 'M10.7 13.3a16 16 0 0 1-2.6-3.4l1.3-1.3a2 2 0 0 0 .4-2.1c-.3-.9-.6-1.8-.7-2.8A2 2 0 0 0 7.1 2h-3a2 2 0 0 0-2 2.2 19.8 19.8 0 0 0 3.1 8.6' }],
    ['path', { d: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1' }],
    ['line', { x1: 22, y1: 2, x2: 2, y2: 22 }],
  ],
  spk: [
    ['polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' }],
    ['path', { d: 'M15.5 8.5a5 5 0 0 1 0 7' }],
    ['path', { d: 'M18.5 5.5a9 9 0 0 1 0 13' }],
  ],
  mic: [
    ['path', { d: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z' }],
    ['path', { d: 'M19 10v2a7 7 0 0 1-14 0v-2' }],
    ['line', { x1: 12, y1: 19, x2: 12, y2: 22 }],
  ],
  micoff: [
    ['line', { x1: 2, y1: 2, x2: 22, y2: 22 }],
    ['path', { d: 'M9 9v3a3 3 0 0 0 5.1 2.1M15 9.3V5a3 3 0 0 0-5.7-1.3' }],
    ['path', { d: 'M19 10v2a7 7 0 0 1-.6 2.9M5 10v2a7 7 0 0 0 11 5.7' }],
    ['line', { x1: 12, y1: 19, x2: 12, y2: 22 }],
  ],
  pause: [
    ['rect', { x: 6, y: 4, width: 4, height: 16, rx: 1 }],
    ['rect', { x: 14, y: 4, width: 4, height: 16, rx: 1 }],
  ],
  play: [['polygon', { points: '6 3 20 12 6 21 6 3' }]],
  pad: [5, 12, 19].flatMap((y) => [5, 12, 19].map((x) => ['circle', { cx: x, cy: y, r: 1.4 }] as El)),
  del: [
    ['path', { d: 'M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z' }],
    ['line', { x1: 18, y1: 9, x2: 12, y2: 15 }],
    ['line', { x1: 12, y1: 9, x2: 18, y2: 15 }],
  ],
  out: [
    ['line', { x1: 7, y1: 17, x2: 17, y2: 7 }],
    ['polyline', { points: '8 7 17 7 17 16' }],
  ],
  inc: [
    ['line', { x1: 17, y1: 7, x2: 7, y2: 17 }],
    ['polyline', { points: '16 17 7 17 7 8' }],
  ],
  msg: [['path', { d: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z' }]],
  send: [
    ['line', { x1: 22, y1: 2, x2: 11, y2: 13 }],
    ['polygon', { points: '22 2 15 22 11 13 2 9 22 2' }],
  ],
  back: [['polyline', { points: '15 18 9 12 15 6' }]],
  miss: [
    ['polyline', { points: '22 8 22 2 16 2' }],
    ['line', { x1: 16, y1: 8, x2: 22, y2: 2 }],
    ['path', { d: 'M3 12c5-5 13-5 18 0' }],
  ],
  x: [
    ['line', { x1: 18, y1: 6, x2: 6, y2: 18 }],
    ['line', { x1: 6, y1: 6, x2: 18, y2: 18 }],
  ],
  min: [['polyline', { points: '6 9 12 15 18 9' }]],
  copy: [
    ['rect', { x: 9, y: 9, width: 12, height: 12, rx: 2 }],
    ['path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }],
  ],
  clock: [
    ['circle', { cx: 12, cy: 12, r: 9 }],
    ['polyline', { points: '12 7 12 12 15 14' }],
  ],
  check: [['polyline', { points: '20 6 9 17 4 12' }]],
  cog: [
    ['line', { x1: 4, y1: 6, x2: 20, y2: 6 }],
    ['line', { x1: 4, y1: 12, x2: 20, y2: 12 }],
    ['line', { x1: 4, y1: 18, x2: 20, y2: 18 }],
    ['circle', { cx: 9, cy: 6, r: 2.2, fill: 'C' }],
    ['circle', { cx: 15, cy: 12, r: 2.2, fill: 'C' }],
    ['circle', { cx: 8, cy: 18, r: 2.2, fill: 'C' }],
  ],
  vm: [
    ['circle', { cx: 6, cy: 12, r: 4 }],
    ['circle', { cx: 18, cy: 12, r: 4 }],
    ['line', { x1: 6, y1: 16, x2: 18, y2: 16 }],
  ],
  // dialer-wa.js CLIP / TRASH / STOP (:469-474, :507)
  clip: [['path', { d: 'M21.4 11.1l-8.8 8.8a5 5 0 0 1-7.1-7.1l8.9-8.8a3.3 3.3 0 1 1 4.7 4.7l-8.8 8.8a1.7 1.7 0 0 1-2.4-2.4l8.2-8.1' }]],
  trash: [
    ['polyline', { points: '3 6 5 6 21 6' }],
    ['path', { d: 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6' }],
    ['path', { d: 'M10 11v6M14 11v6' }],
    ['path', { d: 'M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2' }],
  ],
  stop: [['rect', { x: 6, y: 6, width: 12, height: 12, rx: 2, fill: 'C' }]],
  doc: [['path', { d: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h6M9 17h4' }]],
};
export function DIc({ n, size = 18, color }: { n: string; size?: number; color: string }) {
  const els = SVGS[n] || [];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {els.map(([tag, a], i) => {
        const at: any = { ...a };
        if (at.fill === 'C') at.fill = color;
        if (tag === 'path') return <Path key={i} {...at} />;
        if (tag === 'line') return <Line key={i} {...at} />;
        if (tag === 'polyline') return <Polyline key={i} {...at} />;
        if (tag === 'polygon') return <Polygon key={i} {...at} />;
        if (tag === 'circle') return <Circle key={i} {...at} />;
        return <Rect key={i} {...at} />;
      })}
    </Svg>
  );
}

/** .lbd-ib — a 44 px square icon button ("on" = blue) */
export function IconBtn({
  n,
  label,
  onPress,
  on,
  size = 18,
  color,
  disabled,
  children,
}: {
  n?: string;
  label: string;
  onPress: () => void;
  on?: boolean;
  size?: number;
  color?: string;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const { p, x } = useWx();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!on, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: on ? BLUE : pressed ? x.panel : 'transparent',
        opacity: disabled ? 0.45 : 1,
      })}
    >
      {children || <DIc n={n || 'x'} size={size} color={on ? '#FFFFFF' : color || p.x.ink2} />}
    </Pressable>
  );
}

/** .lbd-lbl — the small uppercase label over a field */
export function Lab({ children, style }: { children: ReactNode; style?: object }) {
  const { x } = useWx();
  return <Text style={[{ fontFamily: w[700], fontSize: 11, letterSpacing: 0.7, textTransform: 'uppercase', color: x.ink3, marginTop: 6 }, style]}>{children}</Text>;
}

/** .lbd-chip — a 36 px rounded choice; "on" = blue */
export function DChip({ label, on, onPress, small }: { label: string; on?: boolean; onPress: () => void; small?: boolean }) {
  const { p, x } = useWx();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: small ? 34 : 38,
        paddingHorizontal: 13,
        borderRadius: 999,
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: on ? BLUE : p.line,
        backgroundColor: on ? BLUE : pressed ? x.panel : 'transparent',
      })}
    >
      <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 12.8, color: on ? '#FFFFFF' : p.ink }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** .lbd-pill */
export function DPill({ label, warn }: { label: string; warn?: boolean }) {
  return (
    <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: warn ? 'rgba(252,83,5,0.16)' : 'rgba(8,131,247,0.16)' }}>
      <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 10.5, color: warn ? ORANGE : BLUE }}>
        {label}
      </Text>
    </View>
  );
}
/** .lbd-badge — the orange count */
export function Badge({ n, label }: { n: number; label?: string }) {
  if (!n) return null;
  return (
    <View
      accessibilityLabel={label}
      style={{ minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ fontFamily: w[800], fontSize: 11, color: '#FFFFFF' }}>{String(n)}</Text>
    </View>
  );
}

/** .lbd-note (amber) / .lbd-note.bad (red) / .lbd-match (quiet grey) */
export function DNote({ tone = 'warn', children, style }: { tone?: 'warn' | 'bad' | 'quiet'; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { x } = useWx();
  const bg = tone === 'bad' ? 'rgba(239,68,68,0.12)' : tone === 'quiet' ? x.panel : 'rgba(245,158,11,0.12)';
  const line = tone === 'bad' ? 'rgba(239,68,68,0.35)' : tone === 'quiet' ? x.line : 'rgba(245,158,11,0.35)';
  return <View style={[{ borderRadius: 12, paddingVertical: 9, paddingHorizontal: 12, backgroundColor: bg, borderWidth: 1, borderColor: line, gap: 6 }, style]}>{children}</View>;
}
export function NoteT({ children, tone = 'warn', bold, style }: { children: ReactNode; tone?: 'warn' | 'bad' | 'quiet'; bold?: boolean; style?: object }) {
  const { x } = useWx();
  const c = tone === 'bad' ? x.danger : tone === 'quiet' ? x.ink2 : x.gold;
  return <Text style={[{ fontFamily: bold ? w[800] : w[400], fontSize: 12.8, lineHeight: 18.5, color: c }, style]}>{children}</Text>;
}

/** .lbd-row — a list row with a round direction tile on the left */
export function DRow({ children, onPress, label }: { children: ReactNode; onPress?: () => void; label?: string }) {
  const { p } = useWx();
  const st = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: p.line, minHeight: 56 };
  if (!onPress) return <View style={st}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [st, pressed && { opacity: 0.8 }]}>
      {children}
    </Pressable>
  );
}
export function Tile({ n, tone }: { n: string; tone?: 'in' | 'miss' }) {
  const { x } = useWx();
  const c = tone === 'miss' ? x.danger : tone === 'in' ? x.ok : x.link;
  return (
    <View style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: tone === 'miss' ? 'rgba(239,68,68,0.12)' : x.panel }}>
      <DIc n={n} size={16} color={c} />
    </View>
  );
}
export function RowText({ title, sub }: { title: string; sub?: string }) {
  const { p, x } = useWx();
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 13.8, color: p.ink }}>
        {title}
      </Text>
      {sub ? (
        <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 12, color: x.ink3, marginTop: 1 }}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}
/** the section label of the Texts lists ("Your carriers · waiting · N", "Yours") */
export function SecLabel({ children }: { children: ReactNode }) {
  const { x } = useWx();
  return <Text style={{ fontFamily: w[800], fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase', color: x.ink3, marginTop: 12, marginBottom: 2 }}>{children}</Text>;
}
export function Empty({ children }: { children: ReactNode }) {
  const { x } = useWx();
  return <Text style={{ textAlign: 'center', fontFamily: w[400], fontSize: 13, lineHeight: 19, color: x.ink3, paddingVertical: 30, paddingHorizontal: 10 }}>{children}</Text>;
}
/** a loading skeleton row (never a spinner) */
export function SkelRows({ n = 3 }: { n?: number }) {
  const { x } = useWx();
  return (
    <View style={{ gap: 10, paddingVertical: 8 }}>
      {Array.from({ length: n }).map((_, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: x.panel }} />
          <View style={{ flex: 1, gap: 6 }}>
            <View style={{ height: 11, width: '55%', borderRadius: 6, backgroundColor: x.panel }} />
            <View style={{ height: 9, width: '80%', borderRadius: 5, backgroundColor: x.panel }} />
          </View>
        </View>
      ))}
    </View>
  );
}
