import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, usePathname, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClientProvider } from '@tanstack/react-query';
import { makeQueryClient } from '@/api/queryClient';
import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, isTabPath } from '@/ui/BottomNav';
import { AppHeader, BackBar } from '@/ui/AppHeader';
import { ImpersonationBanner } from '@/ui/ImpersonationBanner';
import { useImpersonation } from '@/auth/impersonation';
import { colors } from '@/ui/theme';
import { useTelemetry } from '@/telemetry/useTelemetry';
import { useOfflineSync } from '@/features/offline/useOfflineSync';
import { ScreenErrorFallback } from '@/ui/ScreenErrorBoundary';
import { installGlobalErrorHandling } from '@/errors/global';

const queryClient = makeQueryClient();
void initI18n(); // picks the saved language, else the phone language, else English
installGlobalErrorHandling(); // errors nothing else caught are recorded for support (src/errors/global.ts)

function Gate() {
  const { status } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  useOfflineSync(); // bills saved without network are sent when it is back (web parity 14)
  useTelemetry(); // usage reporting for the observability screens (web parity 13); off for platform operators and when switched off
  // The phone draws under the status bar (edge to edge). Login and the module pages paint their own top; every other screen gets a bar.
  const pathname = usePathname();
  const pass = useImpersonation(); // while another user's account is open, the banner takes the top gap
  const onLogin = segments[0] === 'login';
  // the farmer portal has its own sign-in: it needs no staff account
  const onPortal = segments[0] === 'portal';
  // Until the saved session is checked (and the redirect has happened) show a plain background, never a flash of the wrong screen.
  const covering =
    status === 'loading' || (status === 'signedOut' && !onLogin && !onPortal) || (status === 'signedIn' && onLogin);
  const framed = status === 'signedIn' && !onLogin && !onPortal && !covering;
  const ownTop = onLogin || onPortal || segments[0] === 'module';
  const top = pass ? 0 : insets.top;
  useEffect(() => {
    if (status === 'loading') return;
    if (status === 'signedOut' && !onLogin && !onPortal) router.replace('/login');
    if (status === 'signedIn' && onLogin) router.replace('/');
  }, [status, segments, router, onLogin, onPortal]);
  return (
    <View style={{ flex: 1 }}>
      <ImpersonationBanner />
      {framed && !ownTop ? isTabPath(pathname) ? <AppHeader top={top} /> : <BackBar top={top} /> : null}
      <View style={{ flex: 1 }}>
        {/* each screen has its own error boundary: one that breaks while drawing shows "could not be shown", the app keeps working */}
        <Stack screenOptions={{ headerShown: false }} unstable_screenErrorBoundary={ScreenErrorFallback} />
      </View>
      {covering ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} />
      ) : null}
      {framed ? <BottomNav /> : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <StatusBar style="dark" />
        <Gate />
      </AuthProvider>
    </QueryClientProvider>
  );
}
