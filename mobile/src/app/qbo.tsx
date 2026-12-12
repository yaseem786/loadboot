// The way back from QuickBooks (bl_int_0644). Accounting → "Connect QuickBooks" opens Intuit in the browser; Intuit
// sends the person to loadboot.com/app/qbo.html, and for a link started here that page opens
// `loadboot://qbo?code=…&realmId=…&state=…`. The browser is not signed in — this app is — so the exchange is made
// here, with the app's own session, against the server this build talks to.
import { useLinkingURL } from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { ENV } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { qboChanged } from '@/screens/finance/books';
import { useCp, w } from '@/theme/cp';

const used = new Set<string>();

const param = (url: string, k: string) => {
  const m = new RegExp('[?&]' + k + '=([^&#]*)').exec(url);
  return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '';
};

export default function Qbo() {
  const { p } = useCp();
  const url = useLinkingURL();
  const [done, setDone] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!url || !/qbo/.test(url) || used.has(url)) return;
    used.add(url);
    (async () => {
      try {
        const code = param(url, 'code');
        const realmId = param(url, 'realmId');
        if (!code || !realmId) throw new Error(param(url, 'error') === 'access_denied' ? 'QuickBooks was not connected — you chose not to allow it.' : 'QuickBooks did not send a code — try connecting again.');
        const { data } = await supabase.auth.getSession();
        const r = await fetch(ENV.supabaseUrl + '/functions/v1/qbo-exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: ENV.supabaseKey, Authorization: 'Bearer ' + (data.session?.access_token || '') },
          body: JSON.stringify({ code, realmId, state: param(url, 'state'), redirect: 'https://loadboot.com/app/qbo.html' }),
        });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || 'Connection failed.');
        qboChanged();
        setDone({ ok: true, text: '✓ QuickBooks connected' + (j.company ? ' — ' + j.company : '') });
      } catch (e) {
        setDone({ ok: false, text: String((e && (e as Error).message) || 'Something went wrong — try again from Accounting.') });
      }
    })();
  }, [url]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <View style={{ flex: 1, backgroundColor: p.authCard, alignItems: 'center', justifyContent: 'center', padding: 26 }}>
      {done ? (
        <>
          <Text style={{ fontFamily: w[700], fontSize: 17, lineHeight: 25, color: done.ok ? '#16A34A' : '#DC2626', textAlign: 'center' }}>{done.text}</Text>
          <CpBtn size="lg" title="Back to LoadBoot" onPress={back} style={{ marginTop: 18 }} />
        </>
      ) : (
        <>
          <ActivityIndicator size="large" color="#0883F7" />
          <Text style={{ fontFamily: w[400], fontSize: 13.6, lineHeight: 21, color: '#64748B', textAlign: 'center', marginTop: 14 }}>Connecting QuickBooks…</Text>
        </>
      )}
    </View>
  );
}
