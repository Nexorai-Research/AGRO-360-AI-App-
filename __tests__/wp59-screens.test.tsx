// Screen-level tests for phases that had only logic tests or none: 48, 49, 50, 52 and 54.
import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Print from 'expo-print';
import { router } from 'expo-router';
import { ApiError } from '../src/api/errors';
import { setLanguage } from '../src/i18n';
import { todayIST } from '../src/features/collections/receipt';
import DailyReportScreen from '../src/features/wp50/DailyReportScreen';
import DailyTransactionsScreen from '../src/features/wp50/DailyTransactionsScreen';
import { LiveWeather } from '../src/features/wp50/LiveWeather';
import { ObservabilityScreen } from '../src/features/platform/ObservabilityScreens';
import { StatePicker } from '../src/features/platform/StatePicker';
import ChallanScreen from '../src/features/pos/ChallanScreen';
import BillBooksScreen from '../src/features/pos/BillBooksScreen';
import BillExtras from '../src/features/pos/BillExtras';
import InvoicesScreen from '../src/features/pos/InvoicesScreen';
import PosScreen from '../src/features/pos/PosScreen';
import { emptyCart } from '../src/features/pos/cart';
import { PaymentReminders } from '../src/features/collections/PaymentReminders';
import OutstandingScreen from '../src/features/collections/OutstandingScreen';
import SupplierExtrasScreen from '../src/features/stk/SupplierExtrasScreen';

const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
let mockMe: { userId: string; roles: string[]; permissions?: string[] };
let mockId = 0;
let mockUser = 0;
const mockClient = {
  get: (...a: unknown[]) => mockGet(...a),
  post: (...a: unknown[]) => mockPost(...a),
  patch: (...a: unknown[]) => mockPatch(...a),
};
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'signedIn', me: mockMe, client: mockClient }),
}));
jest.mock('../src/device', () => ({ newId: () => `key-${++mockId}` }));
jest.mock('../src/features/stock/BarcodeScanner', () => ({ BarcodeScanner: () => null }));
jest.mock('expo-print', () => ({ printAsync: jest.fn(async () => undefined) }));
jest.mock('expo-router', () => {
  const r = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({}) };
});

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } })}>
    {children}
  </QueryClientProvider>
);
const as = (...permissions: string[]) => (mockMe = { userId: `u-${++mockUser}`, roles: [], permissions });
const routes = (map: Record<string, unknown>) =>
  mockGet.mockImplementation(async (p: string) => map[p] ?? { items: [] });
const press = (text: string) => fireEvent.press(screen.getByText(text));
const type = (label: string, v: string) => fireEvent.changeText(screen.getByLabelText(label), v);
const posted = (n = 0) => mockPost.mock.calls[n] as [string, { body: unknown; idempotencyKey: string }];

beforeEach(async () => {
  [mockGet, mockPost, mockPatch].forEach((m) => m.mockReset());
  (router.push as jest.Mock).mockClear();
  (Print.printAsync as jest.Mock).mockClear();
  mockId = 0;
  await setLanguage('en');
});

describe('owner daily report', () => {
  it('shows the report of a day and sends it to a chosen customer once', async () => {
    as('reports.financial');
    routes({
      '/reports/owner-daily': { text: 'Sales 100.00' },
      '/whatsapp/status': { on: true, dailyLimit: null, usedToday: 0 },
      '/customers': { items: [{ id: 'c1', name: 'Owner', mobile: '9000000000' }] },
    });
    mockPost.mockResolvedValue({ message: { status: 'QUEUED' }, providerConfigured: true, delivery: { sent: 1 } });
    await render(<DailyReportScreen />, { wrapper });
    await press('Show report');
    expect(await screen.findByText('Sales 100.00')).toBeTruthy();
    expect(mockGet).toHaveBeenCalledWith('/reports/owner-daily', expect.objectContaining({ query: { date: todayIST() } }));
    await screen.findByText('Send the daily report on WhatsApp');
    await type('Search customer (name or mobile)', 'Own');
    await press((await screen.findByText(/Owner · 9000000000/)).props.children);
    await press('Send on WhatsApp');
    expect(await screen.findByText('Day summary sent on WhatsApp.')).toBeTruthy();
    expect(posted()).toEqual([
      '/reports/owner-daily/send',
      { body: { customerId: 'c1', date: todayIST() }, idempotencyKey: 'key-1' },
    ]);
  });
  it('asks nothing without the permission', async () => {
    as('sales.view');
    await render(<DailyReportScreen />, { wrapper });
    expect(screen.queryByText('Show report')).toBeNull();
    expect(mockGet).not.toHaveBeenCalled();
  });
});

