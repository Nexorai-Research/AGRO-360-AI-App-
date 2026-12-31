import { dec, formatINR } from '@/money';

// The web's outstanding-print.js, with decimal arithmetic.

export interface OwedRow {
  customerName: string;
  village?: string | null;
  total: string;
}
export interface Receivables {
  rows: OwedRow[];
  totals?: Record<string, string>;
}
export interface Payables {
  rows: { total: string }[];
  total: string;
}
export interface VillageGroup {
  village: string;
  rows: OwedRow[];
  total: string;
}

const sum = (values: string[]) => values.reduce((a, v) => a.plus(v), dec('0')).toFixed(2);
const owes = (r: { total: string }) => dec(r.total).gt(0);
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );

/** Customers who owe, grouped by village (no village last), by name inside a group. */
export function groupByVillage(rows: OwedRow[]): VillageGroup[] {
  const groups = new Map<string, OwedRow[]>();
  for (const r of rows.filter(owes)) {
    const key = (r.village ?? '').trim();
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups]
    .map(([village, list]) => ({
      village,
      rows: list.sort((a, b) => a.customerName.localeCompare(b.customerName)),
      total: sum(list.map((r) => r.total)),
    }))
    .sort((a, b) => (a.village === '' ? 1 : b.village === '' ? -1 : a.village.localeCompare(b.village)));
}

/** What is to be received beside what is to be paid. A side the user may not see is null. */
export function bothSides(rec: Receivables | null, pay: Payables | null) {
  const toReceive = rec ? sum(Object.values(rec.totals ?? {})) : null;
  const toPay = pay ? sum([pay.total]) : null;
  return {
    toReceive,
    toPay,
    net: toReceive !== null && toPay !== null ? dec(toReceive).minus(toPay).toFixed(2) : null,
    customers: rec ? rec.rows.filter(owes).length : 0,
    suppliers: pay ? pay.rows.filter(owes).length : 0,
  };
}

export interface PrintWords {
  title: string;
  asOn: string;
  noVillage: string;
  customer: string;
  amount: string;
  total: string;
  grand: string;
  nothing: string;
}

const page = (title: string, body: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><style>body{font:13px system-ui,sans-serif;margin:10px}h1{font-size:17px}h2{font-size:14px;margin:14px 0 4px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:3px 6px;text-align:left}.r{text-align:right}</style></head><body><h1>${esc(title)}</h1>${body}</body></html>`;

export function villagePrintHtml(w: PrintWords, groups: VillageGroup[]): string {
  const blocks = groups
    .map((g) => {
      const name = esc(g.village || w.noVillage);
      const rows = g.rows
        .map(
          (r, i) =>
            `<tr><td>${i + 1}</td><td>${esc(r.customerName)}</td><td class="r">${formatINR(r.total)}</td></tr>`,
        )
        .join('');
      return `<h2>${name}</h2><table><tr><th>#</th><th>${esc(w.customer)}</th><th class="r">${esc(w.amount)}</th></tr>${rows}<tr><td colspan="2" class="r"><b>${name} - ${esc(w.total)}</b></td><td class="r"><b>${formatINR(g.total)}</b></td></tr></table>`;
    })
    .join('');
  const grand = formatINR(sum(groups.map((g) => g.total)));
  return page(
    w.title,
    `<p>${esc(w.asOn)}</p>${blocks || `<p>${esc(w.nothing)}</p>`}<p><b>${esc(w.grand)}: ${grand}</b></p>`,
  );
}

export function sidesPrintHtml(title: string, asOn: string, lines: [string, string][]): string {
  const rows = lines
    .map(([label, v]) => `<tr><td>${esc(label)}</td><td class="r">${formatINR(v)}</td></tr>`)
    .join('');
  return page(title, `<p>${esc(asOn)}</p><table>${rows}</table>`);
}
