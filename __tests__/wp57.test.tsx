import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { setLanguage } from '../src/i18n';
import parts from '../i18n-parts/wp57.json';
import StockScreen from '../app/stock';
import CustomersScreen from '../app/customers/index';
import ProductsScreen from '../src/features/products/ProductsScreen';
import AdjustmentsScreen from '../src/features/inventory/AdjustmentsScreen';
import TransfersScreen from '../src/features/inventory/TransfersScreen';
import PurchaseMoneyScreen from '../src/features/purchase/PurchaseMoneyScreen';
import PurchaseScreen from '../src/features/purchase/PurchaseScreen';
import ReceiptsScreen from '../src/features/collections/ReceiptsScreen';
import { ReorderScreen } from '../src/features/stk/InventoryScreens';
import { emptyFilter, filterRows, isFiltered } from '../src/features/lists/list-filter';

const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
const mockPush = jest.fn();
let mockMe: { userId: string; tenantId: string; roles: string[]; permissions?: string[] };
let mockId = 0;
const mockClient = {
  get: (...a: unknown[]) => mockGet(...a),
  post: (...a: unknown[]) => mockPost(...a),
  patch: (...a: unknown[]) => mockPatch(...a),
  delete: jest.fn(),
  put: jest.fn(),
};
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'signedIn', me: mockMe, client: mockClient }),
}));
jest.mock('../src/device', () => ({ newId: () => `key-${++mockId}` }));
jest.mock('../src/features/stock/BarcodeScanner', () => ({ BarcodeScanner: () => null }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockPush, back: jest.fn() }),
  router: { push: (...a: unknown[]) => mockPush(...a) },
  useLocalSearchParams: () => ({}),
}));

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);
beforeEach(async () => {
  [mockGet, mockPost, mockPatch, mockPush].forEach((m) => m.mockReset());
  mockPost.mockResolvedValue({});
  mockPatch.mockResolvedValue({});
  mockId = 0;
  mockMe = { userId: 'u-1', tenantId: 't', roles: [], permissions: undefined };
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retryDelay: 0 } } });
  await setLanguage('en');
});

const route = (map: Record<string, unknown>) =>
  mockGet.mockImplementation(async (p: string) => map[p] ?? { items: [], total: 0 });
const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const type = async (label: string, v: string) => fireEvent.changeText(await screen.findByLabelText(label), v);

