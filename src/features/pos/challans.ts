import type { ApiClient } from '@/api/client';

// Copied from apps/api/src/sales.controller.ts, the sales module's challan rules and the web's pages/sales.js.

export interface Challan {
  id: string;
  number: string;
  status: 'DISPATCHED' | 'DELIVERED' | 'RETURNED' | 'CANCELLED';
  dispatchedAt: string;
  vehicleNo?: string | null;
  driverName?: string | null;
  transporter?: string | null;
}
export interface BillChoice {
  id: string;
  number: string;
  status: string;
  customerName?: string | null;
}

export const fetchChallans = async (c: ApiClient, signal?: AbortSignal) =>
  (await c.get<{ items: Challan[] }>('/sales/challans', { signal })).items;
export const fetchFinalBills = async (c: ApiClient, signal?: AbortSignal) =>
  (await c.get<{ items: BillChoice[] }>('/sales/invoices', { query: { limit: 100 }, signal })).items.filter(
    (i) => i.status === 'FINALIZED',
  );
export const fetchGatePassHtml = (c: ApiClient, id: string) =>
  c.get<string>(`/sales/challans/${id}/print`, { as: 'text' });

export interface NewChallan {
  sourceId: string;
  vehicleNo: string;
  driverName: string;
  transporter: string;
  note: string;
}

/** A bill and a vehicle number are a must; empty boxes are not sent. Null while something required is missing. */
export function challanBody(f: NewChallan): Record<string, string> | null {
  if (!f.sourceId || !f.vehicleNo.trim() || f.vehicleNo.trim().length > 20) return null;
  const body: Record<string, string> = { sourceType: 'INVOICE' };
  for (const [key, v] of Object.entries(f)) if (v.trim() !== '') body[key] = v.trim();
  return body;
}

export const canDeliver = (c: Challan) => c.status === 'DISPATCHED';
export const canReturn = (c: Challan) => c.status === 'DISPATCHED' || c.status === 'DELIVERED';
/** The server wants 3 to 500 characters. */
export const reasonOk = (v: string) => v.trim().length >= 3 && v.trim().length <= 500;
