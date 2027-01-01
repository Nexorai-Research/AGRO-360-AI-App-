import { Text } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AuthProvider, useAuth } from '../src/auth/AuthProvider';
import { currentPass, useImpersonation } from '../src/auth/impersonation';
import { Button } from '../src/ui/Button';

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));
jest.mock('../src/device', () => ({ newId: () => 'id', getAppVersion: () => '1' }));
jest.mock('../src/auth/auth', () => ({
  restore: jest.fn(async () => true),
  accessToken: jest.fn(async () => 'admin-token'),
  refresh: jest.fn(async () => null),
  signOut: jest.fn(async () => undefined),
}));

const calls: { url: string; pass?: string }[] = [];
const json = (status: number, body: unknown) => ({
  status,
  ok: status < 300,
  json: async () => body,
  headers: { get: () => null },
});
beforeAll(() => {
  globalThis.fetch = jest.fn(async (url: string, init: { headers: Record<string, string> }) => {
    const pass = init.headers['X-Impersonation'];
    calls.push({ url, pass });
    if (url.endsWith(':impersonate'))
      return json(200, {
        token: 'pass-token',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        mode: 'OPERATE',
        user: { id: 'u-2', fullName: 'Ramesh', username: 'ramesh' },
      });
    if (url.endsWith('/me')) return json(200, { userId: pass ? 'user' : 'admin', roles: [] });
    return json(200, {});
  }) as unknown as typeof fetch;
});

function Probe() {
  const a = useAuth();
  const pass = useImpersonation();
  return (
    <>
      <Text>
        {a.status} {a.me?.userId} {pass ? 'inside' : 'own'}
      </Text>
      <Button label="open" onPress={() => void a.impersonate('u-2', 'k')} />
      <Button label="back" onPress={() => void a.endImpersonation()} />
    </>
  );
}

it('opens a user account and returns, keeping the admin signed in', async () => {
  await render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  expect(await screen.findByText('signedIn admin own')).toBeTruthy();
  await fireEvent.press(screen.getByText('open'));
  expect(await screen.findByText('signedIn user inside')).toBeTruthy();
  expect(mockStore.get('agro360.impersonation')).toContain('pass-token');
  calls.length = 0;
  await fireEvent.press(screen.getByText('back'));
  expect(await screen.findByText('signedIn admin own')).toBeTruthy();
  await waitFor(() => expect(currentPass()).toBeNull());
  expect(mockStore.size).toBe(0);
  expect(calls.find((c) => c.url.endsWith('/impersonation:end'))?.pass).toBe('pass-token');
  expect(calls.find((c) => c.url.endsWith('/me'))?.pass).toBeUndefined();
});
