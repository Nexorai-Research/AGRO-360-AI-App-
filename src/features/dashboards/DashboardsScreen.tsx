import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { ApiError, errorMessage } from '@/api/errors';
import { Button } from '@/ui/Button';
import { Card, Chips, kit } from '@/ui/kit';
import { colors, surface } from '@/ui/theme';
import { todayIST } from '../collections/receipt';
import { StateView } from '../stock/StateView';
import { DASHBOARDS } from './catalog';
import { makeCtx } from './ctx';
import { RankList } from './RankList';
import type { Target } from './types';

const go = (to: Target) => router.push(to as never);
const nowMs = () => Date.now();

function ErrorText({ error }: { error: unknown }) {
  const { t } = useTranslation();
  const e = errorMessage(error);
  return (
    <Text style={s.error} accessibilityRole="alert">
      {t(e.key, { ...e.params, correlationId: e.params.correlationId ?? '-' })}
    </Text>
  );
}

export default function DashboardsScreen() {
  const { t, i18n } = useTranslation();
  const { me, client } = useAuth();
  // permissions only hide; the server decides on every call. Unknown permissions (older /me) means: ask the server.
  const can = (p: string) => me?.permissions === undefined || me.permissions.includes(p);
  const allowed = DASHBOARDS.filter((d) => d.can(can));
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [picked, setPicked] = useState(typeof tab === 'string' ? tab : '');
  const current = allowed.find((d) => d.id === picked) ?? allowed[0];

  const q = useQuery({
    queryKey: ['wp55', me?.userId ?? '', current?.id ?? '', i18n.language],
    queryFn: ({ signal }) =>
      current!.load(
        makeCtx({
          client: client!,
          can,
          t: (key, params) => String(t(`wp55.d.${key}`, params as never)),
          today: todayIST(),
          now: nowMs(),
          signal,
        }),
      ),
    enabled: client !== null && me !== null && current !== undefined,
    staleTime: 60_000,
    retry: (n, e) => e instanceof ApiError && e.code === 'NETWORK' && n < 1,
  });

  if (!current) return <StateView state="denied" message={t('wp55.denied')} />;
  const d = q.data;
  return (
    <ScrollView contentContainerStyle={kit.page}>
      <Text style={kit.title}>{t('wp55.title')}</Text>
      <Chips
        label={t('wp55.pick')}
        options={allowed.map((x) => ({ id: x.id, label: t(`wp55.tab.${x.id}`) }))}
        value={current.id}
        onChange={setPicked}
      />
      {q.isPending && q.fetchStatus !== 'idle' ? <Text style={kit.sub}>{t('common.loading')}</Text> : null}
      {q.error && !d ? (
        <Card>
          <ErrorText error={q.error} />
          <Button label={t('common.retry')} onPress={() => void q.refetch()} />
        </Card>
      ) : null}
      {d ? (
        <>
          <View style={s.tiles}>
            {d.tiles.map((x) => (
              <Pressable
                key={x.label}
                accessibilityRole={x.to ? 'link' : 'text'}
                accessibilityLabel={`${x.label}: ${x.value}`}
                disabled={!x.to}
                onPress={() => go(x.to!)}
                style={s.tile}
              >
                <Text style={s.tileLabel}>{x.label}</Text>
                <Text style={[s.tileValue, x.tone && s[x.tone]]} adjustsFontSizeToFit numberOfLines={1}>
                  {x.value}
                </Text>
                {x.note ? <Text style={s.note}>{x.note}</Text> : null}
              </Pressable>
            ))}
          </View>
          {d.cards.map((c) => (
            <Card key={c.title}>
              <Text style={kit.name}>{c.title}</Text>
              {c.sub ? <Text style={kit.sub}>{c.sub}</Text> : null}
              {c.error ? (
                <ErrorText error={c.error} />
              ) : c.rows.length === 0 ? (
                <Text style={kit.sub}>{c.empty ?? t('wp55.none')}</Text>
              ) : (
                <RankList rows={c.rows} onOpen={go} />
              )}
              {c.to ? <Button kind="ghost" label={t('wp55.viewAll', { name: c.title })} onPress={() => go(c.to!)} /> : null}
            </Card>
          ))}
          <Button kind="ghost" label={t('wp55.refresh')} onPress={() => void q.refetch()} />
        </>
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { ...surface.card, flexBasis: '47%', flexGrow: 1, padding: 12, gap: 4, minHeight: 92 },
  tileLabel: { color: colors.muted, fontSize: 13 },
  tileValue: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  note: { color: colors.muted, fontSize: 12 },
  error: { color: colors.danger },
  ok: { color: colors.ok },
  warn: { color: colors.warn },
  bad: { color: colors.danger },
});
