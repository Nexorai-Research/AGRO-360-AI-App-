// Pure figures behind the dashboards, copied from the web's dashboard-models.js, area-models.js, admin-models.js, setup-models.js and
// collections-model.js. Money arrives as strings and is only ever added as Decimal.
import { dec } from '@/money';

type Money = string | number | null | undefined;
const money = (v: Money) => {
  try {
    return dec(v === null || v === undefined || v === '' ? 0 : v);
  } catch {
    return dec(0);
  }
};
export const total = <T>(list: readonly T[], pick: (x: T) => Money): string =>
  list.reduce((a, x) => a.plus(money(pick(x))), dec(0)).toFixed(2);

export interface Counted {
  name: string;
  total: number;
}
/** How many of a list there are per value of `keyOf`, the most frequent first. */
export function countBy<T>(list: readonly T[], keyOf: (x: T) => string, top = 8): Counted[] {
  const by = new Map<string, number>();
  for (const x of list) by.set(keyOf(x), (by.get(keyOf(x)) ?? 0) + 1);
  return [...by]
    .map(([name, n]) => ({ name, total: n }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
    .slice(0, top);
}
export const largest = (rows: Counted[], top = 8): Counted[] =>
  rows
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
    .slice(0, top);

/** Adds an amount per name and returns the largest first; nothing at or below zero is listed. */
export function ranked<T>(list: readonly T[], nameOf: (x: T) => string, amountOf: (x: T) => Money, top = 8) {
  const by = new Map<string, ReturnType<typeof dec>>();
  for (const x of list) by.set(nameOf(x), (by.get(nameOf(x)) ?? dec(0)).plus(money(amountOf(x))));
  return [...by]
    .filter(([, v]) => v.gt(0))
    .sort((a, b) => b[1].comparedTo(a[1]) || a[0].localeCompare(b[0]))
    .slice(0, top)
    .map(([name, v]) => ({ name, total: v.toFixed(2) }));
}

export interface ExpiryBatch {
  skuName: string;
  batchNo: string | null;
  daysToExpiry: number;
  valueAtRisk?: string | null;
  onHand?: string;
  expiryDate?: string;
}
export function expiryModel(batches: { items?: ExpiryBatch[]; total?: number }, top = 8) {
  const list = batches.items ?? [];
  const windows = ([['w30', 0, 30, 'bad'], ['w60', 31, 60, 'warn'], ['w90', 61, 90, 'warn']] as const).map(([id, from, to, tone]) => {
    const inside = list.filter((b) => b.daysToExpiry >= from && b.daysToExpiry <= to);
    return { id, tone, count: inside.length, value: total(inside, (b) => b.valueAtRisk) };
  });
  return {
    count: list.length,
    value: total(list, (b) => b.valueAtRisk),
    windows,
    soonest: [...list].sort((a, b) => a.daysToExpiry - b.daysToExpiry).slice(0, top),
    // the list is one page: say so when there are more batches than were read
    partial: Number(batches.total ?? list.length) > list.length,
  };
}

export const PAY_BUCKETS = ['NOT_DUE', '1-30', '31-60', '61-90', '90+'] as const;
export interface Payables {
  totals?: Record<string, string>;
  rows?: { supplierName: string; total: string; unallocatedAdvance?: string }[];
}
export function payablesModel(aging: Payables) {
  const rows = aging.rows ?? [];
  const buckets = PAY_BUCKETS.map((key) => ({ key, amount: aging.totals?.[key] ?? '0' }));
  return {
    total: total(buckets, (b) => b.amount),
    overdue: total(buckets.slice(1), (b) => b.amount),
    advance: total(rows, (r) => r.unallocatedAdvance),
    suppliers: rows.filter((r) => money(r.total).gt(0)).length,
    buckets,
    top: ranked(rows, (r) => r.supplierName, (r) => r.total),
  };
}

export const DUE_BUCKETS = ['NOT_DUE', '0-30', '31-60', '61-90', '91-180', '180+'] as const;
export interface Receivables {
  asOn?: string;
  totals?: Record<string, string>;
  rows?: {
    customerId: string | null;
    customerName: string;
    total: string;
    buckets?: Record<string, string>;
    onAccount?: string;
  }[];
}
export function duesModel(aging: Receivables, top = 10) {
  const rows = aging.rows ?? [];
  const buckets = DUE_BUCKETS.map((key) => ({
    key,
    amount: aging.totals?.[key] ?? '0',
    customers: rows.filter((r) => money(r.buckets?.[key]).gt(0)).length,
  }));
  const owed = money(total(buckets, (b) => b.amount));
  const overdue = owed.minus(money(buckets[0]!.amount));
  const debtors = rows
    .map((r) => ({
      customerId: r.customerId,
      name: r.customerName,
      total: money(r.total).toFixed(2),
      overdue: money(r.total).minus(money(r.buckets?.NOT_DUE)).toFixed(2),
      // the oldest age this customer has money in
      oldest: [...DUE_BUCKETS].reverse().find((k) => money(r.buckets?.[k]).gt(0)) ?? null,
    }))
    .filter((r) => money(r.total).gt(0))
    .sort((a, b) => money(b.total).comparedTo(money(a.total)) || a.name.localeCompare(b.name));
  return {
    total: owed.toFixed(2),
    overdue: overdue.toFixed(2),
    overduePct: owed.isZero() ? '0' : overdue.div(owed).times(100).toFixed(0),
    advance: total(rows, (r) => r.onAccount),
    buckets,
    debtorCount: debtors.length,
    overdueCount: debtors.filter((r) => money(r.overdue).gt(0)).length,
    debtors: debtors.slice(0, top),
  };
}
/** Villages with the most money still open on documents already due. */
export function villageModel(
  report: { rows?: { label?: string | null; outstanding: string }[] },
  unknown: string,
  top = 8,
) {
  const all = ranked(report.rows ?? [], (r) => r.label || unknown, (r) => r.outstanding, Number.MAX_SAFE_INTEGER);
  return { villages: all.slice(0, top), omitted: Math.max(0, all.length - top) };
}

/** `n` calendar days ending on `to`, oldest first. */
export function lastDays(to: string, n: number): string[] {
  const end = Date.parse(`${to}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => new Date(end - (n - 1 - i) * 86_400_000).toISOString().slice(0, 10));
}
export function salesModel(
  report: { to: string; rows?: { label: string; netSales: string; bills: number }[] },
  days = 7,
) {
  const rows = report.rows ?? [];
  const by = new Map(rows.map((r) => [r.label, r]));
  const series = lastDays(report.to, days).map((day) => ({
    day,
    net: money(by.get(day)?.netSales).toFixed(2),
    bills: Number(by.get(day)?.bills ?? 0),
  }));
  const sum = total(rows, (r) => r.netSales);
  const bills = rows.reduce((a, r) => a + Number(r.bills || 0), 0);
  return {
    today: series[series.length - 1]!,
    total: sum,
    bills,
    avgBill: bills ? money(sum).div(bills).toFixed(2) : null,
    series,
  };
}

export function attendanceModel(
  employees: { id: string; status?: string; branchName?: string | null }[],
  records: { employeeId: string; status: string }[],
  noBranch: string,
) {
  const active = employees.filter((e) => e.status !== 'EXITED');
  const status = new Map(records.map((a) => [a.employeeId, a.status]));
  const count = (s: string) => active.filter((e) => status.get(e.id) === s).length;
  return {
    active: active.length,
    present: count('PRESENT'),
    halfDay: count('HALF_DAY'),
    onLeave: count('LEAVE'),
    absent: count('ABSENT'),
    notMarked: active.filter((e) => !status.has(e.id)).length,
    byBranch: countBy(active, (e) => e.branchName ?? noBranch),
  };
}
/** Net pay per month across the payroll runs that stand (a draft or a reversed run is not pay). */
export function payrollModel(runs: { period: string; status: string; netTotal: string }[], months = 6) {
  const live = runs.filter((r) => ['CALCULATED', 'APPROVED', 'PAID'].includes(r.status));
  const periods = [...new Set(live.map((r) => r.period))].sort().slice(-months);
  const series = periods.map((period) => ({
    period,
    total: total(live.filter((r) => r.period === period), (r) => r.netTotal),
  }));
  return {
    series,
    latest: series[series.length - 1] ?? null,
    toApprove: live.filter((r) => r.status === 'CALCULATED').length,
    toPay: live.filter((r) => r.status === 'APPROVED').length,
  };
}

export interface ProductRow {
  code: string;
  name: string;
  status: string;
  sellable?: boolean;
  sellingPrice?: string | null;
  reorderLevel?: string | null;
  hsnCode?: string | null;
  banned?: boolean;
  saleBlocked?: boolean;
  categoryName?: string | null;
  regulatedType?: string | null;
}
export function productModel(products: ProductRow[]) {
  const list = products.filter((p) => p.status !== 'ARCHIVED');
  const active = list.filter((p) => p.status === 'ACTIVE');
  const noPrice = active.filter((p) => Boolean(p.sellable) && !money(p.sellingPrice).gt(0));
  return {
    active: active.length,
    inactive: list.length - active.length,
    missingHsn: active.filter((p) => !p.hsnCode).length,
    noPrice: noPrice.length,
    noReorderLevel: active.filter((p) => !money(p.reorderLevel).gt(0)).length,
    blocked: list.filter((p) => Boolean(p.banned || p.saleBlocked)).length,
    active_: active,
    unpriced: noPrice.slice(0, 8),
  };
}

const heads = (x?: { igst?: string; cgst?: string; sgst?: string }) => total([x?.igst, x?.cgst, x?.sgst], (v) => v);
type Heads = { igst?: string; cgst?: string; sgst?: string };
export function gstModel(g: {
  outward?: { taxable?: string };
  exempt?: { taxable?: string };
  liability?: Heads;
  itc?: { net?: Heads };
  payable?: { total?: string };
}) {
  return {
    taxable: money(g.outward?.taxable).toFixed(2),
    exempt: money(g.exempt?.taxable).toFixed(2),
    liability: heads(g.liability),
    credit: heads(g.itc?.net),
    payable: money(g.payable?.total).toFixed(2),
  };
}

export interface LicenceRow {
  licenceType: string;
  number: string;
  recordStatus?: string;
  state: string;
  daysToExpiry: number;
}
export function licenceModel(licences: LicenceRow[]) {
  const live = licences.filter((l) => l.recordStatus !== 'REVOKED');
  return {
    total: live.length,
    expired: live.filter((l) => l.state === 'EXPIRED').length,
    expiring: live.filter((l) => l.state === 'EXPIRING').length,
    soonest: [...live].sort((a, b) => a.daysToExpiry - b.daysToExpiry).slice(0, 8),
  };
}

const DAY_MS = 86_400_000;
export const since = (iso: string | null | undefined, now: number, days: number) =>
  Date.parse(String(iso)) >= now - days * DAY_MS;

/** Local midnight at the start of the `days` calendar days that end today. */
export function windowStart(now: number, days = 7) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - (days - 1));
  return d.getTime();
}

/** The last `months` months up to `now` (YYYY-MM), oldest first, with how many dates fall in each. */
export function byMonth(dates: string[], now: number, months = 6): Counted[] {
  const d = new Date(now);
  return Array.from({ length: months }, (_, i) => {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - (months - 1 - i), 1)).toISOString().slice(0, 7);
    return { name: m, total: dates.filter((x) => String(x ?? '').slice(0, 7) === m).length };
  });
}

/** Sign-in events of the last 7 days; `capped` when even the oldest event given is inside the window. */
export function signInModel(
  events: { type: string; at: string; userId?: string | null }[],
  now: number,
  limit = 200,
) {
  const recent = events.filter((e) => since(e.at, now, 7));
  const of = (t: string) => recent.filter((e) => e.type === t);
  const failed = of('LOGIN_FAILED');
  return {
    capped: events.length >= limit && recent.length === events.length,
    signIns: of('LOGIN_SUCCESS').length,
    failed: failed.length,
    locked: of('ACCOUNT_LOCKED').length,
    refused: of('PERMISSION_DENIED').length,
    byType: countBy(recent, (e) => e.type),
    failedBy: countBy(failed.filter((e) => e.userId), (e) => String(e.userId)),
  };
}

/** Consent per purpose: the channel on which the most customers agreed (channels are never added up). */
export function consentModel(
  coverage: { activeCustomers?: number; rows?: { purpose: string; channel: string; granted: number; coveragePct: number | string }[] } | undefined,
  purposes: { code: string; name: string; status: string; wordingVersion: number | null; wording?: { en?: string } | null }[],
) {
  const live = purposes.filter((p) => p.status === 'ACTIVE');
  const wanted = new Set(live.map((p) => p.code));
  const names = new Map(purposes.map((p) => [p.code, p.name]));
  const best = new Map<string, NonNullable<NonNullable<typeof coverage>['rows']>[number]>();
  for (const r of coverage?.rows ?? []) {
    if (!wanted.has(r.purpose)) continue;
    const was = best.get(r.purpose);
    if (!was || r.granted > was.granted) best.set(r.purpose, r);
  }
  return {
    customers: Number(coverage?.activeCustomers ?? 0),
    purposes: [...best.values()].map((r) => ({
      code: r.purpose,
      name: names.get(r.purpose) ?? r.purpose,
      channel: r.channel,
      granted: r.granted,
      pct: r.coveragePct,
    })),
    noWording: live.filter((p) => p.wordingVersion === null).length,
    draftWording: live.filter((p) => String(p.wording?.en ?? '').startsWith('DRAFT')).length,
  };
}
/** Calendar events that have not ended, the nearest first. */
export function eventModel(
  events: { title: string; kind: string; startDate: string; endDate?: string | null }[],
  today: string,
) {
  const ahead = events
    .filter((e) => (e.endDate ?? e.startDate) >= today)
    .map((e) => ({ ...e, inDays: Math.max(0, Math.round((Date.parse(e.startDate) - Date.parse(today)) / DAY_MS)) }))
    .sort((a, b) => a.inDays - b.inDays || a.title.localeCompare(b.title));
  return { soon: ahead.filter((e) => e.inDays <= 30).length, next: ahead.slice(0, 8) };
}
