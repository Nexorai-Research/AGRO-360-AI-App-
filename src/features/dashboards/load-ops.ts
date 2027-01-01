// Sales, Purchases, Inventory, Products and Import history (web: sales-, purchase-, inventory-, products-dashboard.js, admin-dashboards.js).
import { dec } from '@/money';
import { shortDate } from '../hr/logic';
import { paidKinds } from '../lists/list-filter';
import { allPages, cards, tiles, type Ctx, type Items } from './ctx';
import * as m from './models';
import type { Dash } from './types';

type Count = Items<{ id?: string }>;
const len = (p: { data?: Count } | null) => p?.data?.items.length;

export async function sales(c: Ctx): Promise<Dash> {
  // the report says which day is "today" for the franchise (its `to`), so every figure speaks of the same day
  const byDay = await c.get<{ from: string; to: string; rows: { label: string; netSales: string; bills: number }[] }>(
    '/reports/sales/analysis',
    { groupBy: 'day' },
  );
  const s = m.salesModel(byDay);
  type Ranked = { rows: { label: string; netSales: string; bills: number }[] };
  type Bill = { status: string; total: string; creditAmount: string; tenderMode?: string | null };
  const [products, customers, bills, shifts, held] = await Promise.all([
    c.read<Ranked>('/reports/sales/analysis', { groupBy: 'product', limit: 2000 }),
    c.read<Ranked>('/reports/sales/analysis', { groupBy: 'customer', limit: 2000 }),
    c.read<Items<Bill>>('/sales/invoices', { from: byDay.from, to: byDay.to, limit: 500 }, c.can('sales.view')),
    c.read<Count>('/pos/shifts', { status: 'OPEN' }, c.can('pos.shift')),
    c.read<Count>('/sales/held', undefined, c.can('sales.pos.use')),
  ]);
  const toReports = '/reports';
  const toBills = c.can('sales.view') ? '/invoices' : undefined;
  const top = (d: Ranked) =>
    [...d.rows]
      .sort((a, b) => dec(b.netSales).comparedTo(a.netSales))
      .slice(0, 8)
      .map((r) => ({ name: r.label, shown: c.money(r.netSales), weight: r.netSales, note: c.t('bills', { n: r.bills }), to: toReports }));
  const live = (bills?.data?.items ?? []).filter((i) => i.status !== 'CANCELLED');
  return {
    tiles: tiles(
      c.tile('salesToday', c.money(s.today.net), { note: c.t('salesTodayNote', { n: s.today.bills }), to: toBills }),
      c.tile('sales30', c.money(s.total), { note: c.t('netOfReturns'), to: toReports }),
      c.tile('bills30', s.bills, { to: toBills }),
      c.tile('avgBill', s.avgBill === null ? '—' : c.money(s.avgBill), { to: toReports }),
    ),
    cards: cards(
      {
        title: c.t('last7'),
        sub: c.t('netSalesDay'),
        rows: s.series.map((d) => ({ name: shortDate(d.day), shown: c.money(d.net), weight: d.net })),
      },
      c.card(
        'howPaid',
        bills,
        () =>
          m
            .ranked(
              live,
              (i) => {
                const kinds = paidKinds(i);
                return kinds.length > 1 ? 'SPLIT' : (kinds[0] ?? 'CASH');
              },
              (i) => i.total,
            )
            .map((r) => ({
              name: c.t(`pay_${r.name}`),
              shown: c.money(r.total),
              weight: r.total,
              to: r.name === 'SPLIT' ? '/invoices' : { pathname: '/invoices', params: { paidBy: r.name } },
            })),
        { sub: c.t(bills?.data?.items.length === 500 ? 'latestBills30' : 'billsOf30', { n: live.length }), empty: 'noBills' },
      ),
      c.todo('atCounter', [
        shifts && { label: 'shiftsOpen', count: len(shifts), to: '/shifts' },
        held && { label: 'heldBills', count: len(held), to: '/pos' },
      ]),
      c.card('topProducts', products, top, { sub: c.t('bySales30'), empty: 'nothingSold' }),
      c.card('topCustomers', customers, top, { sub: c.t('bySales30'), empty: 'nothingSold' }),
    ),
  };
}

