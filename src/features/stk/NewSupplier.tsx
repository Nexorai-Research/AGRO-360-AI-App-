// A bill from a seller who is not in the supplier list (the web's askNewSupplier): filled in from the bill, all editable, added only
// on the press. The mobile number of the bill is kept as the supplier's contact.
import { useState } from 'react';
import { Text } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/errors';
import { useActionKey } from '@/ui/kit';
import {
  SUPPLIER_TYPES,
  createSupplier,
  emptySupplier,
  supplierBody,
  validateSupplier,
  type SupplierDraft,
  type SupplierErrors,
  type SupplierFull,
} from '../purchase/supplier-logic';
import { Btn, Card, Chips, Field, Notice, kit, useStk } from './kit';
import { useBulkError } from './bulk-error';
import type { Seller } from './new-items-logic';

export function NewSupplier({
  seller,
  onAdded,
  onCancel,
}: {
  seller: Seller;
  onAdded: (s: SupplierFull) => void;
  onCancel: () => void;
}) {
  const { t, client } = useStk();
  const qc = useQueryClient();
  const failText = useBulkError();
  const ak = useActionKey();
  const contactKey = useActionKey();
  const [d, setD] = useState<SupplierDraft>({
    ...emptySupplier,
    name: seller.name ?? '',
    gstin: seller.gstin ?? '',
    stateCode: seller.stateCode ?? '',
    address: seller.address ?? '',
    creditDays: String(seller.creditDays ?? 0),
  });
  const [mobile, setMobile] = useState(seller.mobile ?? '');
  const [errors, setErrors] = useState<SupplierErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [dup, setDup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [noMobile, setNoMobile] = useState<{ supplier: SupplierFull; why: string } | null>(null);
  const set = (k: keyof SupplierDraft, v: string) => {
    setD((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
    setFailure(null);
    setDup(false);
  };
  const err = (k: keyof SupplierDraft) => (errors[k] ? t(`supplierForm.v.${errors[k]}`) : null);

  async function add(confirmDuplicate: boolean) {
    if (busy) return;
    const e = validateSupplier(d);
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    const body = { ...supplierBody(d, null), ...(confirmDuplicate ? { confirmDuplicate: true } : {}) };
    setBusy(true);
    setFailure(null);
    let sup: SupplierFull;
    try {
      sup = await createSupplier(client!, body, ak.keyFor(JSON.stringify(body)));
      ak.reset();
    } catch (x) {
      if (x instanceof ApiError && x.code === 'DUPLICATE_WARNING') setDup(true);
      else setFailure(failText(x));
      setBusy(false);
      return;
    }
    void qc.invalidateQueries({ queryKey: ['stk'] });
    const phone = mobile.trim();
    if (phone) {
      try {
        await client!.post(`/procurement/suppliers/${encodeURIComponent(sup.id)}/contacts`, {
          body: { name: sup.name.slice(0, 100), phone, isPrimary: true },
          idempotencyKey: contactKey.keyFor(`${sup.id}|${phone}`),
        });
      } catch (x) {
        // the supplier exists: say that only the number was not kept, and go on when the person has read it
        setNoMobile({ supplier: sup, why: failText(x) });
        setBusy(false);
        return;
      }
    }
    setBusy(false);
    onAdded(sup);
  }

  if (noMobile)
    return (
      <Card>
        <Notice tone="warn" text={t('wp59.noMobile', { name: noMobile.supplier.name, why: noMobile.why })} />
        <Btn label={t('wp59.goOn')} onPress={() => onAdded(noMobile.supplier)} />
      </Card>
    );
  return (
    <Card>
      <Text style={kit.name}>{t('wp59.newSupplier')}</Text>
      <Text style={kit.sub}>{t('wp59.newSupplierHint')}</Text>
      <Field label={t('supplierForm.name')} value={d.name} onChange={(v) => set('name', v)} error={err('name')} />
      <Chips
        label={t('supplierForm.type')}
        options={SUPPLIER_TYPES.map((x) => ({ id: x as string, label: t(`supplierForm.types.${x}`) }))}
        value={d.type}
        onChange={(v) => set('type', v)}
      />
      <Field label="GSTIN" value={d.gstin} onChange={(v) => set('gstin', v)} error={err('gstin')} />
      <Field
        label={t('supplierForm.stateCode')}
        value={d.stateCode}
        onChange={(v) => set('stateCode', v)}
        keyboard="number-pad"
        error={err('stateCode')}
      />
      <Field
        label={t('supplierForm.address')}
        value={d.address}
        onChange={(v) => set('address', v)}
        error={err('address')}
      />
      <Field
        label={t('supplierForm.creditDays')}
        value={d.creditDays}
        onChange={(v) => set('creditDays', v)}
        keyboard="number-pad"
        error={err('creditDays')}
      />
      <Field
        label={t('supplierForm.creditLimit')}
        value={d.creditLimit}
        onChange={(v) => set('creditLimit', v)}
        keyboard="decimal-pad"
        error={err('creditLimit')}
      />
      <Field label={t('wp59.mobile')} value={mobile} onChange={setMobile} keyboard="phone-pad" />
      {failure ? <Notice tone="error" text={failure} /> : null}
      {dup ? (
        <>
          <Notice tone="warn" text={t('supplierForm.duplicate')} />
          <Btn label={t('supplierForm.saveAnyway')} disabled={busy} onPress={() => void add(true)} />
        </>
      ) : null}
      <Btn label={t('wp59.addSupplier')} disabled={busy} onPress={() => void add(false)} />
      <Btn kind="ghost" label={t('wp59.leaveOut')} disabled={busy} onPress={onCancel} />
    </Card>
  );
}
