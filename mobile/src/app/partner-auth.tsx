// Partner sign-in: sign in / create account / forgot password for brokers, shippers and facilities.
// A native copy of authScreen() in app/partner/app.js (:574) — same words and rules. The desktop-only
// marketing panel beside the card is not drawn on a phone (the web hides it there too).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Field, Lbl } from '@/app/auth';
import { CpBtn, Icon } from '@/components/cp';
import { useAuth } from '@/lib/auth';
import { ENV } from '@/lib/env';
import { rememberPortal } from '@/lib/portal';
import { PartnerBrand, TypeCards, type PartnerKind } from '@/screens/partner/portal';
import { useCp, w } from '@/theme/cp';

export default function PartnerAuth() {
  const { p, x } = useCp();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const params = useLocalSearchParams<{ signup?: string }>();
  const { signIn, signUp, resetPassword } = useAuth();

  const [signup, setSignup] = useState(params.signup === '1');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<PartnerKind | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  // System back while creating an account returns to sign-in (the web's layer guard).
  useEffect(() => {
    if (!signup) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setMode(false);
      return true;
    });
    return () => sub.remove();
  }, [signup]);

  function setMode(s: boolean) {
    setSignup(s);
    setMsg(null);
  }

  async function submit() {
    setMsg(null);
    const em = email.trim();
    if (!em || !pass) return setMsg({ text: 'Enter your email and password.' });
    if (signup && !name.trim()) return setMsg({ text: 'Enter your name.' });
    if (signup && !kind) return setMsg({ text: 'Pick whether you are a broker, broker agent, shipper or facility.' });
    if (signup && pass.length < 8) return setMsg({ text: 'Use at least 8 characters for your password.' });
    setBusy(true);
    await rememberPortal('partner'); // the portal that opens once there is a session
    try {
      if (signup) {
        // Broker Agent is stored as partner_kind 'broker' + agent_intent (a raw 'agent' would get a phantom carrier org)
        const r = await signUp(em, pass, kind === 'agent' ? { name: name.trim(), partner_kind: 'broker', agent_intent: true } : { name: name.trim(), partner_kind: kind });
        if (r.error) throw new Error(r.error);
        if (r.exists) {
          setMode(false);
          setMsg({ text: 'That email already has a LoadBoot account. Sign in below with your password.' });
        } else if (r.confirm) {
          setMode(false);
          setMsg({ ok: true, text: '✓ Account created! We emailed a confirmation link to ' + em + '. Click it (check spam too), then sign in here.' });
        }
        return; // with a session the portal opens by itself
      }
      const err = await Promise.race([signIn(em, pass), new Promise<string>((res) => setTimeout(() => res('__lb_slow__'), 30000))]);
      if (err) throw new Error(err);
    } catch (e) {
      const m = String((e as Error)?.message || '').trim();
      const net = !m || m === '{}' || m === '__lb_slow__' || /failed to fetch|networkerror|network request failed|load failed|timeout|timed out|50[234]|gateway/i.test(m);
      setMsg({
        text: /sending confirmation email/i.test(m)
          ? 'We could not send the confirmation email just now. Check the address and try again in a minute — or tap chat and we’ll help.'
          : /invalid login credentials/i.test(m)
            ? 'Email or password is incorrect. Try again, or use “Forgot password?”.'
            : /email not confirmed/i.test(m)
              ? 'Please confirm your email first — open the link we sent you (check spam too), then sign in.'
              : net
                ? 'We could not reach LoadBoot just now. Your password was not rejected — please wait a minute and try again.'
                : m || 'Something went wrong.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function forgot() {
    const em = email.trim();
    if (!em || em.indexOf('@') < 1) return setMsg({ text: 'Type your email above first, then tap “Forgot password?”.' });
    if (sent) return;
    setSent(true);
    const err = await resetPassword(em).catch((e: Error) => e.message || 'Could not send the reset email.');
    if (err) {
      setSent(false);
      return setMsg({ text: err });
    }
    setMsg({ ok: true, text: '✓ Password-reset link sent to ' + em + ' — check your inbox (and spam).' });
  }

  const link = { fontFamily: w[700], color: '#0883F7' } as const;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: p.authCard }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ minHeight: height, paddingTop: 42 + insets.top, paddingHorizontal: 22, paddingBottom: 28 + insets.bottom }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/launch'))} accessibilityRole="link" style={s.back}>
          <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={x('ink3', '#8ea2c3')} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M19 12H5M11 18l-6-6 6-6" />
          </Svg>
          <Text style={{ fontFamily: w[700], fontSize: 13.12, color: x('ink3', '#8ea2c3') }}>All portals</Text>
        </Pressable>
        <PartnerBrand />

        <Text style={[s.h1, { color: p.ink }]}>{signup ? 'Create your account' : 'Welcome back'}</Text>
        <Text style={s.sub}>{signup ? 'Set up your partner account — it’s free.' : 'Sign in to your partner portal.'}</Text>

        <Lbl>Email</Lbl>
        <Field value={email} onChangeText={setEmail} placeholder="you@company.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" returnKeyType="next" />
        <Lbl>Password</Lbl>
        <View>
          <Field value={pass} onChangeText={setPass} placeholder="Password" secureTextEntry={!show} autoCapitalize="none" autoComplete={signup ? 'new-password' : 'current-password'} textContentType={signup ? 'newPassword' : 'password'} returnKeyType={signup ? 'next' : 'go'} onSubmitEditing={signup ? undefined : submit} style={{ paddingRight: 46 }} />
          <Pressable onPress={() => setShow((v) => !v)} accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'} hitSlop={8} style={s.eye}>
            <Icon name="eye" size={15} color={p.ink} />
          </Pressable>
        </View>

        {signup ? (
          <View>
            <Lbl>Your name</Lbl>
            <Field value={name} onChangeText={setName} placeholder="Your full name" autoComplete="name" textContentType="name" />
            <Lbl>What kind of partner are you?</Lbl>
            <TypeCards value={kind} onPick={setKind} />
          </View>
        ) : null}

        <Text accessibilityLiveRegion="polite" style={{ fontFamily: w[400], fontSize: 13.6, lineHeight: 21.08, minHeight: 13.6, marginTop: 10, color: msg?.ok ? '#16A34A' : '#DC2626' }}>{msg?.text ?? ''}</Text>
        <CpBtn size="lg" title={busy ? (signup ? 'Creating…' : 'Signing in…') : signup ? 'Create account' : 'Sign in'} onPress={submit} disabled={busy} style={{ marginTop: 18 }} />
        {signup ? (
          <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 18.72, color: '#64748B', marginTop: 10 }}>
            By creating an account you agree to LoadBoot’s{' '}
            <Text style={{ color: '#0883F7' }} onPress={() => Linking.openURL('https://loadboot.com/terms.html')}>
              Terms of Service
            </Text>{' '}
            and{' '}
            <Text style={{ color: '#0883F7' }} onPress={() => Linking.openURL('https://loadboot.com/privacy.html')}>
              Privacy Policy
            </Text>
            .
          </Text>
        ) : (
          <Text accessibilityRole="button" onPress={forgot} style={[link, { fontSize: 13.6, lineHeight: 20.4, paddingTop: 8, alignSelf: 'flex-start', opacity: sent ? 0.5 : 1 }]}>
            Forgot password?
          </Text>
        )}
        <Text style={s.toggle}>
          {signup ? 'Already have an account? ' : 'New partner? '}
          <Text style={link} onPress={() => setMode(!signup)}>
            {signup ? 'Sign in' : 'Create an account'}
          </Text>
        </Text>

        <View style={[s.staff, { borderTopColor: p.line }]}>
          <Text
            style={[link, { fontSize: 13.12, lineHeight: 20.34 }]}
            onPress={() => {
              rememberPortal('carrier');
              router.replace('/auth');
            }}>
            Are you a carrier? →
          </Text>
          <Text style={[link, { fontSize: 13.12, lineHeight: 20.34 }]} onPress={() => Linking.openURL('https://loadboot.com/app/command-center/')}>
            Staff? Command Center →
          </Text>
        </View>
        {ENV.isProduction ? null : <Text style={{ fontFamily: w[700], fontSize: 11, color: '#B45309', textAlign: 'center', marginTop: 14 }}>STAGING — TEST DATA</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: -4, marginBottom: 12, paddingVertical: 4, minHeight: 28.34 },
  h1: { fontFamily: w[700], fontSize: 24, lineHeight: 28.32, letterSpacing: -0.48, marginBottom: 2 },
  sub: { fontFamily: w[400], fontSize: 14.72, lineHeight: 22.82, color: '#64748B', marginBottom: 10 },
  eye: { position: 'absolute', right: 10, top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: 6, opacity: 0.6 },
  toggle: { fontFamily: w[400], fontSize: 13.76, lineHeight: 21.33, color: '#64748B', marginTop: 14 },
  staff: { marginTop: 20, paddingTop: 16, borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 },
});
