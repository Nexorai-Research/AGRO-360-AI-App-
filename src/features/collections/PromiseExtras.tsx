import { useState } from 'react';
import { Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/Button';
import { todayIST } from '../purchase/logic';
import { formatINR } from '@/money';
import { Chips, Field, k, Notice, useActionKey } from '../purchase/ui';
import { useSal } from './sal-hook';
import { fetchPromiseReport, rescheduleErrors, reschedulePromise } from './promise-api';

/** "Reschedule" on a pending promise: a future date and the reason, with the date the person was looking at. */
export function RescheduleBox({ id, date }: { id: string; date: string }) {
  const { t } = useTranslation();
  const s = useSal();
  const key = useActionKey();
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState('');
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const bad = tried ? rescheduleErrors(next, reason, todayIST(), date) : [];

  function save() {
    setTried(true);
    if (rescheduleErrors(next, reason, todayIST(), date).length > 0) return;
    const body = { promiseDate: next.trim(), reason: reason.trim(), fromDate: date };
    void s.act(
      t('wp44.moved'),
      () => reschedulePromise(s.client!, id, body, key.keyFor(`${id}|${JSON.stringify(body)}`)),
      () => (key.reset(), setOpen(false), setNext(''), setReason(''), setTried(false)),
    );
  }

  return (
    <View>
      {s.msg ? <Notice tone="ok" text={s.msg} /> : null}
      {s.failure ? <Notice tone="error" text={s.failure} /> : null}
      <Button kind="ghost" label={t('wp44.reschedule')} onPress={() => setOpen((v) => !v)} />
      {open ? (
        <View>
          <Field
            label={t('wp44.newDate')}
            value={next}
            onChange={setNext}
            error={bad.includes('date') ? t('wp44.badDate') : null}
          />
          <Field
            label={t('wp44.reason')}
            value={reason}
            onChange={setReason}
            error={bad.includes('reason') ? t('wp44.badReason') : null}
          />
          <Button label={t('wp44.move')} disabled={s.busy} onPress={save} />
        </View>
      ) : null}
    </View>
  );
}

/** Promises kept, partly kept and broken, by customer or by the person who recorded them. Closed until opened. */
export function PromiseReport() {
  const { t } = useTranslation();
  const s = useSal();
  const [open, setOpen] = useState(false);
  const [by, setBy] = useState<'customer' | 'recorder'>('customer');
  const q = useQuery({
    queryKey: ['followup', s.userId, 'promise-report', by],
    queryFn: ({ signal }) => fetchPromiseReport(s.client!, { by }, signal),
    enabled: open && s.ready,
    retry: false,
  });
  return (
    <View style={k.card}>
      <Button kind="ghost" label={t('wp44.report')} onPress={() => setOpen((v) => !v)} />
      {open ? (
        <>
          <Chips
            options={[
              { value: 'customer', label: t('wp44.byCustomer') },
              { value: 'recorder', label: t('wp44.byStaff') },
            ]}
            value={by}
            onChange={(v) => setBy(v as 'customer' | 'recorder')}
          />
          {q.isError ? <Notice tone="error" text={t('wp44.reportFailed')} /> : null}
          {q.data && q.data.rows.length === 0 ? <Text style={k.sub}>{t('wp44.noRows')}</Text> : null}
          {(q.data?.rows ?? []).map((r) => (
            <View key={r.key}>
              <Text style={k.name}>{r.label}</Text>
              <Text style={k.sub}>
                {t('wp44.line', { kept: r.kept, partial: r.partial, broken: r.broken, pending: r.pending })}
                {r.keptRate === null ? '' : ` · ${t('wp44.rate', { rate: r.keptRate })}`}
                {` · ${t('wp44.promised', { amount: formatINR(r.judgedPromised) })}`}
              </Text>
            </View>
          ))}
        </>
      ) : null}
    </View>
  );
}
