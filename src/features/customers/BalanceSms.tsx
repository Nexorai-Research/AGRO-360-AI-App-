import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/Button';
import { ConfirmBox } from '@/ui/ConfirmBox';
import { dec, formatINR } from '@/money';
import { Notice, useActionKey } from '../purchase/ui';
import { useSal } from '../collections/sal-hook';

interface SmsReply {
  message: { status: string; reason?: string | null };
}

/** The web's "SMS balance": asks first, then POST /customers/:id/ledger-sms. Consent, opt-out and language are the server's job. */
export function BalanceSms({ customerId, due }: { customerId: string; due: string }) {
  const { t } = useTranslation();
  const s = useSal();
  const key = useActionKey();
  const [ask, setAsk] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  if (!dec(due).gt(0)) return null;

  function send() {
    void s.act(
      '',
      async () => {
        const r = await s.client!.post<SmsReply>(`/customers/${customerId}/ledger-sms`, {
          body: {},
          idempotencyKey: key.keyFor(`${customerId}|${due}`),
        });
        const queued = r.message.status === 'QUEUED';
        setNote({
          ok: queued,
          text: queued
            ? t('wp41.smsQueued')
            : t('wp41.smsBlocked', { reason: r.message.reason ?? r.message.status }),
        });
      },
      () => (key.reset(), setAsk(false)),
    );
  }

  return (
    <View>
      {note ? <Notice tone={note.ok ? 'ok' : 'error'} text={note.text} /> : null}
      {s.failure ? <Notice tone="error" text={s.failure} /> : null}
      <Button kind="ghost" label={t('wp41.sms')} onPress={() => (setNote(null), setAsk(true))} />
      {ask ? (
        <ConfirmBox
          title={t('wp41.sms')}
          text={t('wp41.smsAsk', { amount: formatINR(due) })}
          confirm={t('wp41.smsSend')}
          cancel={t('wp41.smsCancel')}
          busy={s.busy}
          onConfirm={send}
          onCancel={() => setAsk(false)}
        />
      ) : null}
    </View>
  );
}
