import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { setLanguage } from '../src/i18n';
import ExtraReportsScreen from '../src/features/webgap/ExtraReportsScreen';
import HrSettingsScreen from '../src/features/webgap/HrSettingsScreen';
import BackupsScreen from '../src/features/webgap/BackupsScreen';
import { AllocateAdvance, EvaluatePromises, ProductHistory } from '../src/features/webgap/Actions';
import { ProductStatus } from '../src/features/webgap/ProductStatus';
import { EditPriceList } from '../src/features/webgap/EditPriceList';
import { ApiError } from '../src/api/errors';

const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPut = jest.fn();
const mockPatch = jest.fn();
let mockMe: { userId: string; roles: string[]; permissions?: string[] };
let mockId = 0;
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'signedIn',
    me: mockMe,
    client: {
      get: (...a: unknown[]) => mockGet(...a),
      post: (...a: unknown[]) => mockPost(...a),
      put: (...a: unknown[]) => mockPut(...a),
      patch: (...a: unknown[]) => mockPatch(...a),
    },
  }),
}));
jest.mock('../src/device', () => ({ newId: () => `key-${++mockId}` }));

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
beforeEach(async () => {
  [mockGet, mockPost, mockPut, mockPatch].forEach((m) => m.mockReset());
  mockId = 0;
  mockMe = { userId: 'u-1', roles: [], permissions: undefined };
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retryDelay: 0 } } });
  await setLanguage('en');
});

const column = { income: '100.00', expense: '40.00', profit: '60.00', assets: '500.00', liabilitiesAndEquity: '500.00' };

it('shows the consolidation and asks only for what the permission allows', async () => {
  mockGet.mockResolvedValue({
    asOn: '2027-01-01',
    columns: [{ branchId: 'b1', branchName: 'Main', ...column }],
    consolidated: column,
    eliminationDifference: '0.00',
    eliminated: true,
  });
  await render(<ExtraReportsScreen />, { wrapper });
  expect(await screen.findByText('All branches together')).toBeTruthy();
  expect(screen.getByText('Main')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/reports/consolidation', expect.anything());
});

it('opens the stock report for a person with only stock permission', async () => {
  mockMe.permissions = ['inventory.view'];
  mockGet.mockResolvedValue({ type: 'stock', rows: [{ label: 'Urea', quantity: '12.000', value: null }] });
  await render(<ExtraReportsScreen />, { wrapper });
  expect(await screen.findByText('Urea')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/reports/inventory/stock', expect.anything());
  expect(screen.queryByText('Consolidation')).toBeNull();
});

it('saves HR settings with the version and one idempotency key, reused on retry', async () => {
  mockGet.mockResolvedValue({
    netPayFloor: '0.0000',
    unpaidLeaveAllowed: true,
    geoCaptureAllowed: false,
    geoFenceMeters: null,
    geoConsentText: null,
    autoCloseTime: '20:00',
    weeklyOff: ['SUN'],
    halfDayMinutes: 240,
    absentMinutes: 60,
    version: 3,
  });
  mockPut.mockRejectedValueOnce(new ApiError(0, null)).mockResolvedValue({});
  await render(<HrSettingsScreen />, { wrapper });
  await fireEvent.press(await screen.findByText('Save'));
  await waitFor(() => expect(mockPut).toHaveBeenCalledTimes(1));
  await fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(mockPut).toHaveBeenCalledTimes(2));
  const [path, first] = mockPut.mock.calls[0];
  expect(path).toBe('/hr/settings');
  expect(first.version).toBe(3);
  expect(first.body.netPayFloor).toBe('0.0000');
  expect(mockPut.mock.calls[1][1].idempotencyKey).toBe(first.idempotencyKey);
});

it('does not offer a backup when storage is not set up', async () => {
  mockGet.mockResolvedValue({ items: [], configured: false });
  await render(<BackupsScreen />, { wrapper });
  expect(await screen.findByText(/Backup storage is not set up/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Back up now'));
  expect(mockPost).not.toHaveBeenCalled();
});

it('sets off a supplier advance only after a confirmation', async () => {
  mockPost.mockResolvedValue({});
  await render(<AllocateAdvance paymentId="p1" amount="₹10.00" />, { wrapper });
  await fireEvent.press(screen.getByText('Set off advance'));
  expect(mockPost).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Set off'));
  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith('/procurement/supplier-payments/p1/allocate', {
      body: {},
      idempotencyKey: 'key-1',
    }),
  );
});

it('checks the promises and shows the counts', async () => {
  mockPost.mockResolvedValue({ kept: 2, partial: 0, broken: 1, pending: 4 });
  await render(<EvaluatePromises />, { wrapper });
  await fireEvent.press(screen.getByText('Check promises now'));
  expect(await screen.findByText('Kept 2, partly 0, broken 1, pending 4')).toBeTruthy();
});

it('loads the stock history only when asked', async () => {
  mockGet.mockResolvedValue({
    total: 1,
    items: [{ id: 'm1', businessDate: '2027-01-01', movementType: 'SALE', warehouseCode: 'W1', batchNo: 'B1', qty: '-2.000' }],
  });
  await render(<ProductHistory productId="s1" />, { wrapper });
  expect(mockGet).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Stock history'));
  expect(await screen.findByText('SALE · -2.000')).toBeTruthy();
});

it('asks again before deactivating a product that has stock', async () => {
  mockPost
    .mockRejectedValueOnce(new ApiError(409, { title: 'STOCK_ON_HAND_WARNING' } as never))
    .mockResolvedValue({});
  await render(<ProductStatus p={{ id: 's1', status: 'ACTIVE' } as never} />, { wrapper });
  await fireEvent.press(screen.getByText('Deactivate'));
  await fireEvent.press(await screen.findByText('Continue'));
  await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(2));
  expect(mockPost.mock.calls[1][1].body).toEqual({ confirmStock: true });
});

it('edits a draft price list with PATCH and the version', async () => {
  mockGet.mockResolvedValue({ fields: [] });
  mockPatch.mockResolvedValue({});
  await render(<EditPriceList x={{ id: 'l1', name: 'Retail', notes: null, version: 2 }} />, { wrapper });
  await fireEvent.press(screen.getByText('Edit name and notes'));
  await fireEvent.press(screen.getByText('Save'));
  await waitFor(() =>
    expect(mockPatch).toHaveBeenCalledWith('/price-lists/l1', {
      body: { name: 'Retail', notes: null },
      version: 2,
      idempotencyKey: 'key-1',
    }),
  );
});

it('asks the server for the CSV of the stock report', async () => {
  mockMe.permissions = ['inventory.view'];
  mockGet.mockImplementation(async (_p: string, o?: { as?: string }) => (o?.as === 'text' ? 'a,b' : { rows: [] }));
  await render(<ExtraReportsScreen />, { wrapper });
  await fireEvent.press(await screen.findByText('Download CSV'));
  await waitFor(() =>
    expect(mockGet).toHaveBeenCalledWith('/reports/inventory/stock', { query: { format: 'csv' }, as: 'text' }),
  );
});
