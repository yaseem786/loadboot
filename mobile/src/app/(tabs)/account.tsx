import { nativeApplicationVersion } from 'expo-application';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { ENV } from '@/lib/env';
import { space } from '@/theme/tokens';

export default function Account() {
  const { session, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const meta = (session?.user.user_metadata ?? {}) as { name?: string; company?: string };

  return (
    <Screen>
      <T v="title">Account</T>
      <Card style={{ gap: space.md }}>
        <Row label="Name" value={meta.name || '—'} />
        <Row label="Company" value={meta.company || '—'} />
        <Row label="Email" value={session?.user.email || '—'} />
      </Card>
      <Card style={{ gap: space.md }}>
        <Row label="App version" value={nativeApplicationVersion || '—'} />
        <Row label="Server" value={ENV.isProduction ? 'Live' : 'Staging (test data)'} />
      </Card>
      <Button
        title="Sign out"
        kind="secondary"
        loading={busy}
        onPress={async () => {
          setBusy(true);
          await signOut();
        }}
      />
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <T v="small" tone="faint">
        {label}
      </T>
      <T>{value}</T>
    </View>
  );
}