describe('daily transactions', () => {
  it('lists the documents of the day with decimal totals and leaves out cancelled ones', async () => {
    as('reports.sales', 'sales.view', 'customer.ledger.view');
    const day = todayIST();
    routes({
      '/sales/invoices': {
        items: [
          { id: 's1', number: 'INV-1', total: '0.10', invoiceDate: day },
          { id: 's2', number: 'INV-2', total: '0.20', invoiceDate: day, customerName: 'Asha' },
          { id: 's3', number: 'INV-3', total: '9', invoiceDate: day, status: 'CANCELLED' },
        ],
      },
      '/receipts': [{ id: 'r1', number: 'RC-1', amount: '5', receiptDate: day }],
    });
    await render(<DailyTransactionsScreen />, { wrapper });
    expect(await screen.findByText('Sale · INV-2')).toBeTruthy();
    expect(await screen.findByText('Receipt · RC-1')).toBeTruthy();
    expect(screen.getByText('₹0.30')).toBeTruthy();
    expect(screen.queryByText('Sale · INV-3')).toBeNull();
    // purchases and payments need purchase.view
    expect(mockGet.mock.calls.map((c) => c[0]).sort()).toEqual(['/receipts', '/sales/invoices']);
    await type('Date (YYYY-MM-DD)', '2999-01-01');
    expect(screen.getByText('Write a date up to today.')).toBeTruthy();
  });
});

