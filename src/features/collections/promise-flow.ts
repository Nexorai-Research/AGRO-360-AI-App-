import type { ApiClient } from '@/api/client';
import { ApiError } from '@/api/errors';
import { dec } from '@/money';
import type { PromiseBody, PromiseRow } from './extras-api';

// Web parity 58: recording a promise asks before it replaces pending ones, like apps/web/src/promise-flows.js. The server decides
// what replaces what: the ids the person was shown go with the request, and it refuses (REPLACE_CHANGED) if the list changed.

export type PendingPromise = PromiseRow & { receivedLive?: string | null };

export async function recordPromise(d: {
  client: ApiClient;
  customerId: string;
  body: PromiseBody;
  /** Asks the person; false keeps the earlier promise and nothing is sent. */
  confirmReplace: (items: PendingPromise[]) => Promise<boolean>;
  /** The Idempotency-Key of this body: the same body gets the same key again. */
  keyFor: (body: PromiseBody) => string;
}): Promise<{ done: boolean; replaced: number }> {
  for (let attempt = 0; ; attempt++) {
    let pending: PendingPromise[] | null = null;
    try {
      const r = await d.client.get<{ items?: PendingPromise[] }>('/credit/promises', {
        query: { customerId: d.customerId, status: 'PENDING', limit: 100 },
      });
      pending = r?.items ?? [];
    } catch (e) {
      // someone who may not look at promises is shown nothing, and the server replaces as it always has
      if (!(e instanceof ApiError && e.status === 403)) throw e;
    }
    if (pending?.length && !(await d.confirmReplace(pending))) return { done: false, replaced: 0 };
    const body: PromiseBody = pending ? { ...d.body, replaces: pending.map((x) => x.id) } : d.body;
    try {
      await d.client.post(`/customers/${encodeURIComponent(d.customerId)}/promises`, {
        body,
        idempotencyKey: d.keyFor(body),
      });
      return { done: true, replaced: pending?.length ?? 0 };
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'REPLACE_CHANGED') || attempt >= 2) throw e;
    }
  }
}

/** What was already received for a pending promise, or null when nothing was. */
export function receivedSoFar(x: PendingPromise): string | null {
  const v = x.receivedLive ?? x.receivedAmount;
  return v && dec(v).gt(0) ? v : null;
}

/** "The customer promises to pay by this date", ticked at the counter: what to record once the bill is saved, or why nothing is. */
export function counterPromise(d: {
  creditAmount: string;
  reminderDate: string;
  billNumber: string;
  today: string;
}): { body: PromiseBody } | { why: 'nothingOwed' | 'noDate' | 'dateNotLater' } {
  if (!dec(d.creditAmount || '0').gt(0)) return { why: 'nothingOwed' };
  if (!d.reminderDate) return { why: 'noDate' };
  if (d.reminderDate <= d.today) return { why: 'dateNotLater' };
  return {
    body: {
      amount: String(d.creditAmount),
      promiseDate: d.reminderDate,
      note: `Promised at the counter, bill ${d.billNumber}`,
    },
  };
}
