// The carrier portal's building blocks — native copies of the web classes in
// app/carrier/carrier.css (cp-card, cp-btn, cp-pill, cp-cardhead, cp-stat, icon()).
// Sizes are the web's CSS pixels; colours come from theme/cp.ts.
import { useId, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { tourRefFor } from '@/lib/tour-targets';
import { useCp, w } from '@/theme/cp';

// icon paths: ic() in app/carrier/app.js :605 (24-box, stroke 1.8, round)
const IC: Record<string, string> = {
  dash: 'M3 12l9-9 9 9M5 10v10h14V10',
  loads: 'M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16zM3.3 7l8.7 5 8.7-5M12 22V12',
  trips: 'M3 11l19-9-9 19-2-8-8-2z',
  truck: 'M3 7h13v10H3zM16 10h3l2 3v4h-5M6 20a2 2 0 100-4 2 2 0 000 4zM18 20a2 2 0 100-4 2 2 0 000 4z',
  finance: 'M12 1v22M5 5h11a3 3 0 010 6H8a3 3 0 000 6h11',
  docs: 'M6 2h9l5 5v15H6zM14 2v6h6',
  bell: 'M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0',
  shield: 'M12 2l8 3v6c0 5-3.4 8.4-8 11-4.6-2.6-8-6-8-11V5z',
  menu: 'M3 6h18M3 12h18M3 18h18',
  sos: 'M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0zM12 9v4M12 17h.01',
  alert: 'M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0zM12 9v4M12 17h.01',
  cog: 'M12 15a3 3 0 100-6 3 3 0 000 6zM12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 6h13l3.5 6M2 12l3.5-6',
  bank: 'M3 21h18M5 10h14M5 10l7-5 7 5M6 10v9M18 10v9M10 10v9M14 10v9',
  eye: 'M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7zM12 15a3 3 0 100-6 3 3 0 000 6',
  check: 'M20 6L9 17l-5-5',
  chevR: 'M9 18l6-6-6-6',
  chevL: 'M15 18l-6-6 6-6',
  info: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 16v-5M12 8h.01',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8M4.5 20.5a7.5 7.5 0 0115 0',
  idcard: 'M3 5h18v14H3zM8.5 12a2 2 0 100-4 2 2 0 000 4M5.5 16.5a3.2 3.2 0 016 0M14.5 9.5h4M14.5 13h4',
  support: 'M12 21a9 9 0 100-18 9 9 0 000 18M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9',
  tag: 'M12.6 2.6l8.8 8.8a2 2 0 010 2.8l-6.2 6.2a2 2 0 01-2.8 0L3.6 11.6V3.6a1 1 0 011-1zM8 8h.01',
  logout: 'M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3M10 17l-5-5 5-5M5 12h11',
  plus: 'M12 5v14M5 12h14',
  pin: 'M12 21s6.5-6 6.5-10.5a6.5 6.5 0 10-13 0C5.5 15 12 21 12 21zM12 12.6a2.4 2.4 0 100-4.8 2.4 2.4 0 000 4.8',
  clock: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2',
  receipt: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4',
  clipboard: 'M9 3h6v3H9zM7 4H5v18h14V4h-2M9 12h6M9 16h6',
  refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0114.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0020.5 15',
  gps: 'M12 12a3 3 0 100-6 3 3 0 000 6zM5 5a9 9 0 000 14M19 5a9 9 0 010 14M8 8a5 5 0 000 8M16 8a5 5 0 010 8',
  tools: 'M14.7 6.3a4 4 0 01-5 5L3 18l3 3 6.7-6.7a4 4 0 005-5l-2.1 2.1-2.9-.8-.8-2.9 2.1-2.1z',
  chart: 'M3 3v18h18M7 15l3-4 3 2 4-6',
  upload: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v13',
  building: 'M3 21h18M5 21V7l7-4 7 4v14M9 9h.01M15 9h.01M9 13h.01M15 13h.01',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z',
  mail: 'M4 4h16v16H4zM4 6l8 6 8-6',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 018 0v4',
  users: 'M17 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M22 21v-2a4 4 0 00-3-3.9M17 3.1a4 4 0 010 7.8',
  card: 'M2 5h20v14H2zM2 10h20',
  phone: 'M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3 19.5 19.5 0 01-6-6A19.8 19.8 0 012 4.2 2 2 0 014 2h3a2 2 0 012 1.7c.1.9.3 1.8.6 2.6a2 2 0 01-.5 2.1L8 9.6a16 16 0 006 6l1.2-1.2a2 2 0 012.1-.5c.8.3 1.7.5 2.6.6A2 2 0 0122 16.9z',
  zap: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z',
  wallet: 'M3 7a2 2 0 012-2h12v4M3 7v10a2 2 0 002 2h14a2 2 0 002-2v-6a2 2 0 00-2-2H5a2 2 0 01-2-2M17 13h.01',
  ship: 'M4 7h16v13H4zM4 7l2-3h12l2 3M9.5 11h5',
  camera: 'M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2zM12 17a4 4 0 100-8 4 4 0 000 8',
  download: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3',
  copy: 'M9 9h11v11H9zM5 15H4a1 1 0 01-1-1V4a1 1 0 011-1h10a1 1 0 011 1v1',
  pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z',
  scan: 'M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2M7 12h10',
  file: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h6M9 17h4',
  handshake: 'M11 17l2 2a2 2 0 0 0 3-3l-4-4M14 14l2.5 2.5a2 2 0 0 0 3-3L15 9l-2-2-3 1-3-1-5 5 3 3 2-2 3 3',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  box: 'M21 8l-9-5-9 5v8l9 5 9-5V8zM3.3 7.8L12 13l8.7-5.2M12 22V13',
  x: 'M18 6L6 18M6 6l12 12',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z',
  nav: 'M3 11l19-9-9 19-2-8-8-2z',
  star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2z',
  chevD: 'M6 9l6 6 6-6',
  chevU: 'M18 15l-6-6-6 6',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2',
  // bl_disp_0721: the live-post sheet's buttons
  pause: 'M9 4v16M15 4v16',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3',
  trailer: 'M2 5h14v11H2zM16 13h3.5L22 15.5V16h-6M6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',   // bl_disp_0725
  radio: 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19 5a10 10 0 0 1 0 14M5 19A10 10 0 0 1 5 5',
};

export function Icon({ name, size = 20, color, sw = 1.8 }: { name: string; size?: number; color: string; sw?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {IC[name] ? <Path d={IC[name]} /> : null}
    </Svg>
  );
}

/**
 * An SVG that exactly covers its parent. On Android an SVG sized "100%" inside an absolute
 * box does not take the box's size (the gradient covered only part of a card on the itel
 * A60s), so the box is measured first and the SVG gets its size in numbers.
 */
export function BoxSvg({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, style]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox((b) => (b && b.w === width && b.h === height ? b : { w: width, h: height }));
      }}>
      {box ? (
        <Svg width={box.w} height={box.h}>
          {children}
        </Svg>
      ) : null}
    </View>
  );
}

