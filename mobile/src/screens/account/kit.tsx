// The Account page's own look (.acx in app/carrier/carrier.css + carrier-dark.css): its card, section head, field,
// row, toggle, pill and button. Sizes and colours were measured from the web page in both themes
// (tools/compare/steps11.mjs). The web draws this page in Inter-or-system in light and Manrope in dark; the native
// copy uses the app's Manrope in both.
import { type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';

import { Grad } from '@/components/cp';
import { Select } from '@/components/cpx';
import { Glyph, GlyphTile } from '@/components/glyph';
import { useCp, w } from '@/theme/cp';

export function useAx() {
  const { dark } = useCp();
  return {
    dark,
    card: dark ? ['#131F36', '#101A2E'] : ['#FFFFFF', '#FFFFFF'],
    line: dark ? 'rgba(255,255,255,0.09)' : '#EAF0F7',
    rule: dark ? 'rgba(255,255,255,0.07)' : '#F2F6FB',
    ink: dark ? '#EAF1FB' : '#10223B',
    rt: dark ? '#EAF1FB' : '#0F1E36',
    sub: dark ? '#93A7C7' : '#5F6B7A',
    rs: dark ? '#8EA2C3' : '#5F6B7A',
    label: dark ? '#B9C6DB' : '#51617A',
    inBg: dark ? '#0C1628' : '#FAFCFF',
    inLine: dark ? 'rgba(255,255,255,0.14)' : '#EAF0F7',
    inInk: dark ? '#EAF1FB' : '#0F1E36',
    credBg: dark ? '#0C1628' : '#F4F7FB',
    credInk: dark ? '#B9C6DB' : '#334155',
    place: dark ? '#6B7F9E' : '#94A3B8',
    sec: dark ? 'rgba(255,255,255,0.08)' : '#F1F5FB',
    secInk: dark ? '#EAF1FB' : '#0B1B33',
    ghostBg: dark ? 'transparent' : '#FFFFFF',
    ghostLine: dark ? 'rgba(255,255,255,0.14)' : '#EAF0F7',
    shadow: dark ? '0px 10px 28px -20px rgba(0,0,0,0.6)' : '0px 10px 28px -20px rgba(2,12,30,0.35)',
  };
}
export type Ax = ReturnType<typeof useAx>;

/** .card + .sec-h (the one navy icon tile, title, optional pill) + .sec-s */
export function ACard({ icon, title, sub, badge, danger, accent, line, children, onLayout, lit, bleed }: { /** the Account page: the card runs edge to edge — no side margin, no rounded corners, a hairline above and below */ bleed?: boolean; icon?: string; title?: string; sub?: string; badge?: ReactNode; danger?: boolean; /** a 4 px colour bar along the top (the web's border-top) */ accent?: string; /** a coloured edge instead of the plain hairline */ line?: string; children?: ReactNode; onLayout?: (y: number) => void; /** a deep link landed here: the web's 2 px blue outline (drawn inside — the card clips) */ lit?: boolean }) {
  const a = useAx();
  return (
    <View
      onLayout={onLayout ? (e) => onLayout(e.nativeEvent.layout.y) : undefined}
      style={[
        { marginTop: 13, padding: 17, borderRadius: 20, borderWidth: 1, borderColor: line || (danger ? (a.dark ? 'rgba(224,48,74,0.3)' : '#FBD5DB') : a.line), overflow: 'hidden', boxShadow: a.shadow },
        bleed && { marginTop: 10, paddingVertical: 22, paddingHorizontal: 18, borderRadius: 0, borderLeftWidth: 0, borderRightWidth: 0, boxShadow: undefined },
      ]}>
      <Grad colors={danger && !a.dark ? ['#FFFFFF', '#FFF8F8'] : a.card} />
      {accent ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, backgroundColor: accent }} /> : null}
      {title ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: bleed ? 12 : 11, marginBottom: 3 }}>
            {icon ? <GlyphTile name={icon} dark={a.dark} danger={danger} /> : null}
            <Text style={[{ flex: 1, fontFamily: w[800], fontSize: 16.96, lineHeight: 22, letterSpacing: -0.17, color: a.ink }, bleed && { fontSize: 19.5, lineHeight: 25, letterSpacing: -0.4 }]}>{title}</Text>
            {badge}
          </View>
          {sub ? <Text style={{ marginTop: 3, marginBottom: 13, fontFamily: w[400], fontSize: 12.48, lineHeight: 19.34, color: a.sub }}>{sub}</Text> : <View style={{ height: 6 }} />}
        </>
      ) : null}
      {children}
      {lit ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: bleed ? 0 : 20, borderWidth: 2, borderColor: '#0883F7' }} /> : null}
    </View>
  );
}

