// "🔐 Two-factor check" — the native copy of renderMfaGate() in app/carrier/app.js (:9574).
// Shown when the session is aal1 but the account has a verified authenticator (Settings → Security). The web draws it as
// the plain .cp-auth-card (no logo, 30/26 px padding) with one big centred code field; same words, same error lines.
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CpBtn } from '@/components/cp';
import { useAuth } from '@/lib/auth';
import { ENV } from '@/lib/env';
import { useCp, w } from '@/theme/cp';

import { Field } from './auth';

type InputRef = React.ComponentRef<typeof TextInput>;

export default function Mfa() {
  const { p } = useCp();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { verifyMfa, signOut } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ref = useRef<InputRef>(null);

  async function submit() {
    if (code.trim().length < 6) return setErr('Enter the 6-digit code from your authenticator app.');
    setBusy(true);
    setErr('');
    const e = await verifyMfa(code).catch((x: Error) => x?.message || 'Wrong code — try again.');
    if (!e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      return; // needsMfa is now false: the layout opens the portal (web: boot())
    }
    setErr(e || 'Wrong code — try again.');
    setBusy(false);
    setCode('');
    ref.current?.focus();
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: p.authCard }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ minHeight: height, paddingTop: 30 + insets.top, paddingHorizontal: 26, paddingBottom: 28 + insets.bottom }}>
        <Text style={{ fontFamily: w[700], fontSize: 24, lineHeight: 28.32, letterSpacing: -0.48, marginTop: 6, marginBottom: 2, color: p.ink }}>🔐 Two-factor check</Text>
        <Text style={{ fontFamily: w[400], fontSize: 14.72, lineHeight: 22.82, color: '#64748B', marginBottom: 16 }}>
          This account is protected with 2FA. Enter the code from your authenticator app.
        </Text>
        <Field
          innerRef={ref}
          value={code}
          onChangeText={setCode}
          placeholder="6-digit code"
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
          autoFocus
          returnKeyType="go"
          onSubmitEditing={submit}
          editable={!busy}
          style={{ fontFamily: w[800], fontSize: 20.8, letterSpacing: 7.28, textAlign: 'center' }}
        />
        <Text style={{ fontFamily: w[400], fontSize: 13.6, lineHeight: 21.08, minHeight: 13.6, marginTop: 10, color: '#DC2626' }}>{err}</Text>
        <CpBtn size="lg" title={busy ? 'Verifying…' : 'Verify'} onPress={submit} disabled={busy} style={{ marginTop: 10 }} />
        <CpBtn ghost title="Use a different account" onPress={() => signOut()} style={{ marginTop: 10, alignSelf: 'stretch' }} />
        {ENV.isProduction ? null : <Text style={{ fontFamily: w[700], fontSize: 11, color: '#B45309', textAlign: 'center', marginTop: 14 }}>STAGING — TEST DATA</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