export async function purchase(c: Ctx): Promise<Dash> {
  const [aging, bought, approvals, receipts, bills, sent, part] = await Promise.all([
    c.read<m.Payables>('/procurement/reports/payables-aging', undefined, c.can('purchase.supplier.ledger.view')),
    c.read<{ rows: { label: string; value: string; bills: number }[] }>(
      '/reports/purchases/analysis',
      { groupBy: 'supplier', limit: 1000 },
      c.can('reports.purchase'),
    ),
    c.read<Count>('/procurement/purchase-orders/approvals', undefined, c.can('purchase.order.approve')),
    c.read<Count>('/procurement/goods-receipts', { status: 'DRAFT', limit: 500 }),
    c.read<Count>('/procurement/purchase-bills', { status: 'DRAFT', limit: 500 }),
    c.read<Count>('/procurement/purchase-orders', { status: 'SENT', limit: 500 }),
    c.read<Count>('/procurement/purchase-orders', { status: 'PART_RECEIVED', limit: 500 }),
  ]);
  const pay = aging?.data ? m.payablesModel(aging.data) : null;
  const rows = bought?.data?.rows ?? [];
  const open = sent?.data && part?.data ? len(sent)! + len(part)! : undefined;
  return {
    tiles: tiles(
      aging &&
        c.tile('toPay', pay && c.money(pay.total), {
          note: pay ? c.t('suppliersN', { n: pay.suppliers }) + (dec(pay.advance).gt(0) ? ` · ${c.t('advancePaid', { amount: c.money(pay.advance) })}` : '') : c.t('noLoad'),
          to: '/pay-supplier',
        }),
      aging && c.tile('pastDue', pay && c.money(pay.overdue), { tone: pay && dec(pay.overdue).gt(0) ? 'bad' : undefined, to: '/pay-supplier' }),
      bought &&
        c.tile('bought30', bought.data && c.money(m.total(rows, (r) => r.value)), {
          note: bought.data ? c.t('suppliersN', { n: rows.length }) : c.t('noLoad'),
          to: '/purchase-reports',
        }),
      c.tile('ordersAwaiting', open, { note: c.t('sentOrPart'), to: '/purchase' }),
    ),
    cards: cards(
      c.card(
        'howLate',
        aging,
        () =>
          pay!.buckets.some((b) => dec(b.amount).gt(0))
            ? pay!.buckets.map((b, i) => ({
                name: c.t(`pay_age_${b.key}`),
                shown: c.money(b.amount),
                weight: b.amount,
                tone: i === 0 ? ('ok' as const) : i > 2 ? ('bad' as const) : ('warn' as const),
                to: '/pay-supplier',
              }))
            : [],
        { sub: c.t('byDaysPastDue'), empty: 'nothingOwedSuppliers' },
      ),
      c.todo('todaysWork', [
        approvals && { label: 'ordersToApprove', count: len(approvals), to: '/purchase' },
        { label: 'draftReceipts', count: len(receipts), to: '/purchase-receipts' },
        { label: 'draftBills', count: len(bills), to: '/purchase-bills' },
      ]),
      c.card('whomToPay', aging, () => c.amounts(pay!.top, '/pay-supplier'), {
        empty: 'nothingOwedSuppliers',
        to: '/purchase-suppliers',
      }),
      c.card(
        'boughtFrom',
        bought,
        () =>
          [...rows]
            .sort((a, b) => dec(b.value).comparedTo(a.value))
            .slice(0, 8)
            .map((r) => ({ name: r.label, shown: c.money(r.value), weight: r.value, note: c.t('bills', { n: r.bills }), to: '/purchase-reports' })),
        { sub: c.t('last30'), empty: 'nothingBought' },
      ),
    ),
  };
}

