import { Image } from 'expo-image';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { Badge, Button, Card, Input, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { ENV } from '@/lib/env';
import { space, useTheme } from '@/theme/tokens';

export default function SignIn() {
  const { signIn } = useAuth();
  const { scheme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    const message = await signIn(email, password);
    setBusy(false);
    if (message) setError(/invalid login/i.test(message) ? 'That email or password is not right.' : message);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen edges={['top', 'bottom']}>
        <View style={{ gap: space.md, marginTop: space.xxl }}>
          <Image
            source={
              scheme === 'dark'
                ? require('@/assets/images/logo-full-dark.png')
                : require('@/assets/images/logo-full.png')
            }
            style={{ width: 174, height: 38 }}
            contentFit="contain"
            accessibilityLabel="LoadBoot"
          />
          {ENV.isProduction ? null : <Badge label="STAGING — TEST DATA" tone="gold" />}
          <T v="title">Sign in</T>
          <T tone="muted">Use the same email and password as the LoadBoot website.</T>
        </View>

        <Card style={{ gap: space.lg }}>
          <Input
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            textContentType="username"
            returnKeyType="next"
          />
          <Input
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={submit}
            error={error}
          />
          <Button title="Sign in" onPress={submit} loading={busy} />
        </Card>
      </Screen>
    </KeyboardAvoidingView>
  );
}
