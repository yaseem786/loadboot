// The Partner portal (brokers, shippers, facilities): what happens after sign-in.
// A native copy of appView() :5643 and choosePartnerType() :728 in app/partner/app.js — same words and rules.
// The pages themselves arrive screen by screen (PARTNER-PORTAL-CHECKLIST.md); until then the frame says so.
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Field, Lbl } from '@/app/auth';
import { CpBtn } from '@/components/cp';
import { useAuth } from '@/lib/auth';
import { rpc } from '@/lib/carrier';
import { fmcsaVerify } from '@/lib/documents';
import { useCp, w } from '@/theme/cp';

export type PartnerKind = 'broker' | 'shipper' | 'facility' | 'agent';

/** the four cards of "What kind of partner are you?" (.cp-typegrid / .cp-typecard) — titles and lines as on the web */
export const PARTNER_TYPES: [PartnerKind, string, string][] = [
  ['broker', 'Freight Broker / 3PL', 'Post loads under your own MC authority — brokers, 3PLs and freight forwarders.'],
  ['shipper', 'Shipper', 'Request freight, get it moved, and track shipments.'],
  ['facility', 'Facility / Warehouse', 'Schedule dock appointments and manage check-ins.'],
  ['agent', 'Broker Agent', 'Post under the brokerage you work for — they confirm you with one click.'],
];

export function TypeCards({ value, onPick }: { value: PartnerKind | null; onPick: (k: PartnerKind) => void }) {
  const { dark } = useCp();
  return (
    <View style={{ gap: 10, marginTop: 8, marginBottom: 14 }}>
      {PARTNER_TYPES.map(([k, t, d]) => {
        const sel = value === k;
        return (
          <Pressable
            key={k}
            onPress={() => onPick(k)}
            accessibilityRole="radio"
            accessibilityState={{ selected: sel }}
            accessibilityLabel={t}
            style={({ pressed }) => [
              { borderWidth: 1.5, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16, backgroundColor: dark ? '#111C31' : '#FFFFFF', borderColor: sel ? '#0883F7' : dark ? 'rgba(255,255,255,0.09)' : '#E2E8F0' },
              sel && { boxShadow: '0px 0px 0px 3px rgba(37,99,235,0.14)' },
              pressed && { transform: [{ scale: 0.99 }] },
            ]}>
            <Text style={{ fontFamily: w[700], fontSize: 16, lineHeight: 24, color: dark ? '#EAF1FB' : '#10223B', marginBottom: 3 }}>{t}</Text>
            <Text style={{ fontFamily: w[400], fontSize: 13.76, lineHeight: 20.6, color: dark ? '#8EA2C3' : '#64748B' }}>{d}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** logo + the small "Partner" word beside it (.cp-auth-brand) */
export function PartnerBrand({ top = 5 }: { top?: number }) {
  const { dark } = useCp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 4, marginBottom: 18 }}>
      <Image source={dark ? require('@/assets/images/logo-full-dark.png') : require('@/assets/images/logo-full.png')} style={{ height: 34, width: 155.4 }} contentFit="contain" accessibilityLabel="LoadBoot" />
      <Text style={{ fontFamily: w[600], fontSize: 12, lineHeight: 12, color: '#94A3B8', marginTop: top }}>Partner</Text>
    </View>
  );
}

type Overview = { kind?: string; [k: string]: unknown };
const digits = (v: string) => v.replace(/[^0-9]/g, '');

export function PartnerPortal() {
  const { p } = useCp();
  const [state, setState] = useState<{ phase: 'loading' | 'choose' | 'error' | 'ok'; ov?: Overview }>({ phase: 'loading' });

  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    // a partner who came through a referral link is tied to the referrer silently, once (appView :5646)
    rpc('claim_pending_referral', { p_code: null }).catch(() => {});
    rpc<Overview>('cc_partner_overview').then(
      (ov) => {
        const kind = ov?.kind;
        if (alive) setState(kind === 'broker' || kind === 'shipper' || kind === 'facility' ? { phase: 'ok', ov } : { phase: 'choose' });
      },
      (e) => {
        if (alive) setState({ phase: /not a partner account/i.test(String((e as Error)?.message || '')) ? 'choose' : 'error' });
      },
    );
    return () => {
      alive = false;
    };
  }, [tick]);
  const load = () => {
    setState({ phase: 'loading' });
    setTick((n) => n + 1);
  };

  if (state.phase === 'loading')
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: p.authCard }}>
        <ActivityIndicator size="large" color="#0883F7" />
      </View>
    );
  if (state.phase === 'choose') return <ChooseType onDone={load} />;
  if (state.phase === 'error')
    return (
      <Card>
        <Text style={{ fontFamily: w[700], fontSize: 24, lineHeight: 28.32, letterSpacing: -0.48, color: p.ink, marginBottom: 2 }}>Could not load</Text>
        <Text style={{ fontFamily: w[400], fontSize: 14.72, lineHeight: 22.82, color: '#64748B', marginBottom: 10 }}>Please refresh and try again.</Text>
        <CpBtn size="lg" title="Retry" onPress={load} />
      </Card>
    );
  return <Frame ov={state.ov!} />;
}

