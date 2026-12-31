import { dec } from '@/money';

// Copied from modules/inventory/src/application/{conversions,production}.ts. Quantities stay decimal strings.

export interface Conversion {
  id: string;
  warehouse: string;
  fromProduct: string;
  fromQty: string;
  toProduct: string;
  toQty: string;
  businessDate: string;
}
export interface Bom {
  id: string;
  name: string;
  finishedProduct: string;
  outputQty: string;
  status: string;
  lines: { componentSkuId: string; component: string; qty: string }[];
}
export interface Run {
  id: string;
  bomName: string;
  warehouse: string;
  finishedQty: string;
  finishedBatchNo: string | null;
  businessDate: string;
}

/** A quantity above zero with up to 6 decimals, as the server takes it. */
export const isQty = (v: string): boolean => /^\d{1,12}(\.\d{1,6})?$/.test(v.trim()) && dec(v.trim()).gt(0);

export interface Material {
  skuId: string;
  name: string;
  qty: string;
}
/** The server's rules for a recipe: a name, 1 to 30 materials, none the finished product, none twice. */
export function bomOk(name: string, finishedSkuId: string, outputQty: string, lines: Material[]): boolean {
  const n = name.trim().length;
  return (
    n >= 2 &&
    n <= 120 &&
    finishedSkuId !== '' &&
    isQty(outputQty) &&
    lines.length >= 1 &&
    lines.length <= 30 &&
    new Set(lines.map((l) => l.skuId)).size === lines.length &&
    lines.every((l) => l.skuId !== finishedSkuId && isQty(l.qty))
  );
}
