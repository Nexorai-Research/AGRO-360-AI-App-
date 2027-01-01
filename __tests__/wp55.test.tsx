import type { ReactNode } from 'react';
import { Share } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../src/api/errors';
import { i18n, setLanguage } from '../src/i18n';
import wp55 from '../i18n-parts/wp55.json';
import { DASHBOARDS } from '../src/features/dashboards/catalog';
import DashboardsScreen from '../src/features/dashboards/DashboardsScreen';
import { duesModel, productModel, salesModel, total, type Receivables } from '../src/features/dashboards/models';
import HomeRank, { stockLines } from '../src/features/home/HomeRank';
import InvoiceBoard from '../src/features/pos/InvoiceBoard';
import InvoicesScreen from '../src/features/pos/InvoicesScreen';
import { boardCsv, change, figures, monthWindows, paidWords, payState, type BoardRow } from '../src/features/pos/invoice-board';

const mockGet = jest.fn();
const mockPush = jest.fn();
let mockMe: { userId: string; roles: string[]; permissions?: string[] };
const mockClient = { get: (...a: unknown[]) => mockGet(...a), post: jest.fn() };
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'signedIn', me: mockMe, client: mockClient, signIn: jest.fn(), signOut: jest.fn() }),
}));
jest.mock('../src/device', () => ({ newId: () => 'key-x' }));
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), canGoBack: () => true, replace: jest.fn() },
  useLocalSearchParams: () => ({}),
}));
jest.mock('../src/features/collections/receipt', () => ({
  ...jest.requireActual('../src/features/collections/receipt'),
  todayIST: () => '2026-12-20',
}));
jest.mock('../src/features/collections/PaymentReminders', () => ({ PaymentReminders: () => null }));

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;

beforeAll(() => {
  for (const lang of ['en', 'hi', 'mr'] as const)
    i18n.addResourceBundle(lang, 'translation', (wp55 as Record<string, object>)[lang], true, true);
});
beforeEach(async () => {
  mockGet.mockReset();
  mockPush.mockReset();
  mockMe = { userId: 'u-1', roles: [], permissions: undefined };
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retryDelay: 0 } } });
  await setLanguage('en');
});
afterEach(() => jest.restoreAllMocks());

const DAY = '2026-12-20';
const bill = (n: number, over: Partial<BoardRow> = {}): BoardRow => ({
  id: `b${n}`,
  number: `INV-${n}`,
  invoiceDate: '2026-12-05',
  customerName: `Farmer ${n}`,
  total: '100.10',
  creditAmount: '0.00',
  tenderMode: 'CASH',
  status: 'FINALIZED',
  branchId: 'br1',
  payModes: ['CASH'],
  ...over,
});

const aging: Receivables = {
  asOn: DAY,
  totals: { NOT_DUE: '100.10', '0-30': '200.20' },
  rows: [
    { customerId: 'c1', customerName: 'Ramesh', total: '250.20', buckets: { NOT_DUE: '50.00', '0-30': '200.20' }, onAccount: '10.00' },
    { customerId: 'c2', customerName: 'Sita', total: '50.10', buckets: { NOT_DUE: '50.10' } },
  ],
};
const valuation = {
  totalValue: '900.30',
  rows: [
    { skuName: 'Urea 45kg', qty: '2', value: '300.10' },
    { skuName: 'Urea 45kg', qty: '3', value: '600.20' },
  ],
};
const batch = { skuName: 'DAP', batchNo: 'B1', daysToExpiry: 12, valueAtRisk: '40.50', onHand: '4', expiryDate: '2027-01-01' };

