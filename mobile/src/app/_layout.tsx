import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/manrope';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { Opening } from '@/components/opening';
import { primePortal } from '@/lib/agent-portal';
import { AuthProvider, useAuth } from '@/lib/auth';
import { useTheme } from '@/theme/tokens';

export const unstable_settings = { anchor: 'index' };

SplashScreen.preventAutoHideAsync();
// which portal the signed-in route draws (carrier or agent), read before the opening screen ends
primePortal();

function Routes({ fontsReady }: { fontsReady: boolean }) {
  const { loading, session, needsMfa, recovering } = useAuth();
  const { c } = useTheme();
  const ready = fontsReady && !loading;

  // The native splash is taken down as soon as React can draw, so a slow start shows a
  // spinner (and, after a few seconds, what it is waiting for) instead of a blank screen.
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (ready) return;
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, [ready]);

  // The opening screen stays up long enough for its intro to play (the wordmark finishes
  // at about 1.25 s), even when the app is ready sooner.
  const [introDone, setIntroDone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setIntroDone(true), 1600);
    return () => clearTimeout(t);
  }, []);

  if (!ready || !introDone) {
    return (
      <Opening
        signedIn={!!session}
        fontsReady={fontsReady}
        note={slow && !ready ? `Starting…  fonts: ${fontsReady ? 'ok' : 'waiting'} · session: ${loading ? 'waiting' : 'ok'}` : null}
      />
    );
  }

  // While a reset link's one-time session is in use only "Set a new password" may show (web: boot() → recoveryScreen).
  const signedIn = !!session && !needsMfa && !recovering;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="index" />
        <Stack.Screen name="gps-test" />
        <Stack.Screen name="trip-map" />
        {/* the way back from QuickBooks (loadboot://qbo?code=…) — finishes the link with this app's sign-in */}
        <Stack.Screen name="qbo" />
      </Stack.Protected>
      <Stack.Protected guard={!!session && needsMfa && !recovering}>
        <Stack.Screen name="mfa" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="launch" />
        <Stack.Screen name="auth" />
        <Stack.Screen name="agent-auth" />
      </Stack.Protected>
      {/* the reset link (loadboot://reset#…) opens here whoever is signed in; it is never guarded */}
      <Stack.Screen name="reset" />
      {/* a new account's confirmation link (loadboot://confirm#access_token=…) signs in here, then opens the portal */}
      <Stack.Screen name="confirm" />
      {/* the driver invite link (loadboot://invite?t=…) and "Join now" open here, signed in or not */}
      <Stack.Screen name="invite" />
    </Stack>
  );
}

// The status-bar icons follow the app's own Light / Dark switch, not the phone's.
function Bar() {
  const { scheme } = useTheme();
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  // If the font files do not arrive, carry on with the phone's own font.
  const [fontsTimedOut, setFontsTimedOut] = useState(false);
  useEffect(() => {
    if (error) console.warn('[fonts] Manrope failed to load', error);
    const t = setTimeout(() => setFontsTimedOut(true), 6000);
    return () => clearTimeout(t);
  }, [error]);

  return (
    <AuthProvider>
      <Bar />
      <Routes fontsReady={loaded || !!error || fontsTimedOut} />
    </AuthProvider>
  );
}
