// A new carrier account's confirmation link (Sign in → "Create account" → the email) comes back here:
// `loadboot://confirm#access_token=…&type=signup`. The web portal signs in from such a link by itself and opens the
// app; this page does the same (sessionFromLink) and then opens the portal. An old or used link says so in Supabase's
// words with the way back to sign in.
import { useLinkingURL } from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { sessionFromLink, useAuth } from '@/lib/auth';
import { useCp, w } from '@/theme/cp';

const used = new Set<string>();

export default function Confirm() {
  const { p } = useCp();
  const url = useLinkingURL();
  const { session } = useAuth();
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!url || !/confirm/.test(url) || used.has(url)) return;
    used.add(url);
    sessionFromLink(url).then((e) => {
      if (e) setErr(e + ' If you already confirmed, just sign in. If not, sign in once — LoadBoot can send the confirmation again.');
    });
  }, [url]);

  // signed in (by this link, or already): the portal decides what comes next (MFA, driver, owner)
  const uid = session?.user.id;
  useEffect(() => {
    if (uid && !err) router.replace('/');
  }, [uid, err]);

  return (
    <View style={{ flex: 1, backgroundColor: p.authCard, alignItems: 'center', justifyContent: 'center', padding: 26 }}>
      {err ? (
        <>
          <Text style={{ fontFamily: w[400], fontSize: 13.6, lineHeight: 21.08, color: '#DC2626', textAlign: 'center' }}>{err}</Text>
          <CpBtn size="lg" title="Back to sign in" onPress={() => router.replace(session ? '/' : '/auth')} style={{ marginTop: 18 }} />
        </>
      ) : (
        <ActivityIndicator size="large" color="#0883F7" />
      )}
    </View>
  );
}
