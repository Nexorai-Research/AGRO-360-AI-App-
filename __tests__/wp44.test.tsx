import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { setLanguage } from '../src/i18n';
import { Debtors } from '../src/features/creditadmin/Debtors';
import { rescheduleErrors } from '../src/features/collections/promise-api';

const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    me: { userId: 'u-1', roles: [], permissions: undefined },
    client: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a) },
  }),
}));
jest.mock('../src/device', () => ({ newId: () => 'key-1' }));
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })}>
    {children}
  </QueryClientProvider>
);
beforeEach(async () => {
  mockGet.mockReset();
  mockPost.mockReset();
  await setLanguage('en');
});

describe('web parity 44: reminders and promise dates', () => {
  it('a moved date must be in the future, differ and carry a reason', () => {
    expect(rescheduleErrors('2027-01-01', 'ok then', '2027-01-01', '2027-01-05')).toEqual(['date']);
    expect(rescheduleErrors('2027-01-05', 'ok then', '2027-01-01', '2027-01-05')).toEqual(['date']);
    expect(rescheduleErrors('2027-01-09', 'no', '2027-01-01', '2027-01-05')).toEqual(['reason']);
    expect(rescheduleErrors('2027-01-09', 'rain', '2027-01-01', '2027-01-05')).toEqual([]);
  });
  it('sends one reminder to the ticked customers with a key and reports the result', async () => {
    mockGet.mockResolvedValue({
      items: [
        {
          customerId: 'c1',
          name: 'Ramesh',
          mobile: '9',
          language: 'mr',
          amount: '500.00',
          items: 1,
          nextDue: null,
        },
      ],
    });
    mockPost.mockResolvedValue({ queued: 1, suppressed: 0, skipped: 0, providerConfigured: false });
    await render(<Debtors />, { wrapper });
    await fireEvent.press(screen.getByText('Remind customers who owe'));
    await fireEvent.press(await screen.findByText(/☐ Ramesh/));
    await fireEvent.press(screen.getByText('Send reminder (1)'));
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith('/credit/reminders/send', {
        body: { customerIds: ['c1'], channel: 'WHATSAPP' },
        idempotencyKey: 'key-1',
      }),
    );
    expect(await screen.findByText(/Queued: 1\./)).toBeTruthy();
  });
});
