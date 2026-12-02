// LoadBoot design tokens for the native app.
// Source of truth for the values: app/shared/tokens.css and app/shared/theme.css (the
// --lbc-* roles). Keep the two in step — a colour changed on the web changes here too.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { useColorScheme } from 'react-native';

export const brand = { navy: '#10223B', blue: '#0883F7', orange: '#FC5305' } as const;

const light = {
  bg: '#F5F7FA',
  surface: '#FFFFFF',
  surface2: '#EEF2F7',
  border: '#E3E8EF',
  border2: '#CBD3DE',
  text: '#10223B',
  text2: '#4B5A6E',
  text3: '#5F6B7A',
  accent: '#0883F7',
  accentStrong: '#0868C9',
  onAccent: '#F8FAFC',
  link: '#0868C9',
  warn: '#FC5305',
  onWarn: '#10223B',
  warnText: '#B53F04',
  ok: '#16A34A',
  okText: '#166534',
  danger: '#DC2626',
  dangerText: '#B91C1C',
  goldText: '#92400E',
  tintOk: 'rgba(22,163,74,0.10)',
  tintWarn: 'rgba(252,83,5,0.10)',
  tintDanger: 'rgba(220,38,38,0.08)',
  tintInfo: 'rgba(8,131,247,0.08)',
  tintGold: 'rgba(217,119,6,0.10)',
};

const dark: typeof light = {
  ...light,
  bg: '#0F172A',
  surface: '#121A2B',
  surface2: '#1A2336',
  border: '#273247',
  border2: '#34405A',
  text: '#E6EAF0',
  text2: '#A9B4C4',
  text3: '#8C98A8',
  link: '#6CB6FA',
  warnText: '#FDBA74',
  okText: '#86EFAC',
  dangerText: '#FCA5A5',
  goldText: '#FCD34D',
  tintOk: 'rgba(22,163,74,0.18)',
  tintWarn: 'rgba(252,83,5,0.18)',
  tintDanger: 'rgba(220,38,38,0.18)',
  tintInfo: 'rgba(8,131,247,0.18)',
  tintGold: 'rgba(217,119,6,0.16)',
};

export type Palette = typeof light;
export const palettes = { light, dark };

export const radius = { sm: 10, md: 14, lg: 20, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

// Manrope, loaded in src/app/_layout.tsx. On Android a custom font's weight is chosen
// by family name, not by fontWeight, so every weight has its own name.
export const font = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extrabold: 'Manrope_800ExtraBold',
} as const;

export const type = {
  title: { fontFamily: font.extrabold, fontSize: 26, lineHeight: 32, letterSpacing: -0.5 },
  heading: { fontFamily: font.bold, fontSize: 19, lineHeight: 25, letterSpacing: -0.3 },
  body: { fontFamily: font.medium, fontSize: 16, lineHeight: 24 },
  bodyBold: { fontFamily: font.bold, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: font.medium, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: font.bold, fontSize: 12, lineHeight: 16, letterSpacing: 0.5 },
} as const;

// Light / Dark / System — the same switch as the web portal (app/carrier/app.js, key
// `lb_theme`): 'off' = light (the default), 'on' = dark, 'system' = follow the phone.
export type ThemeMode = 'off' | 'on' | 'system';
const THEME_KEY = 'lb_theme';
let themeMode: ThemeMode = 'off';
const listeners = new Set<() => void>();
AsyncStorage.getItem(THEME_KEY)
  .then((v) => {
    if (v === 'on' || v === 'system') {
      themeMode = v;
      listeners.forEach((f) => f());
    }
  })
  .catch(() => {});

export function setThemeMode(m: ThemeMode) {
  themeMode = m;
  listeners.forEach((f) => f());
  AsyncStorage.setItem(THEME_KEY, m).catch(() => {});
}
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
const getMode = () => themeMode;

export function useTheme() {
  const system = useColorScheme();
  const mode = useSyncExternalStore(subscribe, getMode, getMode);
  const scheme = mode === 'on' || (mode === 'system' && system === 'dark') ? 'dark' : 'light';
  return { scheme, mode, c: palettes[scheme] } as const;
}