/** One answer for every route the dashboards read, with data so that every card draws its rows. */
const ANSWERS: Record<string, unknown> = {
  '/reports/sales/analysis': { from: '2026-11-21', to: DAY, rows: [{ label: DAY, netSales: '1234.50', bills: 3 }] },
  '/sales/invoices': { items: [bill(1), bill(2, { creditAmount: '100.10', payModes: [] })] },
  '/pos/shifts': { items: [{}] },
  '/sales/held': { items: [] },
  '/procurement/reports/payables-aging': {
    totals: { NOT_DUE: '10.00', '90+': '5.50' },
    rows: [{ supplierName: 'Kisan Agro', total: '15.50', unallocatedAdvance: '1.00' }],
  },
  '/reports/purchases/analysis': { rows: [{ label: 'Kisan Agro', value: '500.00', bills: 2 }] },
  '/inventory/valuation': valuation,
  '/inventory/batches': { items: [batch], total: 1 },
  '/alerts': { items: [{}], total: 4 },
  '/products': {
    total: 1,
    items: [{ code: 'P1', name: 'Neem oil', status: 'ACTIVE', sellable: true, regulatedType: 'PESTICIDE' }],
  },
  '/products/missing-hsn': { total: 7 },
  '/products/import-jobs': {
    items: [{ filename: 'a.csv', createdAt: '2026-12-01T10:00:00Z', status: 'COMMITTED', errorRows: 2, totalRows: 5, result: { created: 3, failed: 2 } }],
  },
  '/reports/customers/by-category': { items: [{ name: 'Retail', customers: 4 }] },
  '/reports/customers/analytics': {
    summary: { customers: 9, newCustomers: 2, returningCustomers: 7, avgSpendPerCustomer: '120.00' },
    top: [{ customerId: 'c1', label: 'Ramesh', spend: '900.00', bills: 3 }],
    villages: [{ label: 'Unknown', netSales: '10.00', customers: 1 }],
  },
  '/crm/greetings/due': { due: [{}] },
  '/customers': { items: [{ status: 'ACTIVE', creditHold: true, villageId: 'v1', village: 'Pali' }] },
  '/reports/receivables/aging': aging,
  '/reports/collections/efficiency': {
    totals: { collected: '50.00', due: '100.00', efficiencyPct: 50 },
    promises: { kept: 1, made: 2, pending: 1, broken: 0 },
    rows: [{ label: 'Pali', outstanding: '75.00' }],
  },
  '/credit/promises': { items: [{ status: 'PENDING', promiseDate: DAY }] },
  '/complaints': {
    items: [{ ticketNo: 'T-1', customerName: 'Sita', category: 'PRODUCT_QUALITY', severity: 'HIGH', status: 'OPEN', createdAt: '2026-12-10T00:00:00Z', overdue: true, slaDueAt: '2026-12-12' }],
  },
  '/crm/complaints/trends': { avgResolutionHours: 5.4, avgRating: 4 },
  '/crm/loyalty/tiers': { items: [{}, {}] },
  '/crm/consent/purposes': { items: [{ code: 'PROMOTIONAL', name: 'Offers', status: 'ACTIVE', wordingVersion: null }] },
  '/crm/consent/coverage': { activeCustomers: 10, rows: [{ purpose: 'PROMOTIONAL', channel: 'SMS', granted: 6, coveragePct: 60 }] },
  '/crm/events': { items: [{ title: 'Rabi sowing', kind: 'SEASON', startDate: '2026-12-25' }] },
  '/crm/messages': { items: [{ status: 'QUEUED' }], providerConfigured: false },
  '/villages': { items: [{ status: 'ACTIVE', district: 'Pune' }] },
  '/territories': { items: [{ name: 'North', status: 'ACTIVE', assignees: [], villageCount: 1, customerCount: 3 }] },
  '/customer-groups': { items: [{ name: 'Dairy', kind: 'FARMER_GROUP', status: 'ACTIVE', memberCount: 5 }] },
  '/reports/cash-by-branch': { total: '5000.00', branches: [{ negative: false }] },
  '/reports/profit-loss': {
    from: '2026-04-01',
    to: DAY,
    current: { netSales: '100.00', costOfSales: '60.00', grossProfit: '40.00', operatingExpenses: '50.00', otherIncome: '0.00', netProfit: '-10.00' },
  },
  '/reports/cash-flow': { from: '2026-04-01', to: DAY, inflow: '10.00', outflow: '5.00', categories: [{ label: 'Sales', inflow: '10.00', outflow: '0' }] },
  '/reports/working-capital': { workingCapital: '250.00', currentRatio: '2.1' },
  '/hr/employees': { items: [{ id: 'e1', status: 'ACTIVE', branchName: 'Main' }] },
  '/hr/attendance': { items: [{ employeeId: 'e1', status: 'PRESENT' }] },
  '/hr/payroll-runs': { items: [{ period: '2026-11', status: 'PAID', netTotal: '20000.00' }] },
  '/gst/gstr3b': { outward: { taxable: '100.00' }, liability: { cgst: '9.00', sgst: '9.00' }, itc: { net: {} }, payable: { total: '18.00' } },
  '/licences': { items: [{ licenceType: 'FERTILISER', number: 'L-1', state: 'EXPIRED', daysToExpiry: -3, validTo: '2026-12-17' }] },
  '/ai/risks': { items: [{ status: 'OPEN', severity: 'HIGH', kind: 'STOCK_OUT', title: 'Urea may run out' }] },
  '/ai/inbox': { items: [], unread: 2 },
  '/ai/quota': { used: 3, effectiveQuota: 100 },
  '/branches': { items: [{ id: 'br1', name: 'Main', status: 'ACTIVE' }] },
  '/warehouses': { items: [{ branchId: 'br1', status: 'ACTIVE', kind: 'SHOP' }] },
  '/financial-years': { items: [{ status: 'OPEN', label: '2026-27' }] },
  '/settings/payment-modes': { items: [{ code: 'CASH', enabled: true }] },
  '/settings/company': { gstin: 'x' },
  '/config/fields': { items: [{ screen: 'customer' }] },
  '/config/fields/customer': { screen: 'customer', fields: [{ visible: false, required: true, labels: { en: 'x' } }] },
  '/config/menu': { items: [{ labels: {} }] },
  '/auth/sessions': { items: [{ lastAccessAt: '2026-01-01T00:00:00Z', browser: 'Chrome', location: 'Pune' }] },
  '/devices': { items: [{ name: 'Counter phone', status: 'REGISTERED', registeredAt: '2026-12-01T00:00:00Z' }] },
  '/users': {
    items: [{ id: 'u-9', fullName: 'A', status: 'ACTIVE', createdAt: '2026-12-01T00:00:00Z', roleIds: ['r1'], branchIds: ['br1'] }],
  },
  '/roles': { items: [{ id: 'r1', name: 'Cashier', systemKey: 'cashier', assignedUsers: 1, permissions: ['sales.view'], limits: {} }] },
  '/permissions': { items: [{ module: 'pos' }] },
  '/security/events': { items: [{ type: 'LOGIN_FAILED', at: new Date().toISOString(), userId: 'u-9' }] },
  '/security/incidents': { items: [{ status: 'OPEN', severity: 'CRITICAL' }] },
  '/settings/security': { mfaRequiredRoles: ['cashier'] },
  '/audit': { items: [{ at: new Date().toISOString(), action: 'identity.user.create', outcome: 'DENIED', actorName: 'A' }] },
};
const answer = (over: Record<string, unknown> = {}) =>
  mockGet.mockImplementation(async (path: string) => {
    const v = path in over ? over[path] : ANSWERS[path];
    if (v instanceof Error) throw v;
    return v ?? { items: [] };
  });

