// The web home's two ranked lists: customers who owe the most ("To collect") and the biggest stock lines by value on hand.
import { Text } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { ApiError, errorMessage } from '@/api/errors';
import { dec, formatINR } from '@/money';
import { Button } from '@/ui/Button';
import { Card, kit } from '@/ui/kit';
import { duesModel, ranked, type Receivables } from '../dashboards/models';
import { RankList } from '../dashboards/RankList';
import type { Row } from '../dashboards/types';

interface Valuation {
  rows?: { skuName: string; value: string; qty: string }[];
}

/** One product over all its branches, the five holding the most value. */
export function stockLines(v: Valuation, top = 5) {
  const rows = v.rows ?? [];
  return ranked(rows, (r) => r.skuName, (r) => r.value, top).map((x) => ({
    ...x,
    qty: rows.filter((r) => r.skuName === x.name).reduce((a, r) => a.plus(r.qty || '0'), dec(0)).toString(),
  }));
}

function Widget<T>({
  title,
  sub,
  path,
  enabled,
  empty,
  rows,
}: {
  title: string;
  sub: string;
  path: string;
  enabled: boolean;
  empty: string;
  rows: (d: T) => Row[];
}) {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const q = useQuery({
    queryKey: ['home', 'extra', me?.userId ?? '', path],
    queryFn: ({ signal }) => client!.get<T>(path, { signal }),
    enabled: enabled && client !== null && me !== null,
    staleTime: 60_000,
    retry: (n, e) => e instanceof ApiError && e.code === 'NETWORK' && n < 1,
  });
  if (!enabled) return null;
  const err = q.error ? errorMessage(q.error) : null;
  const list = q.data === undefined ? null : rows(q.data);
  return (
    <Card>
      <Text style={kit.name}>{title}</Text>
      <Text style={kit.sub}>{sub}</Text>
      {q.isPending && q.fetchStatus !== 'idle' ? <Text style={kit.sub}>{t('common.loading')}</Text> : null}
      {err && !list ? (
        <>
          <Text accessibilityRole="alert" style={kit.sub}>
            {t(err.key, { ...err.params, correlationId: err.params.correlationId ?? '-' })}
          </Text>
          <Button kind="ghost" label={t('common.retry')} onPress={() => void q.refetch()} />
        </>
      ) : null}
      {list && list.length === 0 ? <Text style={kit.sub}>{empty}</Text> : null}
      {list && list.length > 0 ? <RankList rows={list} onOpen={(to) => router.push(to as never)} /> : null}
    </Card>
  );
}

export default function HomeRank() {
  const { t } = useTranslation();
  const { me } = useAuth();
  const can = (p: string) => me?.permissions === undefined || me.permissions.includes(p);
  return (
    <>
      <Widget<Receivables>
        title={t('wp55.home.owe')}
        sub={t('wp55.home.oweSub')}
        path="/reports/receivables/aging"
        enabled={can('reports.receivables') && (can('sales.view') || can('customer.view'))}
        empty={t('wp55.home.oweEmpty')}
        rows={(d) =>
          duesModel(d, 8).debtors.map((x) => ({
            name: x.name,
            shown: formatINR(x.total),
            weight: x.total,
            note: dec(x.overdue).gt(0) ? t('wp55.home.overdue', { amount: formatINR(x.overdue) }) : undefined,
            to: x.customerId && can('customer.view') ? `/customers/${x.customerId}` : '/collections',
          }))
        }
      />
      <Widget<Valuation>
        title={t('wp55.home.stock')}
        sub={t('wp55.home.stockSub')}
        path="/inventory/valuation"
        enabled={can('inventory.value.view')}
        empty={t('wp55.home.stockEmpty')}
        rows={(d) =>
          stockLines(d).map((x) => ({
            name: x.name,
            shown: formatINR(x.total),
            weight: x.total,
            note: t('wp55.home.onHand', { qty: x.qty }),
            to: { pathname: '/stock', params: { q: x.name } },
          }))
        }
      />
    </>
  );
}
