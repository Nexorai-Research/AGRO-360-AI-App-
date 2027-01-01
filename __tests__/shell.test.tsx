import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { setLanguage } from '../src/i18n';
import TransactionsScreen from '../src/features/shell/TransactionsScreen';
import MenuScreen from '../src/features/shell/MenuScreen';
import { menuSections } from '../src/features/shell/menu';
import { visibleModules } from '../src/features/home/modules';
import { BackBar } from '../src/ui/AppHeader';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockGet = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...a: unknown[]) => mockPush(...a),
    back: () => mockBack(),
    canGoBack: () => true,
    replace: jest.fn(),
  },
}));
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'signedIn', me: { userId: 'u1', roles: [] }, client: { get: mockGet } }),
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })}>
    {children}
  </QueryClientProvider>
);

beforeEach(async () => {
  jest.clearAllMocks();
  await setLanguage('en');
});

describe('home tab', () => {
  it('lists the latest bills with total and credit, and starts a new sale', async () => {
    mockGet.mockResolvedValue({
      items: [
        { id: 'i1', number: 'INV-1', invoiceDate: '2027-01-01', customerName: null, total: '759.92', creditAmount: '300.00', status: 'POSTED' },
      ],
    });
    await render(<TransactionsScreen />, { wrapper });
    expect(await screen.findByText('INV-1')).toBeTruthy();
    expect(screen.getByText('Walk-in')).toBeTruthy();
    expect(screen.getByText('₹759.92')).toBeTruthy();
    expect(screen.getByText('₹300.00')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('add-sale'));
    expect(mockPush).toHaveBeenCalledWith('/pos');
  });

  it('shows customers on the second tab and opens one', async () => {
    mockGet.mockImplementation(async (path: string) =>
      path === '/customers' ? { items: [{ id: 'c1', name: 'Ravi', mobile: null, village: 'Wadi' }] } : { items: [] },
    );
    await render(<TransactionsScreen />, { wrapper });
    await fireEvent.press(screen.getByTestId('home-tab-parties'));
    await fireEvent.press(await screen.findByText('Ravi'));
    expect(mockPush).toHaveBeenCalledWith('/customers/c1');
  });
});

describe('menu tab', () => {
  it('holds every screen of every visible module exactly once', () => {
    const keys = menuSections([]).flatMap((s) => s.rows.flatMap((r) => r.features.map((f) => f.key)));
    const all = visibleModules([]).flatMap((m) => m.features.map((f) => f.key));
    expect([...keys].sort()).toEqual([...all].sort());
  });

  it('opens a group and then a screen', async () => {
    await render(<MenuScreen />);
    expect(screen.queryByTestId('feature-pos')).toBeNull();
    await fireEvent.press(screen.getByTestId('menu-sale'));
    await fireEvent.press(screen.getByTestId('feature-pos'));
    expect(mockPush).toHaveBeenCalledWith('/pos');
  });
});

describe('back bar', () => {
  it('goes back', async () => {
    await render(<BackBar top={0} />);
    await fireEvent.press(screen.getByTestId('nav-back'));
    expect(mockBack).toHaveBeenCalled();
  });
});