describe('live weather', () => {
  const live = {
    source: 'open-meteo',
    localNow: '2027-01-01T10:30',
    current: { tempC: 25.4, feelsC: null, humidity: 40, windKmh: 8, rainMmHour: null, condition: 'clear' },
    hourly: [{ time: '2027-01-01T11:00', tempC: 26, popPct: null, condition: 'clear' }],
    daily: [{ date: '2027-01-01', minC: 15, maxC: 28, popPct: 10, rainMm: 0, condition: 'clear' }],
  };
  it('shows the picked place and asks again for another one', async () => {
    as('ai.assistant.use');
    routes({ '/ai/weather/live': live });
    await render(
      <LiveWeather
        locations={[
          { id: 'l1', name: 'Wadi' },
          { id: 'l2', name: 'Pimpri' },
        ]}
      />,
      { wrapper },
    );
    expect(await screen.findByText('Wadi · 10:30')).toBeTruthy();
    expect(screen.getByText(/^25°C/)).toBeTruthy();
    await press('Pimpri');
    await waitFor(() =>
      expect(mockGet).toHaveBeenLastCalledWith(
        '/ai/weather/live',
        expect.objectContaining({ query: { location: 'l2' } }),
      ),
    );
  });
  it('is not drawn without a stored place, and says when the weather cannot be read', async () => {
    as('ai.assistant.use');
    mockGet.mockRejectedValue(new ApiError(0, null));
    await render(<LiveWeather locations={[]} />, { wrapper });
    expect(mockGet).not.toHaveBeenCalled();
    await render(<LiveWeather locations={[{ id: 'l1', name: 'Wadi' }]} />, { wrapper });
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});

describe('observability issue decisions', () => {
  const issue = { route: '/pos', surface: 'MOBILE', errors: 2, warnings: 0, slow: 0, users: 1 };
  const open = async (state?: object) => {
    as('identity.security.manage');
    routes({
      '/observability/overview': {
        days: 30,
        retentionDays: 90,
        totals: { activeUsers: 0, accounts: 0, events: 0, errors: 0, warnings: 0, slow: 0, p95Ms: 0, trainingNeeded: 0 },
        daily: [],
        surfaces: [],
        adoption: {},
        pages: [],
        users: [],
        issues: [{ ...issue, state }],
      },
    });
    mockPost.mockResolvedValue({});
    await render(<ObservabilityScreen />, { wrapper });
    await fireEvent.press(await screen.findByText('Issues (1)'));
  };
  const spot = { surface: 'MOBILE', route: '/pos' };

  it('edits with a note', async () => {
    await open();
    await press('Edit /pos');
    await press('Resolved (fixed)');
    await type('Note (optional, up to 500 characters)', ' done ');
    await press('Save issue');
    await waitFor(() => expect(mockPost).toHaveBeenCalled());
    expect(posted()).toEqual([
      '/observability/issues/state',
      { body: { ...spot, status: 'RESOLVED', note: 'done' }, idempotencyKey: 'key-1' },
    ]);
  });
  it('deletes only after the second press', async () => {
    await open();
    await press('Delete /pos');
    expect(mockPost).not.toHaveBeenCalled();
    await press('Yes, delete from the list');
    await waitFor(() => expect(mockPost).toHaveBeenCalled());
    expect(posted()[1].body).toEqual({ ...spot, status: 'DISMISSED', note: null });
  });
  it('restores a deleted one', async () => {
    await open({ status: 'DISMISSED', note: null });
    await press('Restore /pos');
    await waitFor(() => expect(mockPost).toHaveBeenCalled());
    expect(posted().slice(0, 1)).toEqual(['/observability/issues/state:clear']);
    expect(posted()[1].body).toEqual(spot);
  });
});

describe('gate passes', () => {
  it('makes one from a bill and prints it', async () => {
    as('sales.view', 'sales.pos.use');
    routes({
      '/sales/challans': { items: [{ id: 'c1', number: 'CH-1', status: 'DELIVERED', dispatchedAt: '2027-01-01' }] },
      '/sales/invoices': {
        items: [
          { id: 'i1', number: 'INV-1', status: 'FINALIZED', customerName: 'Asha' },
          { id: 'i2', number: 'INV-2', status: 'CANCELLED' },
        ],
      },
      '/sales/challans/c1/print': '<html>pass</html>',
    });
    mockPost.mockResolvedValue({});
    await render(<ChallanScreen />, { wrapper });
    await fireEvent.press(await screen.findByText('Print CH-1'));
    await waitFor(() => expect(Print.printAsync).toHaveBeenCalledWith({ html: '<html>pass</html>' }));
    // a delivered pass can come back but cannot be cancelled
    expect(screen.queryByText('Cancel CH-1')).toBeNull();
    expect(screen.getByText('Goods came back: CH-1')).toBeTruthy();
    await press('New gate pass');
    await fireEvent.press(await screen.findByText('INV-1 - Asha'));
    expect(screen.queryByText(/INV-2/)).toBeNull();
    await type('Vehicle number', 'MH12');
    await press('Make gate pass');
    expect(await screen.findByText('Gate pass made.')).toBeTruthy();
    expect(posted()).toEqual([
      '/sales/challans',
      { body: { sourceType: 'INVOICE', sourceId: 'i1', vehicleNo: 'MH12' }, idempotencyKey: 'key-1' },
    ]);
  });
});

describe('payment reminder card', () => {
  it('lists the dues, opens the bill, and stays hidden for the day', async () => {
    as('sales.view', 'customer.ledger.view', 'receipt.create');
    routes({
      '/sales/reminders': {
        items: [
          {
            invoiceId: 'i1',
            number: 'INV-1',
            customerName: 'Asha',
            reminderDate: '2027-01-01',
            overdueDays: 3,
            outstanding: '150.50',
          },
        ],
      },
    });
    const view = await render(<PaymentReminders />, { wrapper });
    expect(await screen.findByText('1 payment to collect')).toBeTruthy();
    await press('View payments due');
    expect(screen.getByText('INV-1 · Asha · ₹150.50')).toBeTruthy();
    await press('View bill INV-1');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/invoices', params: { q: 'INV-1' } });
    await press('Hide for today');
    expect(screen.queryByText('1 payment to collect')).toBeNull();
    await view.unmount();
    await render(<PaymentReminders />, { wrapper });
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('1 payment to collect')).toBeNull();
  });
});

describe('outstanding print', () => {
  it('shows both sides and prints by village and both sides', async () => {
    as('customer.ledger.view', 'purchase.supplier.ledger.view');
    routes({
      '/reports/receivables/aging': {
        rows: [{ customerName: 'Asha', village: 'Wadi', total: '100.00' }],
        totals: { '0-30': '100.00' },
      },
      '/procurement/reports/payables-aging': { rows: [{ total: '40.00' }], total: '40.00' },
    });
    await render(<OutstandingScreen />, { wrapper });
    expect(await screen.findByText('Net (receive less pay): ₹60.00')).toBeTruthy();
    await press('Print by village');
    await waitFor(() => expect(Print.printAsync).toHaveBeenCalledTimes(1));
    expect((Print.printAsync as jest.Mock).mock.calls[0]![0].html).toContain('<h2>Wadi</h2>');
    await waitFor(() => expect(screen.getByText('Print both sides')).toBeTruthy());
    await press('Print both sides');
    await waitFor(() => expect(Print.printAsync).toHaveBeenCalledTimes(2));
    expect((Print.printAsync as jest.Mock).mock.calls[1]![0].html).toContain('₹40.00');
  });
});

describe('state picker', () => {
  it('searches the GST states and picks the code', async () => {
    const onChange = jest.fn();
    await render(<StatePicker label="State" value="" onChange={onChange} />, { wrapper });
    await press('State: not chosen');
    await type('Search state', 'mahar');
    expect(screen.queryByRole('radio', { name: /Goa/ })).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: /Maharashtra/ }));
    expect(onChange).toHaveBeenCalledWith('27');
  });
});

