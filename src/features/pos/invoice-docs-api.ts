import type { ApiClient } from '@/api/client';

// Copied from apps/api/src/sales.controller.ts, modules/sales/src/application/gst-documents.ts and the web's pages/sales.js.

export const fetchMemoHtml = (c: ApiClient, id: string) =>
  c.get<string>(`/sales/invoices/${id}/pesticide-memo`, { as: 'text' });
export const fetchEinvoice = (c: ApiClient, id: string) =>
  c.get<unknown>(`/sales/invoices/${id}/einvoice-json`);
export const fetchEway = (c: ApiClient, id: string, query: Record<string, string>) =>
  c.get<unknown>(`/sales/invoices/${id}/eway-json`, { query });

export const REF_FIELDS = ['irn', 'ackNo', 'ackDate', 'ewbNo', 'ewbDate', 'ewbValidUpto'] as const;
export type RefField = (typeof REF_FIELDS)[number];
export type RefForm = Record<RefField, string>;
export const fetchGstRefs = async (c: ApiClient, id: string) =>
  (await c.get<{ refs: Partial<Record<RefField, string | null>> | null }>(`/sales/invoices/${id}/gst-refs`))
    .refs;
export const saveGstRefs = (c: ApiClient, id: string, body: Partial<RefForm>, idempotencyKey: string) =>
  c.put<unknown>(`/sales/invoices/${id}/gst-refs`, { body, idempotencyKey });

export const safeName = (n: string) => n.replace(/[^A-Za-z0-9._-]/g, '_');

/** Only the filled boxes are sent: a pair left out keeps what was saved. */
export const cleanRefs = (f: RefForm): Partial<RefForm> =>
  Object.fromEntries(
    REF_FIELDS.map((k) => [k, f[k].trim()] as const).filter(([, v]) => v !== ''),
  ) as Partial<RefForm>;

const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** The server's rules: each group goes together (IRN with its acknowledgement, e-way bill number with its date). */
export function refErrors(f: RefForm): RefField[] {
  const v = cleanRefs(f);
  const bad: RefField[] = [];
  if (v.irn || v.ackNo || v.ackDate) {
    if (!/^[0-9a-fA-F]{64}$/.test(v.irn ?? '')) bad.push('irn');
    if (!/^\d{1,20}$/.test(v.ackNo ?? '')) bad.push('ackNo');
    if (!isDay(v.ackDate ?? '')) bad.push('ackDate');
  }
  if (v.ewbNo || v.ewbDate || v.ewbValidUpto) {
    if (!/^\d{12}$/.test(v.ewbNo ?? '')) bad.push('ewbNo');
    if (!isDay(v.ewbDate ?? '')) bad.push('ewbDate');
    if (v.ewbValidUpto && !isDay(v.ewbValidUpto)) bad.push('ewbValidUpto');
  }
  // nothing filled: there is nothing to save
  if (Object.keys(v).length === 0) bad.push('irn');
  return bad;
}

export interface EwayForm {
  distanceKm: string;
  vehicleNo: string;
  transporterId: string;
  transporterName: string;
}
export function ewayErrors(f: EwayForm): (keyof EwayForm)[] {
  const d = f.distanceKm.trim();
  return /^\d{1,4}$/.test(d) && Number(d) >= 1 && Number(d) <= 4000 ? [] : ['distanceKm'];
}
export const ewayQuery = (f: EwayForm): Record<string, string> =>
  Object.fromEntries(
    Object.entries(f)
      .map(([k, v]) => [k, v.trim()] as const)
      .filter(([, v]) => v !== ''),
  );
