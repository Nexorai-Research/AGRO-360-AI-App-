import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createClient } from '../src/api/client';
import { clearPass, currentPass, loadPass, savePass, type Pass } from '../src/auth/impersonation';
import CredentialsScreen from '../src/features/credentials/CredentialsScreen';
import { generatePassword, passwordProblems } from '../src/features/credentials/logic';
import { saveOfflineSale, syncNow } from '../src/features/offline/offline';
import { setLanguage } from '../src/i18n';

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPut = jest.fn();
const mockImpersonate = jest.fn();
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    me: { userId: 'u-1', roles: [], permissions: undefined },
    client: {
      get: (...a: unknown[]) => mockGet(...a),
      post: (...a: unknown[]) => mockPost(...a),
      put: (...a: unknown[]) => mockPut(...a),
    },
    impersonate: (...a: unknown[]) => mockImpersonate(...a),
  }),
}));
let mockId = 0;
jest.mock('../src/device', () => ({
  newId: () => `key-${++mockId}`,
  getDeviceId: async () => 'dev-1',
  getAppVersion: () => '1.0.0',
}));

const later = () => new Date(Date.now() + 60_000).toISOString();
const pass = (expiresAt = later()): Pass => ({
  token: 'pass-token',
  expiresAt,
  mode: 'OPERATE',
  user: { id: 'u-2', fullName: 'Ramesh Patil', username: 'ramesh' },
});
let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);
const user = {
  id: 'u-2',
  fullName: 'Ramesh Patil',
  username: 'ramesh',
  loginId: 'ramesh@kisan',
  mobile: '9876543210',
  status: 'ACTIVE',
  hasSignIn: true,
  method: 'ADMIN_CREDENTIALS',
  passwordViewable: true,
  passwordSet: true,
};
beforeEach(async () => {
  [mockGet, mockPost, mockPut, mockImpersonate].forEach((m) => m.mockReset());
  mockStore.clear();
  await clearPass();
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await setLanguage('en');
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/credentials/users') return { items: [user] };
    if (path === '/users/u-2/issued-password') return { available: true, password: 'Secret#Pass9' };
    return { items: [] };
  });
});

const answer = (status: number, body: unknown) =>
  ({ status, ok: status < 300, json: async () => body, headers: { get: () => null } }) as unknown as Response;
const makeClient = (fetchImpl: jest.Mock) => {
  const onSignedOut = jest.fn();
  const onPassEnded = jest.fn();
  const refreshToken = jest.fn(async () => 'new-token');
  const client = createClient({
    baseUrl: 'https://api',
    appVersion: '1',
    getToken: async () => 'admin-token',
    refreshToken,
    onSignedOut,
    onPassEnded,
    getPass: currentPass,
    uuid: () => 'id',
    fetchImpl: fetchImpl as unknown as typeof fetch,
  });
  return { client, onSignedOut, onPassEnded, refreshToken };
};

describe('web parity 47: the pass', () => {
  it("travels next to the admin's own token, and not at all without a pass", async () => {
    const f = jest.fn(async (_u: string, _i: RequestInit) => answer(200, {}));
    const { client } = makeClient(f);
    await client.get('/me');
    expect(f.mock.calls[0]![1].headers).not.toHaveProperty('X-Impersonation');
    await savePass(pass());
    await client.get('/me');
    expect(f.mock.calls[1]![1].headers).toMatchObject({
      Authorization: 'Bearer admin-token',
      'X-Impersonation': 'pass-token',
    });
  });
  it('an ended pass is dropped without signing the admin out', async () => {
    await savePass(pass());
    const f = jest.fn(async () => answer(401, { title: 'IMPERSONATION_ENDED' }));
    const c = makeClient(f);
    await expect(c.client.get('/x')).rejects.toMatchObject({ code: 'IMPERSONATION_ENDED' });
    expect(c.onPassEnded).toHaveBeenCalledWith('pass-token');
    expect(c.refreshToken).not.toHaveBeenCalled();
    expect(c.onSignedOut).not.toHaveBeenCalled();
  });
  it('a request is refused, not sent as the admin, once the pass has run out', async () => {
    await savePass(pass(new Date(Date.now() - 1000).toISOString()));
    const f = jest.fn();
    const c = makeClient(f);
    await expect(c.client.post('/x', { body: {} })).rejects.toMatchObject({ code: 'IMPERSONATION_ENDED' });
    expect(f).not.toHaveBeenCalled();
    expect(c.onPassEnded).toHaveBeenCalled();
  });
  it('is kept in secure storage, brought back while valid and dropped when old', async () => {
    await savePass(pass());
    expect(mockStore.get('agro360.impersonation')).toContain('pass-token');
    expect((await loadPass())?.token).toBe('pass-token');
    await clearPass();
    mockStore.set('agro360.impersonation', JSON.stringify(pass('2000-01-01T00:00:00Z')));
    expect(await loadPass()).toBeNull();
    expect(mockStore.has('agro360.impersonation')).toBe(false);
  });
  it('stops offline saving and sending while another account is open', async () => {
    await savePass(pass());
    const post = jest.fn();
    expect(await syncNow({ post } as never, 'u-2', true)).toBeNull();
    await expect(saveOfflineSale('u-2', {} as never, {} as never)).rejects.toMatchObject({
      code: 'IMPERSONATION_OFFLINE',
    });
    expect(post).not.toHaveBeenCalled();
  });
});

