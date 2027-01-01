import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { useImpersonation } from '@/auth/impersonation';
import { readLater } from './memory';

const asked = new Set<string>();

/**
 * Web parity (main.js, opensSetupFirst): a sign-in starts on the shop setup guide instead of Home while the shop has not made a bill yet,
 * unless the person put it off. Asked once per person each time the app runs; if the bills cannot be read, Home stays.
 */
export function useOpensSetupFirst() {
  const { me, client } = useAuth();
  const router = useRouter();
  const inside = useImpersonation() !== null;
  const userId = me?.userId;
  const may =
    !inside &&
    !!me?.permissions?.includes('sales.view') &&
    me.permissions.includes('org.company.manage');
  useEffect(() => {
    if (!may || !client || !userId || asked.has(userId)) return;
    asked.add(userId);
    void (async () => {
      if (await readLater(userId)) return;
      try {
        const bills = await client.get<{ items: unknown[] }>('/sales/invoices', { query: { limit: 1 } });
        if (Array.isArray(bills?.items) && bills.items.length === 0) router.push('/shop-setup' as never);
      } catch {
        /* Home opens as usual */
      }
    })();
  }, [may, client, userId, router]);
}