describe('bill extras, edit bill and bill books', () => {
  it('offers rate type, bill book, salesman and charges', async () => {
    as('sales.view');
    routes({
      '/sales/bill-books': { items: [{ id: 'bk', branchId: 'b1', name: 'Cash book', nextExample: 'C-1' }] },
      '/sales/salesmen': { items: [{ id: 'e1', code: 'E1', name: 'Ravi' }] },
    });
    const onPatch = jest.fn();
    await render(
      <BillExtras cart={{ ...emptyCart, branchId: 'b1', freight: '4x' }} ready onPatch={onPatch} />,
      { wrapper },
    );
    await fireEvent.press(await screen.findByText('Cash book (C-1)'));
    await fireEvent.press(await screen.findByText('Ravi (E1)'));
    await press('Wholesale');
    await type('Postage / courier charge (₹)', '12.50');
    expect(screen.getByText('Enter rupees and paise, 0 or more.')).toBeTruthy();
    expect(onPatch.mock.calls.map((c) => c[0])).toEqual([
      { billBookId: 'bk' },
      { salesmanId: 'e1' },
      { rateType: 'WHOLESALE' },
      { postage: '12.50' },
    ]);
  });

  it('asks a reason before a bill is edited and takes it to the counter', async () => {
    as('sales.view', 'sales.pos.use', 'sales.invoice.cancel');
    routes({
      '/sales/invoices': {
        items: [
          { id: 'i-9', number: 'INV-9', status: 'FINALIZED', invoiceDate: '2027-01-01', total: '10.00', creditAmount: '0' },
        ],
      },
    });
    await render(<InvoicesScreen />, { wrapper });
    await fireEvent.press(await screen.findByText('Edit bill'));
    await type('Why is it being edited? (at least 5 characters)', 'qty');
    await press('Open on the counter');
    expect(router.push).not.toHaveBeenCalled();
    await type('Why is it being edited? (at least 5 characters)', 'wrong qty');
    await press('Open on the counter');
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/pos',
      params: { editId: 'i-9', editReason: 'wrong qty' },
    });
  });

  it('saves the edited bill through the edit call with the reason and a key', async () => {
    as('sales.view', 'sales.pos.use', 'sales.invoice.cancel');
    routes({
      '/branches': { items: [{ id: 'b-1', name: 'Main', status: 'ACTIVE' }] },
      '/warehouses': { items: [{ id: 'w-1', branchId: 'b-1', name: 'Shop', status: 'ACTIVE', sellable: true }] },
      '/settings/payment-modes': { items: [{ code: 'CASH', enabled: true }] },
      '/sales/invoices/i-9': {
        id: 'i-9',
        number: 'INV-9',
        status: 'FINALIZED',
        branchId: 'b-1',
        customerId: null,
        customerName: null,
        lines: [
          { skuId: 's', skuCode: 'SEED', skuName: 'Seed', warehouseId: 'w-1', qty: '2', unitPrice: '50', discountAmount: '0' },
        ],
      },
    });
    mockPost.mockImplementation(async (p: string) =>
      p === '/sales/invoices/preview'
        ? {
            docType: 'TAX_INVOICE',
            placeOfSupply: '27',
            totals: {
              gross: '100.00',
              discount: '0.00',
              taxable: '100.00',
              cgst: '0.00',
              sgst: '0.00',
              igst: '0.00',
              roundOff: '0.00',
              total: '100.00',
            },
          }
        : {
            cancelled: { invoiceId: 'i-9', number: 'INV-9' },
            invoice: { invoiceId: 'i-10', number: 'INV-10', total: '100.00', creditAmount: '0.00', changeDue: '0.00' },
          },
    );
    await render(<PosScreen editId="i-9" editReason="wrong qty" />, { wrapper });
    expect(await screen.findByText(/Editing bill INV-9/)).toBeTruthy();
    await fireEvent.press(await screen.findByLabelText('Take payment'));
    await fireEvent.changeText(await screen.findByLabelText('Amount in CASH'), '100');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save edited bill' }).props.accessibilityState?.disabled).toBeFalsy(),
    );
    await press('Save edited bill');
    await waitFor(() =>
      expect(mockPost.mock.calls.some((c) => c[0] === '/sales/invoices/i-9/edit')).toBe(true),
    );
    const edit = mockPost.mock.calls.find((c) => c[0] === '/sales/invoices/i-9/edit')![1];
    expect(edit.body).toMatchObject({ reason: 'wrong qty', branchId: 'b-1', lines: [{ skuId: 's', qty: '2' }] });
    expect(edit.idempotencyKey).toMatch(/^key-/);
    expect(mockPost.mock.calls.some((c) => c[0] === '/sales/invoices')).toBe(false);
  });

  it('adds a bill book, and changes a used one with its version and only name and status', async () => {
    as('sales.settings.manage');
    const book = {
      id: 'bk',
      branchId: 'b1',
      code: 'CASH',
      name: 'Cash book',
      fy: '2026-27',
      prefix: 'C-',
      padding: 4,
      nextNumber: 3,
      status: 'ACTIVE',
      issued: 2,
      nextExample: 'C-0003',
      version: 7,
    };
    routes({ '/branches': { items: [{ id: 'b1', name: 'Main' }] }, '/sales/bill-books': { items: [book] } });
    mockPost.mockResolvedValue({});
    mockPatch.mockResolvedValue({});
    await render(<BillBooksScreen />, { wrapper });
    await fireEvent.press(await screen.findByText('Change Cash book'));
    expect(screen.queryByLabelText('Number starts with')).toBeNull();
    await type('Name', 'Counter book');
    await press('Save');
    expect(await screen.findByText('Bill book saved.')).toBeTruthy();
    expect(mockPatch).toHaveBeenCalledWith('/sales/bill-books/bk', {
      body: { name: 'Counter book', status: 'ACTIVE' },
      version: 7,
      idempotencyKey: 'key-1',
    });
    await fireEvent.press(await screen.findByText('New bill book'));
    await press('Save');
    expect(mockPost).not.toHaveBeenCalled();
    await type('Code (capital letters)', 'seed');
    await type('Name', 'Seed book');
    await type('Number starts with', 'S-');
    await press('Save');
    expect(await screen.findByText('Bill book added.')).toBeTruthy();
    expect(posted()[0]).toBe('/sales/bill-books');
    expect(posted()[1].body).toMatchObject({ branchId: 'b1', code: 'SEED', name: 'Seed book', prefix: 'S-' });
  });
});

