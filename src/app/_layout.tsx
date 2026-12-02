import { router, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/lib/auth';
import { ThemeProvider, useTheme } from '@/lib/theme';

function InnerLayout() {
  const t = useTheme();
  const { ready, session } = useAuth();
  const segments = useSegments();

  useEffect(() => {
    if (!ready) return;
    const onLogin = String(segments[0]) === 'login';
    if (!session && !onLogin) {
      router.replace('/login' as never);
    } else if (session && onLogin) {
      router.replace('/(tabs)');
    }
  }, [ready, session, segments]);

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center' }}>
        <StatusBar style={t.mode === 'dark' ? 'light' : 'dark'} />
        <ActivityIndicator color={t.primary} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={t.mode === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="login" options={{ animation: 'fade' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <InnerLayout />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