function Card({ children }: { children: React.ReactNode }) {
  const { p } = useCp();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: p.authCard }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ minHeight: height, paddingTop: 42 + insets.top, paddingHorizontal: 22, paddingBottom: 28 + insets.bottom }}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** first-time registration: what kind of partner, the company, and for brokers the MC number screened against FMCSA */
function ChooseType({ onDone }: { onDone: () => void }) {
  const { p } = useCp();
  const { session, signOut } = useAuth();
  const meta = (session?.user.user_metadata ?? {}) as { partner_kind?: string; agent_intent?: boolean };
  const pre = meta.agent_intent ? 'agent' : meta.partner_kind;
  const [chosen, setChosen] = useState<PartnerKind | null>(PARTNER_TYPES.some(([k]) => k === pre) ? (pre as PartnerKind) : null);
  const [company, setCompany] = useState('');
  const [mc, setMc] = useState('');
  const [agMc, setAgMc] = useState('');
  const [agCo, setAgCo] = useState('');
  const [agEm, setAgEm] = useState('');
  const [mcAck, setMcAck] = useState(false); // set once a not-found warning was shown and accepted
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<'' | 'fmcsa' | 'setup'>('');
  const hint = { fontFamily: w[400], fontSize: 13.12, lineHeight: 19.7, color: '#94A3B8', marginTop: 6 } as const;

  async function go() {
    setErr('');
    if (!chosen) return setErr('Pick what type of partner you are.');
    if (!company.trim()) return setErr('Enter your company name.');
    let mcDigits = '';
    if (chosen === 'broker') {
      mcDigits = digits(mc);
      if (!mcDigits) return setErr('Enter your MC number — brokers need active authority to post loads.');
      if (mcDigits.length > 8) return setErr('That MC number is too long — it is at most 8 digits.');
    }
    // A lookup that cannot reach FMCSA is never a verdict, and a not-found only warns once (their index lags new dockets).
    if (chosen === 'broker' && !mcAck) {
      setBusy('fmcsa');
      try {
        const fd = await fmcsaVerify({ mc: mcDigits });
        if (fd && fd.found === false) {
          setMcAck(true);
          setBusy('');
          return setErr('FMCSA has no record for MC-' + mcDigits + ' yet. New authority can take weeks to appear in their index, so this may be fine — check the number, then press Continue again and we will verify it during onboarding.');
        }
      } catch {
        setMcAck(true); // "we could not check", not a rejection
      }
    }
    let agent: { mc: string; co: string; em: string | null } | null = null;
    if (chosen === 'agent') {
      const pm = digits(agMc);
      if (!pm) return (setBusy(''), setErr('Enter the MC number of the brokerage you post for.'));
      if (!agCo.trim()) return (setBusy(''), setErr('Enter the brokerage legal name.'));
      agent = { mc: pm, co: agCo.trim(), em: agEm.trim() || null };
    }
    const regKind = chosen === 'agent' ? 'broker' : chosen;
    setBusy('setup');
    try {
      await rpc('cc_partner_register', { p_kind: regKind, p_company: company.trim(), p_mc: mcDigits || null });
      // kickoffScreening (broker-trust.js :646): starts the FMCSA screen; a failure shows later on the trust card
      if (regKind === 'broker') {
        try {
          if (agent) await rpc('partner_agent_declare', { p_parent_mc: agent.mc, p_parent_company: agent.co, p_contact_email: agent.em });
          else if (mcDigits) await rpc('partner_broker_screen', { p_mc: mcDigits, p_dot: null });
        } catch {}
      }
      onDone();
    } catch (e) {
      setErr(String((e as Error)?.message || '') || 'Could not set up your account.');
      setBusy('');
    }
  }

  return (
    <Card>
      <PartnerBrand top={7} />
      <Text style={{ fontFamily: w[700], fontSize: 24, lineHeight: 28.32, letterSpacing: -0.48, color: p.ink, marginBottom: 2 }}>Welcome to LoadBoot</Text>
      <Text style={{ fontFamily: w[400], fontSize: 14.72, lineHeight: 22.82, color: '#64748B', marginBottom: 10 }}>What kind of partner are you? You can set up more later.</Text>
      <TypeCards
        value={chosen}
        onPick={(k) => {
          setChosen(k);
          setMcAck(false);
        }}
      />
      {chosen === 'broker' ? (
        <View style={{ marginTop: 12 }}>
          <Field value={mc} onChangeText={setMc} placeholder="MC number (e.g. 123456)" keyboardType="number-pad" autoCorrect={false} />
          <Text style={hint}>Your FMCSA broker authority number. We check it against FMCSA before your account is created.</Text>
        </View>
      ) : null}
      {chosen === 'agent' ? (
        <View style={{ marginTop: 12 }}>
          <Field value={agMc} onChangeText={setAgMc} placeholder="Brokerage MC number" keyboardType="number-pad" autoCorrect={false} />
          <Field value={agCo} onChangeText={setAgCo} placeholder="Brokerage legal name" style={{ marginTop: 8 }} />
          <Field value={agEm} onChangeText={setAgEm} placeholder="Their compliance / ops email (optional)" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} style={{ marginTop: 8 }} />
          <Text style={hint}>We screen the brokerage on FMCSA, then email their FMCSA-listed contact one link to confirm you. Loads you post show their name and MC.</Text>
        </View>
      ) : null}
      <Lbl>Company name</Lbl>
      <Field value={company} onChangeText={setCompany} placeholder="Company name" autoComplete={'organization' as never} />
      <Text accessibilityLiveRegion="polite" style={{ fontFamily: w[400], fontSize: 13.6, lineHeight: 21.08, minHeight: 13.6, marginTop: 10, color: '#DC2626' }}>{err}</Text>
      <CpBtn size="lg" title={busy === 'fmcsa' ? 'Checking FMCSA…' : busy === 'setup' ? 'Setting up…' : mcAck && chosen === 'broker' && err ? 'Continue anyway →' : 'Continue'} onPress={go} disabled={!!busy} style={{ marginTop: 18 }} />
      <View style={{ marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: p.line, alignItems: 'center' }}>
        <Text accessibilityRole="button" onPress={() => signOut()} style={{ fontFamily: w[700], fontSize: 13.12, lineHeight: 20.34, color: '#0883F7' }}>
          Sign out
        </Text>
      </View>
    </Card>
  );
}

