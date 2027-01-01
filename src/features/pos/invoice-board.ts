// What the board view of Invoices shows, copied from the web's invoice-board-model.js. Pure; money is Decimal.
import { dec, type Amount } from '@/money';
import type { InvoiceRow } from './api-more';

export interface BoardRow extends InvoiceRow {
  branchId?: string;
  /** Every way money came in on the bill; the part on credit is creditAmount. */
  payModes?: string[];
}

export const BOARD_PAGE = 500;
export const BOARD_CAP = 5000;

const WORD: Record<string, string> = {
  CASH: 'cash',
  UPI: 'upi',
  UPI_MANUAL: 'upi',
  CARD: 'card',
  CARD_SLIP: 'card',
  BANK_TRANSFER: 'bank',
  CHEQUE: 'cheque',
  CREDIT: 'credit',
  MIXED: 'split',
};
/** How a bill was paid, as word ids (an unknown mode stays its own code): each way money came in, then "credit" for a part left on credit. */
export function paidWords(i: BoardRow): string[] {
  const word = (m: string) => WORD[m] ?? m;
  const modes = i.payModes
    ? i.payModes
    : i.tenderMode && !['MIXED', 'CREDIT'].includes(i.tenderMode)
      ? [i.tenderMode]
      : [];
  const words = modes.map(word);
  if (dec(i.creditAmount || '0').gt(0)) words.push('credit');
  const out = [...new Set(words)];
  if (out.length) return out;
  return i.tenderMode ? [word(i.tenderMode)] : [];
}

/** What was left on credit when the bill was made (not what is still owed today). */
export function payState(i: BoardRow): 'PAID' | 'PART' | 'CREDIT' {
  const credit = dec(i.creditAmount || '0');
  if (!credit.gt(0)) return 'PAID';
  return credit.gte(i.total || '0') ? 'CREDIT' : 'PART';
}

export interface Figures {
  bills: number;
  amount: Amount;
  paid: number;
  credit: number;
  cancelled: number;
}
/** The five cards. A cancelled bill counts only as cancelled. */
export function figures(list: BoardRow[]): Figures {
  const live = list.filter((i) => i.status !== 'CANCELLED');
  const credit = live.filter((i) => payState(i) !== 'PAID').length;
  return {
    bills: live.length,
    amount: live.reduce((a, i) => a.plus(i.total || '0'), dec(0)).toFixed(2),
    paid: live.length - credit,
    credit,
    cancelled: list.length - live.length,
  };
}

/** This month so far, and the same number of days of the month before (`today` is YYYY-MM-DD). */
export function monthWindows(today: string) {
  const [y = 0, m = 1, d = 1] = today.split('-').map(Number);
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  const lastBefore = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
  return {
    now: { from: iso(new Date(Date.UTC(y, m - 1, 1))), to: today },
    before: {
      from: iso(new Date(Date.UTC(y, m - 2, 1))),
      to: iso(new Date(Date.UTC(y, m - 2, Math.min(d, lastBefore)))),
    },
  };
}

/** Change in percent, one decimal; `null` when there is nothing before to compare with. */
export function change(now: string | number, before: string | number): string | null {
  const b = dec(before);
  return b.isZero() ? null : dec(now).minus(b).div(b).times(100).toDecimalPlaces(1).toString();
}

export interface BoardFilter {
  q: string;
  status: string;
  /** PAID, PART, CREDIT or ANY_CREDIT. */
  pay: string;
  mode: string;
}
export const noFilter = (): BoardFilter => ({ q: '', status: '', pay: '', mode: '' });

export function matching(list: BoardRow[], f: BoardFilter, walkIn: string): BoardRow[] {
  const needle = f.q.trim().toLowerCase();
  return list.filter((i) => {
    if (f.status && i.status !== f.status) return false;
    if (f.mode && i.tenderMode !== f.mode) return false;
    if (f.pay) {
      if (i.status === 'CANCELLED') return false;
      const state = payState(i);
      if (f.pay === 'ANY_CREDIT' ? state === 'PAID' : state !== f.pay) return false;
    }
    return !needle || `${i.number} ${i.customerName ?? walkIn}`.toLowerCase().includes(needle);
  });
}

export type SortKey = '' | 'number' | 'customer' | 'date' | 'total';
export function ordered(list: BoardRow[], key: SortKey, dir: 1 | -1, walkIn: string): BoardRow[] {
  if (!key) return [...list];
  const read = (i: BoardRow) =>
    key === 'number' ? i.number : key === 'customer' ? (i.customerName ?? walkIn) : i.invoiceDate;
  return [...list].sort(
    (a, b) =>
      dir *
      (key === 'total'
        ? dec(a.total).comparedTo(b.total)
        : read(a).localeCompare(read(b), undefined, { numeric: true, sensitivity: 'base' })),
  );
}

/** The table as CSV text for sharing. A cell that a spreadsheet would run as a formula is kept as text. */
export function boardCsv(head: string[], rows: string[][]): string {
  const cell = (v: string) => {
    let t = v.replace(/[\r\n]+/g, ' ');
    if (/^[=+\-@\t]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = `'${t}`;
    return /[",]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