describe('module dashboards', () => {
  it('has the 22 dashboards of the web, each with its name in three languages', async () => {
    expect(DASHBOARDS).toHaveLength(22);
    for (const lng of ['en', 'hi', 'mr'] as const) {
      await setLanguage(lng);
      for (const d of DASHBOARDS) expect(i18n.exists(`wp55.tab.${d.id}`)).toBe(true);
    }
  });

  it.each(DASHBOARDS.map((d) => d.id))('%s draws its tiles and cards, with every text found', async (id) => {
    answer();
    await render(<DashboardsScreen />, { wrapper });
    if (id !== 'sales') await fireEvent.press(screen.getByLabelText((wp55.en.wp55.tab as Record<string, string>)[id]!));
    await screen.findByLabelText('Refresh');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/wp55\./)).toBeNull();
    expect(screen.queryByText(/\{\{/)).toBeNull();
    expect(screen.queryByText(/undefined|NaN/)).toBeNull();
  });

  it('shows money from strings and a tile opens its screen', async () => {
    answer();
    await render(<DashboardsScreen />, { wrapper });
    await fireEvent.press(await screen.findByLabelText('Sales today: ₹1,234.50'));
    expect(mockPush).toHaveBeenCalledWith('/invoices');
    await fireEvent.press(screen.getByLabelText('Cash: ₹100.10'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/invoices', params: { paidBy: 'CASH' } });
    expect(mockGet).toHaveBeenCalledWith('/reports/sales/analysis', expect.objectContaining({ query: { groupBy: 'day' } }));
  });

  it('shows only the dashboards the permissions allow, and asks nothing else', async () => {
    mockMe.permissions = ['inventory.view'];
    answer();
    await render(<DashboardsScreen />, { wrapper });
    await screen.findByLabelText('Low stock alerts: 4');
    expect(screen.queryByLabelText('Sales')).toBeNull();
    expect(screen.queryByLabelText(/Stock value/)).toBeNull();
    expect(mockGet.mock.calls.map((c) => c[0])).not.toContain('/inventory/valuation');
  });

  it('a part that fails says so and the rest still shows', async () => {
    answer({ '/inventory/batches': new ApiError(500, null, 'ref-9') });
    mockMe.permissions = ['inventory.view', 'inventory.value.view'];
    await render(<DashboardsScreen />, { wrapper });
    await screen.findByLabelText('Stock value: ₹900.30');
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Urea 45kg: ₹900.30')).toBeTruthy();
  });

  it('the money models add strings without floating point', () => {
    expect(total([{ v: '0.10' }, { v: '0.20' }], (x) => x.v)).toBe('0.30');
    const d = duesModel(aging);
    expect([d.total, d.overdue, d.advance, d.debtorCount, d.overdueCount]).toEqual(['300.30', '200.20', '10.00', 2, 1]);
    expect(salesModel({ to: DAY, rows: [{ label: DAY, netSales: '10.00', bills: 4 }] }).avgBill).toBe('2.50');
    expect(productModel([{ code: 'a', name: 'a', status: 'ARCHIVED', blocked: true } as never]).active).toBe(0);
  });
});

describe('home: who owes and biggest stock lines', () => {
  it('lists both from the reports and opens the customer and the stock', async () => {
    answer();
    await render(<HomeRank />, { wrapper });
    await fireEvent.press(await screen.findByLabelText('Ramesh: ₹250.20'));
    expect(mockPush).toHaveBeenLastCalledWith('/customers/c1');
    expect(screen.getByText('₹200.20 overdue')).toBeTruthy();
    await fireEvent.press(await screen.findByLabelText('Urea 45kg: ₹900.30'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/stock', params: { q: 'Urea 45kg' } });
    expect(screen.getByText('On hand: 5')).toBeTruthy();
    expect(stockLines(valuation)[0]).toMatchObject({ total: '900.30', qty: '5' });
  });

  it('asks nothing without the permissions', async () => {
    mockMe.permissions = ['sales.view'];
    answer();
    await render(<HomeRank />, { wrapper });
    expect(screen.queryByText('To collect')).toBeNull();
    expect(screen.queryByText('Biggest stock lines')).toBeNull();
    expect(mockGet).not.toHaveBeenCalled();
  });
});

describe('invoice board', () => {
  const rows = [
    bill(1),
    bill(2, { creditAmount: '100.10', payModes: [], tenderMode: 'CREDIT' }),
    bill(3, { status: 'CANCELLED' }),
    bill(4, { creditAmount: '20.00', total: '50.00' }),
  ];
  const byMonth = () =>
    mockGet.mockImplementation(async (path: string, o: { query?: { from?: string } }) => {
      if (path === '/branches') return { items: [{ id: 'br1', name: 'Main' }] };
      if (path === '/sales/invoices') return { items: o.query?.from === '2026-11-01' ? [bill(9)] : rows };
      return { items: [] };
    });

  it('works out the cards, the windows and the payment words', () => {
    expect(figures(rows)).toEqual({ bills: 3, amount: '250.20', paid: 1, credit: 2, cancelled: 1 });
    expect(monthWindows('2027-03-31').before).toEqual({ from: '2027-02-01', to: '2027-02-28' });
    expect(change('250.20', '100.10')).toBe('150');
    expect(change('1', '0')).toBeNull();
    expect(payState(rows[3]!)).toBe('PART');
    expect(paidWords(rows[3]!)).toEqual(['cash', 'credit']);
    expect(boardCsv(['a'], [['=1+1'], ['x,y']])).toBe("a\r\n'=1+1\r\n\"x,y\"\r\n");
  });

  it('shows five cards against last month, filters, and shares the table', async () => {
    byMonth();
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const open = jest.fn();
    await render(<InvoiceBoard onOpen={open} />, { wrapper });
    await screen.findByLabelText('Sales amount: ₹250.20');
    expect(screen.getByText('↑ 150% vs last month')).toBeTruthy();
    expect(mockGet).toHaveBeenCalledWith(
      '/sales/invoices',
      expect.objectContaining({ query: { from: '2026-12-01', to: DAY, limit: 500, offset: 0 } }),
    );
    expect(await screen.findByText('Showing 1 to 4 of 4')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Cancelled: 1'));
    expect(screen.getByText('Showing 1 to 1 of 1')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Reset'));
    await fireEvent.changeText(screen.getByLabelText('Search by bill number or customer'), 'farmer 4');
    await fireEvent.press(screen.getByLabelText('Open bill INV-4'));
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'b4' }));
    await fireEvent.press(screen.getByLabelText('Share as CSV'));
    expect(share.mock.calls[0]![0]).toMatchObject({ message: expect.stringContaining('INV-4,2026-12-05,Farmer 4,Main,50.00,20.00,Cash + Credit,FINALIZED') });
  });

  it('a date in the future or out of order is refused, and no request is made with it', async () => {
    byMonth();
    await render(<InvoiceBoard onOpen={jest.fn()} />, { wrapper });
    await screen.findByLabelText('Bills: 3');
    await fireEvent.changeText(screen.getByLabelText('Date to (YYYY-MM-DD)'), '2027-05-01');
    expect(screen.getByText('To cannot be in the future.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Date to (YYYY-MM-DD)'), '2026-11-01');
    expect(screen.getByText('From must not be after To.')).toBeTruthy();
    expect(mockGet.mock.calls.map((c) => (c[1] as { query?: { to?: string } }).query?.to)).not.toContain('2027-05-01');
  });

  it('is the other view of Invoices; a bill opened from it shows in the list', async () => {
    byMonth();
    await render(<InvoicesScreen />, { wrapper });
    await fireEvent.press(await screen.findByLabelText('Board'));
    await fireEvent.press(await screen.findByLabelText('Open bill INV-2'));
    await waitFor(() => expect(screen.getByText('INV-2 · ₹100.10')).toBeTruthy());
    expect(screen.queryByText('INV-1 · ₹100.10')).toBeNull();
  });
});
