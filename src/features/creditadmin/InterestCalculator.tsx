import { useState } from 'react';
import { Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/Button';
import { formatINR } from '@/money';
import { searchCustomers } from '../collections/api';
import { useSal } from '../collections/sal-hook';
import { todayIST } from '../purchase/logic';
import { Chips, Field, k, Notice } from '../purchase/ui';
import { interestErrors } from './calc';

interface Result {
  customerName: string;
  lines: {
    receivableId: string;
    docNumber: string | null;
    days: number;
    outstanding: string;
    interest: string;
  }[];
  totals: { interest: string; outstanding: string };
}
type Basis = 'PER_YEAR' | 'PER_MONTH' | 'PER_DAY';

/** What interest would be on one customer's dues for any dates and rate. Nothing is posted or kept. */
export function InterestCalculator() {
  const { t } = useTranslation();
  const s = useSal();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(null);
  const [from, setFrom] = useState(() => `${todayIST().slice(0, 7)}-01`);
  const [to, setTo] = useState(() => todayIST());
  const [rate, setRate] = useState('');
  const [basis, setBasis] = useState<Basis>('PER_YEAR');
  const [graceDays, setGrace] = useState('');
  const [asked, setAsked] = useState<Record<string, string> | null>(null);
  const [tried, setTried] = useState(false);
  const bad = tried ? interestErrors({ from, to, rate, graceDays }) : [];

  const found = useQuery({
    queryKey: ['sal', s.userId, 'calc-find', term.trim()],
    queryFn: ({ signal }) => searchCustomers(s.client!, term.trim(), signal),
    enabled: open && s.ready && !customer && term.trim().length >= 2,
  });
  const result = useQuery({
    queryKey: ['sal', s.userId, 'calc', asked],
    queryFn: ({ signal }) => s.client!.get<Result>('/credit/interest-calculator', { query: asked!, signal }),
    enabled: open && s.ready && asked !== null,
    retry: false,
  });

  function work() {
    setTried(true);
    if (!customer || interestErrors({ from, to, rate, graceDays }).length > 0) return;
    setAsked({
      customerId: customer.id,
      from: from.trim(),
      to: to.trim(),
      rate: rate.trim(),
      basis,
      ...(graceDays.trim() ? { graceDays: graceDays.trim() } : {}),
    });
  }

  return (
    <View style={k.card}>
      <Button kind="ghost" label={t('wp46.interest')} onPress={() => setOpen((v) => !v)} />
      {open ? (
        <>
          <Field
            label={t('wp46.customer')}
            value={term}
            onChange={(v) => (setTerm(v), setCustomer(null), setAsked(null))}
          />
          {!customer
            ? (found.data ?? []).map((c) => (
                <Button
                  key={c.id}
                  kind="ghost"
                  label={c.name}
                  onPress={() => (setCustomer({ id: c.id, name: c.name }), setTerm(c.name))}
                />
              ))
            : null}
          <Field
            label={t('wp46.from')}
            value={from}
            onChange={setFrom}
            error={bad.includes('from') ? t('wp46.badDate') : null}
          />
          <Field
            label={t('wp46.to')}
            value={to}
            onChange={setTo}
            error={bad.includes('to') ? t('wp46.badTo') : null}
          />
          <Field
            label={t('wp46.rate')}
            value={rate}
            onChange={setRate}
            error={bad.includes('rate') ? t('wp46.badRate') : null}
          />
          <Chips
            options={(['PER_YEAR', 'PER_MONTH', 'PER_DAY'] as const).map((v) => ({
              value: v,
              label: t(`wp46.${v}`),
            }))}
            value={basis}
            onChange={(v) => setBasis(v as Basis)}
          />
          <Field
            label={t('wp46.grace')}
            value={graceDays}
            onChange={setGrace}
            error={bad.includes('graceDays') ? t('wp46.badGrace') : null}
          />
          {tried && !customer ? <Notice tone="error" text={t('wp46.pick')} /> : null}
          <Button label={t('wp46.work')} onPress={work} />
          {result.isError ? <Notice tone="error" text={t('wp46.failed')} /> : null}
          {result.data ? (
            <View>
              <Text style={k.h2}>{t('wp46.total', { amount: formatINR(result.data.totals.interest) })}</Text>
              <Text style={k.sub}>
                {t('wp46.due', { amount: formatINR(result.data.totals.outstanding) })}
              </Text>
              {result.data.lines.map((l) => (
                <Text key={l.receivableId} style={k.sub}>
                  {`${l.docNumber ?? '-'} · ${t('wp46.days', { days: l.days })} · ${formatINR(l.outstanding)} · ${formatINR(l.interest)}`}
                </Text>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