const KIND_NAME: Record<string, string> = { broker: 'Freight Broker / 3PL', shipper: 'Shipper', facility: 'Facility / Warehouse' };

/** the frame until the pages are copied (temporary; never ships in a store build) */
function Frame({ ov }: { ov: Overview }) {
  const { p } = useCp();
  const insets = useSafeAreaInsets();
  const { session, signOut } = useAuth();
  return (
    <View style={{ flex: 1, backgroundColor: p.authCard, paddingTop: 42 + insets.top, paddingHorizontal: 22, paddingBottom: 28 + insets.bottom }}>
      <PartnerBrand />
      <Text style={{ fontFamily: w[700], fontSize: 24, lineHeight: 28.32, letterSpacing: -0.48, color: p.ink, marginBottom: 2 }}>{String(ov.company || ov.name || 'Partner Portal')}</Text>
      <Text style={{ fontFamily: w[600], fontSize: 13.12, lineHeight: 20.34, color: '#0883F7', marginBottom: 10 }}>{KIND_NAME[String(ov.kind)] ?? ''}</Text>
      <Text style={{ fontFamily: w[400], fontSize: 14.72, lineHeight: 22.82, color: '#64748B', marginBottom: 18 }}>
        You are signed in. The partner pages are still being moved into the new app. For now, please use them at loadboot.com/app/partner in your browser.
      </Text>
      <CpBtn size="lg" ghost title="Sign out" onPress={() => signOut()} />
      <Text style={{ fontFamily: w[400], fontSize: 12.48, color: '#64748B', marginTop: 14 }}>{session?.user.email || ''}</Text>
    </View>
  );
}
