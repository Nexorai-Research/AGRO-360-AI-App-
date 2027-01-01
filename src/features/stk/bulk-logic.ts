// Bulk purchase entry, the parts with no screen: the CSV the server reads, the rows of a sheet or a scan, and the bodies of a scanned
// file's review. Copied from the web's bulk-sheet.js and bulk-scan-e4.js and the server's purchase-import.ts. The server decides everything.

export const COLUMNS = [
  'supplier',
  'supplierInvoiceNo',
  'invoiceDate',
  'dueDate',
  'branch',
  'warehouse',
  'product',
  'qty',
  'rate',
  'discountPct',
  'batchNo',
  'mfgDate',
  'expiryDate',
  'unit',
  'extraExpense',
  'expenseType',
  'billTotal',
  'itemOnInvoice',
  'hsn',
  'gstPct',
] as const;
export type Column = (typeof COLUMNS)[number];
export type Row = Record<Column, string>;
export const REQUIRED: readonly Column[] = [
  'supplier',
  'supplierInvoiceNo',
  'invoiceDate',
  'branch',
  'product',
  'qty',
  'rate',
];
export const MAX_ROWS = 1000;

export const emptyRow = (): Row => Object.fromEntries(COLUMNS.map((c) => [c, ''])) as Row;

/** CSV text to a grid: quoted fields with commas, doubled quotes and line breaks; CRLF or LF; a leading byte-order mark. */
export function parseCsvText(input: string): string[][] {
  const text = input.replace(/^﻿/, '');
  const grid: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const end = () => {
    row.push(field);
    field = '';
    grid.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      end();
    } else field += c;
  }
  if (field !== '' || row.length > 0) end();
  return grid;
}