/** a CSS linear-gradient(angle, from, to) painted behind its parent (parent needs overflow: hidden) */
/**
 * On the phone react-native-svg takes a stop's transparency only from `stopOpacity` and drops the
 * alpha inside `stopColor`, so "rgba(52,211,153,.08) -> transparent" was drawn as solid green ->
 * solid black (the approved card on the itel A60s). Split every colour into rgb + opacity, and let
 * a fully transparent stop borrow its neighbour's rgb so the fade never passes through black.
 */
const RGBA = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/;
function stopOf(c: string, neighbour?: string): [string, number] {
  if (c === 'transparent') c = 'rgba(0,0,0,0)';
  const m = RGBA.exec(c);
  if (!m) return [c, 1];
  const a = m[4] === undefined ? 1 : Number(m[4]);
  if (a === 0 && neighbour) return [stopOf(neighbour)[0], 0];
  return [`rgb(${m[1]},${m[2]},${m[3]})`, a];
}

export function Grad({ colors, angle = 180, stops }: { colors: string[]; angle?: number; stops?: number[] }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const r = (angle * Math.PI) / 180;
  const sx = Math.sin(r) / 2;
  const cy = Math.cos(r) / 2;
  return (
    <BoxSvg style={{ zIndex: -1 }}>
      <Defs>
        <LinearGradient id={id} x1={0.5 - sx} y1={0.5 + cy} x2={0.5 + sx} y2={0.5 - cy}>
          {colors.map((c, i) => {
            const [rgb, a] = stopOf(c, colors[i ? i - 1 : 1]);
            return <Stop key={i} offset={stops ? stops[i] : i / (colors.length - 1)} stopColor={rgb} stopOpacity={a} />;
          })}
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </BoxSvg>
  );
}

