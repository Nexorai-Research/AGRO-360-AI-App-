import { dec } from '@/money';
import type { InvoiceBody, LineBody, ProductLite, RateType, TenderBody } from './api';

export interface CartLine {
  skuId: string;
  code: string;
  name: string;
  warehouseId: string;
  qty: string;
  /** Left blank = the server uses the price list. */
  unitPrice: string;
  /** The product's selling price when it was added; only for the estimate of a bill saved offline, never sent. */
  listPrice?: string | null;
  discountPct: string;
  /** Carried from a bill being edited; typing a percent replaces it. */
  discountAmount?: string;
  /** The price on the bill being edited (up to 4 decimals). It is accepted as it is; a typed price has at most 2. */
  billedPrice?: string;
  /** Crop protection capture (UC-129): all three are sent together, or none. */
  crop?: string;
  targetPest?: string;
  dose?: string;
  /** Batch picked by hand instead of FEFO (UC-069). A later batch than FEFO needs a reason. */
  batchId?: string;
  batchNo?: string;
  fefoOverrideReason?: string;
}

export interface Cart {
  branchId: string;
  customerId: string;
  billDiscountPct: string;
  lines: CartLine[];
  /** Transport and postage / courier charged on the bill (outside GST). */
  freight?: string;
  postage?: string;
  billBookId?: string;
  salesmanId?: string;
  /** Blank = the normal rate. */
  rateType?: RateType | '';
  /** Only sent with a finalized bill that leaves something on credit. */
  reminderDate?: string;
  /** Edit bill: saving cancels this bill and issues a new one in its place. */
  editing?: { id: string; number: string; reason: string } | null;
  /** Dealer sale (UC-136): needs a customer with a GSTIN and the sales.wholesale right; the server checks both. */
  wholesale?: boolean;
  /** UC-082: sell from stock reserved for a customer. Used up when the bill is finalized. */
  reservation?: CartReservation | null;
}
export interface CartReservation {
  id: string;
  number: string;
  skuId: string;
  warehouseId: string;
}
export interface ReservationLite {
  id: string;
  number: string;
  skuId: string;
  skuCode?: string | null;
  skuName?: string | null;
  warehouseId: string;
  branchId: string;
  qty: string;
  expiresAt: string;
  note?: string | null;
}
/** Like the web: only this branch's reservations that have not run out. */
export const usableReservations = (rows: ReservationLite[], branchId: string, now = Date.now()) =>
  rows.filter((x) => x.branchId === branchId && new Date(x.expiresAt).getTime() > now);
/** Puts the reserved product on the bill with the reserved quantity, unless that product and warehouse are already there. */
export function applyReservation(c: Cart, r: ReservationLite): Cart {
  const has = c.lines.some((l) => l.skuId === r.skuId && l.warehouseId === r.warehouseId);
  const lines = has
    ? c.lines
    : [
        ...c.lines,
        {
          skuId: r.skuId,
          code: r.skuCode ?? '',
          name: r.skuName ?? r.skuCode ?? r.skuId,
          warehouseId: r.warehouseId,
          qty: String(Number(r.qty)),
          unitPrice: '',
          discountPct: '',
        },
      ];
  return {
    ...c,
    lines,
    reservation: { id: r.id, number: r.number, skuId: r.skuId, warehouseId: r.warehouseId },
  };
}
/** The reservation still applies only while its product and warehouse are on the bill. */
export const reservationStillOn = (c: Cart) =>
  !!c.reservation &&
  c.lines.some((l) => l.skuId === c.reservation!.skuId && l.warehouseId === c.reservation!.warehouseId);

export const emptyCart: Cart = { branchId: '', customerId: '', billDiscountPct: '', lines: [] };

// Same rule as the money form: at most 3 decimals for a quantity, 2 for a price, more than zero, checked as strings.
const QTY_RE = /^\d+(\.\d{1,3})?$/;
const PRICE_RE = /^\d+(\.\d{1,2})?$/;
const PCT_RE = /^\d+(\.\d{1,2})?$/;

