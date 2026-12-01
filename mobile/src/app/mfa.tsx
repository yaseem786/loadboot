import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';

import { Button, Card, Input, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme/tokens';

export default function Mfa() {
  const { verifyMfa, signOut } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (code.trim().length < 6) {
      setError('Enter the 6-digit code.');
      return;
    }
    setBusy(true);
    setError(null);
    const message = await verifyMfa(code);
    setBusy(false);
    if (message) setError('That code did not work. Check the app and try again.');
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen edges={['top', 'bottom']}>
        <T v="title" style={{ marginTop: space.xxl }}>
          Enter your code
        </T>
        <T tone="muted">Open your authenticator app and type the 6-digit code for LoadBoot.</T>
        <Card style={{ gap: space.lg }}>
          <Input
            label="6-digit code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            autoFocus
            onSubmitEditing={submit}
            error={error}
          />
          <Button title="Continue" onPress={submit} loading={busy} />
          <Button title="Use a different account" kind="ghost" onPress={signOut} />
        </Card>
      </Screen>
    </KeyboardAvoidingView>
  );
}