export const money = (v: unknown) => '$' + (Number(v) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });

/** .cp-card */
export function CpCard({ children, style, hero, onPress, tour }: { children: ReactNode; style?: StyleProp<ViewStyle>; hero?: boolean; onPress?: () => void; /** guided-tour id (the web's data-tour) */ tour?: string }) {
  const { p } = useCp();
  const body = (
    <>
      <Grad colors={hero ? p.hero : p.card} angle={hero ? 160 : 180} />
      {children}
    </>
  );
  const st = [s.card, { borderColor: p.line, boxShadow: p.cardShadow } as ViewStyle, style];
  return onPress ? (
    <Pressable ref={tour ? tourRefFor(tour) : undefined} collapsable={false} onPress={onPress} style={st}>
      {body}
    </Pressable>
  ) : (
    <View ref={tour ? tourRefFor(tour) : undefined} collapsable={false} style={st}>
      {body}
    </View>
  );
}

type BtnProps = {
  title: string;
  onPress?: () => void;
  /** lg = .cp-btn-lg (full width, 50 high) · md = .cp-btn · sm = .cp-btn-sm */
  size?: 'lg' | 'md' | 'sm';
  ghost?: boolean;
  /** two colours for a custom 135° fill, or one for a flat fill */
  fill?: string[];
  shadow?: string;
  disabled?: boolean;
  busy?: boolean;
  /** keep the label on one line: it shrinks a little before it would wrap (buttons that sit in a grid) */
  fit?: boolean;
  /** a line icon before the label, in the label's colour (owner's ask: line icons, no coloured emoji) */
  icon?: string;
  style?: StyleProp<ViewStyle>;
};

/** .cp-btn (blue gradient) / .cp-btn.ghost */
export function CpBtn({ title, onPress, size = 'md', ghost, fill, shadow, disabled, busy, fit, icon, style }: BtnProps) {
  const { p } = useCp();
  const pad = size === 'lg' ? { paddingVertical: 14, paddingHorizontal: 14 } : size === 'sm' ? { paddingVertical: 8, paddingHorizontal: 13 } : { paddingVertical: 11, paddingHorizontal: 16 };
  const fs = size === 'lg' ? 16 : size === 'sm' ? 13.44 : 14.4;
  const colors = fill ?? ['#0883F7', '#0A6FD6'];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        pad,
        { borderRadius: size === 'lg' ? 13 : 12, minHeight: size === 'lg' ? 50 : 44, opacity: disabled ? 0.6 : pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        ghost ? { backgroundColor: p.ghost, borderWidth: 1, borderColor: p.ghostLine } : { boxShadow: shadow ?? '0px 8px 18px -10px rgba(8,131,247,0.55)' },
        size === 'lg' && { alignSelf: 'stretch' },
        style,
      ]}>
      {ghost ? null : colors.length > 1 ? <Grad colors={colors} angle={135} /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: colors[0] }]} />}
      {busy ? <ActivityIndicator size="small" color={ghost ? p.ghostInk : '#FFFFFF'} /> : icon ? <Icon name={icon} size={size === 'sm' ? 15 : 17} color={ghost ? p.ghostInk : '#FFFFFF'} sw={2} /> : null}
      <Text numberOfLines={fit ? 1 : undefined} adjustsFontSizeToFit={fit} minimumFontScale={0.8} style={{ fontFamily: w[700], fontSize: fs, textAlign: 'center', flexShrink: 1, color: ghost ? p.ghostInk : '#FFFFFF' }}>
        {title}
      </Text>
    </Pressable>
  );
}

