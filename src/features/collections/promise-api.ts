import type { ApiClient } from '@/api/client';

// Copied from modules/credit/src/application/collections.ts (reschedulePromise, promiseReport, listDebtors) and collections.controller.ts.

export interface PromiseReportRow {
  key: string;
  label: string;
  total: number;
  pending: number;
  kept: number;
  partial: number;
  broken: number;
  cancelled: number;
  keptRate: string | null;
  judgedPromised: string;
  judgedReceived: string | null;
}
export const fetchPromiseReport = (c: ApiClient, query: Record<string, string>, signal?: AbortSignal) =>
  c.get<{ rows: PromiseReportRow[]; totalLines: number }>('/credit/promises/report', { query, signal });

export const reschedulePromise = (
  c: ApiClient,
  id: string,
  body: { promiseDate: string; reason: string; fromDate: string },
  idempotencyKey: string,
) => c.post<unknown>(`/credit/promises/${id}/reschedule`, { body, idempotencyKey });

export interface Debtor {
  customerId: string;
  name: string;
  mobile: string | null;
  language: string;
  amount: string;
  items: number;
  nextDue: string | null;
}
export const fetchDebtors = async (c: ApiClient, signal?: AbortSignal) =>
  (await c.get<{ items: Debtor[] }>('/credit/reminders/debtors', { signal })).items;

export interface SendResult {
  queued: number;
  suppressed: number;
  skipped: number;
  providerConfigured?: boolean;
  delivery?: { sent?: number; failed?: number } | null;
}
export const sendReminders = (
  c: ApiClient,
  customerIds: string[],
  channel: 'WHATSAPP' | 'SMS',
  idempotencyKey: string,
) => c.post<SendResult>('/credit/reminders/send', { body: { customerIds, channel }, idempotencyKey });

export function rescheduleErrors(
  promiseDate: string,
  reason: string,
  today: string,
  fromDate: string,
): ('date' | 'reason')[] {
  const d = promiseDate.trim();
  const r = reason.trim();
  return [
    ...(/^\d{4}-\d{2}-\d{2}$/.test(d) && d > today && d !== fromDate ? [] : (['date'] as const)),
    ...(r.length >= 3 && r.length <= 200 ? [] : (['reason'] as const)),
  ];
}
