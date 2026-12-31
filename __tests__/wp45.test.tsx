import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { setLanguage } from '../src/i18n';
import StockMakeScreen from '../src/features/stk/StockMakeScreen';
import { bomOk, isQty } from '../src/features/stk/stock-make';

const mockGet = jest.fn();
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'signedIn',
    me: { userId: 'u-1', roles: [], permissions: ['inventory.view'] },
    client: { get: (...a: unknown[]) => mockGet(...a) },
  }),
}));
jest.mock('../src/device', () => ({ newId: () => 'key-1' }));
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })}>
    {children}
  </QueryClientProvider>
);

describe('web parity 45: convert and produce', () => {
  it('takes only the quantities and recipes the server would take', () => {
    expect([isQty('1.5'), isQty('0'), isQty('1.1234567')]).toEqual([true, false, false]);
    const flour = { skuId: 'a', name: 'A', qty: '2' };
    expect(bomOk('Mix', 'z', '10', [flour])).toBe(true);
    expect(bomOk('Mix', 'a', '10', [flour])).toBe(false);
    expect(bomOk('Mix', 'z', '10', [flour, flour])).toBe(false);
    expect(bomOk('M', 'z', '10', [flour])).toBe(false);
  });
  it('lists recipes, and hides the writing forms without the permission', async () => {
    await setLanguage('en');
    mockGet.mockResolvedValue({
      items: [
        {
          id: 'b1',
          name: 'Potting mix',
          finishedProduct: 'Mix 5kg',
          outputQty: '10',
          status: 'ACTIVE',
          lines: [{ componentSkuId: 'a', component: 'Cocopeat', qty: '2' }],
        },
      ],
    });
    await render(<StockMakeScreen />, { wrapper });
    await fireEvent.press(screen.getByText('Recipes'));
    expect(await screen.findByText('Potting mix')).toBeTruthy();
    expect(screen.queryByText('New recipe')).toBeNull();
    expect(screen.queryByText('Stop using Potting mix')).toBeNull();
  });
});
