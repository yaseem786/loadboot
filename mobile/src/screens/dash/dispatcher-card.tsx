// "Meet your dispatcher" — a native copy of app/carrier/dispatcher-card.js (mountDispatcherCard).
// Same RPC as the Dispatcher tab (carrier_dispatcher_desk), same states, same words. Nothing personal
// is shown here; the WhatsApp button uses the program number the server sends, exactly like the web.
import * as Linking from 'expo-linking';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, View, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Grad } from '@/components/cp';
import { useCarrier } from '@/lib/carrier';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { useCp, w } from '@/theme/cp';

// icon() in app/shared/ui/icons.js — 24-box, stroke 2, round (not the portal's ic() set in cp.tsx)
const P: Record<string, string> = {
  chat: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  check: 'M20 6L9 17l-5-5',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 6v6l4 2',
  alert: 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
  handshake: 'm11 17 2 2a2 2 0 0 0 3-3l-4-4M14 14l2.5 2.5a2 2 0 0 0 3-3L15 9l-2-2-3 1-3-1-5 5 3 3 2-2 3 3',
};
function Ico({ name, size, color }: { name: string; size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d={P[name]} />
    </Svg>
  );
}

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
export function DispatcherCard({ reloadKey }: { reloadKey?: unknown }) {
  const { p, x, dark } = useCp();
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

  const ink = x('ink', '#fff');
  const ink3 = x('ink3', '#8ea2c3');
  const okc = x('ok', '#6ee7b7');

  const pill = (t: string, k: 'ok' | 'warn' | 'blue' | 'bad') => {
    const tone = {
      ok: ['rgba(52,211,153,0.14)', 'rgba(52,211,153,0.4)', okc],
      warn: ['rgba(245,158,11,0.14)', 'rgba(245,158,11,0.45)', x('gold', '#fcd34d')],
      blue: ['rgba(8,131,247,0.16)', 'rgba(8,131,247,0.5)', x('link', '#8ec5ff')],
      bad: ['rgba(239,68,68,0.14)', 'rgba(239,68,68,0.45)', x('danger', '#fca5a5')],
    }[k];
    return (
      <View style={{ borderRadius: 999, borderWidth: 1, paddingVertical: 4, paddingHorizontal: 9, backgroundColor: tone[0], borderColor: tone[1] }}>
        <Text style={{ fontFamily: w[800], fontSize: 10.56, letterSpacing: 0.63, textTransform: 'uppercase', color: tone[2] }}>{t}</Text>
      </View>
    );
  };
  const avatarBox: ViewStyle = { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' };
  const waitAvatar = (name: string) => (
    <View style={[avatarBox, { backgroundColor: x('panel', 'rgba(255,255,255,0.08)'), borderWidth: 1, borderStyle: 'dashed', borderColor: x('line', 'rgba(255,255,255,0.3)') }]}>
      <Ico name={name} size={20} color={ink3} />
    </View>
  );

  // headline + status pill per state
  let name: string, sub: string, status: ReactNode, avatar: ReactNode;
  if (a) {
    name = dp.name || 'Your LoadBoot dispatcher';
    sub =
      'Your dedicated LoadBoot dispatcher' +
      (a.assigned_at ? ' · since ' + day(a.assigned_at) : '') +
      (released ? '' : ' · direct line after compliance check') +
      ' · reaches you only from the LoadBoot line and your LoadBoot group — anything else, report it in the Dispatcher tab';
    status = a.status === 'paused' ? pill('Paused by you', 'warn') : pill('Active', 'ok');
    avatar = (
      <View style={[avatarBox, { boxShadow: '0px 10px 22px -10px rgba(8,131,247,0.8)' }]}>
        <Grad colors={['#0883F7', '#FC5305']} angle={135} />
        <Text style={{ fontFamily: w[800], fontSize: 16.8, color: '#fff' }}>{initials(dp.name)}</Text>
      </View>
    );
  } else if (stage === 'approved') {
    name = sla.overdue ? 'Matching your dispatcher' : 'Dispatcher on the way';
    sub = sla.overdue
      ? 'LoadBoot dispatch is matching you by hand — we answer the same day'
      : (sla.business_days_left == null ? sla.business_days : sla.business_days_left) + ' business day' + (sla.business_days_left === 1 ? '' : 's') + ' left · by ' + day(sla.assign_by);
    status = pill(sla.overdue ? 'Matching' : 'Assigning', 'blue');
    avatar = waitAvatar('clock');
  } else if (stage === 'info_needed') {
    name = 'One thing needed';
    sub = 'LoadBoot asked for a document fix before your dispatcher is assigned';
    status = pill('Action needed', 'bad');
    avatar = waitAvatar('alert');
  } else {
    name = 'Verification in review';
    sub = 'Usually under 24 hours · your dispatcher is assigned within ' + (sla.business_days || 3) + ' business days of approval';
    status = pill('In review', 'warn');
    avatar = waitAvatar('shield');
  }

  // the ONE next thing
  const nextT: TextStyle = { flex: 1, fontFamily: w[400], fontSize: 13.44, lineHeight: 20.8, color: x('ink', '#dfe9fb') };
  const b = (t: string) => <Text style={{ fontFamily: w[700], color: ink }}>{t}</Text>;
  const nextRow = (hot: boolean, ic: string, body: ReactNode) => (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1,
        backgroundColor: hot ? 'rgba(252,83,5,0.08)' : x('panel', 'rgba(10,19,34,0.5)'),
        borderColor: hot ? 'rgba(252,83,5,0.45)' : x('line', 'rgba(255,255,255,0.08)'),
      }}>
      <View style={{ width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: hot ? '#FC5305' : x('panel', 'rgba(255,255,255,0.06)') }}>
        <Ico name={ic} size={14} color={hot ? '#fff' : ink3} />
      </View>
      <Text style={nextT}>{body}</Text>
    </View>
  );
  let next: ReactNode = null;
  if (hard.length)
    next = nextRow(
      true,
      'alert',
      <>
        {b(hard.length === 1 ? '1 thing is stopping your dispatcher: ' : hard.length + ' things are stopping your dispatcher: ')}
        {hard[0].label + (hard[0].detail ? ' — ' + hard[0].detail : '')}
        {hard.length > 1 ? ' +' + (hard.length - 1) + ' more' : ''}
      </>,
    );
  else if (a && unread)
    next = nextRow(
      false,
      'chat',
      <>
        {b(unread + ' new message' + (unread > 1 ? 's' : ''))}
        {' from ' + (dp.first_name || 'your dispatcher')}
      </>,
    );
  else if (a)
    next = nextRow(
      false,
      'check',
      <>
        {b('All set. ')}
        {'Keep availability current — ' + (dp.first_name || 'your dispatcher') + ' plans from it every morning.'}
      </>,
    );

  // .dc-btn — under 520px wide every button stretches and centres (the card's container query)
  const btn = (kind: 'main' | 'ghost' | 'wa', ic: string, label: string, onPress: () => void) => {
    const fg = kind === 'main' ? '#fff' : kind === 'ghost' ? ink : okc;
    const box: ViewStyle =
      kind === 'main'
        ? { backgroundColor: '#0883F7', boxShadow: '0px 10px 22px -12px rgba(8,131,247,0.9)' }
        : kind === 'ghost'
          ? { backgroundColor: x('panel', 'rgba(255,255,255,0.07)'), borderWidth: 1, borderColor: x('line', 'rgba(255,255,255,0.14)') }
          : { backgroundColor: 'rgba(52,211,153,0.14)', borderWidth: 1, borderColor: 'rgba(52,211,153,0.4)' };
    return (
      <Pressable
        accessibilityRole={kind === 'wa' ? 'link' : 'button'}
        onPress={onPress}
        style={({ pressed }) => [{ flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 12, opacity: pressed ? 0.9 : 1 }, box]}>
        <Ico name={ic} size={15} color={fg} />
        <Text style={{ fontFamily: w[800], fontSize: 13.44, lineHeight: 20.8, color: fg }}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={{ borderRadius: 20, paddingVertical: 16, paddingHorizontal: 18, borderWidth: 1, borderColor: x('line', 'rgba(255,255,255,0.1)'), overflow: 'hidden', boxShadow: '0px 18px 40px -28px rgba(0,0,0,0.8)' }}>
      {dark ? <Grad colors={['#132a4d', '#0f1f3a', '#0d1a31']} angle={135} stops={[0, 0.6, 1]} /> : <Grad colors={p.hero} angle={160} />}
      {/* .dc-card:before — the soft blue glow hanging off the top-right corner */}
      <View pointerEvents="none" style={{ position: 'absolute', top: '-60%', right: '-10%', width: 320, height: 320 }}>
        <Svg width={320} height={320}>
          <Defs>
            <RadialGradient id="dcglow" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor="#0883F7" stopOpacity={0.25} />
              <Stop offset="1" stopColor="#0883F7" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={320} height={320} fill="url(#dcglow)" />
        </Svg>
      </View>

      <Text style={{ fontFamily: w[800], fontSize: 10.56, letterSpacing: 1.48, textTransform: 'uppercase', color: x('link', '#7fb4ff'), marginBottom: 8 }}>{a ? 'Meet your dispatcher' : 'Your dedicated dispatcher'}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
        {avatar}
        <View style={{ flex: 1, minWidth: 180 }}>
          <Text style={{ fontFamily: w[800], fontSize: 16, lineHeight: 19.2, letterSpacing: -0.16, color: ink }}>{name}</Text>
          <Text style={{ fontFamily: w[400], fontSize: 13.44, lineHeight: 20.8, color: x('ink2', '#b9c8e2'), marginTop: 2 }}>{sub}</Text>
        </View>
        {status}
      </View>
      {next}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        {btn('main', 'handshake', a ? ' Open Dispatcher tab' : ' See what happens next', () => go('dispatcher'))}
        {a ? btn('ghost', 'chat', ' Message ' + (dp.first_name || 'dispatcher'), () => go('dispatcher')) : null}
        {wa ? btn('wa', 'chat', ' WhatsApp', () => Linking.openURL('https://wa.me/' + wa).catch(() => {})) : null}
      </View>
    </View>
  );
}
