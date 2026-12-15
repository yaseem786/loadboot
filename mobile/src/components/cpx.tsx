// More carrier-portal building blocks, first needed by the Load Board: the bottom sheet
// (openModal() in app/carrier/app.js :391 → .cp-modal), chips (.cpx-chip), list rows (.cp-row),
// text fields (.cp-in) and a picker that stands in for the web's <select class="cp-in">.
// Sizes and colours were measured from the web portal in both themes (tools/compare/steps3.mjs).
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, Modal, Platform, Pressable, Text, TextInput, useWindowDimensions, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Grad, Icon } from '@/components/cp';
import { DeepScroll, useDeepReveal } from '@/lib/deep';
import type { ViewNode } from '@/lib/tour-targets';
import { useCp, w } from '@/theme/cp';

/** openModal(title, children) — a sheet that rises from the bottom; ×, the dim area and Android back close it */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { p, dark } = useCp();
  const ins = useSafeAreaInsets();
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 260, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  }, [t]);
  // iPhone: the sheet lifts above the keyboard by the keyboard's own height. (KeyboardAvoidingView, which works
  // the lift out from its measured frame inside the Modal, left the sheet invisible when a field opened the keyboard.)
  const win = useWindowDimensions();
  const [kb, setKb] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const up = Keyboard.addListener('keyboardWillShow', (e) => setKb(e.endCoordinates?.height || 0));
    const down = Keyboard.addListener('keyboardWillHide', () => setKb(0));
    return () => {
      up.remove();
      down.remove();
    };
  }, []);
  const lift = Math.max(0, Math.min(kb, win.height * 0.6));
  // The dim area and the sheet are siblings, not parent and child: a press-catcher wrapped around the sheet used to
  // take the finger, so the sheet's list scrolled only where a touch happened to land on a scrolling part.
  // iPhone: a Modal whose direct parent was a card (clipped, bordered) closed the app when it was dismissed — React
  // Native's unmount check on the card failed. Every sheet therefore sits in its own plain holder: whatever screen
  // mounts it, the Modal's parent is this view, never a card. Out of the layout flow, so it takes no room and no gap.
  return (
    <View collapsable={false} style={{ position: 'absolute', width: 0, height: 0 }}>
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingBottom: lift }}>
        <Animated.View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: t }}>
          <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: dark ? 'rgba(2,6,15,0.7)' : 'rgba(15,23,42,0.55)' }} />
        </Animated.View>
        <Animated.View
          style={{ maxHeight: Math.max(220, (win.height - lift) * 0.92), borderTopLeftRadius: 18, borderTopRightRadius: 18, overflow: 'hidden', backgroundColor: dark ? '#101A2E' : '#FFFFFF', boxShadow: '0px -20px 60px -20px rgba(0,0,0,0.4)', transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }], opacity: t.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }) }}>
          {dark ? <Grad colors={p.card} /> : null}
          <View style={{ backgroundColor: dark ? '#111C31' : '#FFFFFF', borderBottomWidth: 1, borderBottomColor: p.line }}>
            <View style={{ alignSelf: 'center', marginTop: 8, width: 38, height: 4, borderRadius: 2, backgroundColor: dark ? 'rgba(255,255,255,0.18)' : '#D5DEE9' }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, paddingBottom: 16, paddingHorizontal: 20 }}>
              <Text accessibilityRole="header" style={{ flex: 1, fontFamily: w[700], fontSize: 16.8, lineHeight: 19.8, letterSpacing: -0.336, color: p.ink }}>
                {title}
              </Text>
              <Text accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ fontFamily: w[400], fontSize: 26, lineHeight: 28, color: dark ? '#8EA2C3' : '#64748B', paddingHorizontal: 6 }}>
                ×
              </Text>
            </View>
          </View>
          {/* DeepScroll: a required answer left empty can scroll itself into sight (<Req>) */}
          <DeepScroll keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: 18, paddingHorizontal: 20, paddingBottom: 24 + (lift ? 0 : ins.bottom), gap: 12 }}>
            {children}
          </DeepScroll>
        </Animated.View>
      </View>
    </Modal>
    </View>
  );
}

