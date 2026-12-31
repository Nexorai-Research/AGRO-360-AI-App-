import { useState } from 'react';
import { Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/Button';
import { todayIST } from '../purchase/logic';
import { formatINR } from '@/money';
import { Chips, Field, k, Notice, useActionKey } from '../purchase/ui';
import { useSal } from './sal-hook';
import { rangeError } from './extras-logic';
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

/** "Cancel" on a pending promise: the reason, and for an instalment whether the whole schedule goes. */
export function CancelBox({
  id,
  name,
  instalments,
  busy,
  onCancel,
}: {
  id: string;
  name: string;
  instalments: boolean;
  busy: boolean;
  onCancel: (body: { reason: string; scope: 'ROW' | 'SCHEDULE' }, key: string, done: () => void) => void;
}) {
  const { t } = useTranslation();
  const key = useActionKey();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [scope, setScope] = useState<'ROW' | 'SCHEDULE'>('ROW');
  const [tried, setTried] = useState(false);
  const why = reason.trim();
  const valid = why.length >= 3 && why.length <= 200;

  function save() {
    setTried(true);
    if (!valid) return;
    const body = { reason: why, scope };
    onCancel(body, key.keyFor(`cancel|${id}|${JSON.stringify(body)}`), () => (key.reset(), setOpen(false)));
  }

  return (
    <View>
      <Button
        kind="ghost"
        label={`${t('followup.cancelPromise')} ${name}`}
        onPress={() => setOpen((v) => !v)}
      />
      {open ? (
        <View>
          {instalments ? (
            <Chips
              options={[
                { value: 'ROW', label: t('wp53.thisOne') },
                { value: 'SCHEDULE', label: t('wp53.wholeSchedule') },
              ]}
              value={scope}
              onChange={(v) => setScope(v as 'ROW' | 'SCHEDULE')}
            />
          ) : null}
          <Field
            label={t('wp53.cancelReason')}
            value={reason}
            onChange={setReason}
            error={tried && !valid ? t('wp53.badReason') : null}
          />
          <Button label={t('wp53.confirmCancel')} disabled={busy} onPress={save} />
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
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const badRange = rangeError(from, to);
  const range = { ...(from.trim() ? { from: from.trim() } : {}), ...(to.trim() ? { to: to.trim() } : {}) };
  const q = useQuery({
    queryKey: ['followup', s.userId, 'promise-report', by, from.trim(), to.trim()],
    queryFn: ({ signal }) => fetchPromiseReport(s.client!, { by, ...range }, signal),
    enabled: open && s.ready && badRange === null,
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
          <Field label={t('wp53.from')} value={from} onChange={setFrom} placeholder="YYYY-MM-DD" />
          <Field
            label={t('wp53.to')}
            value={to}
            onChange={setTo}
            placeholder="YYYY-MM-DD"
            error={badRange ? t(badRange === 'order' ? 'wp53.badOrder' : 'wp53.badDate') : null}
          />
          {q.isError ? <Notice tone="error" text={t('wp44.reportFailed')} /> : null}
          {q.data && q.data.rows.length === 0 ? (
            <Text style={k.sub}>{t(from.trim() || to.trim() ? 'wp53.noRowsInDates' : 'wp44.noRows')}</Text>
          ) : null}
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
