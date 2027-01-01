import type { ApiClient } from '@/api/client';
import { dec, type Amount } from '@/money';
import type { CustomerLite, InvoiceBody, InvoiceResult } from './api';
import type { Cart, CartLine } from './cart';

// Web parity phase 48. Copied from apps/api/src/sales.controller.ts, modules/sales/src/application/{bill-books,salesmen,documents,
// edit-invoice}.ts and apps/web/src/pages/sales.js (editBill, books).

export const SETTINGS_PERM = 'sales.settings.manage';
/** The server takes an edit reason of 5 to 460 characters. */
export const MIN_REASON = 5;

export interface Salesman {
  id: string;
  code: string;
  name: string;
  branchId: string | null;
}
export interface BillBook {
  id: string;
  branchId: string;
  code: string;
  name: string;
  fy: string;
  prefix: string;
  padding: number;
  nextNumber: number;
  issued: number;
  nextExample: string;
  status: 'ACTIVE' | 'INACTIVE';
  version: number;
}
export async function fetchSalesmen(c: ApiClient, signal?: AbortSignal): Promise<Salesman[]> {
  const r = await c.get<{ items: Salesman[] }>('/sales/salesmen', { signal });
  return r.items;
}
export async function fetchActiveBooks(c: ApiClient, branchId: string, signal?: AbortSignal) {
  const r = await c.get<{ items: BillBook[] }>('/sales/bill-books', {
    query: { branchId, active: 'true' },
    signal,
  });
  return r.items.filter((b) => b.branchId === branchId);
}

export interface BookForm {
  branchId: string;
  code: string;
  name: string;
  fy: string;
  prefix: string;
  padding: string;
  nextNumber: string;
  status: 'ACTIVE' | 'INACTIVE';
}
/** The financial year (April to March) a day belongs to, like "2026-27". */
export function fyOf(day: string): string {
  const year = Number(day.slice(0, 4));
  const start = Number(day.slice(5, 7)) >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}
export const newBookForm = (day: string, branchId = ''): BookForm => ({
  branchId,
  code: '',
  name: '',
  fy: fyOf(day),
  prefix: '',
  padding: '6',
  nextNumber: '1',
  status: 'ACTIVE',
});
export const bookForm = (b: BillBook): BookForm => ({
  branchId: b.branchId,
  code: b.code,
  name: b.name,
  fy: b.fy,
  prefix: b.prefix,
  padding: String(b.padding),
  nextNumber: String(b.nextNumber),
  status: b.status,
});

export type BookError = 'branchId' | 'code' | 'name' | 'fy' | 'prefix' | 'padding' | 'nextNumber' | 'tooLong';
const whole = (v: string, min: number, max: number) =>
  /^\d{1,9}$/.test(v.trim()) && Number(v) >= min && Number(v) <= max;
/** The server's checks, in its order. With numbers already issued only the name and status can change. */
export function bookError(f: BookForm, locked: boolean): BookError | null {
  if (!f.branchId) return 'branchId';
  if (!/^[A-Z0-9_]{1,20}$/.test(f.code.trim().toUpperCase())) return 'code';
  if (!f.name.trim() || f.name.trim().length > 60) return 'name';
  if (!/^\d{4}-\d{2}$/.test(f.fy.trim())) return 'fy';
  if (locked) return null;
  if (!/^[A-Za-z0-9/-]{1,14}$/.test(f.prefix.trim())) return 'prefix';
  if (!whole(f.padding, 1, 10)) return 'padding';
  if (!whole(f.nextNumber, 1, 999999999)) return 'nextNumber';
  return f.prefix.trim().length + Number(f.padding) > 16 ? 'tooLong' : null;
}
export const createBookBody = (f: BookForm) => ({
  branchId: f.branchId,
  code: f.code.trim().toUpperCase(),
  name: f.name.trim(),
  fy: f.fy.trim(),
  prefix: f.prefix.trim(),
  padding: Number(f.padding),
  nextNumber: Number(f.nextNumber),
});
export const updateBookBody = (f: BookForm, locked: boolean) => ({
  name: f.name.trim(),
  status: f.status,
  ...(locked
    ? {}
    : { prefix: f.prefix.trim(), padding: Number(f.padding), nextNumber: Number(f.nextNumber) }),
});

// ---- edit bill ----------------------------------------------------------------------------------------------------------------------
export interface BillToEdit {
  id: string;
  number: string;
  status: string;
  branchId: string;
  customerId: string | null;
  customerName: string | null;
  salesmanId?: string | null;
  freightAmount?: Amount;
  postageAmount?: Amount;
  lines: {
    skuId: string;
    skuCode: string;
    skuName: string;
    warehouseId: string;
    qty: string;
    unitPrice: Amount;
    discountAmount: Amount;
    crop?: string | null;
    targetPest?: string | null;
    dose?: string | null;
  }[];
  returns?: unknown[];
}

export async function loadBillToEdit(c: ApiClient, id: string) {
  const bill = await c.get<BillToEdit>(`/sales/invoices/${encodeURIComponent(id)}`);
  let customer: CustomerLite | null = null;
  if (bill.customerId) {
    customer = await c
      .get<CustomerLite>(`/customers/${bill.customerId}`)
      .catch(() => ({ id: bill.customerId!, name: bill.customerName ?? '-' }));
  }
  return { bill, customer };
}

const charge = (v: Amount | undefined) => (v && dec(v).gt(0) ? dec(v).toFixed(2) : '');

/**
 * The old bill on the counter, like the web: customer, lines with the price and discount they were billed at, transport, postage and
 * salesman. The bill book, rate type, reminder day and payment are chosen again.
 */
export function editCart(bill: BillToEdit, reason: string): Cart {
  const lines: CartLine[] = bill.lines.map((l) => {
    const price = dec(l.unitPrice).toString();
    return {
      skuId: l.skuId,
      code: l.skuCode,
      name: l.skuName,
      warehouseId: l.warehouseId,
      qty: dec(l.qty).toString(),
      unitPrice: price,
      billedPrice: price,
      discountPct: '',
      ...(dec(l.discountAmount).gt(0) ? { discountAmount: dec(l.discountAmount).toFixed(2) } : {}),
      ...(l.crop && l.targetPest && l.dose
        ? { crop: l.crop, targetPest: l.targetPest, dose: l.dose }
        : {}),
    };
  });
  return {
    branchId: bill.branchId,
    customerId: bill.customerId ?? '',
    billDiscountPct: '',
    lines,
    freight: charge(bill.freightAmount),
    postage: charge(bill.postageAmount),
    salesmanId: bill.salesmanId ?? '',
    editing: { id: bill.id, number: bill.number, reason },
  };
}

/** One transaction on the server: the old bill is cancelled and the new one issued, or neither. Online only. */
export const postEditBill = (
  c: ApiClient,
  id: string,
  body: InvoiceBody & { reason: string },
  idempotencyKey: string,
) =>
  c.post<{ cancelled: { invoiceId: string; number: string }; invoice: InvoiceResult }>(
    `/sales/invoices/${encodeURIComponent(id)}/edit`,
    { body, idempotencyKey },
  );
