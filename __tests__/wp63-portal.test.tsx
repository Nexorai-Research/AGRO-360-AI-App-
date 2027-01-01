import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { setLanguage } from '../src/i18n';
import PortalScreen from '../src/features/portal/PortalScreen';

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockStore.set(k, v),
  deleteItemAsync: async (k: string) => void mockStore.delete(k),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../src/auth/AuthProvider', () => ({ useAuth: () => ({ me: null, client: null }) }));
jest.mock('../src/device', () => ({ newId: () => 'key-1' }));

const calls: { url: string; init: RequestInit }[] = [];
const reply = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body });
const answers: Record<string, unknown> = {
  '/portal/auth/otp': { message: 'sent' },
  '/portal/auth/verify': { token: 'tenant.secret' },
  '/portal/me': { name: 'Ramesh', code: 'CUS-1', shop: 'Demo Agro' },
  '/portal/me/outstanding': { outstanding: '815.45' },
  '/portal/me/invoices?limit=20': { items: [{ number: 'INV-1', d: '2027-01-01', sku_name: 'Urea', line_total: '266.50' }] },
  '/portal/me/loyalty': { points: 12, tier: null },
  '/portal/me/crops': { items: [] },
};
let expired = false;

beforeEach(async () => {
  mockStore.clear();
  calls.length = 0;
  expired = false;
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const path = url.slice(url.indexOf('/portal'));
    if (expired) return reply(401, { title: 'UNAUTHENTICATED' });
    return reply(200, answers[path] ?? {});
  }) as never;
  await setLanguage('en');
});

const headers = (i: number) => calls[i]!.init.headers as Record<string, string>;

it('signs a farmer in with a code, keeps the token in secure storage and shows only their own data', async () => {
  await render(<PortalScreen />);
  await fireEvent.changeText(screen.getByLabelText('Shop code (ask your shop)'), 'DEMO');
  await fireEvent.changeText(screen.getByLabelText('10-digit mobile'), '9000000001');
  await fireEvent.press(screen.getByText('Send code'));
  await fireEvent.changeText(await screen.findByLabelText('6-digit code'), '123456');
  await fireEvent.press(screen.getByText('Sign in'));
  expect(await screen.findByText('Ramesh')).toBeTruthy();
  expect(screen.getByText('Urea')).toBeTruthy();
  expect(mockStore.get('agro360.portal')).toBe('tenant.secret');
  expect(headers(0)['Idempotency-Key']).toBe('key-1');
  expect(headers(0).Authorization).toBeUndefined();
  const me = calls.find((c) => c.url.endsWith('/portal/me'))!;
  expect((me.init.headers as Record<string, string>).Authorization).toBe('Bearer tenant.secret');
});

it('drops an expired session and asks to sign in again', async () => {
  mockStore.set('agro360.portal', 'old.token');
  expired = true;
  await render(<PortalScreen />);
  expect(await screen.findByText('Please sign in again.')).toBeTruthy();
  await waitFor(() => expect(mockStore.has('agro360.portal')).toBe(false));
});