describe('filters', () => {
  test('further drop-down filters: empty means all, a set one counts as filtered', () => {
    const rows = [{ m: 'CASH' }, { m: 'UPI' }];
    const f = { ...emptyFilter(), pick: { mode: 'UPI' } };
    expect(filterRows(rows, f, { text: () => '', pick: { mode: (r) => r.m } })).toEqual([{ m: 'UPI' }]);
    expect(isFiltered(f)).toBe(true);
    expect(isFiltered({ ...emptyFilter(), pick: { mode: '' } })).toBe(false);
  });

  test('supplier payments: search, allocation filter and Clear filters', async () => {
    const pay = (o: Record<string, unknown>) => ({
      id: 'p',
      number: 'PAY-1',
      supplierName: 'Agro Seeds',
      paymentDate: '2026-11-02',
      modeCode: 'CASH',
      reference: null,
      amount: '100.00',
      allocated: '100.00',
      advance: '0.00',
      tdsWithheld: '0.00',
      cashPaid: '100.00',
      ...o,
    });
    route({
      '/procurement/supplier-payments': {
        items: [
          pay({}),
          pay({ id: 'p2', number: 'PAY-2', supplierName: 'Kisan Co', modeCode: 'UPI', advance: '40.00' }),
        ],
      },
    });
    await render(<PurchaseMoneyScreen />, { wrapper });
    await press('Payments');
    await screen.findByText('Kisan Co');
    expect(screen.queryByLabelText('Clear filters')).toBeNull();
    await press('Has an advance');
    expect(screen.queryByText('Agro Seeds')).toBeNull();
    await press('Clear filters');
    await screen.findByText('Agro Seeds');
    await type('Search by payment number, supplier, reference', 'pay-1');
    expect(screen.queryByText('Kisan Co')).toBeNull();
    await type('Search by payment number, supplier, reference', 'nothing');
    expect(screen.getByText('Nothing matches the search and filters.')).toBeTruthy();
  });

  test('adjustments: search by number and the status filter', async () => {
    const adj = (o: Record<string, unknown>) => ({
      id: 'a',
      number: 'ADJ-1',
      branchId: 'b',
      reasonCode: 'THEFT',
      remarks: null,
      status: 'DRAFT',
      adjustmentDate: '2026-11-02',
      totalValue: null,
      decisionNote: null,
      version: 1,
      ...o,
    });
    route({
      '/inventory/adjustments': {
        items: [adj({}), adj({ id: 'a2', number: 'ADJ-2', status: 'APPROVED', reasonCode: 'FOUND' })],
      },
    });
    await render(<AdjustmentsScreen />, { wrapper });
    await screen.findByText('ADJ-2 · APPROVED');
    await press('APPROVED');
    expect(screen.queryByText('ADJ-1 · DRAFT')).toBeNull();
    await press('Clear filters');
    await type('Search by number, reason, status', 'adj-1');
    expect(screen.queryByText('ADJ-2 · APPROVED')).toBeNull();
    expect(screen.getByText('ADJ-1 · DRAFT')).toBeTruthy();
  });

  test('transfers: search reads the warehouse name; purpose filter', async () => {
    const tr = (o: Record<string, unknown>) => ({
      id: 'x',
      number: 'TR-1',
      transferDate: '2026-11-02',
      fromWarehouseId: 'w1',
      toWarehouseId: 'w2',
      purpose: 'TRANSFER',
      status: 'POSTED',
      ...o,
    });
    route({
      '/inventory/transfers': {
        items: [
          tr({}),
          tr({ id: 'x2', number: 'TR-2', fromWarehouseId: 'w3', toWarehouseId: 'w3', purpose: 'DAMAGE' }),
        ],
      },
      '/warehouses': {
        items: [
          { id: 'w1', branchId: 'b', name: 'Main godown' },
          { id: 'w2', branchId: 'b', name: 'Shop floor' },
          { id: 'w3', branchId: 'b', name: 'Damaged' },
        ],
      },
    });
    await render(<TransfersScreen />, { wrapper });
    await screen.findByText('TR-2 · POSTED');
    await type('Search by number, warehouse, status', 'godown');
    await waitFor(() => expect(screen.queryByText('TR-2 · POSTED')).toBeNull());
    await press('Clear filters');
    await press('DAMAGE');
    expect(screen.queryByText('TR-1 · POSTED')).toBeNull();
    expect(screen.getByText('TR-2 · POSTED')).toBeTruthy();
  });

  test('reorder levels: search and branch filter', async () => {
    const rule = (o: Record<string, unknown>) => ({
      skuId: 's1',
      skuCode: 'URE',
      skuName: 'Urea',
      branchId: 'b1',
      branchName: 'Pune',
      minQty: '1',
      reorderLevel: '2',
      maxQty: '5',
      reorderQty: '3',
      ...o,
    });
    route({
      '/inventory/reorder-rules': {
        items: [rule({}), rule({ skuId: 's2', skuCode: 'DAP', skuName: 'Dap', branchName: 'Nashik' })],
      },
      '/alerts': { items: [] },
    });
    await render(<ReorderScreen />, { wrapper });
    await screen.findByText('DAP Dap');
    await type('Search levels by product or branch', 'urea');
    expect(screen.queryByText('DAP Dap')).toBeNull();
    await press('Clear filters');
    await press('Nashik');
    expect(screen.queryByText('URE Urea')).toBeNull();
  });

  test('stock: a batch or warehouse search, and Clear filters', async () => {
    const row = (o: Record<string, unknown>) => ({
      skuId: 's1',
      skuCode: 'URE',
      skuName: 'Urea',
      branchId: 'b1',
      branchName: 'Pune',
      warehouseId: 'w1',
      warehouseCode: 'GDN',
      warehouseKind: 'MAIN',
      sellable: true,
      batchId: 'bt1',
      batchNo: 'LOT-7',
      batchStatus: 'ACTIVE',
      expiryDate: null,
      daysToExpiry: null,
      onHand: '1',
      reserved: '0',
      available: '1',
      inTransit: '0',
      avgCost: null,
      value: null,
      ...o,
    });
    route({
      '/inventory/stock': {
        items: [row({}), row({ skuId: 's2', skuName: 'Dap', batchId: 'bt2', batchNo: 'LOT-9' })],
        total: 2,
      },
    });
    await render(<StockScreen />, { wrapper });
    await screen.findByText('Dap');
    await type('Search batch, warehouse or branch', 'lot-7');
    expect(screen.queryByText('Dap')).toBeNull();
    await press('Clear filters');
    await screen.findByText('Dap');
  });
});

