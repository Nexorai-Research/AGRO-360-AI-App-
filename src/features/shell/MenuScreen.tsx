import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRoles } from '@/features/home/ModuleGrid';
import { colors, surface } from '@/ui/theme';
import { menuSections } from './menu';

export default function MenuScreen() {
  const { t } = useTranslation();
  const roles = useRoles();
  const [open, setOpen] = useState('');
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      {menuSections(roles).map((sec) => (
        <View key={sec.id} style={s.card}>
          <Text style={s.heading} accessibilityRole="header">
            {t(sec.title)}
          </Text>
          {sec.rows.map((r, n) => (
            <View key={r.id} style={n > 0 && s.line}>
              <Pressable
                testID={`menu-${r.id}`}
                accessibilityRole="button"
                accessibilityLabel={t(r.title)}
                accessibilityState={{ expanded: open === r.id }}
                onPress={() => setOpen(open === r.id ? '' : r.id)}
                style={s.row}
              >
                <Ionicons name={r.icon as never} size={22} color={colors.ink} />
                <Text style={s.title}>{t(r.title)}</Text>
                <Ionicons name={open === r.id ? 'chevron-up' : 'chevron-down'} size={20} color={colors.brand} />
              </Pressable>
              {open === r.id
                ? r.features.map((f) => (
                    <Pressable
                      key={f.key}
                      testID={`feature-${f.key}`}
                      accessibilityRole="button"
                      accessibilityLabel={t(`nav.${f.key}`)}
                      onPress={() => router.push(f.href as never)}
                      style={s.sub}
                    >
                      <Text style={s.subTxt}>{t(`nav.${f.key}`)}</Text>
                      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                    </Pressable>
                  ))
                : null}
            </View>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 12, gap: 12, paddingBottom: 24 },
  card: { ...surface.card, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 },
  heading: { fontSize: 16, fontWeight: '700', color: colors.ink, marginBottom: 4 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56 },
  title: { flex: 1, fontSize: 16, color: colors.ink },
  sub: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingLeft: 38 },
  subTxt: { flex: 1, fontSize: 15, color: colors.ink },
});
