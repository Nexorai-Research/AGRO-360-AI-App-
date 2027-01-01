// Reports, HR settings and backups the web had and the app did not.
// Shapes copied by hand from apps/api/src/{finance-ops,reporting,hr,integration}.controller.ts and the matching
// modules/*/src/application files (read only). Money and quantities stay strings.
import type { ApiClient } from '@/api/client';

export const GAP_PERMS = {
  financial: 'reports.financial',
  stock: 'inventory.view',
  audit: 'identity.security.manage',
  hrRead: 'hr.employee.manage',
  hrWrite: 'hr.salary.manage',
  backup: 'integration.backup.manage',
  evaluate: 'credit.followup.assign',
  allocate: 'purchase.payment.create',
} as const;

export interface ConsolidationColumn {
  branchId: string | null;
  branchName: string;
  assets: string;
  liabilitiesAndEquity: string;
  income: string;
  expense: string;
  profit: string;
}
export interface Consolidation {
  asOn: string;
  columns: ConsolidationColumn[];
  consolidated: Omit<ConsolidationColumn, 'branchId' | 'branchName'>;
  eliminationDifference: string;
  eliminated: boolean;
}
export interface TaxSide {
  register: string;
  books: string;
  difference: string;
  reconciled: boolean;
}
export interface TaxReconciliation {
  from: string;
  to: string;
  output: TaxSide;
  input: TaxSide;
  netPayableByRegisters: string;
  netPayableByBooks: string;
  note: string;
}
export interface Forecast {
  from: string;
  to: string;
  lines: { label: string; assumption: string; amount: string }[];
  inflows: string;
  outflows: string;
  closing: string;
}
export const INVENTORY_TYPES = ['stock', 'expiry', 'ageing', 'movement', 'slow', 'lowstock'] as const;
export type InventoryType = (typeof INVENTORY_TYPES)[number];
export interface InventoryReport {
  type: InventoryType;
  rows: Record<string, string | number | null>[];
}
export interface BillProfit {
  rows: {
    docId: string;
    number: string;
    date: string;
    customer: string | null;
    netSales: string;
    cost: string | null;
    margin: string | null;
    marginPct: string | null;
  }[];
  truncated: boolean;
  totals: { bills: number; netSales: string; cost: string | null; margin: string | null };
}
export interface AuditReport {
  items: {
    id: string;
    at: string;
    actorName: string | null;
    action: string;
    targetType: string | null;
    outcome: string;
  }[];
  truncated: boolean;
}

export const fetchConsolidation = (c: ApiClient, signal?: AbortSignal) =>
  c.get<Consolidation>('/reports/consolidation', { signal });
export const fetchTaxReconciliation = (c: ApiClient, signal?: AbortSignal) =>
  c.get<TaxReconciliation>('/reports/tax-reconciliation', { signal });
export const fetchForecast = (c: ApiClient, days: string, signal?: AbortSignal) =>
  c.get<Forecast>('/reports/cash-flow/forecast', { query: { days }, signal });
export const fetchInventoryReport = (c: ApiClient, type: InventoryType, signal?: AbortSignal) =>
  c.get<InventoryReport>(`/reports/inventory/${type}`, { query: { limit: 100 }, signal });
export const fetchBillProfit = (
  c: ApiClient,
  range: { from: string; to: string },
  payType: string,
  signal?: AbortSignal,
) =>
  c.get<BillProfit>('/reports/profitability/bills', {
    query: { ...range, ...(payType === 'ALL' ? {} : { payType }), limit: 100 },
    signal,
  });
export const fetchAuditReport = (c: ApiClient, range: { from: string; to: string }, signal?: AbortSignal) =>
  c.get<AuditReport>('/reports/audit', { query: { ...range, limit: 100 }, signal });

// ---- product stock history ------------------------------------------------------------------------------------------
export interface Movement {
  id: string;
  businessDate: string;
  movementType: string;
  warehouseCode: string;
  batchNo: string | null;
  qty: string;
}
export const fetchMovements = (c: ApiClient, productId: string, signal?: AbortSignal) =>
  c.get<{ items: Movement[]; total: number }>(
    `/inventory/products/${encodeURIComponent(productId)}/movements`,
    { query: { limit: 50 }, signal },
  );

// ---- writes ---------------------------------------------------------------------------------------------------------
/** An empty body lets the server set the advance off against the oldest unpaid bills, as the web does. */
export const allocateAdvance = (c: ApiClient, paymentId: string, idempotencyKey: string) =>
  c.post<unknown>(`/procurement/supplier-payments/${encodeURIComponent(paymentId)}/allocate`, {
    body: {},
    idempotencyKey,
  });

export interface PromiseEvaluation {
  kept: number;
  partial: number;
  broken: number;
  pending: number;
}
export const evaluatePromises = (c: ApiClient, idempotencyKey: string) =>
  c.post<PromiseEvaluation>('/credit/promises/evaluate', { body: {}, idempotencyKey });

export const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
export interface HrSettings {
  netPayFloor: string;
  unpaidLeaveAllowed: boolean;
  geoCaptureAllowed: boolean;
  geoFenceMeters: number | null;
  geoConsentText: string | null;
  autoCloseTime: string;
  weeklyOff: string[];
  halfDayMinutes: number;
  absentMinutes: number;
  version: number;
}
export const fetchHrSettings = (c: ApiClient, signal?: AbortSignal) =>
  c.get<HrSettings>('/hr/settings', { signal });
export const saveHrSettings = (
  c: ApiClient,
  body: Omit<HrSettings, 'version'>,
  version: number,
  idempotencyKey: string,
) => c.put<HrSettings>('/hr/settings', { body, version, idempotencyKey });

export interface Backup {
  id: string;
  startedAt: string;
  kind: string;
  status: string;
  rowCount: number | null;
  encrypted: boolean;
  error: string | null;
}
export const fetchBackups = (c: ApiClient, signal?: AbortSignal) =>
  c.get<{ items: Backup[]; configured: boolean }>('/integration/backups', { signal });
export const runBackup = (c: ApiClient, idempotencyKey: string) =>
  c.post<unknown>('/integration/backups', { body: {}, idempotencyKey });
