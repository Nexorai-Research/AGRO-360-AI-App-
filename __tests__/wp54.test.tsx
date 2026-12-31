import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { i18n, setLanguage } from '../src/i18n';
import parts from '../i18n-parts/wp54.json';
import { PeriodBar } from '../src/features/platform/ObservabilityScreens';
import { StatePicker } from '../src/features/platform/StatePicker';
import { defaultPeriod, quickPeriods } from '../src/features/platform/obs-period';
import ImportHistoryScreen from '../src/features/adm/ImportHistoryScreen';

const mockGet = jest.fn();
const mockClient = { get: (...a: unknown[]) => mockGet(...a) };
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'signedIn',
    me: { userId: 'u-1', roles: [], permissions: undefined },
    client: mockClient,
  }),
}));
jest.mock('../src/device', () => ({ newId: () => 'key-1' }));

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
beforeAll(() => {
  for (const l of ['en', 'hi', 'mr'] as const) i18n.addResourceBundle(l, 'translation', parts[l], true, true);
});
beforeEach(async () => {
  mockGet.mockReset();
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retryDelay: 0 } } });
  await setLanguage('en');
});

describe('quick periods like the web', () => {
  test('today, this month and last month; days older than the activity kept are cut', () => {
    expect(quickPeriods('2027-01-15')).toEqual([
      { id: 'today', from: '2027-01-15', to: '2027-01-15' },
      { id: 'month', from: '2027-01-01', to: '2027-01-15' },
      { id: 'lastMonth', from: '2026-12-01', to: '2026-12-31' },
    ]);
  });
  test('a tap on Today asks for that range', async () => {
    const onChange = jest.fn();
    await render(<PeriodBar value={defaultPeriod()} onChange={onChange} />, { wrapper });
    await fireEvent.press(screen.getByLabelText('Today'));
    const sent = onChange.mock.calls[0]![0] as { from: string; to: string };
    expect(sent.from).toBe(sent.to);
    expect(sent.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('state picker', () => {
  test('search the list and pick a state by name', async () => {
    const onChange = jest.fn();
    await render(<StatePicker label="State" value="27" onChange={onChange} />, { wrapper });
    await fireEvent.press(screen.getByText('State: Maharashtra (27)'));
    await fireEvent.changeText(screen.getByLabelText('Search state'), 'guj');
    expect(screen.queryByLabelText('Kerala (32)')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Gujarat (24)'));
    expect(onChange).toHaveBeenCalledWith('24');
    expect(screen.queryByLabelText('Search state')).toBeNull();
  });
});

describe('import history Edit', () => {
  test('only a checked import has Edit; it says what to do next', async () => {
    const job = (id: string, status: string, filename: string) => ({
      id,
      status,
      filename,
      createdAt: '2026-12-01T04:00:00Z',
      totalRows: 2,
      errorRows: 0,
      result: null,
    });
    mockGet.mockResolvedValue({ items: [job('a', 'VALIDATED', 'a.csv'), job('b', 'COMMITTED', 'b.csv')] });
    await render(<ImportHistoryScreen />, { wrapper });
    expect(await screen.findAllByText('Edit')).toHaveLength(1);
    await fireEvent.press(screen.getByText('Edit'));
    expect(screen.getByText('Correct a.csv, then choose the file again above and check it.')).toBeTruthy();
  });
});