/** .cp-pill <tone> */
export function Pill({ label, tone = 'gray', style }: { label: string; tone?: string; style?: StyleProp<ViewStyle> }) {
  const { p } = useCp();
  const [bg, fg] = p.pill[tone] ?? p.pill.gray;
  return (
    <View style={[s.pill, { backgroundColor: bg }, style]}>
      <Text style={{ fontFamily: w[800], fontSize: 11.52, lineHeight: 17.86, letterSpacing: 0.115, color: fg, textTransform: 'capitalize' }}>{label}</Text>
    </View>
  );
}

// pill(status) in app.js :604
const STATUS_TONE: Record<string, string> = { planned: 'gray', dispatched: 'blue', in_transit: 'amber', delivered: 'green', invoiced: 'green', draft: 'gray', sent: 'amber', paid: 'green', valid: 'green', missing: 'gray', pending: 'amber', expired: 'red', rejected: 'red', open: 'amber', resolved: 'green', closed: 'gray', active: 'green' };
const FRIENDLY_STATUS: Record<string, string> = { planned: 'Booked — ready to start', dispatched: 'At pickup', in_transit: 'On the road', delivered: 'Delivered', invoiced: 'Invoiced', cancelled: 'Cancelled' };
export function StatusPill({ status }: { status?: string | null }) {
  const st = status || '';
  return <Pill label={FRIENDLY_STATUS[st] || st.replace(/_/g, ' ')} tone={STATUS_TONE[st] || 'gray'} />;
}

/** cardHead(title, sub, onClick) — title, grey sub-line, optional "View all →" */
export function CardHead({ title, sub, onViewAll }: { title: string; sub?: string | null; onViewAll?: () => void }) {
  const { p } = useCp();
  return (
    <View style={s.head}>
      <View style={{ flexShrink: 1 }}>
        <Text style={{ fontFamily: w[700], fontSize: 16, lineHeight: 18.9, letterSpacing: -0.16, color: p.ink }}>{title}</Text>
        {sub ? <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: p.ink2, marginTop: 5 }}>{sub}</Text> : null}
      </View>
      {onViewAll ? (
        <Text onPress={onViewAll} accessibilityRole="button" style={{ fontFamily: w[700], fontSize: 13.12, color: '#0883F7', paddingVertical: 6, paddingHorizontal: 6 }}>
          View all →
        </Text>
      ) : null}
    </View>
  );
}

/** .cp-row-t / .cp-row-s — a row's title and its grey second line */
export function RowT({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const { p } = useCp();
  return <Text style={[{ fontFamily: w[700], fontSize: 14.4, lineHeight: 22.32, color: p.ink }, style]}>{children}</Text>;
}
export function RowS({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const { p } = useCp();
  return <Text style={[{ fontFamily: w[400], fontSize: 12.48, lineHeight: 19.34, color: p.ink2, marginTop: 2 }, style]}>{children}</Text>;
}

const s = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 18, overflow: 'hidden' },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, overflow: 'hidden', alignSelf: 'flex-start' },
  pill: { alignSelf: 'flex-start', borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 },
});