/** Rows to the template CSV. A line break inside a value becomes a space, so file line N is always row N-2. */
export function toCsvText(rows: readonly Row[]): string {
  const cell = (v: string) => {
    const t = v.replace(/[\r\n]+/g, ' ');
    return /[",]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return [COLUMNS.join(','), ...rows.map((r) => COLUMNS.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n';
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
/** Other names a sheet commonly gives a column (the web's list). Only the whole name counts. */
const SYNONYMS: Partial<Record<Column, string>> = {
  supplier: 'party partyname vendor vendorname suppliername suppliercode suppliergstin gstin sellergstin',
  supplierInvoiceNo: 'invoiceno invoicenumber billno billnumber invno supplierinvoice invoice',
  invoiceDate: 'date billdate invoicedt dated invdate',
  dueDate: 'duedt paymentdue',
  branch: 'branchcode shop store',
  warehouse: 'warehousecode godown location',
  product: 'sku skucode itemcode productcode productskucode',
  qty: 'quantity qnty',
  rate: 'price unitprice unitrate rateperunit ratebeforegst',
  discountPct: 'discount disc discountpercent',
  batchNo: 'batch batchnumber lotno lot',
  mfgDate: 'mfg mfd mfgdt manufacturingdate manufactureddate',
  expiryDate: 'expiry exp expdate expirydt',
  unit: 'uom per unitofmeasure',
  extraExpense:
    'freight freightcharges transport transportcharges expense expenses otherexpense otherexpenses extracharges loading hamali',
  expenseType: 'chargetype expensekind',
  itemOnInvoice: 'itemname itemdescription description particulars productname item',
  hsn: 'hsncode hsnsac',
  gstPct: 'gst gstpercent gstrate taxpct taxpercent taxrate tax',
  billTotal: 'invoicetotal invoiceamount grandtotal billamount',
};
const BY_NAME = new Map<string, Column>();
for (const c of COLUMNS) {
  BY_NAME.set(norm(c), c);
  for (const s of SYNONYMS[c]?.split(' ') ?? []) if (!BY_NAME.has(s)) BY_NAME.set(s, c);
}

const DATE_COLUMNS: readonly Column[] = ['invoiceDate', 'dueDate', 'mfgDate', 'expiryDate'];
/** An Excel date serial (days since 1899-12-30) as YYYY-MM-DD; anything else is left as written. */
const excelDate = (v: string) => {
  const n = Number(v);
  if (!/^\d{5}(\.\d+)?$/.test(v) || n < 20000 || n > 80000) return v;
  return new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 10);
};

/** A grid (first row = column names) to template rows. Columns it does not know are left out and named. Empty rows are dropped. */
export function gridToRows(grid: string[][]): { rows: Row[]; unused: string[] } {
  const head = (grid[0] ?? []).map((h) => h.trim());
  const seen = new Set<Column>();
  const unused: string[] = [];
  const map = head.map((h) => {
    const c = BY_NAME.get(norm(h));
    if (!c || seen.has(c)) {
      if (h !== '') unused.push(h);
      return null;
    }
    seen.add(c);
    return c;
  });
  const rows: Row[] = [];
  for (const cells of grid.slice(1)) {
    const r = emptyRow();
    map.forEach((c, i) => {
      if (!c) return;
      const v = (cells[i] ?? '').trim();
      r[c] = DATE_COLUMNS.includes(c) ? excelDate(v) : v;
    });
    if (COLUMNS.some((c) => r[c] !== '')) rows.push(r);
  }
  return { rows, unused };
}

export const rowsFromCsv = (csv: string): Row[] => (csv ? gridToRows(parseCsvText(csv)).rows : []);
export const invoiceKey = (v: string | null | undefined) => (v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// ---- a scanned file ------------------------------------------------------------------------------------------------------------

export interface ScanJob {
  id: string;
  status: 'QUEUED' | 'PROCESSING' | 'REVIEW' | 'FAILED' | 'REJECTED' | 'POSTED' | string;
  branchId: string;
  warehouseId: string | null;
  fileName: string;
  source: string | null;
  extracted: {
    csv?: string;
    bills?: {
      invoiceNo?: string | null;
      notes?: string[];
      duplicateOf?: { number?: string | null } | null;
      /** A seller whose GSTIN no supplier has, and everything the bill says about the seller. */
      newSupplier?: { name: string; gstin: string; stateCode: string; mobile: string | null } | null;
      seller?: {
        name?: string;
        gstin?: string | null;
        stateCode?: string | null;
        mobile?: string | null;
        address?: string | null;
        creditDays?: number;
      } | null;
    }[];
    notes?: string[];
    evidence?: {
      evidenceHash?: unknown;
      payload?: { revision?: unknown; bills?: unknown; fills?: unknown };
    };
  } | null;
  result: { bills?: { invoiceNo?: string; number?: string | null }[] } | null;
  lastError: string | null;
  version: number;
  createdAt: string;
  decidedAt: string | null;
}

export const FILLABLE = ['supplierGstin', 'invoiceNo', 'invoiceDate', 'buyerGstin', 'total'] as const;
export type Fillable = (typeof FILLABLE)[number];

export interface EvidenceBill {
  index: number;
  supplierName: string | null;
  supplierGstin: string | null;
  invoiceNo: string | null;
  invoiceDate: string | null;
  total: string | null;
  documentType: string | null;
  buyerReadings: string[];
  filled: Fillable[];
}
export interface Evidence {
  revision: number;
  evidenceHash: string;
  bills: EvidenceBill[];
}

interface RawBill {
  index: number;
  supplierName?: string | null;
  supplierGstin?: string | null;
  invoiceNo?: string | null;
  invoiceDate?: string | null;
  total?: string | null;
  documentType?: string | null;
  buyerReadingsRaw?: string[];
}

/** The signed reading of a job in REVIEW (with the reviewer's fills applied), or null when the job is posted through the import. */
export function evidenceOf(job: ScanJob | null | undefined): Evidence | null {
  if (job?.status !== 'REVIEW') return null;
  const ev = job.extracted?.evidence;
  const p = ev?.payload;
  if (!p || typeof ev?.evidenceHash !== 'string' || !Number.isInteger(p.revision) || !Array.isArray(p.bills))
    return null;
  const fills = (Array.isArray(p.fills) ? p.fills : []) as {
    billIndex: number;
    field: Fillable;
    value: string;
  }[];
  const bills = (p.bills as RawBill[]).map((b) => {
    const out: EvidenceBill = {
      index: b.index,
      supplierName: b.supplierName ?? null,
      supplierGstin: b.supplierGstin ?? null,
      invoiceNo: b.invoiceNo ?? null,
      invoiceDate: b.invoiceDate ?? null,
      total: b.total ?? null,
      documentType: b.documentType ?? null,
      buyerReadings: Array.isArray(b.buyerReadingsRaw) ? [...b.buyerReadingsRaw] : [],
      filled: [],
    };
    for (const f of fills) {
      if (f.billIndex !== b.index || !FILLABLE.includes(f.field)) continue;
      if (f.field === 'buyerGstin') out.buyerReadings = [f.value];
      else out[f.field] = f.value;
      out.filled.push(f.field);
    }
    return out;
  });
  return { revision: p.revision as number, evidenceHash: ev.evidenceHash, bills };
}

/** A credit or debit note is shown but never confirmed or posted. */
export const isNote = (b: EvidenceBill) =>
  b.documentType === 'CREDIT_NOTE' || b.documentType === 'DEBIT_NOTE';
const empty = (v: string | null) => v === null || v.trim() === '';
/** The fields of a bill the reader left empty: the only ones a fill may set. */
export const unresolved = (b: EvidenceBill): Fillable[] =>
  isNote(b)
    ? []
    : FILLABLE.filter((f) => (f === 'buyerGstin' ? b.buyerReadings.every(empty) : empty(b[f])));
/** A total that was read (or typed) may be corrected. */
export const totalCorrectable = (b: EvidenceBill) => !isNote(b) && !empty(b.total);

const expected = (ev: Evidence) => ({ revision: ev.revision, evidenceHash: ev.evidenceHash });
const reasonOk = (r: string) => r.trim().length >= 1 && r.trim().length <= 500;

/** `values` maps `${billIndex}:${field}` to what was typed. Null when there is nothing allowed to send, or no reason. */
export function fillBody(ev: Evidence, values: Record<string, string>, reason: string) {
  const fills: { billIndex: number; field: Fillable; value: string }[] = [];
  for (const [k, raw] of Object.entries(values)) {
    const value = raw.trim();
    if (value === '') continue;
    const [i, field] = k.split(':') as [string, Fillable];
    const bill = ev.bills.find((b) => b.index === Number(i));
    if (!bill || !(unresolved(bill).includes(field) || (field === 'total' && totalCorrectable(bill))))
      return null;
    fills.push({ billIndex: bill.index, field, value });
  }
  if (fills.length === 0 || !reasonOk(reason)) return null;
  return { expected: expected(ev), reason: reason.trim(), fills };
}

export interface Pick {
  supplierId: string;
  buyerGstin: string;
}
/** One entry per bill, in order. Null when a supplier is not chosen or a typed buyer GSTIN is not 15 letters and digits. */
export function confirmBody(ev: Evidence, picks: Record<number, Pick | undefined>) {
  const bills: Pick[] = [];
  for (const b of ev.bills) {
    if (isNote(b)) {
      bills.push({ supplierId: '', buyerGstin: '' });
      continue;
    }
    const p = picks[b.index];
    const gstin = (p?.buyerGstin ?? '').replace(/\s+/g, '').toUpperCase();
    if (!p?.supplierId || (gstin !== '' && !/^[0-9A-Z]{15}$/.test(gstin))) return null;
    bills.push({ supplierId: p.supplierId, buyerGstin: gstin });
  }
  return { expected: expected(ev), bills };
}

/**
 * The rows a confirmed scan is checked and posted with: the draft, with the confirmed supplier's code on each of its bills and the
 * total a reviewer typed (the server holds the rows to both).
 */
export function scanRows(ev: Evidence, rows: Row[], supplierOf: Record<number, string | undefined>): Row[] {
  return rows.map((r) => {
    const b = ev.bills.find(
      (x) => !isNote(x) && invoiceKey(x.invoiceNo) === invoiceKey(r.supplierInvoiceNo),
    );
    if (!b) return r;
    return {
      ...r,
      supplier: supplierOf[b.index] || r.supplier,
      billTotal: b.filled.includes('total') && b.total ? b.total : r.billTotal,
    };
  });
}

export interface BillHold {
  released: boolean;
  uploaderKnown: boolean;
  selfUploaded: boolean;
  selfReview?: boolean;
  rejection: { reason: string; rejectedAt: string } | null;
}
/** Whether a release may be offered; the server checks every rule again. */
export const canRelease = (job: ScanJob, hold: BillHold | null | undefined) =>
  job.status === 'REJECTED' &&
  !!hold &&
  hold.released === false &&
  hold.uploaderKnown === true &&
  (hold.selfUploaded === false || hold.selfReview === true);

export const UNVERIFIED = 'EVIDENCE_NOT_VERIFIABLE';

export interface Problem {
  line: number;
  field: string;
  code?: string;
  message: string;
}
export interface CheckResult {
  posted?: boolean;
  rows: number;
  valid: number;
  invalid: number;
  bills: {
    supplier?: string;
    supplierInvoiceNo?: string;
    total?: string | null;
    billId?: string | null;
    number?: string | null;
    ok?: boolean;
  }[];
  problems: Problem[];
}
/** The scan's check names a bill problem with no column; the import names the column. */
export const problemsOf = (list: unknown): Problem[] =>
  (Array.isArray(list) ? list : []).map((p: Partial<Problem> & { invoiceNo?: string }) => ({
    line: Number.isInteger(p.line) ? p.line! : 0,
    field: p.field ?? p.code ?? '',
    message:
      !Number.isInteger(p.line) && p.invoiceNo ? `${p.invoiceNo}: ${p.message}` : String(p.message ?? ''),
  }));
/** A file is saved only after a check that found nothing. */
export const isClean = (r: CheckResult) => r.problems.length === 0 && r.invalid === 0 && r.bills.length > 0;
