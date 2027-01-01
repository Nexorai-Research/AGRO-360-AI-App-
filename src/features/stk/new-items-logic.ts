// The sums and guesses of "the items of the bill that are not products yet", copied from the web's bulk-new-products-model.js and
// purchase.js (offerNewProducts). Money stays a string; the server decides everything.
import { dec } from '@/money';
import type { Row } from './bulk-logic';

/**
 * The selling price for a margin over the bill's rate, as whole rupees rounded up (paise are kept under 10 rupees). `withTax`: the
 * shop's selling prices already hold the GST. '' when there is no rate or the margin is not a number of 0 or more.
 */
export function priceFromMargin(rate: string, gstPct: string, margin: string, withTax: boolean): string {
  const number = /^\d{1,12}(\.\d{1,6})?$/;
  if (!number.test(rate.trim()) || !number.test(margin.trim()) || !dec(rate.trim()).gt(0)) return '';
  const gst = withTax && number.test(gstPct.trim()) ? dec(gstPct.trim()) : dec('0');
  const price = dec(rate.trim())
    .times(gst.div(100).plus(1))
    .times(dec(margin.trim()).div(100).plus(1));
  return price.lt(10) ? price.times(100).ceil().div(100).toString() : price.ceil().toString();
}

const KINDS: readonly [RegExp, RegExp][] = [
  [/^380891/, /insecticide/i],
  [/^380892/, /fungicide/i],
  [/^380893(?!4)/, /herbicide|weedicide/i],
  [/^38089340/, /growth|pgr/i],
  [/^3808/, /crop protection|pesticide/i],
  [/^(31|2834|2840|2833|2836)/, /^fertili[sz]er/i],
  [/^(1209|1005|1006|1007|1201|1207|0713)/, /^seed/i],
  [/^(2306|2309|2302)/, /feed/i],
];
/** The category an HSN code points to, among the shop's own; '' when none fits (the person chooses). */
export function guessCategory(hsn: string, cats: readonly { id: string; name: string }[]): string {
  for (const [re, name] of KINDS) {
    const hit = re.test(hsn.trim()) ? cats.find((c) => name.test(c.name)) : undefined;
    if (hit) return hit.id;
  }
  return '';
}

export interface MissingItem {
  /** The bill's wording of the item. */
  name: string;
  hsn: string;
  taxPct: string;
  unit: string;
  rate: string;
  billDate: string;
}

const lacksProduct = (r: Row) => r.product.trim() === '' && r.itemOnInvoice.trim() !== '';
export const hasMissing = (rows: readonly Row[]) => rows.some(lacksProduct);

/** One entry per wording on the bill. */
export function missingItems(rows: readonly Row[]): MissingItem[] {
  const out = new Map<string, MissingItem>();
  for (const r of rows) {
    const name = r.itemOnInvoice.trim();
    if (!lacksProduct(r) || out.has(name)) continue;
    out.set(name, {
      name,
      hsn: r.hsn.trim(),
      taxPct: r.gstPct.trim(),
      unit: r.unit.trim(),
      rate: r.rate.trim(),
      billDate: /^\d{4}-\d{2}-\d{2}$/.test(r.invoiceDate.trim()) ? r.invoiceDate.trim() : '',
    });
  }
  return [...out.values()];
}

const nameKey = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/(?<=[\p{L}\p{M}])\.|\.(?!\p{N})|[^\p{L}\p{M}\p{N}.]/gu, '');

export interface Made {
  code: string;
  unit: string;
}
/** A line whose wording is exactly the name of one product of the shop takes that product without asking. */
export function namesakes(
  rows: readonly Row[],
  products: readonly { code: string; name: string }[],
): Record<string, Made> {
  const byName = new Map<string, string | null>();
  for (const p of products) {
    const key = nameKey(p.name);
    if (key) byName.set(key, byName.has(key) ? null : p.code);
  }
  const out: Record<string, Made> = {};
  for (const r of rows) {
    const code = lacksProduct(r) ? byName.get(nameKey(r.itemOnInvoice)) : null;
    if (code) out[r.itemOnInvoice.trim()] = { code, unit: '' };
  }
  return out;
}

/** Puts the products just found or added (and their unit) into every row with no product that bears the bill's wording. */
export const applyMade = (rows: Row[], made: Record<string, Made>): Row[] =>
  rows.map((r) => {
    const m = lacksProduct(r) ? made[r.itemOnInvoice.trim()] : undefined;
    return m ? { ...r, product: m.code, unit: m.unit || r.unit } : r;
  });

/** The shop's code for a unit as a bill prints it. */
export function unitCode(printed: string): string {
  const u = printed.toUpperCase().replace(/\./g, '').trim();
  const known: Record<string, string> = {
    KGS: 'KG',
    LTRS: 'LTR',
    LIT: 'LTR',
    PCS: 'PCS',
    MTS: 'MTN',
    MT: 'MTN',
  };
  return known[u] ?? u;
}
export const canBeNewUnit = (code: string) => /^[A-Z0-9_]{1,12}$/.test(code);

export const NEW_UNIT = '__new__';
export interface ProductDraft {
  name: string;
  categoryId: string;
  baseUomId: string;
  hsnCode: string;
  taxCode: string;
  mrp: string;
  sellingPrice: string;
}
export type DraftProblem = 'name' | 'category' | 'unit' | 'price' | 'mrp' | 'aboveMrp';

/** What still has to be written before a product can be added; null when nothing. */
export function draftProblem(d: ProductDraft): DraftProblem | null {
  const price = /^\d{1,12}(\.\d{1,4})?$/;
  if (!d.name.trim()) return 'name';
  if (!d.categoryId) return 'category';
  if (!d.baseUomId) return 'unit';
  if (!price.test(d.sellingPrice.trim()) || !dec(d.sellingPrice.trim()).gt(0)) return 'price';
  if (d.mrp.trim() && !price.test(d.mrp.trim())) return 'mrp';
  if (d.mrp.trim() && dec(d.mrp.trim()).lt(d.sellingPrice.trim())) return 'aboveMrp';
  return null;
}

/** The POST /products body. A bill entered late: the new product's tax starts on the bill's date so that bill can use it. */
export function productBody(
  d: ProductDraft,
  item: MissingItem,
  baseUomId: string,
  today: string,
): Record<string, unknown> {
  const mrp = d.mrp.trim();
  return {
    name: d.name.trim(),
    categoryId: d.categoryId,
    baseUomId,
    sellingPrice: d.sellingPrice.trim(),
    mrpControlled: mrp !== '',
    ...(mrp ? { mrp } : {}),
    ...(d.hsnCode.trim() ? { hsnCode: d.hsnCode.trim() } : {}),
    ...(d.taxCode ? { taxCode: d.taxCode } : {}),
    ...(item.billDate && item.billDate < today ? { taxEffectiveFrom: item.billDate } : {}),
  };
}

/** What the bill says about a seller who is not a supplier yet. */
export interface Seller {
  name?: string | null;
  gstin?: string | null;
  stateCode?: string | null;
  mobile?: string | null;
  address?: string | null;
  creditDays?: number | null;
}
