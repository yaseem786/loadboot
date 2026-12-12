// The signed-in Agent Portal (web: agentPortal() in app/carrier/app.js :1054). Built section by section from
// mobile/DISPATCHER-PORTAL-CHECKLIST.md; until section 1 (the shell) is built this shows who is signed in and a way out.
// Not released: nothing here goes out before the owner's batch release.
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CpBtn } from '@/components/cp';
import { useAuth } from '@/lib/auth';
import { useCp, w } from '@/theme/cp';

import { AgentGates } from './gates';

export default function AgentPortal() {
  const { p } = useCp();
  const insets = useSafeAreaInsets();
  const { session, signOut } = useAuth();
  const [leaving, setLeaving] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: p.authCard, paddingTop: 42 + insets.top, paddingHorizontal: 22 }}>
      <Text style={{ fontFamily: w[700], fontSize: 24, lineHeight: 28.32, color: p.ink }}>Agent Portal</Text>
      <Text style={{ fontFamily: w[400], fontSize: 14.72, lineHeight: 22.82, color: '#64748B', marginTop: 4 }}>{session?.user.email || ''}</Text>
      <CpBtn
        size="lg"
        title={leaving ? 'Signing out…' : 'Sign out'}
        disabled={leaving}
        onPress={() => {
          setLeaving(true);
          signOut();
        }}
        style={{ marginTop: 18 }}
      />
      {/* web boot :10141 — the portal draws first, then the hold check, then the phone gate */}
      <AgentGates />
    </View>
  );
}
