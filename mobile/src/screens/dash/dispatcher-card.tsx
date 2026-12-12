// "Meet your dispatcher" — a native copy of app/carrier/dispatcher-card.js (mountDispatcherCard).
// Same RPC as the Dispatcher tab (carrier_dispatcher_desk), same states, same words. Nothing personal
// is shown here; the WhatsApp button uses the program number the server sends, exactly like the web.
// 10 Dec 2026 (owner): drawn as the same navy card as the Dispatcher tab's hero (screens/dispatcher.tsx) -
// navy in light and dark mode alike. Change this and the web card together.
import * as Linking from 'expo-linking';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, View, type ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Grad } from '@/components/cp';
import { Glyph } from '@/components/glyph';
import { useCarrier } from '@/lib/carrier';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { w } from '@/theme/cp';

// state tones, the same four (+ ok) as the Dispatcher tab's hero: [pill background, pill text, dot]
type Tone = 'ok' | 'warn' | 'blue' | 'bad';
const TONE: Record<Tone, [string, string, string]> = {
  ok: ['rgba(52,211,153,0.16)', '#A7F3D0', '#34D399'],
  warn: ['rgba(245,158,11,0.18)', '#FDE68A', '#FBBF24'],
  blue: ['rgba(8,131,247,0.24)', '#BFDBFE', '#5AB0FF'],
  bad: ['rgba(239,68,68,0.2)', '#FECACA', '#F87171'],
};

const day = (v: unknown) => {
  if (!v) return '';
  const d = new Date(v as string);
  return isNaN(d.getTime()) ? '' : d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};
const initials = (n?: string) =>
  (n || 'LB')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('') || 'LB';

