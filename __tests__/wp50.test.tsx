import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { setLanguage } from '../src/i18n';
import WhatsAppScreen from '../src/features/wp50/WhatsAppScreen';
import PlatformWhatsAppScreen from '../src/features/wp50/PlatformWhatsAppScreen';
import {
  advisories,
  messageState,
  ofDay,
  parseLimit,
  txTotal,
  validSecret,
  type LiveWeather,
} from '../src/features/wp50/logic';

const mockGet = jest.fn();
const mockPut = jest.fn();
let mockMe = { userId: 'u-1', roles: [] as string[], permissions: [] as string[] };
jest.mock('../src/auth/AuthProvider', () => {
  const client = { get: (...a: unknown[]) => mockGet(...a), put: (...a: unknown[]) => mockPut(...a) };
  return { useAuth: () => ({ status: 'signedIn', me: mockMe, client }) };
});
jest.mock('../src/device', () => ({ newId: () => 'key-1' }));
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })}>
    {children}
  </QueryClientProvider>
);

describe('web parity 50: rules', () => {
  it('counts only the live documents of the day, with decimal totals', () => {
    const sales = ofDay(
      'sale',
      [
        { total: '0.10', invoiceDate: '2026-12-31' },
        { total: '0.20' },
        { total: '9', status: 'CANCELLED' },
        { total: '5', invoiceDate: '2026-12-30' },
      ],
      '2026-12-31',
    );
    expect(txTotal('sale', sales)).toBe('0.30');
    const receipts = ofDay(
      'receipt',
      [
        { amount: '1', receiptDate: '2026-12-31' },
        { amount: '2', receiptDate: '2026-12-31', status: 'REVERSED' },
      ],
      '2026-12-31',
    );
    expect(txTotal('receipt', receipts)).toBe('1.00');
  });
  it('keeps the limits of the server and reads the delivery report first', () => {
    expect([parseLimit(''), parseLimit('50'), parseLimit('0'), parseLimit('1.5')]).toEqual([
      null,
      50,
      undefined,
      undefined,
    ]);
    expect([validSecret(''), validSecret('short'), validSecret('long-enough')]).toEqual([true, false, true]);
    expect(messageState({ status: 'SENT', deliveryStatus: 'READ' })).toBe('read');
  });
  it('gives the web farm tips for wind and rain', () => {
    const w: LiveWeather = {
      source: 'open-meteo',
      localNow: '2026-12-31T10:00',
      current: {
        tempC: 25,
        feelsC: null,
        humidity: 50,
        windKmh: 20,
        rainMmHour: 0,
        condition: 'clear',
      },
      hourly: [],
      daily: [{ date: '2026-12-31', minC: 15, maxC: 28, popPct: 0, rainMm: 12, condition: 'clear' }],
    };
    expect(advisories(w).map((x) => x.key)).toEqual(['windy', 'skipIrrigation']);
  });
});

describe('web parity 50: screens', () => {
  beforeEach(async () => {
    await setLanguage('en');
    mockGet.mockReset();
    mockPut.mockReset();
  });
  it('shows today’s use and the sent messages', async () => {
    mockMe = { userId: 'u-1', roles: [], permissions: ['crm.greeting.manage'] };
    mockGet.mockImplementation((path: string) =>
      Promise.resolve(
        path === '/whatsapp/status'
          ? { on: true, dailyLimit: 100, usedToday: 3 }
          : {
              items: [
                { id: 'm1', createdAt: '2026-12-31T10:00:00Z', customerName: 'Asha', status: 'SENT' },
              ],
            },
      ),
    );
    await render(<WhatsAppScreen />, { wrapper });
    expect(await screen.findByText('WhatsApp today: 3 of 100 used.')).toBeTruthy();
    expect(await screen.findByText('Asha')).toBeTruthy();
  });
  it('sends the authkey once with a key, then clears the box', async () => {
    mockMe = { userId: 'u-2', roles: ['platform_admin'], permissions: [] };
    mockGet.mockImplementation((path: string) =>
      Promise.resolve(
        path === '/platform/comms/whatsapp'
          ? {
              configured: true,
              enabled: true,
              integratedNumber: '910000000000',
              secretLast4: 'abcd',
              serverReady: true,
              franchises: [],
            }
          : { items: [] },
      ),
    );
    mockPut.mockResolvedValue({});
    await render(<PlatformWhatsAppScreen />, { wrapper });
    const box = await screen.findByLabelText('MSG91 authkey');
    expect(box.props.secureTextEntry).toBe(true);
    await fireEvent.changeText(box, 'dummy-test-value');
    await fireEvent.press(screen.getByText('Save'));
    expect(await screen.findByText('WhatsApp settings saved.')).toBeTruthy();
    expect(mockPut).toHaveBeenCalledWith('/platform/comms/whatsapp', {
      body: { enabled: true, integratedNumber: '910000000000', secret: 'dummy-test-value' },
      idempotencyKey: 'key-1',
    });
    expect(screen.getByLabelText('MSG91 authkey').props.value).toBe('');
  });
});
