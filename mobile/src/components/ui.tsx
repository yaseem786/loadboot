// LoadBoot UI kit — the only place buttons, cards, badges and inputs are drawn.
// Screens compose these; they do not style their own.

import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radius, space, type, useTheme } from '@/theme/tokens';

type Variant = keyof typeof type;
type Tone = 'default' | 'muted' | 'faint' | 'link' | 'danger' | 'onAccent';

export function T({ v = 'body', tone = 'default', style, ...rest }: TextProps & { v?: Variant; tone?: Tone }) {
  const { c } = useTheme();
  const color = {
    default: c.text,
    muted: c.text2,
    faint: c.text3,
    link: c.link,
    danger: c.dangerText,
    onAccent: c.onAccent,
  }[tone];
  return <Text style={[type[v], { color }, style]} {...rest} />;
}

export function Screen({ children, scroll = true, edges = ['top'] }: { children: ReactNode; scroll?: boolean; edges?: ('top' | 'bottom')[] }) {
  const { c } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={edges}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.screen, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

type ButtonProps = {
  title: string;
  onPress?: () => void;
  kind?: 'primary' | 'action' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** primary = blue (most buttons) · action = orange (the one main step on a screen) */
export function Button({ title, onPress, kind = 'primary', loading, disabled, style }: ButtonProps) {
  const { c } = useTheme();
  const look = {
    primary: { bg: c.accentStrong, fg: c.onAccent, border: c.accentStrong },
    action: { bg: c.warn, fg: c.onWarn, border: c.warn },
    secondary: { bg: c.surface, fg: c.text, border: c.border2 },
    danger: { bg: c.danger, fg: '#FFFFFF', border: c.danger },
    ghost: { bg: 'transparent', fg: c.link, border: 'transparent' },
  }[kind];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      android_ripple={{ color: 'rgba(255,255,255,0.18)' }}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: look.bg, borderColor: look.border, opacity: off ? 0.55 : pressed ? 0.88 : 1 },
        style,
      ]}>
      {loading ? <ActivityIndicator color={look.fg} /> : <Text style={[type.bodyBold, { color: look.fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }, style]}>{children}</View>;
}

export function Badge({ label, tone = 'info' }: { label: string; tone?: 'info' | 'ok' | 'warn' | 'danger' | 'gold' | 'gray' }) {
  const { c } = useTheme();
  const look = {
    info: { bg: c.tintInfo, fg: c.link },
    ok: { bg: c.tintOk, fg: c.okText },
    warn: { bg: c.tintWarn, fg: c.warnText },
    danger: { bg: c.tintDanger, fg: c.dangerText },
    gold: { bg: c.tintGold, fg: c.goldText },
    gray: { bg: c.surface2, fg: c.text2 },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: look.bg }]}>
      <Text style={[type.label, { color: look.fg }]}>{label}</Text>
    </View>
  );
}

export function Input({ label, error, style, ...rest }: TextInputProps & { label: string; error?: string | null }) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      <T v="small" tone="muted">
        {label}
      </T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.text3}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          type.body,
          { color: c.text, backgroundColor: c.surface, borderColor: error ? c.danger : focused ? c.accent : c.border2 },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <T v="small" tone="danger">
          {error}
        </T>
      ) : null}
    </View>
  );
}

/** A screen that is planned but not built natively yet. */
export function ComingSoon({ title, note }: { title: string; note: string }) {
  return (
    <Screen>
      <T v="title">{title}</T>
      <Card style={{ alignItems: 'flex-start', gap: space.sm }}>
        <Badge label="COMING NEXT" tone="gold" />
        <T tone="muted">{note}</T>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { padding: space.lg, gap: space.lg },
  btn: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  card: { borderRadius: radius.md, borderWidth: 1, padding: space.lg },
  badge: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  input: { minHeight: 52, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.md, paddingVertical: 0 },
});
