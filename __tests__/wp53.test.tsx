import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { setLanguage } from '../src/i18n';
import FollowUpScreen from '../src/features/collections/FollowUpScreen';
import { addMonths, rangeError, splitInstallments } from '../src/features/collections/extras-logic';

const mockGet = jest.fn();
const mockPost = jest.fn();
const mockClient = { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a) };
const mockMe = { userId: 'u-1', roles: [], permissions: undefined };
jest.mock('../src/auth/AuthProvider', () => ({ useAuth: () => ({ me: mockMe, client: mockClient }) }));
jest.mock('../src/device', () => ({ newId: () => 'key-1' }));
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })}>
    {children}
  </QueryClientProvider>
);
const promise = {
  id: 'p-1',
  customerId: 'c-1',
  customerName: 'Ramesh',
  promisedAmount: '1000.00',
  promiseDate: '2099-01-05',
  madeOn: '2098-01-01',
  status: 'PENDING',
  receivedAmount: '0.00',
  note: null,
  installmentNo: 1,
  installmentOf: 3,
};
beforeEach(async () => {
  mockPost.mockReset().mockResolvedValue({});
  mockGet.mockReset().mockImplementation((path: string) => {
    if (path === '/credit/promises') return Promise.resolve({ items: [promise] });
    if (path === '/credit/promises/report') return Promise.resolve({ rows: [], totalLines: 0 });
    return Promise.resolve({ items: [] });
  });
  await setLanguage('en');
});
async function openPromises() {
  await render(<FollowUpScreen />, { wrapper });
  await fireEvent.press(screen.getByLabelText('Promises'));
  await screen.findByText('Ramesh · ₹1,000.00');
}

describe('web parity 53: cancel, report dates, instalments', () => {
  it('splits whole rupees, the last taking the rest, on dates held to the month end', () => {
    expect(addMonths('2099-01-31', 1)).toBe('2099-02-28');
    expect(splitInstallments('1000', '3', '2099-01-31', '1')).toEqual([
      { amount: '333', promiseDate: '2099-01-31' },
      { amount: '333', promiseDate: '2099-02-28' },
      { amount: '334', promiseDate: '2099-03-31' },
    ]);
    expect(splitInstallments('1000.50', '3', '2099-01-31', '1')).toBeNull();
    expect(splitInstallments('2', '3', '2099-01-31', '1')).toBeNull();
    expect(splitInstallments('1000', '13', '2099-01-31', '1')).toBeNull();
  });
  it('checks the report dates', () => {
    expect(rangeError('', '')).toBeNull();
    expect(rangeError('2099-02-30', '')).toBe('date');
    expect(rangeError('2099-03-01', '2099-02-01')).toBe('order');
  });
  it('cancels the whole schedule only with a reason', async () => {
    await openPromises();
    await fireEvent.press(screen.getByLabelText('Cancel promise Ramesh'));
    await fireEvent.press(screen.getByLabelText('Confirm cancel'));
    expect(screen.getByText('Say why, in 3 to 200 characters.')).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Whole schedule'));
    await fireEvent.changeText(screen.getByLabelText('Why is it cancelled?'), 'new terms');
    await fireEvent.press(screen.getByLabelText('Confirm cancel'));
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith('/credit/promises/p-1/cancel', {
        body: { reason: 'new terms', scope: 'SCHEDULE' },
        idempotencyKey: 'key-1',
      }),
    );
    expect(await screen.findByText('Promise cancelled.')).toBeTruthy();
  });
  it('asks the report for the chosen dates', async () => {
    await openPromises();
    await fireEvent.press(screen.getByLabelText('Promise report'));
    await fireEvent.changeText(screen.getByLabelText('Promise date from (YYYY-MM-DD)'), '2099-01-01');
    await fireEvent.changeText(screen.getByLabelText('Promise date to (YYYY-MM-DD)'), '2099-01-31');
    await waitFor(() =>
      expect(mockGet).toHaveBeenCalledWith(
        '/credit/promises/report',
        expect.objectContaining({ query: { by: 'customer', from: '2099-01-01', to: '2099-01-31' } }),
      ),
    );
    expect(await screen.findByText('No promise falls in these dates.')).toBeTruthy();
  });
  it('records a promise with its instalment schedule', async () => {
    mockGet.mockImplementation((path: string, o?: { query?: { status?: string } }) =>
      Promise.resolve(
        path !== '/credit/promises'
          ? { items: [{ id: 'c-9', name: 'Sita' }] }
          : { items: o?.query?.status === 'PENDING' ? [] : [promise] }, // this customer has nothing waiting
      ),
    );
    await openPromises();
    await fireEvent.press(screen.getByLabelText('New promise to pay'));
    await fireEvent.changeText(screen.getByLabelText('Search customer'), 'Si');
    await fireEvent.press(await screen.findByLabelText('Sita'));
    await fireEvent.changeText(screen.getByLabelText('Amount promised'), '900');
    await fireEvent.press(screen.getByLabelText('Split into instalments'));
    await fireEvent.changeText(screen.getByLabelText('First instalment date'), '2099-01-10');
    await fireEvent.press(screen.getByLabelText('Save promise'));
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith('/customers/c-9/promises', {
        body: {
          amount: '900',
          promiseDate: '2099-03-10',
          installments: [
            { amount: '300', promiseDate: '2099-01-10' },
            { amount: '300', promiseDate: '2099-02-10' },
            { amount: '300', promiseDate: '2099-03-10' },
          ],
          replaces: [],
        },
        idempotencyKey: 'key-1',
      }),
    );
  });
});
