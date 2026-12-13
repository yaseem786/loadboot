// Onboarding v2 — the pieces of the premium wizard (owner's ask, 10 Dec 2026): the navy step header with its six-stop
// rail, the "filled for you" tag, choice cards, the − / + counter and the review block. Web twin: the .ob2-* rules and
// helpers in loadOnboarding() (app/carrier/app.js).
import { createContext, type ReactNode, use, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Grad, Icon } from '@/components/cp';
import { FieldBad } from '@/components/cpx';
import { useDeepReveal } from '@/lib/deep';
import type { ViewNode } from '@/lib/tour-targets';
import { STEP_ICON, STEP_SUB, STEPS } from '@/lib/onboarding';
import { Chip2 } from '@/screens/post-truck';
import { useCp, w } from '@/theme/cp';

/** the navy card on top: where you are, why this step matters, and the six stops (a finished stop goes back to it) */
export function StepHero({ st, pct, onJump }: { st: number; pct: number; onJump: (n: number) => void }) {
  return (
    <View style={{ borderRadius: 22, overflow: 'hidden', padding: 18, marginBottom: 12 }}>
      <Grad colors={['#07162F', '#0B2A62', '#1257C9']} angle={150} stops={[0, 0.58, 1]} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Text style={{ fontFamily: w[800], fontSize: 11.2, letterSpacing: 1.3, color: 'rgba(255,255,255,0.72)' }}>{'STEP ' + (st + 1) + ' OF ' + STEPS.length}</Text>
        <View style={{ borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' }}>
          <Text style={{ fontFamily: w[800], fontSize: 11.84, color: '#FFFFFF' }}>{pct + '% complete'}</Text>
        </View>
      </View>
      <Text accessibilityRole="header" style={{ fontFamily: w[800], fontSize: 21.6, lineHeight: 27, color: '#FFFFFF', marginTop: 8 }}>{STEPS[st]}</Text>
      <Text style={{ fontFamily: w[500], fontSize: 13.44, lineHeight: 19.5, color: 'rgba(255,255,255,0.80)', marginTop: 4 }}>{STEP_SUB[st]}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 16 }}>
        {STEPS.map((name, i) => {
          const done = i < st, cur = i === st;
          return (
            <View key={name} style={[{ flexDirection: 'row', alignItems: 'center' }, i ? { flex: 1 } : null]}>
              {i ? <View style={{ flex: 1, height: 3, borderRadius: 2, marginHorizontal: 3, backgroundColor: i <= st ? '#34d399' : 'rgba(255,255,255,0.20)' }} /> : null}
              <Pressable accessibilityRole="button" accessibilityLabel={'Step ' + (i + 1) + ': ' + name} accessibilityState={{ selected: cur, disabled: !done }} disabled={!done} onPress={() => onJump(i)} hitSlop={8}
                style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? '#10b981' : cur ? '#FFFFFF' : 'rgba(255,255,255,0.12)', borderWidth: cur ? 0 : 1, borderColor: done ? '#10b981' : 'rgba(255,255,255,0.26)' }}>
                <Icon name={done ? 'check' : STEP_ICON[i]} size={15} color={done ? '#FFFFFF' : cur ? '#0B2A62' : 'rgba(255,255,255,0.75)'} sw={done ? 2.6 : 2} />
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** the small green tag beside a field we filled in for the carrier */
export type GridItem = { key: string; label: string; sub?: string; on: boolean; onPress: () => void };
/** .ob2-chips (carrier.css, 10 Dec 2026 premium pass): chips on an even grid — repeat(auto-fit, minmax(92px, 1fr)), gap 8 —
 * so every row lines up, no lone chip hangs on a last line, and a two-option answer (Yes / No) splits the width. */
export function ChipGrid({ items, min = 92 }: { items: GridItem[]; min?: number }) {
  const [wd, setWd] = useState(0);
  const gap = 8;
  const fit = wd ? Math.max(1, Math.min(items.length, Math.floor((wd + gap) / (min + gap)))) : 0;
  const cols = items.length === 4 ? Math.min(2, fit) : fit; // four options read as 2 x 2, never 3 + 1
  const cw = cols ? Math.floor((wd - gap * (cols - 1)) / cols) : 0;
  return (
    <View onLayout={(e) => setWd(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {cols
        ? items.map((it) => (
            <Chip2 key={it.key} on={it.on} sub={it.sub} onPress={it.onPress} style={{ width: cw, minHeight: 46, borderRadius: 14, alignItems: 'center', paddingHorizontal: 8, ...(it.on ? { shadowColor: '#0883F7', shadowOpacity: 0.35, shadowRadius: 9, shadowOffset: { width: 0, height: 6 }, elevation: 3 } : null) }}>
              {it.label}
            </Chip2>
          ))
        : null}
    </View>
  );
}

export function AutoTag({ from }: { from: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderRadius: 999, paddingVertical: 2, paddingHorizontal: 8, backgroundColor: 'rgba(16,185,129,0.13)', borderWidth: 1, borderColor: 'rgba(16,185,129,0.34)' }}>
      <Icon name="zap" size={11} color="#10b981" sw={2.2} />
      <Text style={{ fontFamily: w[700], fontSize: 11.2, color: '#10b981' }}>{from}</Text>
    </View>
  );
}

/** Required blanks (13 Dec 2026): the keys a refused Continue found empty; `n` goes up on every refusal so the first one scrolls into sight again */
export const BadCtx = createContext<{ keys: string[]; n: number }>({ keys: [], n: 0 });
export const useBad = (k?: string) => {
  const c = use(BadCtx);
  return !!k && c.keys.includes(k);
};
/** the red line under a required answer that is still empty; the first one on the page scrolls itself into sight */
export function BadMark({ k, text = 'Required — fill this in to continue' }: { k?: string; text?: string }) {
  const { dark } = useCp();
  const c = use(BadCtx);
  const on = !!k && c.keys.includes(k);
  const first = on && c.keys[0] === k;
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
  }, [first, c.n]);
  if (!on) return null;
  const red = dark ? '#f87171' : '#dc2626';
  return (
    <View ref={node} collapsable={false} accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Icon name="alert" size={13} color={red} sw={2.2} />
      <Text style={{ flex: 1, fontFamily: w[700], fontSize: 12.16, lineHeight: 17, color: red }}>{text}</Text>
    </View>
  );
}

/** a label with an optional "filled for you" tag on its right; `k` = the answer's key, so it can turn red when required and empty */
export function Lbl({ label, auto, sub, k, children }: { label: string; auto?: string | null; sub?: string; k?: string; children?: ReactNode }) {
  const { p, x, dark } = useCp();
  const bad = useBad(k);
  return (
    <View style={{ gap: 6 }}>
      <View>
        {/* the green tag drops under the label when the two do not fit on one line (the label used to break instead) */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, rowGap: 4 }}>
          <Text style={{ flexShrink: 1, fontFamily: w[700], fontSize: 13.44, color: bad ? (dark ? '#f87171' : '#dc2626') : p.ink }}>{label}</Text>
          {auto ? <AutoTag from={auto} /> : null}
        </View>
        {sub ? <Text style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 17, color: x('ink3', '#94a3b8'), marginTop: 1 }}>{sub}</Text> : null}
      </View>
      <FieldBad value={bad}>{children}</FieldBad>
      <BadMark k={k} />
    </View>
  );
}

