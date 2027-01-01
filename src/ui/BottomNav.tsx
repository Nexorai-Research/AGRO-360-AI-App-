import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors } from './theme';

const TABS = [
  { id: 'home', path: '/', icon: 'home' },
  { id: 'dashboard', path: '/overview', icon: 'stats-chart' },
  { id: 'items', path: '/items', icon: 'cube' },
  { id: 'menu', path: '/menu', icon: 'menu' },
] as const;

export const isTabPath = (path: string) => TABS.some((x) => x.path === path);

/** Home, Dashboard, Items and Menu. Hidden while the keyboard is up, so it never covers what is being typed. */
export function BottomNav() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  if (typing) return null;
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {TABS.map((tab) => {
        const on = pathname === tab.path;
        const color = on ? colors.brand : colors.muted;
        return (
          <Pressable
            key={tab.id}
            testID={`nav-${tab.id}`}
            accessibilityRole="button"
            accessibilityLabel={t(`shell.${tab.id}`)}
            accessibilityState={{ selected: on }}
            onPress={() => router.replace(tab.path as never)}
            style={s.btn}
          >
            <Ionicons name={on ? tab.icon : `${tab.icon}-outline`} size={23} color={color} />
            <Text style={[s.label, { color }, on && s.on]}>{t(`shell.${tab.id}`)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: '#fff', paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.line, elevation: 12 },
  btn: { flex: 1, alignItems: 'center', gap: 2, minHeight: 44 },
  label: { fontSize: 11, textTransform: 'uppercase' },
  on: { fontWeight: '700' },
});
