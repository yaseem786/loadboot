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
import { ActivityIndicator, Text, View } from 'react-native';

import { AuthProvider, useAuth } from '@/lib/auth';
import { brand, useTheme } from '@/theme/tokens';

export const unstable_settings = { initialRouteName: 'index' };

SplashScreen.preventAutoHideAsync();

function Routes({ fontsReady }: { fontsReady: boolean }) {
  const { loading, session, needsMfa } = useAuth();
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

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: c.bg }}>
        <ActivityIndicator size="large" color={brand.blue} />
        {slow ? (
          <Text style={{ color: c.text2, fontSize: 14, textAlign: 'center', paddingHorizontal: 32 }}>
            {`Starting…  fonts: ${fontsReady ? 'ok' : 'waiting'} · session: ${loading ? 'waiting' : 'ok'}`}
          </Text>
        ) : null}
      </View>
    );
  }

  const signedIn = !!session && !needsMfa;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="index" />
        <Stack.Screen name="gps-test" />
        <Stack.Screen name="trip-map" />
      </Stack.Protected>
      <Stack.Protected guard={!!session && needsMfa}>
        <Stack.Screen name="mfa" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="launch" />
        <Stack.Screen name="auth" />
      </Stack.Protected>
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
