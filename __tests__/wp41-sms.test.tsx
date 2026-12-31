import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { setLanguage } from '../src/i18n';
import { BalanceSms } from '../src/features/customers/BalanceSms';

const mockPost = jest.fn();
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    me: { userId: 'u-1', roles: [], permissions: undefined },
    client: { post: (...a: unknown[]) => mockPost(...a) },
  }),
}));
jest.mock('../src/device', () => ({ newId: () => 'key-1' }));
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);
beforeEach(async () => {
  mockPost.mockReset();
  await setLanguage('en');
});

describe('web parity 41: SMS balance', () => {
  it('is not offered when nothing is due', async () => {
    await render(<BalanceSms customerId="c1" due="0.0000" />, { wrapper });
    expect(screen.queryByText('SMS balance')).toBeNull();
  });
  it('asks first, sends once with a key and says why a message was not sent', async () => {
    mockPost.mockResolvedValue({ message: { status: 'BLOCKED', reason: 'no consent' } });
    await render(<BalanceSms customerId="c1" due="250.0000" />, { wrapper });
    await fireEvent.press(screen.getByText('SMS balance'));
    expect(mockPost).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Send'));
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith('/customers/c1/ledger-sms', {
        body: {},
        idempotencyKey: 'key-1',
      }),
    );
    expect(await screen.findByText('Not sent: no consent')).toBeTruthy();
  });
});
