import { View } from 'react-native';

import { Badge, Button, Card, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { ENV } from '@/lib/env';
import { space } from '@/theme/tokens';

export default function Home() {
  const { session } = useAuth();
  const meta = (session?.user.user_metadata ?? {}) as { name?: string; company?: string };
  const first = (meta.name || '').trim().split(/\s+/)[0];

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <T v="title">{first ? `Hi, ${first}` : 'Welcome'}</T>
        <T tone="muted">{meta.company || session?.user.email}</T>
      </View>

      <Card style={{ gap: space.md }}>
        <Badge label="STEP 1 · FOUNDATION" tone="info" />
        <T v="heading">The native app is running</T>
        <T tone="muted">
          Login, the LoadBoot look and the bottom tabs are in place. Your trip, map and documents come in the next
          step.
        </T>
      </Card>

      <Card style={{ gap: space.md }}>
        <T v="heading">Design system</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Badge label="ON TIME" tone="ok" />
          <Badge label="PENDING" tone="gold" />
          <Badge label="ACTION NEEDED" tone="warn" />
          <Badge label="EXPIRED" tone="danger" />
          <Badge label="DRAFT" tone="gray" />
        </View>
        <Button title="Main action" kind="action" />
        <Button title="Primary" />
        <Button title="Secondary" kind="secondary" />
        <Button title="Danger" kind="danger" />
      </Card>

      {ENV.isProduction ? null : (
        <T v="small" tone="faint">
          Connected to staging (test data only).
        </T>
      )}
    </Screen>
  );
}
