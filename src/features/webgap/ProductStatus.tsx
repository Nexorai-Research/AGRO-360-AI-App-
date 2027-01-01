import { useState } from 'react';
import { View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { ApiError } from '@/api/errors';
import { Button } from '@/ui/Button';
import { FilterBox } from '@/ui/FilterBox';
import { Notice, kit, useActionKey } from '@/ui/kit';
import { useFailureText } from '../hr/kit';
import { PERM, setProductStatus, type Product } from '../products/api';

type Action = 'activate' | 'deactivate' | 'archive';

/** Deactivate, Archive and Activate from the product list's More menu, as on the web. */
export function ProductStatus({ p }: { p: Product }) {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const qc = useQueryClient();
  const keys = useActionKey();
  const failText = useFailureText();
  const [busy, setBusy] = useState(false);
  const [warn, setWarn] = useState<Action | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  if (me?.permissions !== undefined && !me.permissions.includes(PERM.update)) return null;

  async function change(action: Action, body: Record<string, unknown> = {}) {
    if (busy || !client) return;
    setBusy(true);
    setFailure(null);
    setMsg(null);
    try {
      await setProductStatus(client, p.id, action, body, keys.keyFor(`${p.id}|${action}|${JSON.stringify(body)}`));
      keys.reset();
      setWarn(null);
      setMsg(t(`products.done.${action}`));
      await qc.invalidateQueries({ queryKey: ['products'] });
    } catch (e) {
      // stock on hand: the server asks for a second, deliberate confirmation
      if (e instanceof ApiError && e.code === 'STOCK_ON_HAND_WARNING' && action !== 'activate') setWarn(action);
      else setFailure(failText(e));
    } finally {
      setBusy(false);
    }
  }
  const button = (a: Action) => (
    <Button kind="ghost" label={t(`products.${a}`)} disabled={busy} onPress={() => void change(a)} />
  );
  return (
    <>
      <FilterBox icon="ellipsis-horizontal" label={t('shell.moreActions')}>
        <View style={kit.row}>
          {p.status !== 'ACTIVE' ? button('activate') : button('deactivate')}
          {p.status !== 'ARCHIVED' ? button('archive') : null}
        </View>
      </FilterBox>
      {warn ? (
        <>
          <Notice tone="warn" text={t('products.stockWarning')} />
          <Button label={t('products.continue')} disabled={busy} onPress={() => void change(warn, { confirmStock: true })} />
        </>
      ) : null}
      {msg ? <Notice tone="ok" text={msg} /> : null}
      {failure ? <Notice tone="error" text={failure} /> : null}
    </>
  );
}
