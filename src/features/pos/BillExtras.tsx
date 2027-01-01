import { FilterBox } from '@/ui/FilterBox';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { Card, Chips, Field } from '@/ui/kit';
import { posKey, type RateType } from './api';
import { chargeOk, type Cart } from './cart';
import { fetchActiveBooks, fetchSalesmen } from './counter-api';

/** The bill's other choices, like the web counter: rate type, bill book, salesman, transport and postage. */
export default function BillExtras({
  cart,
  ready,
  onPatch,
}: {
  cart: Cart;
  ready: boolean;
  onPatch: (p: Partial<Cart>) => void;
}) {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const userId = me?.userId ?? '';
  const canView = me?.permissions === undefined || me.permissions.includes('sales.view');
  const [find, setFind] = useState('');

  const books = useQuery({
    queryKey: posKey(userId, 'billBooks', cart.branchId),
    queryFn: ({ signal }) => fetchActiveBooks(client!, cart.branchId, signal),
    enabled: ready && canView && !!cart.branchId,
    retry: false,
  });
  const salesmen = useQuery({
    queryKey: posKey(userId, 'salesmen'),
    queryFn: ({ signal }) => fetchSalesmen(client!, signal),
    enabled: ready && canView,
    staleTime: 5 * 60_000,
    retry: false,
  });
  // a book of another branch, or one switched off, is dropped; while the list cannot be read the choice stays
  const gone = !!cart.billBookId && !!books.data && !books.data.some((b) => b.id === cart.billBookId);
  useEffect(() => {
    if (gone) onPatch({ billBookId: '' });
  }, [gone, onPatch]);

  const people = salesmen.data ?? [];
  const q = find.trim().toLowerCase();
  const shown = people
    .filter((p) => p.id === cart.salesmanId || !q || `${p.code} ${p.name}`.toLowerCase().includes(q))
    .slice(0, 8);
  const bad = (v: string | undefined) => (chargeOk(v) ? null : t('wp48.badAmount'));

  return (
    <Card>
      <FilterBox label={t('shell.billOptions')} active={Boolean(cart.rateType || cart.billBookId || cart.salesmanId)}>
        <Chips<RateType | 'NORMAL'>
          label={t('wp48.rateType')}
          options={[
            { id: 'NORMAL', label: t('wp48.rate.normal') },
            { id: 'CREDIT', label: t('wp48.rate.credit') },
            { id: 'WHOLESALE', label: t('wp48.rate.wholesale') },
          ]}
          value={cart.rateType || 'NORMAL'}
          onChange={(v) => onPatch({ rateType: v === 'NORMAL' ? '' : v })}
        />
        {(books.data?.length ?? 0) > 0 ? (
          <Chips
            label={t('wp48.billBook')}
            options={[
              { id: 'NORMAL', label: t('wp48.normalSeries') },
              ...books.data!.map((b) => ({ id: b.id, label: `${b.name} (${b.nextExample})` })),
            ]}
            value={cart.billBookId || 'NORMAL'}
            onChange={(v) => onPatch({ billBookId: v === 'NORMAL' ? '' : v })}
          />
        ) : null}
        {people.length > 8 ? <Field label={t('wp48.findSalesman')} value={find} onChange={setFind} /> : null}
        {people.length > 0 || cart.salesmanId ? (
          <Chips
            label={t('wp48.salesman')}
            options={[
              { id: 'NONE', label: t('wp48.noSalesman') },
              ...shown.map((p) => ({ id: p.id, label: `${p.name} (${p.code})` })),
            ]}
            value={cart.salesmanId || 'NONE'}
            onChange={(v) => onPatch({ salesmanId: v === 'NONE' ? '' : v })}
          />
        ) : null}
      </FilterBox>
      <Field
        label={t('wp48.freight')}
        value={cart.freight ?? ''}
        onChange={(v) => onPatch({ freight: v })}
        keyboard="decimal-pad"
        error={bad(cart.freight)}
      />
      <Field
        label={t('wp48.postage')}
        value={cart.postage ?? ''}
        onChange={(v) => onPatch({ postage: v })}
        keyboard="decimal-pad"
        error={bad(cart.postage)}
      />
    </Card>
  );
}
