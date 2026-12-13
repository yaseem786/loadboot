// "Set a new password" — the native copy of recoveryScreen() in app/carrier/app.js (:688).
// The reset email (Sign in → "Forgot password?") links back to loadboot://reset#access_token=…&type=recovery; this page
// signs in with that one-time session, asks for the new password twice and then opens the portal (web: boot()).
// The web draws this as the plain .cp-auth-card (30/26 px padding, the two fields touching), not the split sign-in page.
// An old or already used link comes back as #error=…: the page says so in Supabase's words and offers the way back.
import { Image } from 'expo-image';
import { useLinkingURL } from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CpBtn } from '@/components/cp';
import { portalNow } from '@/lib/agent-portal';
import { useAuth } from '@/lib/auth';
import { ENV } from '@/lib/env';
import { useCp, w } from '@/theme/cp';

import { Field } from './auth';

type InputRef = React.ComponentRef<typeof TextInput>;

// a link is used once, even if the screen is drawn again (its one-time token is spent by then)
const used = new Set<string>();

export default function Reset() {
  const { p, x, dark } = useCp();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const url = useLinkingURL();
  const { session, needsMfa, recovering, openRecovery, setNewPassword, endRecovery } = useAuth();

  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // 'wait' while the link signs in; 'bad' = the link cannot be used (the err line says why)
  const [phase, setPhase] = useState<'wait' | 'ready' | 'bad'>(recovering ? 'ready' : 'wait');
  const p2Ref = useRef<InputRef>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!url || !/reset/.test(url) || used.has(url)) return;
    used.add(url);
    started.current = true;
    openRecovery(url).then((e) => {
      if (e) {
        setErr(e);
        setPhase('bad');
      } else {
        setErr('');
        setPhase('ready');
      }
    });
  }, [url, openRecovery]);

  // opened without a link (or the link was already used on this screen): nothing to sign in with
  useEffect(() => {
    if (phase !== 'wait') return;
    const t = setTimeout(() => {
      if (started.current) return;
      if (recovering) return setPhase('ready');
      setErr('Open the reset link from your email again, or ask for a new one from Sign in → Forgot password?');
      setPhase('bad');
    }, 2500);
    return () => clearTimeout(t);
  }, [phase, recovering]);

  async function save() {
    if (p1.length < 8) return setErr('Password must be at least 8 characters.');
    if (p1 !== p2) return setErr('Passwords do not match.');
    setErr('');
    setBusy(true);
    const e = await setNewPassword(p1).catch((x: Error) => x.message);
    if (e) {
      setErr(e || 'Could not update password.');
      setBusy(false);
      return;
    }
    endRecovery();
    router.replace(needsMfa ? '/mfa' : '/');
  }

  function back() {
    endRecovery();
    router.replace(session ? (needsMfa ? '/mfa' : '/') : '/auth');
  }

  const field = { secureTextEntry: true, autoCapitalize: 'none', autoCorrect: false, autoComplete: 'new-password', textContentType: 'newPassword' } as const;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: p.authCard }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ minHeight: height, paddingTop: 30 + insets.top, paddingHorizontal: 26, paddingBottom: 28 + insets.bottom }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 4, marginBottom: 18 }}>
          <Image
            source={dark ? require('@/assets/images/logo-full-dark.png') : require('@/assets/images/logo-full.png')}
            style={{ height: 34, width: 155.4 }}
            contentFit="contain"
            accessibilityLabel="LoadBoot"
          />
          <Text style={{ fontFamily: w[600], fontSize: 12, lineHeight: 12, color: x('warn', '#FB923C'), marginTop: 7 }}>{portalNow() === 'agent' ? 'Dispatcher' : 'Carrier'}</Text>
        </View>
        <Text style={{ fontFamily: w[700], fontSize: 24, lineHeight: 28.32, letterSpacing: -0.48, marginBottom: 2, color: p.ink }}>Set a new password</Text>
        <Text style={{ fontFamily: w[400], fontSize: 14.72, lineHeight: 22.82, color: '#64748B', marginBottom: 16 }}>
          You followed a reset link — choose a new password for your account.
        </Text>

        {phase === 'bad' ? null : (
          <View>
            <Field {...field} value={p1} onChangeText={setP1} placeholder="New password (min 8 characters)" returnKeyType="next" onSubmitEditing={() => p2Ref.current?.focus()} editable={phase === 'ready'} />
            <Field {...field} innerRef={p2Ref} value={p2} onChangeText={setP2} placeholder="Repeat new password" returnKeyType="go" onSubmitEditing={save} editable={phase === 'ready'} />
          </View>
        )}
        <Text style={{ fontFamily: w[400], fontSize: 13.6, lineHeight: 21.08, minHeight: 13.6, marginTop: 10, color: '#DC2626' }}>{err}</Text>
        {phase === 'bad' ? (
          <CpBtn size="lg" title={session ? 'Back to LoadBoot' : 'Back to sign in'} onPress={back} style={{ marginTop: 18 }} />
        ) : (
          <CpBtn size="lg" title={busy ? 'Saving…' : phase === 'wait' ? 'Opening your link…' : 'Set new password'} onPress={save} disabled={busy || phase !== 'ready'} style={{ marginTop: 18 }} />
        )}
        {ENV.isProduction ? null : <Text style={{ fontFamily: w[700], fontSize: 11, color: '#B45309', textAlign: 'center', marginTop: 14 }}>STAGING — TEST DATA</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