/** .cpx-chip — pale blue (carrier.css:431) unless a background / text colour is given; `line` adds the 1px border some chips carry */
export function Chip({ children, bg, fg, line, heavy, onPress, style }: { children: ReactNode; bg?: string; fg?: string; line?: string; heavy?: boolean; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const { dark } = useCp();
  const st: StyleProp<ViewStyle> = [{ borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: bg ?? (dark ? 'rgba(8,131,247,0.2)' : 'rgba(8,131,247,0.12)'), maxWidth: '100%' }, line ? { borderWidth: 1, borderColor: line } : null, style];
  const txt = <Text style={{ fontFamily: heavy ? w[800] : w[700], fontSize: 12, lineHeight: 18.6, color: fg ?? (dark ? '#93c5fd' : '#1d4ed8') }}>{children}</Text>;
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={st}>
      {txt}
    </Pressable>
  ) : (
    <View style={st}>{txt}</View>
  );
}

/** .cp-row — light: a line under each row; dark: each row is its own soft box */
export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { p, dark } = useCp();
  return (
    <View
      style={[
        { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
        dark
          ? { paddingVertical: 13, paddingHorizontal: 15, marginBottom: 10, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)', backgroundColor: 'rgba(255,255,255,0.024)' }
          : { paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: p.line },
        style,
      ]}>
      {children}
    </View>
  );
}

/** a label on the left, its value on the right (the `line(k, v)` rows of the load overview); nothing when the value is empty */
export function KV({ k, v, vStyle }: { k: string; v?: unknown; vStyle?: StyleProp<TextStyle> }) {
  const { p } = useCp();
  if (v == null || v === '') return null;
  return (
    <Row>
      <Text style={{ fontFamily: w[700], fontSize: 14.4, lineHeight: 22.32, letterSpacing: -0.144, color: p.ink }}>{k}</Text>
      <Text style={[{ flexShrink: 1, textAlign: 'right', fontFamily: w[400], fontSize: 16, lineHeight: 24.8, color: p.ink }, vStyle]}>{String(v)}</Text>
    </Row>
  );
}

/** .cp-in */
/** the required answers a refused Save / Post found empty; `n` goes up on every refusal so the first one scrolls into sight again */
export type Flags = { keys: string[]; n: number };
export const NO_FLAGS: Flags = { keys: [], n: 0 };
/**
 * Required blanks in the popup forms (13 Dec 2026; web twin: lbReq() in app/carrier/app.js). Wrap an answer: when its key
 * is flagged it sits in a red box with a "Required" line under it, any <Field> inside gets a red edge, and the first
 * flagged one scrolls into sight. `bare` = no box (a side-by-side row, where the field already draws its own red ring).
 */