export type LineError = 'qty' | 'price' | 'discount' | 'crop';

export function lineError(l: CartLine): LineError | null {
  if (!QTY_RE.test(l.qty.trim()) || !dec(l.qty.trim()).gt(0)) return 'qty';
  if (l.unitPrice.trim() !== '' && l.unitPrice !== l.billedPrice && !PRICE_RE.test(l.unitPrice.trim()))
    return 'price';
  if (l.discountPct.trim() !== '') {
    if (!PCT_RE.test(l.discountPct.trim()) || dec(l.discountPct.trim()).gt(100)) return 'discount';
  }
  const cap = [l.crop, l.targetPest, l.dose].map((v) => (v ?? '').trim());
  if (cap.some((v) => v !== '') && cap.some((v) => v === '')) return 'crop';
  return null;
}

/** First line with a problem (index and kind), or null when the cart can be priced. */
export function firstCartError(c: Cart): { index: number; error: LineError } | null {
  for (let i = 0; i < c.lines.length; i++) {
    const e = lineError(c.lines[i]!);
    if (e) return { index: i, error: e };
  }
  return null;
}

// The server's rule for freight and postage: rupees and paise, 0 or more.
const CHARGE_RE = /^\d{1,10}(\.\d{1,2})?$/;
export const chargeOk = (v: string | undefined) => !v?.trim() || CHARGE_RE.test(v.trim());
const positive = (v: string | undefined) => !!v?.trim() && CHARGE_RE.test(v.trim()) && dec(v.trim()).gt(0);

/** What the customer does not pay now (goes on credit). Never below zero. */
export function creditLeft(total: string, tenders: TenderBody[]): string {
  const left = tenders.reduce((s, t) => s.minus(t.amount), dec(total));
  return left.gt(0) ? left.toFixed(2) : '0.00';
}