/** `reloadKey`: change it (e.g. on pull-to-refresh) to ask the server again, like the web's loadDashboard() does */
/** `reloadKey`: change it (e.g. on pull-to-refresh) to ask the server again, like the web's loadDashboard() does */
export function DispatcherCard({ reloadKey }: { reloadKey?: unknown }) {
  const { go } = useCarrier();
  const [d, setD] = useState<any>(() => peekRpc('carrier_dispatcher_desk', {}) ?? null);

  useEffect(() => {
    let alive = true;
    rpcCached<any>('carrier_dispatcher_desk', {}).then((v) => alive && setD(v), () => alive && setD(null));
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  if (!d || d.error) return null;
  const stage: string = (d.onboarding && d.onboarding.stage) || 'not_started';
  if (stage === 'not_started' || stage === 'rejected') return null; // the onboarding hero already owns these states
  const a = d.assignment;
  const dp = (a && a.dispatcher) || {};
  const sla = d.sla || {};
  const released = !!(a && a.contact_released);
  const ready: any[] = Array.isArray(d.readiness) ? d.readiness : [];
  const hard = ready.filter((r) => !r.done && r.blocker !== false);
  const wa = d.program && d.program.whatsapp ? String(d.program.whatsapp).replace(/[^\d]/g, '') : '';
  const unread: number = (d.thread && d.thread.unread) || 0;

  // headline + state per stage
  let name: string, sub: string, state: string, tone: Tone, waitIc: string | null;
  if (a) {
    name = dp.name || 'Your LoadBoot dispatcher';
    sub =
      'Your dedicated LoadBoot dispatcher' +
      (a.assigned_at ? ' · since ' + day(a.assigned_at) : '') +
      (released ? '' : ' · direct line after compliance check') +
      ' · reaches you only from the LoadBoot line and your LoadBoot group — anything else, report it in the Dispatcher tab';
    state = a.status === 'paused' ? 'Paused by you' : 'Active';
    tone = a.status === 'paused' ? 'warn' : 'ok';
    waitIc = null;
  } else if (stage === 'approved' && d.dispatch_hold) {
    // bl_disp_0654
    name = 'Dispatch on hold';
    sub = (d.dispatch_hold.reason ? d.dispatch_hold.reason + ' · ' : '') + 'WhatsApp LoadBoot to activate your account';
    state = 'On hold';
    tone = 'warn';
    waitIc = 'alert';
  } else if (stage === 'approved') {
    name = sla.overdue ? 'Matching your dispatcher' : 'Dispatcher on the way';
    sub = sla.overdue
      ? 'LoadBoot dispatch is matching you by hand — we answer the same day'
      : (sla.business_days_left == null ? sla.business_days : sla.business_days_left) + ' business day' + (sla.business_days_left === 1 ? '' : 's') + ' left · by ' + day(sla.assign_by);
    state = sla.overdue ? 'Matching' : 'Assigning';
    tone = 'blue';
    waitIc = 'clock';
  } else if (stage === 'info_needed') {
    name = 'One thing needed';
    sub = 'LoadBoot asked for a document fix before your dispatcher is assigned';
    state = 'Action needed';
    tone = 'bad';
    waitIc = 'alert';
  } else {
    name = 'Verification in review';
    sub = 'Usually under 24 hours · your dispatcher is assigned within ' + (sla.business_days || 3) + ' business days of approval';
    state = 'In review';
    tone = 'warn';
    waitIc = 'shield';
  }
  const t = TONE[tone];

  // the ONE next thing — a glass row on the navy card (orange when something blocks the dispatcher)
  const b = (s: string) => <Text style={{ fontFamily: w[800], color: '#FFFFFF' }}>{s}</Text>;
  const nextRow = (kind: 'hot' | 'info' | 'ok', ic: string, content: ReactNode) => (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 12, padding: 11, borderRadius: 16, borderWidth: 1,
        backgroundColor: kind === 'hot' ? 'rgba(252,83,5,0.16)' : 'rgba(3,12,30,0.32)',
        borderColor: kind === 'hot' ? 'rgba(252,83,5,0.5)' : 'rgba(255,255,255,0.13)',
      }}>
      <View style={{ width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === 'hot' ? '#FC5305' : kind === 'ok' ? 'rgba(52,211,153,0.16)' : 'rgba(8,131,247,0.24)' }}>
        {kind === 'ok' ? <Glyph name="check" size={16} color="#6EE7B7" sw={2.4} /> : <Glyph name={ic} size={16} color={kind === 'hot' ? '#fff' : '#BFDBFE'} sw={2} fill={kind === 'hot' ? 0.25 : 0.2} />}
      </View>
      <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.4, lineHeight: 19.5, color: '#C4D4EE' }}>{content}</Text>
    </View>
  );
  let next: ReactNode = null;
  if (hard.length)
    next = nextRow(
      'hot',
      'alert',
      <>
        {b(hard.length === 1 ? '1 thing is stopping your dispatcher: ' : hard.length + ' things are stopping your dispatcher: ')}
        {hard[0].label + (hard[0].detail ? ' — ' + hard[0].detail : '')}
        {hard.length > 1 ? ' +' + (hard.length - 1) + ' more' : ''}
      </>,
    );
  else if (a && unread)
    next = nextRow(
      'info',
      'chat',
      <>
        {b(unread + ' new message' + (unread > 1 ? 's' : ''))}
        {' from ' + (dp.first_name || 'your dispatcher')}
      </>,
    );
  else if (a)
    next = nextRow(
      'ok',
      'check',
      <>
        {b('All set. ')}
        {'Keep availability current — ' + (dp.first_name || 'your dispatcher') + ' plans from it every morning.'}
      </>,
    );

  // .dc-btn — blue main, glass ghost, green WhatsApp; they wrap and stretch like the web row
  const btn = (kind: 'main' | 'ghost' | 'wa', ic: string, label: string, onPress: () => void) => {
    const box: ViewStyle =
      kind === 'main'
        ? { backgroundColor: '#0883F7', boxShadow: '0px 12px 24px -12px rgba(8,131,247,0.95)' }
        : kind === 'ghost'
          ? { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }
          : { backgroundColor: '#16A34A', boxShadow: '0px 12px 24px -12px rgba(22,163,74,0.95)' };
    return (
      <Pressable
        accessibilityRole={kind === 'wa' ? 'link' : 'button'}
        onPress={onPress}
        style={({ pressed }) => [{ flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 14, opacity: pressed ? 0.88 : 1 }, box]}>
        <Glyph name={ic} size={16} color="#fff" sw={2} fill={0.25} />
        <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 13.5, color: '#fff' }}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={{ borderRadius: 22, padding: 16, overflow: 'hidden', boxShadow: '0px 22px 40px -22px rgba(8,40,110,0.75)' }}>
      <Grad colors={['#07162F', '#0B2A62', '#1257C9']} angle={150} stops={[0, 0.58, 1]} />
      {/* .dc-card:before — the soft blue glow off the top-right corner, same as the Dispatcher tab's hero */}
      <View pointerEvents="none" style={{ position: 'absolute', top: -150, right: -130, width: 380, height: 380 }}>
        <Svg width={380} height={380}>
          <Defs>
            <RadialGradient id="dcglow" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor="#5AB0FF" stopOpacity={0.45} />
              <Stop offset="1" stopColor="#5AB0FF" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={380} height={380} fill="url(#dcglow)" />
        </Svg>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Text style={{ flexShrink: 1, fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.5, textTransform: 'uppercase', color: '#8EC5FF' }}>{a ? 'Meet your dispatcher' : 'Your dedicated dispatcher'}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 999, backgroundColor: t[0] }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: t[2] }} />
          <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 0.5, textTransform: 'uppercase', color: t[1] }}>{state}</Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 13, alignItems: 'center', marginTop: 12 }}>
        <View accessibilityElementsHidden style={{ width: 54, height: 54, borderRadius: 27, padding: 3, backgroundColor: 'rgba(255,255,255,0.18)' }}>
          {waitIc ? (
            <View style={{ flex: 1, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.45)', backgroundColor: 'rgba(3,12,30,0.35)' }}>
              <Glyph name={waitIc} size={22} color="#C4D4EE" sw={1.8} fill={0.18} />
            </View>
          ) : (
            <View style={{ flex: 1, borderRadius: 24, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
              <Grad colors={['#0883F7', '#FC5305']} angle={135} />
              <Text style={{ fontFamily: w[800], fontSize: 17, color: '#fff' }}>{initials(dp.name)}</Text>
            </View>
          )}
          <View style={{ position: 'absolute', right: 0, bottom: 0, width: 15, height: 15, borderRadius: 8, borderWidth: 3, borderColor: '#0B2A62', backgroundColor: t[2] }} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: w[800], fontSize: 18, lineHeight: 23, letterSpacing: -0.3, color: '#FFFFFF' }}>{name}</Text>
          <Text style={{ marginTop: 2, fontFamily: w[400], fontSize: 12.8, lineHeight: 18, color: '#C4D4EE' }}>{sub}</Text>
        </View>
      </View>
      {next}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        {btn('main', 'handshake', a ? 'Open Dispatcher tab' : 'See what happens next', () => go('dispatcher'))}
        {a ? btn('ghost', 'send', 'Message ' + (dp.first_name || 'dispatcher'), () => go('dispatcher')) : null}
        {wa ? btn('wa', 'chat', 'WhatsApp', () => Linking.openURL('https://wa.me/' + wa).catch(() => {})) : null}
      </View>
    </View>
  );
}
