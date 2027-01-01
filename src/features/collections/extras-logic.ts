import { dec } from '@/money';
import type { Outcome, OutcomeBody, PromiseBody } from './extras-api';
import { todayIST } from './receipt';

// Same limits as the server (modules/credit/src/domain/collections.ts): amount above 0, at most 2 places, at most 999999999999;
// a promise needs a date after today; a dispute needs a note. Compared as Decimal.
const AMOUNT_RE = /^\d+(\.\d{1,2})?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX = '999999999999';

export const validAmount = (v: string): boolean =>
  AMOUNT_RE.test(v.trim()) && dec(v.trim()).gt(0) && dec(v.trim()).lte(MAX);
export const validFutureDate = (v: string, today: string = todayIST()): boolean => {
  const s = v.trim();
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && s > today;
};

export type OutcomeError = 'amount' | 'date' | 'note' | 'noteLong';

export function outcomeErrors(
  o: Outcome,
  f: { note: string; amount: string; date: string },
  today?: string,
): OutcomeError[] {
  const e: OutcomeError[] = [];
  if (f.note.trim().length > 500) e.push('noteLong');
  if (o === 'PROMISE') {
    if (!validAmount(f.amount)) e.push('amount');
    if (!validFutureDate(f.date, today)) e.push('date');
  }
  if (o === 'DISPUTE' && f.note.trim() === '') e.push('note');
  return e;
}

/** Amount and date are only sent for a promise; a blank note is left out. */
export function buildOutcome(o: Outcome, f: { note: string; amount: string; date: string }): OutcomeBody {
  return {
    outcome: o,
    ...(f.note.trim() ? { note: f.note.trim() } : {}),
    ...(o === 'PROMISE' ? { promiseAmount: f.amount.trim(), promiseDate: f.date.trim() } : {}),
  };
}

export type PromiseError = 'customer' | 'amount' | 'date' | 'noteLong';
export function promiseErrors(
  f: { customerId: string; amount: string; date: string; note: string },
  today?: string,
): PromiseError[] {
  const e: PromiseError[] = [];
  if (!f.customerId) e.push('customer');
  if (!validAmount(f.amount)) e.push('amount');
  if (!validFutureDate(f.date, today)) e.push('date');
  if (f.note.trim().length > 500) e.push('noteLong');
  return e;
}
export const buildPromise = (f: { amount: string; date: string; note: string; remind?: boolean }): PromiseBody => ({
  amount: f.amount.trim(),
  promiseDate: f.date.trim(),
  ...(f.note.trim() ? { note: f.note.trim() } : {}),
  // as on the web: a reminder three days before the promised date
  ...(f.remind ? { remindDaysBefore: 3 } : {}),
});

/** Same as the web app (customers-lib.js): months added to a date, held to the last day of a shorter month. */
export function addMonths(date: string, months: number): string {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

/**
 * 2 to 12 whole-rupee instalments, `every` months apart from `first`; the last takes what is left over.
 * Null when the amount, count, gap or first date cannot make a schedule.
 */
export function splitInstallments(
  amount: string,
  count: string,
  first: string,
  every: string,
  today?: string,
) {
  const a = amount.trim();
  const n = count.trim();
  const e = every.trim();
  const f = first.trim();
  if (!/^\d+$/.test(a) || !validAmount(a) || !validFutureDate(f, today)) return null;
  if (!/^\d{1,2}$/.test(n) || Number(n) < 2 || Number(n) > 12) return null;
  if (!/^\d{1,2}$/.test(e) || Number(e) < 1 || Number(e) > 12) return null;
  const base = dec(a).div(n).floor();
  if (base.lt(1)) return null;
  return Array.from({ length: Number(n) }, (_, i) => ({
    amount: (i === Number(n) - 1 ? dec(a).minus(base.times(Number(n) - 1)) : base).toFixed(0),
    promiseDate: addMonths(f, i * Number(e)),
  }));
}

/** The dates of the promise report: each blank or a real date, and "to" not before "from". */
export function rangeError(from: string, to: string): 'date' | 'order' | null {
  const ok = (v: string) => {
    if (v === '') return true;
    const d = new Date(`${v}T00:00:00Z`);
    return DATE_RE.test(v) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  };
  if (!ok(from.trim()) || !ok(to.trim())) return 'date';
  return from.trim() && to.trim() && from.trim() > to.trim() ? 'order' : null;
}