describe('web parity 47: password rules', () => {
  it('names what is wrong and generates one that passes', () => {
    expect(passwordProblems('')).toEqual(['required']);
    expect(passwordProblems('password123')).toContain('common');
    expect(passwordProblems('ramesh2027x', { username: 'ramesh' })).toContain('username');
    let n = 0;
    const g = generatePassword((len) => Uint8Array.from({ length: len }, () => (n += 37) % 251));
    expect(g).toHaveLength(14);
    expect(passwordProblems(g)).toEqual([]);
  });
});

describe('web parity 47: the screen', () => {
  it('shows an issued password only on request, never in the query cache', async () => {
    await render(<CredentialsScreen />, { wrapper });
    await fireEvent.press(await screen.findByText('Show password'));
    expect(await screen.findByText('Password: Secret#Pass9')).toBeTruthy();
    const cached = JSON.stringify(
      qc
        .getQueryCache()
        .getAll()
        .map((q) => q.state.data),
    );
    expect(cached).not.toContain('Secret#Pass9');
    await fireEvent.press(screen.getByText('Hide password'));
    expect(screen.queryByText('Password: Secret#Pass9')).toBeNull();
  });
  it('changes the username and the password with their own keys', async () => {
    mockPut.mockResolvedValue({ username: 'ramesh2', loginId: 'ramesh2@kisan' });
    mockPost.mockResolvedValue({ ok: true });
    await render(<CredentialsScreen />, { wrapper });
    await fireEvent.press(await screen.findByText('Change username / password'));
    await fireEvent.changeText(screen.getByLabelText('Username'), 'ramesh2');
    await fireEvent.changeText(screen.getByLabelText('New password'), 'Kh3t-Pani-91');
    await fireEvent.changeText(screen.getByLabelText('Confirm new password'), 'Kh3t-Pani-91');
    await fireEvent.press(screen.getByText('Save'));
    expect(await screen.findByText('Credentials ready')).toBeTruthy();
    expect(mockPut).toHaveBeenCalledWith('/users/u-2/username', {
      body: { username: 'ramesh2' },
      idempotencyKey: expect.any(String),
    });
    expect(mockPost).toHaveBeenCalledWith('/users/u-2:reset-password', {
      body: { password: 'Kh3t-Pani-91', confirmPassword: 'Kh3t-Pani-91' },
      idempotencyKey: expect.any(String),
    });
    expect(mockPut.mock.calls[0][1].idempotencyKey).not.toBe(mockPost.mock.calls[0][1].idempotencyKey);
  });
  it("asks before opening a user's account", async () => {
    mockImpersonate.mockResolvedValue(undefined);
    await render(<CredentialsScreen />, { wrapper });
    await fireEvent.press(await screen.findByText("Open user's screen"));
    expect(mockImpersonate).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Open account'));
    await waitFor(() => expect(mockImpersonate).toHaveBeenCalledWith('u-2', expect.any(String)));
  });
  it('hides password actions from inside an account', async () => {
    await savePass(pass());
    await render(<CredentialsScreen />, { wrapper });
    expect(await screen.findByText('Ramesh Patil')).toBeTruthy();
    expect(screen.queryByText('Show password')).toBeNull();
    expect(screen.queryByText('Change username / password')).toBeNull();
    expect(screen.queryByText("Open user's screen")).toBeNull();
  });
});
