// Small carrier-portal blocks shared by the pages copied after Fleet (Finance, Documents, Support…):
// .cp-muted, .cp-lbl, .cp-trip, .cp-inlineform, .cp-rowbtn, coloured pills, tinted note boxes, dashed
// rows, KPI tiles, and the sheet that stands in for the web's prompt().
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { CpBtn, Icon } from '@/components/cp';
import { Field, Sheet } from '@/components/cpx';
import { useCp, w } from '@/theme/cp';

/** .cp-muted — the centred grey line of an empty or loading card (`tight` = the inline uses with small padding) */
export function Muted({ children, tight, style }: { children: ReactNode; tight?: boolean; style?: StyleProp<TextStyle> }) {
  const { p } = useCp();
  return <Text style={[{ fontFamily: w[400], fontSize: 14.4, lineHeight: 22.3, color: p.sub, textAlign: 'center', padding: tight ? 6 : 26 }, style]}>{children}</Text>;
}

/** .cp-lbl */
export function Lbl({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const { p } = useCp();
  return <Text style={[{ fontFamily: w[600], fontSize: 13.12, lineHeight: 20.3, color: p.label, marginTop: 12, marginBottom: 5 }, style]}>{children}</Text>;
}

/** .cp-trip inside a card */
export function Item({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { dark } = useCp();
  return <View style={[{ borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.07)' : '#eef2f8', borderRadius: dark ? 14 : 16, paddingVertical: 13, paddingHorizontal: 14, marginBottom: 10, backgroundColor: dark ? 'rgba(255,255,255,0.025)' : 'transparent' }, style]}>{children}</View>;
}

/** .cp-inlineform */
export function InlineForm({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { dark } = useCp();
  return <View style={[{ gap: 8, marginTop: 10, padding: 12, borderRadius: 11, backgroundColor: dark ? 'rgba(255,255,255,0.04)' : '#f8fafc' }, style]}>{children}</View>;
}

/** .cp-rowbtn with its › */
export function RowBtn({ children, onPress }: { children: ReactNode; onPress: () => void }) {
  const { x, dark } = useCp();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderWidth: 1, borderRadius: 11, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 8, backgroundColor: dark ? 'rgba(255,255,255,0.04)' : '#f8fafc', borderColor: dark ? 'rgba(255,255,255,0.09)' : '#eef2f8' }}>
      <View style={{ flex: 1 }}>{children}</View>
      <Text style={{ fontFamily: w[700], fontSize: 17.6, color: dark ? '#8ea2c3' : x('ink3', '#94a3b8') }}>›</Text>
    </Pressable>
  );
}

/** a .cp-pill with its own colours (style="background:…;color:…"); the web capitalises every word */
export function Tag({ children, bg, fg, icon, plain, style }: { children: ReactNode; bg?: string; fg: string; icon?: string; /** keep the letters as written */ plain?: boolean; style?: StyleProp<ViewStyle> }) {
  const { p } = useCp();
  return (
    <View style={[{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: bg ?? p.pill.gray[0], maxWidth: '100%' }, style]}>
      {icon ? <Icon name={icon} size={13} color={fg} /> : null}
      <Text style={{ flexShrink: 1, fontFamily: w[800], fontSize: 11.52, lineHeight: 17.86, letterSpacing: 0.115, color: fg, textTransform: plain ? 'none' : 'capitalize' }}>{children}</Text>
    </View>
  );
}

const TINT: Record<string, [string, string]> = {
  blue: ['rgba(8,131,247,0.08)', 'rgba(8,131,247,0.3)'],
  green: ['rgba(34,197,94,0.1)', 'rgba(34,197,94,0.3)'],
  amber: ['rgba(245,158,11,0.12)', 'rgba(245,158,11,0.35)'],
  red: ['rgba(239,68,68,0.1)', 'rgba(239,68,68,0.3)'],
  violet: ['rgba(139,92,246,0.12)', 'rgba(139,92,246,0.35)'],
};
/** the tinted, bordered boxes the web writes inline (background:rgba(…);border:1px solid rgba(…);border-radius:11px;padding:10px 13px) */
export function Note({ tone, children, style }: { tone: keyof typeof TINT | string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [bg, line] = TINT[tone] ?? TINT.blue;
  return <View style={[{ backgroundColor: bg, borderWidth: 1, borderColor: line, borderRadius: 11, paddingVertical: 10, paddingHorizontal: 13 }, style]}>{children}</View>;
}

/** a label (with an optional grey second line) on the left, a bold value on the right, a dashed line under it */
export function Dashed({ k, sub, v, color, onDel, pad = 7 }: { k: string; sub?: string | null; v: string; color?: string; onDel?: () => void; pad?: number }) {
  const { p, x } = useCp();
  const ink = x('ink', '#dbe6f5');
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: pad, borderBottomWidth: 1, borderStyle: 'dashed', borderBottomColor: 'rgba(148,163,184,0.18)' }}>
      <View style={{ flexShrink: 1 }}>
        <Text style={{ fontFamily: w[700], fontSize: 12.48, lineHeight: 19.34, color: ink }}>{k}</Text>
        {sub ? <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 19.34, color: p.ink2, marginTop: 2 }}>{sub}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ fontFamily: w[800], fontSize: 16, lineHeight: 24.8, color: color ?? ink }}>{v}</Text>
        {onDel ? <XBtn onPress={onDel} small /> : null}
      </View>
    </View>
  );
}

