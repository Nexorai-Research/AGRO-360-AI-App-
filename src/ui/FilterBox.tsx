import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors } from './theme';

/**
 * The filters of a list behind one "Filters" button, so the list itself comes first. The filters stay mounted while closed and keep what was
 * chosen; a dot on the button says one of them is in use.
 */
export function FilterBox({
  active,
  label,
  icon = 'options-outline',
  children,
}: {
  active?: boolean;
  label?: string;
  icon?: 'options-outline' | 'ellipsis-horizontal';
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const name = label ?? t('shell.filters');
  return (
    <View style={s.wrap}>
      <Pressable
        testID="filters-button"
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={[s.button, (open || active) && s.buttonOn]}
      >
        <Ionicons name={icon} size={18} color={colors.brand} />
        <Text style={s.text}>{name}</Text>
        {active ? <View style={s.dot} /> : null}
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.brand} />
      </Pressable>
      <View testID="filters-panel" style={open ? s.panel : s.closed}>
        {children}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 8 },
  button: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.edge,
    backgroundColor: colors.card,
  },
  buttonOn: { borderColor: colors.brand },
  text: { fontSize: 15, fontWeight: '600', color: colors.brand },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.cta },
  panel: { gap: 10, padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: colors.edge, backgroundColor: colors.card },
  closed: { display: 'none' },
});
