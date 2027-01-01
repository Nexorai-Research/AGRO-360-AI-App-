import { useState } from 'react';
import { View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { errorMessage, type ErrorMessage } from '@/api/errors';
import { Button } from '@/ui/Button';
import { ConfirmBox } from '@/ui/ConfirmBox';
import { Notice, kit, useActionKey } from '@/ui/kit';
import { PERM, updateProduct, type Product } from './api';

type Switch = 'blockSale' | 'unblockSale' | 'ban' | 'removeBan';
const BODY: Record<Switch, Record<string, boolean>> = {
  blockSale: { saleBlocked: true },
  unblockSale: { saleBlocked: false },
  ban: { banned: true },
  removeBan: { banned: false },
};

/** Ban and sale block from the product list, as on the web: confirmed first, then PATCH with the version. Not offered on an archived product. */
export function SellingSwitches({ p }: { p: Product }) {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const qc = useQueryClient();
  const key = useActionKey();
  const [ask, setAsk] = useState<Switch | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Switch | null>(null);
  const [failure, setFailure] = useState<ErrorMessage | null>(null);
  const may = me?.permissions === undefined || me.permissions.includes(PERM.regulated);
  if (!may || p.status === 'ARCHIVED') return null;

  async function apply(which: Switch) {
    if (busy || !client) return;
    setBusy(true);
    setFailure(null);
    try {
      await updateProduct(client, p, BODY[which], key.keyFor(`${p.id}|${p.version}|${which}`));
      key.reset();
      setAsk(null);
      setDone(which);
      await qc.invalidateQueries({ queryKey: ['products'] });
    } catch (e) {
      setFailure(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const button = (which: Switch) => (
    <Button
      kind="ghost"
      label={t(`wp57.product.${which}.confirm`)}
      a11yLabel={t(`wp57.product.${which}.button`, { name: p.name })}
      onPress={() => (setAsk(which), setDone(null), setFailure(null))}
    />
  );

  return (
    <>
      <View style={kit.row}>
        {button(p.saleBlocked ? 'unblockSale' : 'blockSale')}
        {button(p.banned ? 'removeBan' : 'ban')}
      </View>
      {done ? <Notice tone="ok" text={t(`wp57.product.${done}.done`)} /> : null}
      {failure ? (
        <Notice
          tone="error"
          text={t(failure.key, { ...failure.params, correlationId: failure.params.correlationId ?? '-' })}
        />
      ) : null}
      {ask ? (
        <ConfirmBox
          title={t(`wp57.product.${ask}.title`)}
          text={t(`wp57.product.${ask}.text`, { code: p.code, name: p.name })}
          confirm={t(`wp57.product.${ask}.confirm`)}
          cancel={t('wp57.cancel')}
          busy={busy}
          onConfirm={() => void apply(ask)}
          onCancel={() => setAsk(null)}
        />
      ) : null}
    </>
  );
}
