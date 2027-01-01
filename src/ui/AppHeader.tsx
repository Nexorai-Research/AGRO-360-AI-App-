import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '@/auth/AuthProvider';
import { fetchCompany } from '@/features/admin/api';
import { colors } from './theme';

/** Top of the four tab screens: the shop's name, the daily digest and settings. */
export function AppHeader({ top }: { top: number }) {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  // a login that may not read the company settings just sees "My shop"
  const company = useQuery({
    queryKey: ['shell', 'company', me?.userId ?? ''],
    queryFn: ({ signal }) => fetchCompany(client!, signal),
    enabled: client !== null && me !== null,
    staleTime: 10 * 60_000,
    retry: false,
  });
  const name = company.data?.tradeName ?? company.data?.legalName ?? t('shell.myShop');
  const button = (icon: 'notifications-outline' | 'settings-outline', label: string, href: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push(href as never)} style={s.btn}>
      <Ionicons name={icon} size={24} color={colors.muted} />
    </Pressable>
  );
  return (
    <View style={[s.bar, { paddingTop: top + 8 }]}>
      <View style={s.logo}>
        <Image source={require('../../assets/brand/agro360-mark.png')} style={s.mark} resizeMode="contain" accessibilityIgnoresInvertColors />
      </View>
      <Text style={s.name} numberOfLines={1} accessibilityRole="header">
        {name}
      </Text>
      {button('notifications-outline', t('shell.notifications'), '/ai-digest')}
      {button('settings-outline', t('shell.settings'), '/settings')}
    </View>
  );
}

/** Top of every other screen: one way back. The screen shows its own title. */
export function BackBar({ top }: { top: number }) {
  const { t } = useTranslation();
  return (
    <View style={[s.bar, { paddingTop: top }]}>
      <Pressable
        testID="nav-back"
        accessibilityRole="button"
        accessibilityLabel={t('shell.back')}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        style={s.btn}
      >
        <Ionicons name="arrow-back" size={24} color={colors.ink} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 6, backgroundColor: '#fff', elevation: 2 },
  logo: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: colors.edge, alignItems: 'center', justifyContent: 'center' },
  mark: { width: 22, height: 32 },
  name: { flex: 1, fontSize: 19, fontWeight: '700', color: colors.ink, marginLeft: 6 },
  btn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
