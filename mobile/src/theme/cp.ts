// Colours of the carrier portal, measured from the web app in both themes
// (app/carrier/carrier.css + carrier-dark.css + carrier-theme.css, computed in a browser).
// Web text weights: the site only loads Manrope 500/700/800, so 400 draws as 500 and 600 as 700.
import { font, useTheme } from './tokens';

export const w = { 400: font.medium, 500: font.medium, 600: font.bold, 700: font.bold, 800: font.extrabold } as const;

const light = {
  bg: '#F5F7FA',
  ink: '#10223B',
  ink2: '#4B5A6E',
  ink3: '#5F6B7A',
  sub: '#64748B',
  line: '#E3E8EF',
  card: ['#FFFFFF', '#FFFFFF'] as [string, string],
  cardShadow: '0px 1px 2px rgba(16,34,59,0.06), 0px 8px 24px -16px rgba(16,34,59,0.18)',
  hero: ['#FFFFFF', '#F1F5FB'] as [string, string],
  field: '#FFFFFF',
  fieldLine: '#D7DFEA',
  fieldInk: '#000000',
  placeholder: '#757575',
  label: '#10223B',
  topBg: 'rgba(255,255,255,0.96)',
  iconBtn: '#FFFFFF',
  iconBtnInk: '#4B5A6E',
  bellRing: '#FFFFFF',
  tabBg: 'rgba(255,255,255,0.97)',
  tabEdge: 'rgba(16,34,59,0.10)',
  tabInk: '#64748B',
  tabOn: '#0883F7',
  tabOnBg: 'rgba(8,131,247,0.11)',
  tabRing: '#FFFFFF',
  fabLabel: '#475569',
  ghost: '#FFFFFF',
  ghostInk: '#0B1220',
  ghostLine: '#E6EBF3',
  stat: ['#FFFFFF', '#FFFFFF'] as [string, string],
  statLine: '#E2E8F0',
  strong: '#0B1220',
  annBody: '#334155',
  authCard: '#FFFFFF',
  role: '#EEF2F7',
  roleLine: '#E3E8EF',
  roleInk: '#10223B',
  roleSub: '#5F6B7A',
  roleChev: '#5F6B7A',
  // the --lbc-x-* roles; in dark each use falls back to its own literal (see x() below)
  x: { onfill: '#F8FAFC', ink: '#10223B', ink2: '#4B5A6E', ink3: '#5F6B7A', ok: '#166534', gold: '#92400E', danger: '#B91C1C', warn: '#B53F04', link: '#0868C9', violet: '#6D28D9', panel: '#EEF2F7', line: '#E3E8EF', field: '#FFFFFF' } as Record<string, string>,
  pill: {
    gray: ['#EEF2F7', '#475569'], blue: ['#EEF2F7', '#1D4ED8'], green: ['#EEF2F7', '#15803D'], amber: ['#EEF2F7', '#B45309'], red: ['#EEF2F7', '#B91C1C'],
  } as Record<string, [string, string]>,
  statIc: {
    blue: ['#DBEAFE', '#1D4ED8'], violet: ['#EDE9FE', '#6D28D9'], green: ['#DCFCE7', '#15803D'], amber: ['#FEF3C7', '#B45309'],
  } as Record<string, [string, string]>,
  ann: { info: ['#EFF6FF', '#0883F7'], warning: ['#FFFBEB', '#D97706'], emergency: ['#FEF2F2', '#DC2626'], promo: ['#F5F3FF', '#7C3AED'] } as Record<string, [string, string]>,
  banner: { amber: ['#FEF3C7', '#92400E'], red: ['#FEE2E2', '#991B1B'] } as Record<string, [string, string]>,
};

