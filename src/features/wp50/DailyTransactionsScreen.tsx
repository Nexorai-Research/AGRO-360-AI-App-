import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { formatINR } from '@/money';
import { StateView } from '../stock/StateView';
import { todayIST } from '../collections/receipt';
import { Card, Field, Line, Notice, kit, useCan, useFailureText } from '../hr/kit';
import { validDay } from '../stk/kit';
import { ofDay, txAmount, txTotal, type TxDoc, type TxKind } from './logic';

const LIMIT = 500;
const SOURCES: { kind: TxKind; perm: string; path: string; dated: boolean }[] = [
  { kind: 'sale', perm: 'sales.view', path: '/sales/invoices', dated: true },
  { kind: 'purchase', perm: 'purchase.view', path: '/procurement/purchase-bills', dated: true },
  { kind: 'receipt', perm: 'customer.ledger.view', path: '/receipts', dated: false },
  { kind: 'payment', perm: 'purchase.view', path: '/procurement/supplier-payments', dated: false },
];

/** For one day: what was sold, bought, received and paid, and every one of those documents in one list. */
export default function DailyTransactionsScreen() {
  const { t } = useTranslation();
  const can = useCan();
  const [day, setDay] = useState(todayIST());
  if (!can('reports.sales')) return <StateView state="denied" message={t('wp50.denied')} />;
  const good = validDay(day) && day.trim() <= todayIST();
  return (
    <ScrollView contentContainerStyle={kit.page} keyboardShouldPersistTaps="handled">
      <Text style={kit.title} accessibilityRole="header">
        {t('wp50.tx.title')}
      </Text>
      <Field label={t('wp50.date')} value={day} onChange={setDay} placeholder="YYYY-MM-DD" />
      {good ? <Day day={day.trim()} /> : <Text style={kit.sub}>{t('wp50.tx.badDate')}</Text>}
    </ScrollView>
  );
}

function useSource(i: number, day: string) {
  const { me, client } = useAuth();
  const can = useCan();
  const s = SOURCES[i]!;
  const enabled = client !== null && me !== null && can(s.perm);
  const q = useQuery({
    queryKey: ['wp50', me?.userId ?? '', 'tx', s.kind, s.dated ? day : ''],
    queryFn: async ({ signal }) => {
      const r = await client!.get<{ items?: TxDoc[] } | TxDoc[]>(s.path, {
        query: s.dated ? { from: day, to: day, limit: LIMIT } : { limit: LIMIT },
        signal,
      });
      return Array.isArray(r) ? r : (r.items ?? []);
    },
    enabled,
    retry: false,
  });
  return { ...s, q, enabled, rows: q.data ? ofDay(s.kind, q.data, day) : null };
}

function Day({ day }: { day: string }) {
  const { t } = useTranslation();
  const failText = useFailureText();
  const all = [useSource(0, day), useSource(1, day), useSource(2, day), useSource(3, day)].filter((s) => s.enabled);
  const complete = all.every((s) => s.rows !== null);
  const history = all.flatMap((s) => (s.rows ?? []).map((x, n) => ({ kind: s.kind, x, n })));
  return (
    <>
      {all.map((s) => (
        <Card key={s.kind}>
          <Text style={kit.name}>{t(`wp50.tx.${s.kind}s`)}</Text>
          {s.q.isError ? <Notice tone="error" text={failText(s.q.error)} /> : null}
          {s.rows ? (
            <Line
              strong
              label={t('wp50.tx.documents', { count: s.rows.length })}
              value={formatINR(txTotal(s.kind, s.rows))}
            />
          ) : s.q.isPending ? (
            <Text style={kit.sub}>{t('wp50.loading')}</Text>
          ) : null}
          {(s.q.data?.length ?? 0) >= LIMIT ? <Notice tone="warn" text={t('wp50.tx.partial', { count: LIMIT })} /> : null}
        </Card>
      ))}
      <Text style={kit.name}>{t('wp50.tx.history')}</Text>
      {complete && history.length === 0 ? <Text style={kit.sub}>{t('wp50.tx.none')}</Text> : null}
      {history.map(({ kind, x, n }) => (
        <Card key={`${kind}-${x.id ?? n}`}>
          <Line
            label={`${t(`wp50.tx.${kind}`)} · ${x.number ?? x.supplierInvoiceNo ?? '-'}`}
            value={`${kind === 'sale' || kind === 'receipt' ? '+' : '−'} ${formatINR(txAmount(kind, x))}`}
          />
          <Text style={kit.sub}>
            {kind === 'sale'
              ? (x.customerName ?? t('wp50.tx.walkIn'))
              : kind === 'receipt'
                ? (x.customerName ?? t('wp50.tx.customerReceipt'))
                : (x.supplierName ?? '-')}
          </Text>
        </Card>
      ))}
    </>
  );
}
