// Single buttons the web has on a screen the app already had.
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/ui/Button';
import { ConfirmBox } from '@/ui/ConfirmBox';
import { Card, Notice, isNetwork, kit, useAction, useActionKey, useCan } from '../hr/kit';
import { shortDate } from '../hr/logic';
import { GAP_PERMS, allocateAdvance, evaluatePromises, fetchMovements } from './api';

/** Purchases > payments: set an unused advance off against the oldest unpaid bills. */
export function AllocateAdvance({ paymentId, amount }: { paymentId: string; amount: string }) {
  const { t } = useTranslation();
  const { client } = useAuth();
  const can = useCan();
  const qc = useQueryClient();
  const keys = useActionKey();
  const act = useAction(keys);
  const [ask, setAsk] = useState(false);
  if (!can(GAP_PERMS.allocate)) return null;
  return (
    <>
      {act.msg ? <Notice tone="ok" text={act.msg} /> : null}
      {act.failure ? <Notice tone="error" text={act.failure} /> : null}
      {ask ? (
        <ConfirmBox
          title={t('wp62.alloc.button')}
          text={t('wp62.alloc.confirm', { amount })}
          confirm={t('wp62.alloc.yes')}
          cancel={t('wp62.cancel')}
          busy={act.busy}
          onConfirm={() =>
            void act.run(
              () => allocateAdvance(client!, paymentId, keys.keyFor(paymentId)),
              t('wp62.alloc.done'),
              () => {
                setAsk(false);
                void qc.invalidateQueries();
              },
            )
          }
          onCancel={() => setAsk(false)}
        />
      ) : (
        <Button kind="ghost" label={t('wp62.alloc.button')} onPress={() => setAsk(true)} />
      )}
    </>
  );
}

/** Follow-up > promises: check which promises were kept, as on the web. */
export function EvaluatePromises() {
  const { t } = useTranslation();
  const { client } = useAuth();
  const can = useCan();
  const qc = useQueryClient();
  const keys = useActionKey();
  const act = useAction(keys);
  const [result, setResult] = useState<string | null>(null);
  if (!can(GAP_PERMS.evaluate)) return null;
  return (
    <>
      <Button
        kind="ghost"
        label={t('wp62.promises.check')}
        disabled={act.busy}
        onPress={() => {
          setResult(null);
          void act.run(
            async () => {
              const r = await evaluatePromises(client!, keys.keyFor('evaluate'));
              setResult(
                t('wp62.promises.result', { kept: r.kept, partial: r.partial, broken: r.broken, pending: r.pending }),
              );
              await qc.invalidateQueries({ queryKey: ['collections'] });
            },
            '',
          );
        }}
      />
      {result ? <Notice tone="ok" text={result} /> : null}
      {act.failure ? <Notice tone="error" text={act.failure} /> : null}
    </>
  );
}

/** Product page: the last stock movements of this product, loaded only when asked for. */
export function ProductHistory({ productId }: { productId: string }) {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const can = useCan();
  const [open, setOpen] = useState(false);
  const q = useQuery({
    queryKey: ['products', me?.userId ?? '', 'movements', productId],
    queryFn: ({ signal }) => fetchMovements(client!, productId, signal),
    enabled: open && client !== null,
    retry: (n, e) => isNetwork(e) && n < 1,
  });
  if (!can(GAP_PERMS.stock)) return null;
  return (
    <View style={{ gap: 8 }}>
      <Button kind="ghost" label={t(open ? 'wp62.history.hide' : 'wp62.history.show')} onPress={() => setOpen(!open)} />
      {open && q.isFetching ? <Text style={kit.sub}>{t('wp62.history.loading')}</Text> : null}
      {open && q.error ? <Notice tone="error" text={t('wp62.history.failed')} /> : null}
      {open && q.data && q.data.items.length === 0 ? <Text style={kit.sub}>{t('wp62.nothing')}</Text> : null}
      {open
        ? (q.data?.items ?? []).map((m) => (
            <Card key={m.id}>
              <Text style={kit.name}>{`${m.movementType} · ${m.qty}`}</Text>
              <Text style={kit.sub}>
                {[shortDate(m.businessDate), m.warehouseCode, m.batchNo].filter(Boolean).join(' · ')}
              </Text>
            </Card>
          ))
        : null}
    </View>
  );
}
