import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { setLanguage } from '../src/i18n';
import ChallanScreen from '../src/features/pos/ChallanScreen';
import { bothSides, groupByVillage, villagePrintHtml } from '../src/features/collections/outstanding';
import { challanBody, reasonOk } from '../src/features/pos/challans';
import { dueSummary } from '../src/features/collections/PaymentReminders';

const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'signedIn',
    me: { userId: 'u-1', roles: [], permissions: ['sales.view', 'sales.pos.use'] },
    client: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a) },
  }),
}));
jest.mock('../src/device', () => ({ newId: () => 'key-1' }));
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })}>
    {children}
  </QueryClientProvider>
);

describe('web parity 52: gate passes', () => {
  it('needs a bill and a vehicle, and leaves empty boxes out', () => {
    const f = { sourceId: 'i1', vehicleNo: ' MH12 ', driverName: '', transporter: '', note: '' };
    expect(challanBody(f)).toEqual({ sourceType: 'INVOICE', sourceId: 'i1', vehicleNo: 'MH12' });
    expect(challanBody({ ...f, vehicleNo: ' ' })).toBeNull();
    expect([reasonOk('no'), reasonOk('damaged')]).toEqual([false, true]);
  });
  it('marks a dispatched gate pass delivered with an idempotency key', async () => {
    await setLanguage('en');
    mockGet.mockResolvedValue({
      items: [{ id: 'c1', number: 'CH-1', status: 'DISPATCHED', dispatchedAt: '2027-01-01T05:00:00Z' }],
    });
    mockPost.mockResolvedValue({});
    await render(<ChallanScreen />, { wrapper });
    await fireEvent.press(await screen.findByText('Delivered: CH-1'));
    await fireEvent.changeText(screen.getByLabelText('Who received the goods'), 'Ramu');
    await fireEvent.press(screen.getByText('Mark delivered'));
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith('/sales/challans/c1/deliver', {
        body: { receivedByName: 'Ramu' },
        idempotencyKey: 'key-1',
      }),
    );
  });
});

describe('web parity 52: payment reminders', () => {
  it('adds the dues as decimals and counts the late ones', () => {
    const row = { invoiceId: 'a', number: 'B-1', reminderDate: '2027-01-01', overdueDays: 0, outstanding: '0.10' };
    expect(dueSummary([row, { ...row, overdueDays: 3, outstanding: '0.20' }])).toEqual({
      count: 2,
      today: 1,
      late: 1,
      total: '0.30',
    });
  });
});

describe('web parity 52: outstanding print', () => {
  it('groups by village with no village last, sums decimals and escapes names', () => {
    const rows = [
      { customerName: '<B>', village: '', total: '0.10' },
      { customerName: 'A', village: 'Wadi', total: '0.20' },
      { customerName: 'C', village: 'Wadi', total: '0.10' },
      { customerName: 'Z', village: 'Wadi', total: '0.00' },
    ];
    const groups = groupByVillage(rows);
    expect(groups.map((g) => [g.village, g.total, g.rows.length])).toEqual([
      ['Wadi', '0.30', 2],
      ['', '0.10', 1],
    ]);
    const words = { title: 't', asOn: 'd', noVillage: 'none', customer: 'c', amount: 'a', total: 'x', grand: 'g', nothing: 'n' };
    expect(villagePrintHtml(words, groups)).toContain('&lt;B&gt;');
    const sides = bothSides({ rows, totals: { '0-30': '0.40' } }, { rows: [{ total: '1.00' }], total: '1.00' });
    expect([sides.toReceive, sides.toPay, sides.net, sides.customers, sides.suppliers]).toEqual(['0.40', '1.00', '-0.60', 3, 1]);
  });
});
