import { dec } from '@/money';

// Copied from the web's supplier-dues.js; sums are decimal, never floating point.

export interface Due {
  id: string;
  number: string | null;
  invoiceNo: string;
  invoiceDate: string;
  dueDate: string | null;
  outstanding: string;
}
export interface Dues {
  items: Due[];
  count: number;
  total: string;
  advance: string;
}

const sum = (bills: Due[], picked: Set<string>) =>
  bills.reduce((s, b) => (picked.has(b.id) ? s.plus(b.outstanding) : s), dec('0'));

/** What the ticked bills come to, in rupees and paise, for the Amount box ('' when none is ticked). */
export const pickedTotal = (bills: Due[], picked: Set<string>): string =>
  picked.size ? sum(bills, picked).toFixed(2, 4 /* half up */) : '';

/**
 * How `amount` is used: the ticked bills in the order given (oldest due first). An amount less than one paisa from what is due
 * settles it exactly, so no bill stays open for a part of a paisa. With nothing ticked the server settles the oldest first.
 */
export function spread(bills: Due[], picked: Set<string>, amount: string) {
  if (picked.size === 0) return { allocations: null, amount };
  let rest = dec(amount);
  const due = sum(bills, picked);
  const exact = rest.gt(0) && rest.minus(due).abs().lt('0.01');
  if (exact) rest = due;
  const pay = exact ? due.toString() : amount;
  const allocations: { billId: string; amount: string }[] = [];
  for (const b of bills) {
    if (!picked.has(b.id)) continue;
    const take = rest.lt(b.outstanding) ? rest : dec(b.outstanding);
    if (take.gt(0)) allocations.push({ billId: b.id, amount: take.toString() });
    rest = rest.minus(take);
  }
  return { allocations, amount: pay };
}

/** Whole days from the due date to today; 0 when it is not overdue. */
export const overdueDays = (dueDate: string | null, today: string): number =>
  dueDate && dueDate < today ? Math.round((Date.parse(today) - Date.parse(dueDate)) / 86400000) : 0;
