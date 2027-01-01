import { useState } from 'react';
import { Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { errorMessage, type ErrorMessage } from '@/api/errors';
import { dec, formatINR } from '@/money';
import { Button } from '@/ui/Button';
import { ConfirmBox } from '@/ui/ConfirmBox';
import { Field, Notice, kit, useActionKey } from '@/ui/kit';
import { StateView } from '../stock/StateView';
import { RowActions } from '../lists/RowActions';

interface GrnFull {
  status: string;
  supplierName: string;
  receiptDate: string;
  poNumber: string | null;
  challanNo?: string | null;
  value: string;
  notes?: string | null;
  lines: {
    id: string;
    skuCode: string;
    skuName?: string;
    receivedQty: string;
    acceptedQty: string;
    rejectedQty: string;
    batchNo: string | null;
    mfgDate?: string | null;
    expiryDate?: string | null;
  }[];
}
const plain = (v: string) => dec(v || '0').toString();

/**
 * The web's View / Edit / Delete of a goods receipt. Edit is never allowed. Delete discards a draft (POST :id/cancel) or reverses a posted
 * receipt with a reason (POST :id/reverse), each with its own permission.
 */
export function GrnActions({ g }: { g: { id: string; number: string | null; status: string } }) {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const qc = useQueryClient();
  const key = useActionKey();
  const can = (p: string) => me?.permissions === undefined || me.permissions.includes(p);
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [failure, setFailure] = useState<ErrorMessage | null>(null);
  const detail = useQuery({
    queryKey: ['purchase', 'grn', me?.userId ?? '', g.id],
    queryFn: ({ signal }) => client!.get<GrnFull>(`/procurement/goods-receipts/${g.id}`, { signal }),
    enabled: open && client !== null,
    retry: false,
  });

  const draft = g.status === 'DRAFT';
  const deletable =
    (draft && can('purchase.grn.create')) || (g.status === 'RECEIVED' && can('purchase.grn.reverse'));
  const name = g.number ?? t('wp57.draftReceipt');
  const fail = detail.error ? errorMessage(detail.error) : failure;

  async function remove() {
    if (busy || !client) return;
    setBusy(true);
    setFailure(null);
    const action = draft ? 'cancel' : 'reverse';
    const body = draft ? undefined : { reason: reason.trim() };
    try {
      await client.post(`/procurement/goods-receipts/${g.id}/${action}`, {
        body,
        idempotencyKey: key.keyFor(`${action}|${g.id}|${body?.reason ?? ''}`),
      });
      key.reset();
      setAsk(false);
      setReason('');
      setDone(t('wp57.grn.deleted'));
      void qc.invalidateQueries({ queryKey: ['purchase'] });
      void qc.invalidateQueries({ queryKey: ['stk'] });
    } catch (e) {
      setFailure(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const x = detail.data;
  return (
    <>
      <RowActions
        name={name}
        view={() => setOpen(!open)}
        edit={{ why: t('wp57.grn.noEdit') }}
        remove={
          deletable
            ? { run: () => (setAsk(true), setFailure(null), setDone(null)) }
            : { why: t(g.status === 'RECEIVED' ? 'wp57.grn.needReverse' : 'wp57.grn.noDelete') }
        }
      />
      {done ? <Notice tone="ok" text={done} /> : null}
      {fail ? (
        <Notice
          tone="error"
          text={t(fail.key, { ...fail.params, correlationId: fail.params.correlationId ?? '-' })}
        />
      ) : null}
      {open && detail.isFetching && !x ? <StateView state="loading" /> : null}
      {open && x ? (
        <View>
          <Text style={kit.sub}>
            {[x.supplierName, x.receiptDate, x.poNumber ?? t('wp57.grn.noOrder'), x.status].join(' · ')}
          </Text>
          {x.challanNo ? <Text style={kit.sub}>{t('wp57.grn.challan', { no: x.challanNo })}</Text> : null}
          <Text style={kit.sub}>{t('wp57.grn.value', { amount: formatINR(x.value) })}</Text>
          {x.notes ? <Text style={kit.sub}>{x.notes}</Text> : null}
          {x.lines.map((l) => (
            <Text key={l.id} style={kit.sub}>
              {[
                `${l.skuCode} ${l.skuName ?? ''}`.trim(),
                t('wp57.grn.qty', {
                  received: plain(l.receivedQty),
                  accepted: plain(l.acceptedQty),
                  rejected: plain(l.rejectedQty),
                }),
                l.batchNo,
                l.mfgDate,
                l.expiryDate,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          ))}
        </View>
      ) : null}
      {ask && draft ? (
        <ConfirmBox
          title={t('wp57.grn.draftTitle')}
          text={t('wp57.grn.draftText')}
          confirm={t('wp57.grn.confirm')}
          cancel={t('wp57.cancel')}
          busy={busy}
          onConfirm={() => void remove()}
          onCancel={() => setAsk(false)}
        />
      ) : null}
      {ask && !draft ? (
        <>
          <Field label={t('stkGrn.reason')} value={reason} onChange={setReason} />
          <Button
            label={t('stkGrn.reverseNow')}
            disabled={busy || reason.trim().length < 5}
            onPress={() => void remove()}
          />
          <Button kind="ghost" label={t('wp57.cancel')} onPress={() => setAsk(false)} />
        </>
      ) : null}
    </>
  );
}