/** one big tappable answer (radio): icon tile, title, one line of meaning, a tick when chosen */
export function Choice({ on, icon, title, sub, onPress }: { on: boolean; icon: string; title: string; sub?: string; onPress: () => void }) {
  const { p, x, dark } = useCp();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderRadius: 16, borderWidth: on ? 2 : 1, borderColor: on ? '#0883F7' : p.line, paddingVertical: on ? 10 : 11, paddingHorizontal: on ? 12 : 13, backgroundColor: on ? (dark ? 'rgba(8,131,247,0.16)' : 'rgba(8,131,247,0.07)') : pressed ? p.line : dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' })}>
      <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#0883F7' : dark ? 'rgba(255,255,255,0.07)' : '#EEF3FA' }}>
        <Icon name={icon} size={18} color={on ? '#FFFFFF' : dark ? '#b9c6db' : '#475569'} sw={2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: w[800], fontSize: 14.4, lineHeight: 19, color: p.ink }}>{title}</Text>
        {sub ? <Text style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 17, color: x('ink3', '#94a3b8') }}>{sub}</Text> : null}
      </View>
      <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 0 : 1.5, borderColor: dark ? 'rgba(255,255,255,0.25)' : '#cbd5e1', backgroundColor: on ? '#0883F7' : 'transparent' }}>
        {on ? <Icon name="check" size={13} color="#FFFFFF" sw={3} /> : null}
      </View>
    </Pressable>
  );
}