/** A reminder day is a real calendar day, not before the bill date. */
export function reminderOk(day: string, billDate: string): boolean {
  const d = new Date(`${day}T00:00:00Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    !Number.isNaN(d.getTime()) &&
    d.toISOString().slice(0, 10) === day &&
    day >= billDate
  );
}

/** The same product added twice adds to the same line, as at a counter. */
export function addProduct(c: Cart, p: ProductLite, warehouseId: string): Cart {
  const i = c.lines.findIndex((l) => l.skuId === p.id && l.warehouseId === warehouseId);
  if (i >= 0) {
    const lines = c.lines.slice();
    lines[i] = {
      ...lines[i]!,
      qty: dec(lines[i]!.qty || '0')
        .plus(1)
        .toString(),
    };
    return { ...c, lines };
  }
  const line: CartLine = {
    skuId: p.id,
    code: p.code,
    name: p.name,
    warehouseId,
    qty: '1',
    unitPrice: '',
    discountPct: '',
    listPrice: p.sellingPrice ?? p.mrp ?? null,
  };
  return { ...c, lines: [...c.lines, line] };
}

export function patchLine(c: Cart, index: number, patch: Partial<CartLine>): Cart {
  const lines = c.lines.slice();
  lines[index] = { ...lines[index]!, ...patch };
  return { ...c, lines };
}
export function removeLine(c: Cart, index: number): Cart {
  return { ...c, lines: c.lines.filter((_, i) => i !== index) };
}

/** Blank optional boxes are left out of the body. No tenant id is ever sent. */
export function toInvoiceBody(c: Cart, invoiceDate: string, tenders?: TenderBody[]): InvoiceBody {
  const lines: LineBody[] = c.lines.map((l) => ({
    skuId: l.skuId,
    warehouseId: l.warehouseId,
    qty: l.qty.trim(),
    ...(l.unitPrice.trim() ? { unitPrice: l.unitPrice.trim() } : {}),
    ...(l.discountPct.trim() ? { discountPct: l.discountPct.trim() } : {}),
    ...(l.discountAmount && !l.discountPct.trim() ? { discountAmount: l.discountAmount } : {}),
    ...(l.crop?.trim()
      ? { crop: l.crop.trim(), targetPest: (l.targetPest ?? '').trim(), dose: (l.dose ?? '').trim() }
      : {}),
    ...(l.batchId ? { batchId: l.batchId } : {}),
    ...(l.batchId && l.fefoOverrideReason?.trim() ? { fefoOverrideReason: l.fefoOverrideReason.trim() } : {}),
  }));
  const body: InvoiceBody = {
    branchId: c.branchId,
    invoiceDate,
    ...(c.customerId ? { customerId: c.customerId } : {}),
    ...(c.billDiscountPct.trim() ? { billDiscountPct: c.billDiscountPct.trim() } : {}),
    ...(c.wholesale && c.customerId ? { wholesale: true } : {}),
    ...(positive(c.freight) ? { freightAmount: c.freight!.trim() } : {}),
    ...(positive(c.postage) ? { postageAmount: c.postage!.trim() } : {}),
    ...(c.billBookId ? { billBookId: c.billBookId } : {}),
    ...(c.salesmanId ? { salesmanId: c.salesmanId } : {}),
    ...(c.rateType ? { rateType: c.rateType } : {}),
    lines,
  };
  if (tenders) body.tenders = tenders;
  // like the web: only on the bill that is finalized (not the preview); the server checks it is active, unexpired and matches a line
  if (tenders && reservationStillOn(c)) body.reservationId = c.reservation!.id;
  return body;
}

export type TenderInputs = Record<string, string>;

/**
 * Turns the amounts typed per mode into tenders. Blank or zero boxes are dropped. A reference goes only with a non-cash mode.
 * Cash may be more than the total (the rest is change); other modes are applied exactly.
 */
export function toTenders(inputs: TenderInputs, reference: string): TenderBody[] {
  const out: TenderBody[] = [];
  for (const [mode, raw] of Object.entries(inputs)) {
    const v = raw.trim();
    if (v === '' || !PRICE_RE.test(v) || !dec(v).gt(0)) continue;
    out.push({
      mode,
      amount: dec(v).toFixed(2),
      ...(mode !== 'CASH' && reference.trim() ? { reference: reference.trim() } : {}),
    });
  }
  return out;
}

export type PayCheck = 'ok' | 'none' | 'short';

/**
 * A walk-in sale must be paid in full. A registered customer may leave the rest on credit (the server checks the credit limit).
 * Money is compared as decimals.
 */
export function checkPayment(total: string, tenders: TenderBody[], hasCustomer: boolean): PayCheck {
  const paid = tenders.reduce((s, t) => s.plus(t.amount), dec(0));
  if (paid.lte(0) && !hasCustomer) return 'none';
  if (!hasCustomer && paid.lt(total)) return 'short';
  return 'ok';
}

/** Cash above what is still due is change. */
export function changeFor(total: string, tenders: TenderBody[]): string {
  const paid = tenders.reduce((s, t) => s.plus(t.amount), dec(0));
  const cash = tenders.filter((t) => t.mode === 'CASH').reduce((s, t) => s.plus(t.amount), dec(0));
  const over = paid.minus(total);
  if (over.lte(0)) return '0.00';
  return (over.gt(cash) ? cash : over).toFixed(2);
}

/**
 * One Idempotency-Key per bill. The same key is handed out again while the request body is unchanged (a retry after a lost answer
 * must never make a second invoice). If the cart or the payment changes, it is a new action and gets a new key.
 */
export function createKeyKeeper(newId: () => string) {
  let key: string | null = null;
  let fingerprint = '';
  return {
    keyFor(body: unknown): string {
      const fp = JSON.stringify(body);
      if (key === null || fp !== fingerprint) {
        key = newId();
        fingerprint = fp;
      }
      return key;
    },
    reset() {
      key = null;
      fingerprint = '';
    },
  };
}
