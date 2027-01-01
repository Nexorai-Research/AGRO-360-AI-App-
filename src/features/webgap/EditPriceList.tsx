import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/ui/Button';
import { Card, Field, Notice, useAction, useActionKey } from '../hr/kit';
import { Missing, useFieldRules } from '../adm/fieldcfg';

/** Name and notes of a DRAFT price list, as on the web: PATCH with the version. */
export function EditPriceList({ x }: { x: { id: string; name: string; notes?: string | null; version: number } }) {
  const { t } = useTranslation();
  const { client } = useAuth();
  const qc = useQueryClient();
  const keys = useActionKey();
  const act = useAction(keys);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(x.name);
  const [notes, setNotes] = useState(x.notes ?? '');
  const fc = useFieldRules(open ? 'price_lists.edit' : null);
  const missing = fc.missing({ name, notes }, { name: t('stkPrice.name'), notes: t('wp62.notes') });
  if (!open) return <Button kind="ghost" label={t('wp62.editList')} onPress={() => setOpen(true)} />;

  function save() {
    const body = fc.strip({ name: name.trim(), notes: notes.trim() || null });
    void act.run(
      async () => {
        await client!.patch(`/price-lists/${x.id}`, {
          body,
          version: x.version,
          idempotencyKey: keys.keyFor(`${x.id}|${x.version}|${JSON.stringify(body)}`),
        });
        await qc.invalidateQueries({ queryKey: ['stk'] });
      },
      t('wp62.saved'),
    );
  }
  return (
    <Card>
      {fc.wrap('name', t('stkPrice.name'), (label) => (
        <Field label={label} value={name} onChange={setName} />
      ))}
      {fc.wrap('notes', t('wp62.notes'), (label) => (
        <Field label={label} value={notes} onChange={setNotes} />
      ))}
      <Missing names={missing} />
      {act.msg ? <Notice tone="ok" text={act.msg} /> : null}
      {act.failure ? <Notice tone="error" text={act.failure} /> : null}
      <Button label={t('wp62.save')} disabled={act.busy || !name.trim() || missing.length > 0} onPress={save} />
      <Button kind="ghost" label={t('wp62.cancel')} onPress={() => setOpen(false)} />
    </Card>
  );
}