const dark: typeof light = {
  bg: '#0D1C34',
  ink: '#EAF1FB',
  ink2: '#8EA2C3',
  ink3: '#8EA2C3',
  sub: '#8EA2C3',
  line: 'rgba(255,255,255,0.09)',
  card: ['#131F36', '#101A2E'],
  cardShadow: '0px 12px 30px -20px rgba(0,0,0,0.6)',
  hero: ['#131F36', '#101A2E'],
  field: '#0C1628',
  fieldLine: 'rgba(255,255,255,0.14)',
  fieldInk: '#EAF1FB',
  placeholder: '#5C6F8F',
  label: '#B9C6DB',
  topBg: 'rgba(7,11,20,0.94)',
  iconBtn: '#111C31',
  iconBtnInk: '#8EA2C3',
  bellRing: '#111C31',
  tabBg: 'rgba(12,22,40,0.97)',
  tabEdge: 'rgba(150,180,225,0.13)',
  tabInk: '#8EA2C3',
  tabOn: '#3B9DFF',
  tabOnBg: 'rgba(8,131,247,0.18)',
  tabRing: '#0C1628',
  fabLabel: '#8EA2C3',
  ghost: 'rgba(255,255,255,0.07)',
  ghostInk: '#EAF1FB',
  ghostLine: 'rgba(255,255,255,0.14)',
  stat: ['#131F36', '#101A2E'],
  statLine: 'rgba(130,165,225,0.16)',
  strong: '#EAF1FB',
  annBody: '#B9C6DB',
  authCard: '#111C31',
  role: 'rgba(255,255,255,0.04)',
  roleLine: 'rgba(255,255,255,0.12)',
  roleInk: '#E5EDF8',
  roleSub: '#93A4BD',
  roleChev: '#5F708A',
  x: {},
  pill: {
    gray: ['rgba(255,255,255,0.07)', '#B9C6DB'], blue: ['rgba(8,131,247,0.18)', '#3B9DFF'], green: ['rgba(52,211,153,0.14)', '#34D399'], amber: ['rgba(245,158,11,0.15)', '#FBBF24'], red: ['rgba(239,68,68,0.15)', '#F87171'],
  },
  statIc: {
    blue: ['rgba(8,131,247,0.18)', '#3B9DFF'], violet: ['rgba(139,92,246,0.18)', '#A78BFA'], green: ['rgba(52,211,153,0.16)', '#34D399'], amber: ['rgba(245,158,11,0.16)', '#FBBF24'],
  },
  ann: { info: ['rgba(8,131,247,0.10)', '#0883F7'], warning: ['rgba(217,119,6,0.12)', '#D97706'], emergency: ['rgba(220,38,38,0.12)', '#DC2626'], promo: ['rgba(124,58,237,0.12)', '#7C3AED'] },
  banner: { amber: ['rgba(217,119,6,0.16)', '#FCD34D'], red: ['rgba(220,38,38,0.18)', '#FCA5A5'] },
};

export type Cp = typeof light;

/** the carrier portal palette for the theme in use; x(role, literal) = CSS var(--lbc-x-role, literal) */
export function useCp() {
  const { scheme, mode } = useTheme();
  const p = scheme === 'dark' ? dark : light;
  const x = (role: string, literal: string) => p.x[role] ?? literal;
  return { p, x, dark: scheme === 'dark', mode } as const;
}

// Notification / setup-gap tones (TONE in app.js :281).
export function tones(x: (r: string, l: string) => string) {
  return {
    urgent: { c: x('danger', '#f87171'), bg: 'rgba(220,38,38,0.14)', label: 'Urgent' },
    warning: { c: x('gold', '#fbbf24'), bg: 'rgba(217,119,6,0.14)', label: 'Attention' },
    action: { c: x('link', '#3b9dff'), bg: 'rgba(8,131,247,0.14)', label: 'Action' },
    success: { c: x('ok', '#34d399'), bg: 'rgba(22,163,74,0.14)', label: 'Done' },
    info: { c: x('ink3', '#9fb0ca'), bg: 'rgba(148,163,184,0.10)', label: 'Info' },
  } as Record<string, { c: string; bg: string; label: string }>;
}