describe('product list: ban and sale block', () => {
  const product = { id: 'p-1', version: 3, code: 'URE', name: 'Urea', status: 'ACTIVE', sellingPrice: null };
  test('asks first, then PATCHes the switch with the version and one key', async () => {
    route({ '/products': { items: [product], total: 1 } });
    await render(<ProductsScreen />, { wrapper });
    await press('Block sale of Urea');
    expect(mockPatch).not.toHaveBeenCalled();
    expect(screen.getByText('URE - Urea cannot be billed until you unblock it.')).toBeTruthy();
    await press('Block sale');
    await screen.findByText('Sale blocked');
    expect(mockPatch.mock.calls[0]).toEqual([
      '/products/p-1',
      { body: { saleBlocked: true }, version: 3, idempotencyKey: 'key-1' },
    ]);
  });
  test('a banned product offers Remove ban; nothing without product.regulated', async () => {
    route({ '/products': { items: [{ ...product, banned: true }], total: 1 } });
    await render(<ProductsScreen />, { wrapper });
    await press('Remove ban from Urea');
    await press('Remove ban');
    await waitFor(() => expect(mockPatch.mock.calls[0]![1].body).toEqual({ banned: false }));
    mockMe = { ...mockMe, permissions: ['product.view'] };
    await screen.unmount();
    await render(<ProductsScreen />, { wrapper });
    await screen.findByText('Urea');
    expect(screen.queryByLabelText('Block sale of Urea')).toBeNull();
  });
});