const PILL: Record<string, [string, string, string, string]> = {
  // light fg, light bg, dark fg, dark bg
  green: ['#12A150', '#E7F9EE', '#34D399', 'rgba(52,211,153,0.14)'],
  blue: ['#0883F7', '#E9F3FF', '#3B9DFF', 'rgba(8,131,247,0.16)'],
  red: ['#E0304A', '#FDEEF0', '#F87171', 'rgba(224,48,74,0.15)'],
  gray: ['#64748B', '#F1F5FB', '#9FB0CA', 'rgba(255,255,255,0.08)'],
};
/** .pill p-green / p-blue / p-red / p-gray */
export function APill({ tone, label }: { tone: keyof typeof PILL; label: string }) {
  const { dark } = useCp();
  const c = PILL[tone];
  return (
    <View style={{ borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: dark ? c[3] : c[1], flexShrink: 0 }}>
      <Text style={{ fontFamily: w[800], fontSize: 10.88, lineHeight: 16.86, color: dark ? c[2] : c[0] }}>{label}</Text>
    </View>
  );
}
/** .cpa-autopill — the small "✓ from sign-up" / "✓ verified" / "In review" tag beside a section title */
export function AutoPill({ label, icon, blue }: { label: string; icon: string; blue?: boolean }) {
  const { dark } = useCp();
  const fg = blue ? '#0883F7' : dark ? '#34D399' : '#12A150';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 99, paddingVertical: 3, paddingHorizontal: 9, borderWidth: 1, borderColor: blue ? '#9CC5F4' : dark ? 'rgba(52,211,153,0.3)' : '#BFF0D0', backgroundColor: blue ? (dark ? 'rgba(8,131,247,0.16)' : '#E9F3FF') : dark ? 'rgba(52,211,153,0.14)' : '#E7F9EE' }}>
      <Glyph name={icon} size={11} color={fg} sw={2.6} />
      <Text style={{ fontFamily: w[800], fontSize: 10.24, lineHeight: 15.87, color: fg }}>{label}</Text>
    </View>
  );
}

/** .btn sm (blue) · sec · ghost · danger; `block` stretches it */
export function ABtn({ title, onPress, kind = 'primary', block, disabled, busy, icon, big, style }: { title: string; onPress?: () => void; kind?: 'primary' | 'sec' | 'ghost' | 'danger'; block?: boolean; disabled?: boolean; busy?: boolean; icon?: string; big?: boolean; style?: StyleProp<ViewStyle> }) {
  const a = useAx();
  const ink = kind === 'primary' ? '#FFFFFF' : kind === 'danger' ? (a.dark ? '#F87171' : '#E0304A') : a.secInk;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 12, paddingVertical: big ? 10 : 8, paddingHorizontal: big ? 15 : 12, minHeight: big ? 42 : 33, overflow: 'hidden', opacity: disabled ? 0.55 : pressed ? 0.88 : 1 },
        kind === 'sec' && { backgroundColor: a.sec },
        kind === 'ghost' && { backgroundColor: a.ghostBg, borderWidth: 1, borderColor: a.ghostLine },
        kind === 'danger' && { backgroundColor: a.dark ? 'rgba(224,48,74,0.12)' : '#FFF5F5', borderWidth: 1, borderColor: a.dark ? 'rgba(224,48,74,0.35)' : '#FDCDD4' },
        kind === 'primary' && { boxShadow: '0px 8px 18px -10px rgba(8,131,247,0.55)' },
        block ? { alignSelf: 'stretch' } : { alignSelf: 'flex-start' },
        style,
      ]}>
      {kind === 'primary' ? <Grad colors={['#0883F7', '#0A6FD6']} angle={135} /> : null}
      {busy ? <ActivityIndicator size="small" color={ink} /> : icon ? <Glyph name={icon} size={big ? 17 : 15} color={ink} sw={1.9} fill={0.22} /> : null}
      <Text style={{ fontFamily: w[700], fontSize: big ? 13.44 : 12.64, lineHeight: big ? 20.8 : 19.6, color: ink, textAlign: 'center', flexShrink: 1 }}>{title}</Text>
    </Pressable>
  );
}