/** − 3 + (number of trucks) */
export function Counter({ value, onChange, min = 1, max = 999 }: { value: string; onChange: (v: string) => void; min?: number; max?: number }) {
  const { p, dark } = useCp();
  const n = Math.max(0, Number(value) || 0);
  const btn = (label: string, sign: string, to: number, off: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={off} onPress={() => onChange(String(to))}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: p.line, backgroundColor: pressed ? p.line : dark ? 'rgba(255,255,255,0.05)' : '#F1F5F9', opacity: off ? 0.4 : 1 })}>
      <Text style={{ fontFamily: w[800], fontSize: 22, lineHeight: 26, color: p.ink }}>{sign}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      {btn('One less', '−', Math.max(min, n - 1), n <= min)}
      <View style={{ minWidth: 56, alignItems: 'center' }}>
        <Text accessibilityLabel={'Number of trucks: ' + (n || 'not set')} style={{ fontFamily: w[800], fontSize: 28, lineHeight: 34, color: n ? p.ink : '#94a3b8', fontVariant: ['tabular-nums'] }}>{n || '—'}</Text>
      </View>
      {btn('One more', '+', Math.min(max, Math.max(min, n + 1)), n >= max)}
    </View>
  );
}

/** a review block: heading with its Edit link, then label / value rows; an empty value shows as missing */
export function ReviewCard({ icon, title, rows, onEdit, children }: { icon: string; title: string; rows?: [string, string][]; onEdit?: () => void; children?: ReactNode }) {
  const { p, x, dark } = useCp();
  return (
    <View style={{ borderWidth: 1, borderColor: p.line, borderRadius: 16, padding: 14, backgroundColor: dark ? 'rgba(255,255,255,0.035)' : '#F8FAFC' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
        <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(59,157,255,0.16)' : 'rgba(8,131,247,0.10)' }}>
          <Icon name={icon} size={16} color={dark ? '#5fb0ff' : '#0883F7'} sw={2} />
        </View>
        <Text style={{ flex: 1, fontFamily: w[800], fontSize: 14.72, color: p.ink }}>{title}</Text>
        {onEdit ? (
          <Pressable accessibilityRole="button" accessibilityLabel={'Edit ' + title} onPress={onEdit} hitSlop={10} style={{ minHeight: 32, justifyContent: 'center' }}>
            <Text style={{ fontFamily: w[800], fontSize: 13.12, color: x('link', '#0883F7') }}>Edit</Text>
          </Pressable>
        ) : null}
      </View>
      {(rows || []).map(([k, v]) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, paddingVertical: 6, borderTopWidth: 1, borderTopColor: p.line }}>
          <Text style={{ fontFamily: w[500], fontSize: 13.12, lineHeight: 19, color: x('ink3', '#94a3b8') }}>{k}</Text>
          <Text style={{ flexShrink: 1, textAlign: 'right', fontFamily: w[700], fontSize: 13.44, lineHeight: 19, color: v ? p.ink : x('danger', '#f87171') }}>{v || 'Missing'}</Text>
        </View>
      ))}
      {children}
    </View>
  );
}