export function Req({ f, k, text = 'Required — fill this in to continue', bare, style, children }: { f: Flags; k: string; text?: string; bare?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { dark } = useCp();
  const on = f.keys.includes(k);
  const first = on && f.keys[0] === k;
  const node = useRef<ViewNode | null>(null);
  const reveal = useDeepReveal();
  const go = useRef(reveal);
  useEffect(() => {
    go.current = reveal;
  });
  useEffect(() => {
    if (!first) return;
    const t = setTimeout(() => go.current(node.current), 60);
    return () => clearTimeout(t);
  }, [first, f.n]);
  const red = dark ? '#f87171' : '#dc2626';
  return (
    <View ref={node} collapsable={false} style={[{ gap: 6 }, style, on && !bare ? { borderRadius: 14, padding: 8, borderWidth: 1, borderColor: 'rgba(220,38,38,0.55)', backgroundColor: 'rgba(220,38,38,0.06)' } : null]}>
      <FieldBad value={on && !bare}>{children}</FieldBad>
      {on ? (
        <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Icon name="alert" size={13} color={red} sw={2.2} />
          <Text numberOfLines={bare ? 1 : undefined} style={{ flex: 1, fontFamily: w[700], fontSize: bare ? 11.2 : 12.16, lineHeight: 17, color: red }}>{text}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** true around a field that must be filled before the form can go on: every <Field> inside draws a red edge */
export const FieldBad = createContext(false);
export function Field({ style, onFocus, onBlur, ...rest }: TextInputProps) {
  const { p, dark } = useCp();
  const [on, setOn] = useState(false);
  const bad = use(FieldBad);
  // the field being typed in lights up: blue edge + soft ring. A caller's own style (an error ring) still wins.
  return (
    <TextInput
      placeholderTextColor={p.placeholder}
      selectionColor="#0883F7"
      {...rest}
      onFocus={(e) => {
        setOn(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setOn(false);
        onBlur?.(e);
      }}
      style={[
        { height: 46, borderWidth: 1, borderColor: p.fieldLine, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 0, backgroundColor: p.field, color: p.fieldInk, fontFamily: w[400], fontSize: 14.72, boxShadow: dark ? '0px 1px 2px rgba(0,0,0,0.35)' : '0px 1px 2px rgba(15,23,42,0.06)' },
        bad ? { borderColor: '#dc2626', boxShadow: '0px 0px 0px 3px rgba(220,38,38,0.14)' } : null,
        on ? { borderColor: '#0883F7', boxShadow: '0px 0px 0px 3px rgba(8,131,247,0.18)' } : null,
        style,
      ]}
    />
  );
}

/** <select class="cp-in"> — the closed box looks like the web's; tapping it lists the choices in a sheet */
export function Select({ value, options, onChange, title, style, ink, bold }: { value: string; /** a third item `true` lists the choice greyed out and not choosable (<option disabled>) */ options: [value: string, label: string, disabled?: boolean][]; onChange: (v: string) => void; title: string; style?: StyleProp<ViewStyle>; /** text colour when the field sits on its own background (e.g. a white box on the navy hero) */ ink?: string; bold?: boolean }) {
  const { p } = useCp();
  const [open, setOpen] = useState(false);
  const cur = options.find((o) => o[0] === value) ?? options[0];
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [{ height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderWidth: 1, borderColor: pressed ? '#0883F7' : p.fieldLine, borderRadius: 12, paddingHorizontal: 13, backgroundColor: p.field, boxShadow: pressed ? '0px 0px 0px 3px rgba(8,131,247,0.18)' : '0px 1px 2px rgba(15,23,42,0.06)' }, style]}>
        <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: bold ? w[700] : w[400], fontSize: bold ? 13.6 : 14.72, color: ink || p.fieldInk }}>
          {cur[1]}
        </Text>
        <Text style={{ fontFamily: w[700], fontSize: 11, color: ink || p.fieldInk }}>▾</Text>
      </Pressable>
      {open ? (
        <Sheet title={title} onClose={() => setOpen(false)}>
          <View>
            {options.map(([v, label, off]) => (
              <Pressable
                key={v}
                accessibilityRole="button"
                accessibilityState={{ selected: v === value, disabled: !!off }}
                disabled={!!off}
                onPress={() => {
                  setOpen(false);
                  onChange(v);
                }}
                style={{ paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: p.line, flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: v === value ? w[800] : w[400], fontSize: 15, color: v === value ? '#0883F7' : off ? p.ink3 : p.ink }}>{label}</Text>
                {v === value ? <Text style={{ fontFamily: w[800], fontSize: 15, color: '#0883F7' }}>✓</Text> : null}
              </Pressable>
            ))}
          </View>
        </Sheet>
      ) : null}
    </>
  );
}

/** One section of a long form as its own card: icon badge, title, one line of why, then the fields with even gaps. */
export function FormSec({ icon, title, sub, children }: { icon: string; title: string; sub?: string; children: ReactNode }) {
  const { p, x, dark } = useCp();
  return (
    <View style={{ marginTop: 12, borderWidth: 1, borderColor: p.line, borderRadius: 16, padding: 14, gap: 9, backgroundColor: dark ? 'rgba(255,255,255,0.035)' : '#F8FAFC' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 2 }}>
        <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(59,157,255,0.16)' : 'rgba(8,131,247,0.10)' }}>
          <Icon name={icon} size={18} color={dark ? '#5fb0ff' : '#0883F7'} sw={2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: w[800], fontSize: 14.72, lineHeight: 20, color: p.ink }}>{title}</Text>
          {sub ? <Text style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 17, color: x('ink3', '#94a3b8') }}>{sub}</Text> : null}
        </View>
      </View>
      {children}
    </View>
  );
}
