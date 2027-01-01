import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dec } from '@/money';
import { colors } from '@/ui/theme';
import type { Row, Target } from './types';

/** Rows with their figure and, where they have a size, a bar against the largest one (the web's ranked bars). */
export function RankList({ rows, onOpen }: { rows: Row[]; onOpen: (to: Target) => void }) {
  const max = rows.reduce((m, r) => (r.weight !== undefined && dec(r.weight).gt(m) ? dec(r.weight) : m), dec(0));
  return (
    <View style={s.list}>
      {rows.map((r, i) => {
        // layout only: the figure shown is the string in `shown`
        const pct = r.weight === undefined || max.isZero() ? null : dec(r.weight).div(max).times(100).toNumber();
        return (
          <Pressable
            key={`${i}-${r.name}`}
            accessibilityRole={r.to ? 'link' : 'text'}
            accessibilityLabel={`${r.name}: ${r.shown}`}
            disabled={!r.to}
            onPress={() => onOpen(r.to!)}
            style={[s.row, r.to ? s.tappable : null]}
          >
            <View style={s.line}>
              <Text style={s.name}>{r.name}</Text>
              <Text style={[s.value, r.tone && s[r.tone]]}>{r.shown}</Text>
            </View>
            {pct === null ? null : (
              <View style={s.track}>
                <View
                  style={[
                    s.fill,
                    r.tone === 'warn' && s.fillWarn,
                    r.tone === 'bad' && s.fillBad,
                    { width: `${Math.max(pct > 0 ? 2 : 0, pct)}%` },
                  ]}
                />
              </View>
            )}
            {r.note ? <Text style={s.note}>{r.note}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  list: { gap: 6 },
  row: { gap: 3, justifyContent: 'center' },
  tappable: { minHeight: 44 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  name: { color: colors.ink, flex: 1 },
  value: { color: colors.ink, fontWeight: '600' },
  track: { height: 8, backgroundColor: colors.brandSoft, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: colors.brand, borderRadius: 4 },
  fillWarn: { backgroundColor: colors.warn },
  fillBad: { backgroundColor: colors.danger },
  note: { color: colors.muted, fontSize: 12 },
  ok: { color: colors.ok },
  warn: { color: colors.warn },
  bad: { color: colors.danger },
});
