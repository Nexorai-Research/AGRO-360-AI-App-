import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { dec, formatINR } from '@/money';
import { Button } from '@/ui/Button';
import { k } from '../purchase/ui';
import { useSal } from './sal-hook';
import { todayIST } from './receipt';

export interface DueReminder {
  invoiceId: string;
  number: string;
  customerName?: string | null;
  mobile?: string | null;
  reminderDate: string;
  overdueDays: number;
  outstanding: string;
}

/** The web's popup in numbers: how many are due today, how many are late, and the total as a decimal string. */
export function dueSummary(items: DueReminder[]) {
  const late = items.filter((x) => x.overdueDays > 0).length;
  const total = items.reduce((a, x) => a.plus(x.outstanding), dec('0')).toFixed(2);
  return { count: items.length, today: items.length - late, late, total };
}

// "Hide for today" is kept while the app is open (the web keeps it in the browser).
const hidden = new Map<string, string>();

/** Credit bills whose reminder day has come, as a card on the bills and receipts screens. */
export function PaymentReminders() {
  const { t } = useTranslation();
  const s = useSal();
  const [open, setOpen] = useState(false);
  const [closed, setClosed] = useState(false);
  const allowed = s.can('sales.view') && s.can('customer.ledger.view');
  const q = useQuery({
    queryKey: ['sal', s.userId, 'reminders'],
    queryFn: async ({ signal }) =>
      (await s.client!.get<{ items: DueReminder[] }>('/sales/reminders', { signal })).items,
    enabled: s.ready && allowed,
    retry: false,
  });
  // a row without what is owed is not a reminder
  const items = q.data?.filter((x) => typeof x.invoiceId === 'string' && typeof x.outstanding === 'string');
  // a convenience: a failed load shows nothing, the screens show the dues anyway
  if (!allowed || closed || !items?.length || hidden.get(s.userId) === todayIST()) return null;
  const sum = dueSummary(items);

  return (
    <View style={k.card}>
      <Text style={k.name}>{t('wp52.due.title', { count: sum.count })}</Text>
      <Text style={k.sub}>
        {[
          sum.today ? t('wp52.due.today', { n: sum.today }) : null,
          sum.late ? t('wp52.due.late', { n: sum.late }) : null,
          t('wp52.due.total', { amount: formatINR(sum.total) }),
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <Button kind="ghost" label={t('wp52.due.view')} onPress={() => setOpen((v) => !v)} />
      <Button
        kind="ghost"
        label={t('wp52.due.hide')}
        onPress={() => (hidden.set(s.userId, todayIST()), setClosed(true))}
      />
      {open
        ? items.map((x) => (
            <View key={x.invoiceId}>
              <Text style={k.name}>
                {x.number} · {x.customerName ?? t('wp52.walkIn')} · {formatINR(x.outstanding)}
              </Text>
              <Text style={k.sub}>
                {x.reminderDate}
                {x.overdueDays > 0 ? ` · ${t('wp52.due.daysLate', { n: x.overdueDays })}` : ''}
              </Text>
              {s.can('receipt.create') ? (
                <Button
                  kind="ghost"
                  label={t('wp52.due.receive', { number: x.number })}
                  onPress={() => router.push('/collections/receipt-new')}
                />
              ) : null}
              <Button
                kind="ghost"
                label={t('wp52.due.bill', { number: x.number })}
                onPress={() => router.push({ pathname: '/invoices', params: { q: x.number } })}
              />
              {x.mobile ? (
                <Button
                  kind="ghost"
                  label={t('wp52.due.call', { number: x.number })}
                  onPress={() => void Linking.openURL(`tel:${x.mobile}`)}
                />
              ) : null}
            </View>
          ))
        : null}
    </View>
  );
}