export async function inventory(c: Ctx): Promise<Dash> {
  const value = c.can('inventory.value.view');
  type Batches = { items: m.ExpiryBatch[]; total?: number };
  const [valuation, soon, expired, low, near, adjustments] = await Promise.all([
    c.read<{ totalValue: string; rows: { skuName: string; value: string }[] }>('/inventory/valuation', undefined, value),
    c.read<Batches>('/inventory/batches', { expiringWithinDays: 90, withStockOnly: 'true', limit: 200 }),
    c.read<Batches>('/inventory/batches', { expired: 'true', limit: 200 }),
    c.read<{ total: number }>('/alerts', { type: 'LOW_STOCK', limit: 1 }),
    c.read<{ total: number }>('/alerts', { type: 'NEAR_EXPIRY', limit: 1 }),
    c.read<{ total?: number }>('/inventory/adjustments', { status: 'SUBMITTED', limit: 200 }),
  ]);
  const e = soon?.data ? m.expiryModel(soon.data) : null;
  const gone = expired?.data ? m.expiryModel(expired.data) : null;
  // without the right to see values, batches are counted instead of priced
  const worth = (x: { value: string; count: number } | null) => x && (value ? c.money(x.value) : x.count);
  return {
    tiles: tiles(
      value &&
        c.tile('stockValue', valuation?.data && c.money(valuation.data.totalValue), {
          note: c.t(valuation?.data ? 'atWac' : 'noLoad'),
          to: '/inventory-valuation',
        }),
      c.tile('lowAlerts', low?.data?.total, { note: c.t('atReorder'), tone: low?.data?.total ? 'warn' : undefined, to: '/inventory-reorder' }),
      c.tile('expiring90', worth(e), { note: e ? c.t('batchesN', { n: e.count }) : c.t('noLoad'), to: '/inventory-expiry' }),
      c.tile('expiredStock', worth(gone), {
        note: gone ? c.t('batchesN', { n: gone.count }) : c.t('noLoad'),
        tone: gone?.count ? 'bad' : undefined,
        to: '/inventory-expiry',
      }),
    ),
    cards: cards(
      c.card(
        'byDaysLeft',
        soon,
        () =>
          e!.count
            ? e!.windows.map((w) => ({
                name: c.t(w.id),
                shown: value ? c.money(w.value) : c.t('batchesN', { n: w.count }),
                weight: value ? w.value : w.count,
                tone: w.tone,
                to: '/inventory-expiry',
              }))
            : [],
        { sub: c.t(e?.partial ? 'first200' : 'next90'), empty: 'noExpiry90', to: '/inventory-expiry' },
      ),
      c.todo('todaysWork', [
        { label: 'adjustToApprove', count: adjustments?.data?.total, to: '/adjustments' },
        { label: 'lowAlertsOpen', count: low?.data?.total, to: '/inventory-reorder' },
        { label: 'nearAlertsOpen', count: near?.data?.total, to: '/inventory-reorder' },
      ]),
      value &&
        c.card('whereMoney', valuation, (v) => c.amounts(m.ranked(v.rows, (r) => r.skuName, (r) => r.value), '/inventory-valuation'), {
          sub: c.t('mostStockValue'),
          empty: 'noStock',
          to: '/inventory-valuation',
        }),
      c.card(
        'sellFirst',
        soon,
        () =>
          e!.soonest.map((b) => ({
            name: `${b.skuName} · ${b.batchNo ?? '-'}`,
            shown: c.t('daysN', { n: b.daysToExpiry }),
            weight: Math.max(1, b.daysToExpiry),
            note: [
              b.expiryDate ? c.t('expiresOn', { date: shortDate(b.expiryDate) }) : '',
              value && b.valueAtRisk ? c.money(b.valueAtRisk) : '',
            ]
              .filter(Boolean)
              .join(' · '),
            to: { pathname: '/inventory-expiry', params: { q: b.skuName } },
          })),
        { empty: 'noExpiry90' },
      ),
    ),
  };
}

const PAGE = 200;
const MOST = 2000;