describe('row actions', () => {
  const customer = { id: 'c1', code: 'C-1', name: 'Ravi', status: 'ACTIVE', mobile: null };
  test('customer: View, Edit, and Delete makes the customer inactive after asking', async () => {
    mockGet.mockImplementation(async () => ({ items: [customer] }));
    await render(<CustomersScreen />, { wrapper });
    await press('View Ravi');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/customers/[id]', params: { id: 'c1' } });
    await press('Edit Ravi');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/customers/form', params: { id: 'c1' } });
    await press('Delete Ravi');
    expect(mockPost).not.toHaveBeenCalled();
    await press('Yes, delete');
    await screen.findByText('Ravi archived.');
    expect(mockPost.mock.calls[0]).toEqual([
      '/customers/c1/status',
      { body: { status: 'INACTIVE' }, idempotencyKey: 'key-1' },
    ]);
  });
  test('customer: no Edit or Delete without customer.update', async () => {
    mockMe = { ...mockMe, permissions: ['customer.view'] };
    mockGet.mockImplementation(async () => ({ items: [customer] }));
    await render(<CustomersScreen />, { wrapper });
    await screen.findByLabelText('View Ravi');
    expect(screen.queryByLabelText('Edit Ravi')).toBeNull();
    expect(screen.queryByLabelText('Delete Ravi')).toBeNull();
  });

  const order = (o: Record<string, unknown>) => ({
    id: 'o1',
    number: 'PO-1',
    supplierName: 'Agro Seeds',
    orderDate: '2026-11-02',
    status: 'DRAFT',
    total: '10.00',
    version: 4,
    ...o,
  });
  test('orders: Edit only a draft; Delete cancels with a reason and the version', async () => {
    route({
      '/procurement/purchase-orders': {
        items: [order({}), order({ id: 'o2', number: 'PO-2', status: 'RECEIVED' })],
      },
    });
    await render(<PurchaseScreen />, { wrapper });
    await press('Edit PO-1');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/purchase/order-new', params: { edit: 'o1' } });
    await press('Edit PO-2');
    expect(
      screen.getByText('Only a draft order can be edited. An approved order is changed with Revise.'),
    ).toBeTruthy();
    await press('Delete PO-2');
    expect(screen.queryByLabelText('Delete order')).toBeNull();
    await press('Delete PO-1');
    await type('Reason', 'Entered twice');
    await press('Delete order');
    await screen.findByText('The order is deleted (cancelled).');
    expect(mockPost.mock.calls[0]).toEqual([
      '/procurement/purchase-orders/o1/cancel',
      { body: { reason: 'Entered twice' }, version: 4, idempotencyKey: 'key-1' },
    ]);
  });

  test('goods receipts: View reads the receipt; Delete discards a draft after asking', async () => {
    route({
      '/procurement/goods-receipts': {
        items: [
          {
            id: 'g1',
            number: null,
            supplierName: 'Agro Seeds',
            receiptDate: '2026-11-02',
            status: 'DRAFT',
            value: '5.00',
          },
        ],
      },
      '/procurement/goods-receipts/g1': {
        status: 'DRAFT',
        supplierName: 'Agro Seeds',
        receiptDate: '2026-11-02',
        poNumber: null,
        value: '5.00',
        lines: [
          {
            id: 'l1',
            skuCode: 'URE',
            skuName: 'Urea',
            receivedQty: '5.000',
            acceptedQty: '4.000',
            rejectedQty: '1.000',
            batchNo: 'B1',
          },
        ],
      },
    });
    await render(<PurchaseScreen />, { wrapper });
    await press('Receipts');
    await press('View draft receipt');
    await screen.findByText('URE Urea · received 5, accepted 4, rejected 1 · B1');
    await press('Edit draft receipt');
    expect(screen.getByText(/A goods receipt cannot be edited/)).toBeTruthy();
    await press('Delete draft receipt');
    expect(mockPost).not.toHaveBeenCalled();
    await press('Yes, delete');
    await screen.findByText('Receipt deleted.');
    expect(mockPost.mock.calls[0]![0]).toBe('/procurement/goods-receipts/g1/cancel');
    expect(mockPost.mock.calls[0]![1].idempotencyKey).toBe('key-1');
  });

  test('money receipts: Edit allocates the advance after asking; Delete only says why', async () => {
    const r = {
      id: 'r-1',
      number: 'RC-1',
      receiptDate: '2026-11-02',
      modeCode: 'CASH',
      amount: '10.00',
      allocated: '4.00',
      onAccount: '6.00',
      status: 'ACTIVE',
    };
    route({ '/receipts': { items: [r] } });
    await render(<ReceiptsScreen />, { wrapper });
    await press('Delete RC-1');
    expect(screen.getByText(/never erased/)).toBeTruthy();
    await press('Edit RC-1');
    expect(mockPost).not.toHaveBeenCalled();
    await press('Allocate');
    await screen.findByText('Applied to the oldest dues.');
    expect(mockPost.mock.calls[0]![0]).toBe('/receipts/r-1/allocate');
  });
});

test('every wp57 text exists in all three languages', () => {
  const keys = (o: object, p = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [p + k] : keys(v, `${p}${k}.`)));
  expect(keys(parts.hi)).toEqual(keys(parts.en));
  expect(keys(parts.mr)).toEqual(keys(parts.en));
});
