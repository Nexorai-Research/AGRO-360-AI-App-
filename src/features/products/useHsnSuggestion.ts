import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthProvider';
import { pkey, suggestHsn } from './api';

/** The suggestion for what is typed now, asked 400 ms after the typing stops (web: pages/products.js). A failed call suggests nothing. */
export function useHsnSuggestion(name: string, categoryId: string, on: boolean) {
  const { me, client } = useAuth();
  const [asked, setAsked] = useState({ name: '', categoryId: '' });
  const typed = name.trim();
  useEffect(() => {
    const h = setTimeout(() => setAsked({ name: typed, categoryId }), 400);
    return () => clearTimeout(h);
  }, [typed, categoryId]);
  const q = useQuery({
    queryKey: pkey(me?.userId ?? '', 'hsn-suggest', `${asked.name}|${asked.categoryId}`),
    queryFn: ({ signal }) => suggestHsn(client!, asked.name, asked.categoryId, signal),
    enabled: on && client !== null && me !== null && (asked.name !== '' || asked.categoryId !== ''),
    retry: false,
    staleTime: 5 * 60_000,
  });
  return q.data ?? null;
}