export async function products(c: Ctx): Promise<Dash> {
  const all: m.ProductRow[] = [];
  let count = 0;
  do {
    const r = await c.get<{ items: m.ProductRow[]; total: number }>('/products', { limit: PAGE, offset: all.length });
    count = r.total;
    all.push(...r.items);
    if (!r.items.length) break;
  } while (all.length < Math.min(count, MOST));
  const [drafts, noTax] = await Promise.all([
    c.read<Count>('/price-lists', { status: 'DRAFT' }),
    // the same list as Tax mapping, so the card and the list give one number
    c.read<{ total: number }>('/products/missing-hsn'),
  ]);
  const p = m.productModel(all);
  const noHsn = noTax?.data?.total ?? p.missingHsn;
  return {
    tiles: tiles(
      c.tile('activeProducts', p.active, {
        note: all.length < count ? c.t('countedFirst', { n: all.length, of: count }) : c.t('inactiveN', { n: p.inactive }),
        to: '/products',
      }),
      c.tile('noTax', noHsn, { tone: noHsn ? 'bad' : 'ok', to: '/catalogue-hsn' }),
      c.tile('noPrice', p.noPrice, { tone: p.noPrice ? 'warn' : 'ok', to: '/products' }),
      c.tile('blocked', p.blocked, { to: '/products' }),
    ),
    cards: cards(
      c.todo('toComplete', [
        { label: 'noTaxList', count: noHsn, to: '/catalogue-hsn', tone: 'bad' },
        { label: 'noPriceList', count: p.noPrice, to: '/products' },
        { label: 'noReorder', count: p.noReorderLevel, to: '/products' },
        { label: 'draftPrices', count: len(drafts), to: '/price-lists' },
      ]),
      {
        title: c.t('byCategory'),
        sub: c.t('activeOnly'),
        empty: c.t('noActiveProduct'),
        rows: c.counts(m.countBy(p.active_, (x) => x.categoryName ?? c.t('noCategory')), '/catalogue-categories'),
      },
      {
        title: c.t('regulated'),
        sub: c.t('activeByType'),
        empty: c.t('noActiveProduct'),
        rows: c.counts(
          m.countBy(p.active_, (x) => (!x.regulatedType || x.regulatedType === 'NONE' ? c.t('notRegulated') : c.code(x.regulatedType))),
          '/products',
        ),
      },
      p.unpriced.length > 0 && {
        title: c.t('givePrice'),
        rows: p.unpriced.map((x) => ({ name: `${x.code} · ${x.name}`, shown: '›', to: '/products' })),
      },
      drafts?.error ? c.card('draftPrices', drafts, () => []) : null,
    ),
  };
}

interface Job {
  filename?: string | null;
  createdAt: string;
  status: string;
  errorRows?: number;
  totalRows?: number;
  result?: { created?: number; updated?: number; failed?: number } | null;
}
/** The status the Import history screen shows. */
export const jobStatus = (j: Job): 'checked' | 'failed' | 'applied' =>
  j.status !== 'COMMITTED'
    ? 'checked'
    : j.result && Number(j.result.failed) > 0 && Number(j.result.created) + Number(j.result.updated) === 0
      ? 'failed'
      : 'applied';

export async function imports(c: Ctx): Promise<Dash> {
  const { items: list, capped } = await allPages<Job>(c, '/products/import-jobs', {}, 25);
  const of = (s: string) => list.filter((j) => jobStatus(j) === s).length;
  const sum = (k: 'created' | 'updated' | 'failed') => list.reduce((n, j) => n + Number(j.result?.[k] ?? 0), 0);
  const withErrors = list.filter((j) => Number(j.errorRows) > 0).sort((a, b) => Number(b.errorRows) - Number(a.errorRows));
  const to = '/import-history';
  const failed = of('failed');
  return {
    tiles: tiles(
      c.tile('imports', `${list.length}${capped ? '+' : ''}`, { note: c.t('appliedN', { n: of('applied') }), to }),
      c.tile('created', sum('created'), { note: c.t('updatedN', { n: sum('updated') }), to }),
      c.tile('rowsFailed', sum('failed'), { tone: sum('failed') ? 'warn' : 'ok', to }),
      c.tile('failedImports', failed, { tone: failed ? 'bad' : 'ok', to }),
    ),
    cards: cards(
      c.todo('needsAttention', [
        { label: 'checkedNotApplied', count: of('checked'), to },
        { label: 'filesWithErrors', count: withErrors.length, to },
        { label: 'failedImports', count: failed, to, tone: 'bad' },
      ]),
      { title: c.t('importsByStatus'), empty: c.t('noImports'), rows: c.counts(m.countBy(list, (j) => c.t(`job_${jobStatus(j)}`)), to) },
      {
        title: c.t('importsByMonth'),
        sub: c.t('last6'),
        empty: c.t('noImports'),
        rows: list.length ? c.counts(m.byMonth(list.map((j) => j.createdAt), c.now), to) : [],
      },
      {
        title: c.t('mostErrors'),
        empty: c.t('noErrors'),
        rows: withErrors.slice(0, 8).map((j) => ({
          name: j.filename ?? shortDate(j.createdAt.slice(0, 10)),
          shown: String(j.errorRows),
          weight: Number(j.errorRows),
          note: c.t('rowsInFile', { n: j.totalRows ?? 0 }),
          to,
        })),
      },
    ),
  };
}