/** .field — label above an input */
export function ALabel({ children, extra }: { children: ReactNode; extra?: ReactNode }) {
  const a = useAx();
  return (
    <Text style={{ marginTop: 7, marginBottom: 3, fontFamily: w[600], fontSize: 11.36, lineHeight: 17.6, color: a.label }}>
      {children}
      {extra}
    </Text>
  );
}
export function AInput({ cred, style, ...rest }: TextInputProps & { cred?: boolean }) {
  const a = useAx();
  return (
    <TextInput
      placeholderTextColor={a.place}
      {...rest}
      style={[{ height: 40, borderWidth: 1, borderColor: a.inLine, borderRadius: 11, paddingHorizontal: 11, paddingVertical: 0, backgroundColor: cred ? a.credBg : a.inBg, color: cred ? a.credInk : a.inInk, fontFamily: w[400], fontSize: 14.08 }, style]}
    />
  );
}
export function AField({ label, extra, style, children, ...rest }: TextInputProps & { label: string; extra?: ReactNode; children?: ReactNode; cred?: boolean }) {
  return (
    <View style={style as StyleProp<ViewStyle>}>
      <ALabel extra={extra}>{label}</ALabel>
      {children ?? <AInput {...rest} />}
    </View>
  );
}
export function ASelect({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  const a = useAx();
  return (
    <View style={{ flex: 1 }}>
      <ALabel>{label}</ALabel>
      <Select title={label} value={value} options={options} onChange={onChange} style={{ height: 40, borderColor: a.inLine, backgroundColor: a.inBg }} />
    </View>
  );
}
/** .grid2 — two columns, 9 apart */
export function Grid2({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 9, alignItems: 'flex-end' }}>{children}</View>;
}

/** .row — title + small line on the left, a control on the right, a hairline above */
export function ARow({ title, sub, subStyle, right, first, children }: { title: string; sub?: ReactNode; subStyle?: StyleProp<TextStyle>; right?: ReactNode; first?: boolean; children?: ReactNode }) {
  const a = useAx();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: a.rule }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: w[600], fontSize: 14.72, lineHeight: 22.8, color: a.rt }}>{title}</Text>
        {sub != null && sub !== '' ? <Text style={[{ marginTop: 2, fontFamily: w[400], fontSize: 12.16, lineHeight: 18.85, color: a.rs }, subStyle]}>{sub}</Text> : null}
        {children}
      </View>
      {right}
    </View>
  );
}
export function ARs({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const a = useAx();
  return <Text style={[{ marginTop: 2, fontFamily: w[400], fontSize: 12.16, lineHeight: 18.85, color: a.rs }, style]}>{children}</Text>;
}

/** .tg — the switch; `warn` paints it amber (hazmat on but its documents are still in review) */
export function Toggle({ on, onPress, warn, label, dim }: { on: boolean; onPress: () => void; warn?: boolean; label: string; dim?: boolean }) {
  const { dark } = useCp();
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} hitSlop={8} style={{ width: 46, height: 27, borderRadius: 99, overflow: 'hidden', backgroundColor: dark ? '#223250' : '#D3DCED', opacity: dim ? 0.5 : 1 }}>
      {on ? <Grad colors={warn ? ['#D97706', '#F59E0B'] : ['#0883F7', dark ? '#3B9DFF' : '#38BDF8']} angle={135} /> : null}
      <View style={{ position: 'absolute', top: 3, left: on ? 22 : 3, width: 21, height: 21, borderRadius: 11, backgroundColor: '#FFFFFF', boxShadow: '0px 2px 5px rgba(0,0,0,0.22)' }} />
    </Pressable>
  );
}