/** the ✕ ghost button of a row */
export function XBtn({ onPress, small, label = 'Delete' }: { onPress: () => void; small?: boolean; label?: string }) {
  const { p } = useCp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={{ minHeight: small ? 0 : 44, minWidth: small ? 0 : 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: p.ghostLine, backgroundColor: p.ghost, paddingVertical: small ? 10 : 8, paddingHorizontal: small ? 8 : 13 }}>
      <Text style={{ fontFamily: w[700], fontSize: 13.44, color: p.ghostInk }}>✕</Text>
    </Pressable>
  );
}

/** a bordered tile: small capital label, bold value, optional grey line */
export function Tile({ k, v, color, sub, big, left, style }: { k: string; v: string; color?: string; sub?: string; big?: boolean; left?: boolean; style?: StyleProp<ViewStyle> }) {
  const { p, x } = useCp();
  return (
    <View style={[{ flexGrow: 1, alignItems: left ? 'flex-start' : 'center', borderWidth: 1, borderColor: x('line', '#22314e'), borderRadius: big ? 14 : 12, paddingVertical: big ? 12 : 9, paddingHorizontal: big ? 14 : 5 }, style]}>
      <Text style={{ fontFamily: w[800], fontSize: 9.6, lineHeight: 14.9, letterSpacing: 0.86, color: x('ink3', '#7f92b3') }}>{k}</Text>
      <Text style={{ fontFamily: w[800], fontSize: big ? 20.8 : 16, lineHeight: big ? 32.2 : 24.8, marginTop: 2, color: color ?? x('ink', '#dbe6f5') }}>{v}</Text>
      {sub ? <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 19.34, color: p.ink2, marginTop: 2 }}>{sub}</Text> : null}
    </View>
  );
}

/** the web's prompt(): one line of text, then Send */
export function PromptSheet({ title, placeholder, send = 'Send', onClose, onSend }: { title: string; placeholder?: string; send?: string; onClose: () => void; onSend: (text: string) => void }) {
  const [v, setV] = useState('');
  return (
    <Sheet title={title} onClose={onClose}>
      <Field value={v} onChangeText={setV} placeholder={placeholder} autoFocus multiline style={{ height: 90, paddingVertical: 10, textAlignVertical: 'top' }} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <CpBtn title={send} disabled={!v.trim()} onPress={() => { onClose(); onSend(v.trim()); }} />
        <CpBtn ghost title="Cancel" onPress={onClose} />
      </View>
    </Sheet>
  );
}