describe('supplier item codes and messages', () => {
  const code = {
    id: 'k1',
    supplierId: 's1',
    skuId: 'p1',
    supplierItemCode: 'X-1',
    supplierItemName: null,
    status: 'PROPOSED',
    createdBy: 'someone-else',
  };
  const map = {
    '/procurement/suppliers': { items: [{ id: 's1', name: 'Agro Traders', status: 'ACTIVE' }] },
    '/procurement/supplier-item-codes': { items: [code] },
    '/products': { items: [{ id: 'p1', code: 'NEEM', name: 'Neem Oil' }] },
    '/products/p1': { code: 'NEEM', name: 'Neem Oil' },
    '/supplier-broadcasts': { items: [] },
  };

  it('proposes a code and lets another person verify one', async () => {
    as('purchase.view', 'purchase.supplier.manage');
    routes(map);
    mockPost.mockResolvedValue({});
    await render(<SupplierExtrasScreen />, { wrapper });
    await fireEvent.press(await screen.findByText('Verify X-1'));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/procurement/supplier-item-codes/k1/verify', {
      body: undefined,
      idempotencyKey: 'key-1',
    }));
    await fireEvent.press(await screen.findByRole('radio', { name: 'Agro Traders' }));
    await type("Supplier's item code", ' Y-2 ');
    await type('Our product', 'ne');
    await fireEvent.press(await screen.findByRole('radio', { name: 'NEEM Neem Oil' }));
    await press('Propose the code');
    expect(await screen.findByText('Proposed. Another person must verify it.')).toBeTruthy();
    expect(posted(1)[0]).toBe('/procurement/supplier-item-codes');
    expect(posted(1)[1].body).toEqual({ supplierId: 's1', skuId: 'p1', supplierItemCode: 'Y-2' });
  });

  it('asks twice before a message goes to every supplier', async () => {
    as('comms.campaign.manage');
    routes(map);
    mockPost.mockResolvedValue({ queued: 2, suppressed: 1, reasons: { OPTED_OUT: 1 } });
    await render(<SupplierExtrasScreen />, { wrapper });
    await press('All active suppliers');
    await type('Message (up to 1000 characters)', 'Send stock');
    await press('Send');
    expect(mockPost).not.toHaveBeenCalled();
    await press('Yes, send to all active suppliers');
    expect(await screen.findByText('2 queued, 1 skipped (1 opted out)')).toBeTruthy();
    expect(posted()).toEqual([
      '/supplier-broadcasts',
      {
        body: { channel: 'SMS', language: 'en', message: 'Send stock', allActive: true },
        idempotencyKey: 'key-1',
      },
    ]);
  });
});
