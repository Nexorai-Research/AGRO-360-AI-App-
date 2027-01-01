import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { Chips } from '../hr/kit';

/** "Cost centre" choice on money forms, as on the web. Draws nothing when the shop has no cost centre. */
export function CostCentrePicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const q = useQuery({
    queryKey: ['webgap', me?.userId ?? '', 'cost-centres'],
    queryFn: ({ signal }) =>
      client!.get<{ items: { id: string; code: string; name: string; active: boolean }[] }>(
        '/finance/cost-centres',
        { signal },
      ),
    enabled: client !== null && me !== null,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const list = (q.data?.items ?? []).filter((c) => c.active || c.id === value);
  if (list.length === 0) return null;
  return (
    <Chips
      label={t('wp64.costCentre')}
      options={[{ id: '', label: t('wp64.none') }, ...list.map((c) => ({ id: c.id, label: c.name }))]}
      value={value}
      onChange={onChange}
    />
  );
}
