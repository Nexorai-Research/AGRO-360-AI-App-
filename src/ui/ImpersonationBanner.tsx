import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { useImpersonation } from '@/auth/impersonation';
import { Button } from './Button';
import { colors } from './theme';

/**
 * The bar on top of every screen while an admin is inside a user's account, with the way back. When an account is opened or left,
 * it also empties the query cache and goes to Home, so no screen keeps showing the other person's data.
 */
export function ImpersonationBanner() {
  const { t } = useTranslation();
  const { status, endImpersonation } = useAuth();
  const pass = useImpersonation();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const token = pass?.token ?? null;
  const seen = useRef(token);

  useEffect(() => {
    if (seen.current === token) return;
    seen.current = token;
    qc.clear();
    if (router.canDismiss()) router.dismissAll();
    router.replace('/');
  }, [token, qc]);

  // the pass has an end time: go back then, even when nothing is being asked of the server
  const until = pass?.expiresAt;
  useEffect(() => {
    if (!until) return;
    const timer = setTimeout(() => void endImpersonation(), Math.max(0, Date.parse(until) - Date.now()));
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [until]);

  if (!pass || status === 'signedOut') return null;
  return (
    <View style={[s.bar, { paddingTop: insets.top + 8 }]}>
      <Text style={s.text} accessibilityRole="alert">
        {t('wp47.banner', { name: pass.user.fullName })}
      </Text>
      <Button
        label={t('wp47.back')}
        disabled={busy}
        onPress={() => {
          setBusy(true);
          void endImpersonation().finally(() => setBusy(false));
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: '#ffe8a3', paddingHorizontal: 12, paddingBottom: 8, gap: 6 },
  text: { color: colors.ink, fontSize: 14, fontWeight: '700' },
});
