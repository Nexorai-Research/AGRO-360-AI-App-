import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { errorMessage, type ErrorMessage } from '@/api/errors';
import { Button } from '@/ui/Button';
import { Field, Notice, kit, useActionKey } from '@/ui/kit';
import { Text } from 'react-native';
import { RowActions } from '../lists/RowActions';
import { PERM, cancelOrder, type OrderRow } from './api';
import { CANCELLABLE, validReason } from './logic';

/** The web's View / Edit / Delete of a purchase order row. Delete cancels the order with a reason; it stays on record. */
export function OrderRowActions({ o, onView }: { o: OrderRow; onView: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { me, client } = useAuth();
  const qc = useQueryClient();
  const key = useActionKey();
  const can = (p: string) => me?.permissions === undefined || me.permissions.includes(p);
  const [ask, setAsk] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failure, setFailure] = useState<ErrorMessage | null>(null);
  const name = o.number ?? `${o.supplierName} ${o.orderDate}`;

  async function remove() {
    if (busy || !client) return;
    setBusy(true);
    setFailure(null);
    try {
      await cancelOrder(client, o, reason.trim(), key.keyFor(`${o.id}|${o.version}|${reason.trim()}`));
      key.reset();
      setAsk(false);
      setReason('');
      setDone(true);
      void qc.invalidateQueries({ queryKey: ['purchase'] });
    } catch (e) {
      setFailure(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <RowActions
        name={name}
        view={onView}
        edit={
          o.status === 'DRAFT' && can(PERM.create)
            ? { run: () => router.push({ pathname: '/purchase/order-new', params: { edit: o.id } } as never) }
            : { why: t('wp57.order.noEdit') }
        }
        remove={
          CANCELLABLE.includes(o.status) && can(PERM.create)
            ? { run: () => (setAsk(true), setDone(false), setFailure(null)) }
            : { why: t('wp57.order.noDelete') }
        }
      />
      {done ? <Notice tone="ok" text={t('wp57.order.deleted')} /> : null}
      {failure ? (
        <Notice
          tone="error"
          text={t(failure.key, { ...failure.params, correlationId: failure.params.correlationId ?? '-' })}
        />
      ) : null}
      {ask ? (
        <>
          <Text style={kit.name}>{t('wp57.order.title', { name })}</Text>
          <Text style={kit.sub}>{t('wp57.order.intro')}</Text>
          <Field
            label={t('purchase.reason')}
            value={reason}
            onChange={setReason}
            error={reason !== '' && !validReason(reason) ? t('purchase.v.reason') : null}
          />
          <Button
            label={t('wp57.order.confirm')}
            disabled={busy || !validReason(reason)}
            onPress={() => void remove()}
          />
          <Button kind="ghost" label={t('wp57.cancel')} onPress={() => setAsk(false)} />
        </>
      ) : null}
    </>
  );
}