/** .acx-sub — the small capital heading with a line running to the right */
export function SubHead({ icon, children }: { icon: string; children: string }) {
  const a = useAx();
  const c = a.dark ? '#7F92B3' : '#5F6B7A';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 16, marginBottom: 8 }}>
      <Glyph name={icon} size={14} color={c} sw={2} fill={0.3} />
      <Text style={{ fontFamily: w[800], fontSize: 10.88, lineHeight: 16.86, letterSpacing: 0.98, color: c, textTransform: 'uppercase' }}>{children}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(51,65,85,0.4)' }} />
    </View>
  );
}

/** .hint — the pale blue note box */
export function Hint({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { dark } = useCp();
  return (
    <View style={[{ marginTop: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: dark ? 'rgba(8,131,247,0.25)' : '#D6E8FF', backgroundColor: dark ? 'rgba(8,131,247,0.1)' : '#F0F7FF' }, style]}>
      <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 18.6, color: dark ? '#9CC5F4' : '#2B5F93' }}>{children}</Text>
    </View>
  );
}

/** lbConfirm(title, body, okLabel) — the dark "!" dialog with Cancel / an amber OK */
export function Confirm({ title, body, ok, onAnswer }: { title: string; body: string; ok: string; onAnswer: (yes: boolean) => void }) {
  const { dark } = useCp();
  const ink = dark ? '#EAF1FB' : '#0F1E36';
  // in its own plain holder, like every Sheet (components/cpx.tsx says why)
  return (
    <View collapsable={false} style={{ position: 'absolute', width: 0, height: 0 }}>
    <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={() => onAnswer(false)}>
      <Pressable accessibilityLabel="Cancel" onPress={() => onAnswer(false)} style={{ flex: 1, padding: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(4,9,18,0.72)' }}>
        <Pressable accessibilityRole="none" onPress={() => {}} style={{ width: '100%', maxWidth: 460, padding: 22, borderRadius: 18, borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.12)' : '#E3E8EF', overflow: 'hidden', boxShadow: '0px 30px 80px -20px rgba(0,0,0,0.85)' }}>
          <Grad colors={dark ? ['#131F36', '#101A2E'] : ['#FFFFFF', '#F6F9FD']} />
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginBottom: 10 }}>
            <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(217,119,6,0.16)', alignItems: 'center', justifyContent: 'center' }}>
              <Glyph name="alert" size={18} color={dark ? '#FBBF24' : '#D97706'} sw={1.9} />
            </View>
            <Text style={{ flex: 1, paddingTop: 5, fontFamily: w[800], fontSize: 16.3, lineHeight: 22, color: ink }}>{title}</Text>
          </View>
          <Text style={{ marginBottom: 16, fontFamily: w[400], fontSize: 13.76, lineHeight: 22.7, color: dark ? '#B9C6DB' : '#475569' }}>{body}</Text>
          <View style={{ flexDirection: 'row', gap: 9, justifyContent: 'flex-end' }}>
            <Pressable accessibilityRole="button" onPress={() => onAnswer(false)} style={{ borderRadius: 11, paddingVertical: 10, paddingHorizontal: 16, borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.14)' : '#E3E8EF', backgroundColor: dark ? 'rgba(255,255,255,0.07)' : '#F1F5F9' }}>
              <Text style={{ fontFamily: w[700], fontSize: 14, color: ink }}>Cancel</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => onAnswer(true)} style={{ borderRadius: 11, paddingVertical: 10, paddingHorizontal: 16, overflow: 'hidden' }}>
              <Grad colors={['#D97706', '#F59E0B']} angle={135} />
              <Text style={{ fontFamily: w[800], fontSize: 14, color: '#FFFFFF' }}>{ok}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
    </View>
  );
}

