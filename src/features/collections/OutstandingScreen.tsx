import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import * as Print from 'expo-print';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { formatINR } from '@/money';
import { Button } from '@/ui/Button';
import { StateView } from '../stock/StateView';
import { Gate, retryNetworkOnce } from '../purchase/Gate';
import { Field, Notice, k } from '../purchase/ui';
import { useSal } from './sal-hook';
import { todayIST } from './receipt';
import {
  bothSides,
  groupByVillage,
  sidesPrintHtml,
  villagePrintHtml,
  type Payables,
  type Receivables,
} from './outstanding';

/** Money owed to the shop and by it, as on a day, with the village-wise list and the two-sides page to print. */
export default function OutstandingScreen() {
  const { t } = useTranslation();
  const s = useSal();
  const [day, setDay] = useState(todayIST());
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day));
  const mayReceive = s.can('customer.ledger.view');
  const mayPay = s.can('purchase.supplier.ledger.view');

  const rec = useQuery({
    queryKey: ['collections', s.userId, 'outstanding-rec', day],
    queryFn: ({ signal }) =>
      s.client!.get<Receivables>('/reports/receivables/aging', { query: { asOn: day }, signal }),
    enabled: s.ready && mayReceive && valid,
    retry: retryNetworkOnce,
  });
  const pay = useQuery({
    queryKey: ['collections', s.userId, 'outstanding-pay', day],
    queryFn: ({ signal }) =>
      s.client!.get<Payables>('/procurement/reports/payables-aging', { query: { asOf: day }, signal }),
    enabled: s.ready && mayPay && valid,
    retry: retryNetworkOnce,
  });

  if (!mayReceive) return <StateView state="denied" message={t('wp52.owed.denied')} />;

  const sides = rec.data ? bothSides(rec.data, pay.data ?? null) : null;
  const lines: [string, string][] = [];
  if (sides?.toReceive != null)
    lines.push([t('wp52.owed.toReceive', { n: sides.customers }), sides.toReceive]);
  if (sides?.toPay != null) lines.push([t('wp52.owed.toPay', { n: sides.suppliers }), sides.toPay]);
  if (sides?.net != null) lines.push([t('wp52.owed.net'), sides.net]);
  const asOn = t('wp52.owed.asOnDay', { day });

  return (
    <ScrollView contentContainerStyle={k.page} keyboardShouldPersistTaps="handled">
      <Text style={k.title}>{t('wp52.owed.title')}</Text>
      {s.failure ? <Notice tone="error" text={s.failure} /> : null}
      <Field label={t('wp52.owed.day')} value={day} onChange={setDay} />
      <Gate q={rec} ns="wp52.owed" emptyKey="wp52.owed.nothing" isEmpty={false}>
        {rec.data ? (
          <>
            <View style={k.card}>
              {lines.map(([label, v]) => (
                <Text key={label} style={k.name}>
                  {label}: {formatINR(v)}
                </Text>
              ))}
              {mayPay && pay.error ? <Text style={k.warn}>{t('wp52.owed.payFailed')}</Text> : null}
            </View>
            <Button
              label={t('wp52.owed.printVillage')}
              disabled={s.busy}
              onPress={() =>
                void s.act('', () =>
                  Print.printAsync({
                    html: villagePrintHtml(
                      {
                        title: t('wp52.owed.villageTitle'),
                        asOn,
                        noVillage: t('wp52.owed.noVillage'),
                        customer: t('wp52.owed.customer'),
                        amount: t('wp52.owed.amount'),
                        total: t('wp52.owed.total'),
                        grand: t('wp52.owed.grand'),
                        nothing: t('wp52.owed.nothing'),
                      },
                      groupByVillage(rec.data.rows),
                    ),
                  }),
                )
              }
            />
            <Button
              kind="ghost"
              label={t('wp52.owed.printSides')}
              disabled={s.busy || (mayPay && !pay.data)}
              onPress={() =>
                void s.act('', () =>
                  Print.printAsync({ html: sidesPrintHtml(t('wp52.owed.title'), asOn, lines) }),
                )
              }
            />
          </>
        ) : null}
      </Gate>
    </ScrollView>
  );
}
