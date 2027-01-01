import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ai from '../i18n-parts/ai.json';
import parts from '../i18n-parts/wp58.json';
import { i18n, setLanguage } from '../src/i18n';
import AssistantScreen from '../src/features/ai/AssistantScreen';
import { pickBranch, pickBranchForModel } from '../src/features/ai/proposals';
import { ApiError } from '../src/api/errors';

const mockGet = jest.fn();
const mockPost = jest.fn();
let mockId = 0;
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'signedIn',
    me: { userId: 'u-1', roles: [], permissions: undefined },
    client: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a) },
    signOut: jest.fn(),
  }),
}));
jest.mock('../src/device', () => ({ newId: () => `key-${++mockId}` }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));

const PID = '22222222-2222-4222-8222-222222222222';
const CID = '11111111-1111-4111-8111-111111111111';
const HASH = 'a'.repeat(64);

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
beforeAll(() => {
  for (const lg of ['en', 'hi', 'mr'] as const) {
    i18n.addResourceBundle(lg, 'translation', (ai as Record<string, object>)[lg], true, true);
    i18n.addResourceBundle(lg, 'translation', (parts as Record<string, object>)[lg], true, true);
  }
});

/** What the fake server does; each test changes only what it is about. */
let server: {
  capabilities: unknown;
  expiresIn: number;
  approve: () => Promise<unknown>;
  execute: () => Promise<unknown>;
  state: () => unknown;
  cancel: () => Promise<unknown>;
  branches: unknown[];
  tool: { name: string; input: Record<string, unknown> };
};
const done = () =>
  Promise.resolve({ result: { ref: 'r-1' }, verification: { verified: true, record: { id: 'r-1' } } });

beforeEach(async () => {
  [mockGet, mockPost].forEach((m) => m.mockReset());
  mockId = 0;
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retryDelay: 0 } } });
  await setLanguage('en');
  server = {
    capabilities: { chatWrites: true, approvalRequired: true },
    expiresIn: 600_000,
    approve: () => Promise.resolve({ approvalId: PID }),
    execute: done,
    state: () => ({ id: PID, state: 'APPROVED', domainRef: null }),
    cancel: () => Promise.resolve({ state: 'REJECTED' }),
    branches: [{ id: 'b-1', name: 'Main', code: 'MN', status: 'ACTIVE' }],
    tool: { name: 'add_customer', input: { name: 'Ramesh', mobile: '9876543210' } },
  };
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/assistant/capabilities') return server.capabilities;
    if (path === '/branches') return { items: server.branches };
    if (path === `/customers/${CID}`) return { id: CID, name: 'Ramesh', mobile: '9876543210' };
    if (path === `/assistant/proposals/${PID}`) return server.state();
    throw new Error(`unexpected GET ${path}`);
  });
  let chats = 0;
  mockPost.mockImplementation((path: string) => {
    if (path === '/assistant/chat')
      return Promise.resolve(
        ++chats === 1
          ? { content: [{ type: 'tool_use', id: 't1', ...server.tool }], stopReason: 'tool_use' }
          : { content: [{ type: 'text', text: 'Model finished.' }], stopReason: 'end_turn' },
      );
    if (path === '/assistant/proposals')
      return Promise.resolve({
        proposalId: PID,
        display: [
          ['Action', 'Add customer'],
          ['Name', 'Ramesh (from the server)'],
        ],
        payloadHash: HASH,
        expiresAt: new Date(Date.now() + server.expiresIn).toISOString(),
        tier: null,
      });
    if (path === `/assistant/proposals/${PID}/approval`) return server.approve();
    if (path === `/assistant/proposals/${PID}/execute`) return server.execute();
    if (path === `/assistant/proposals/${PID}/cancel`) return server.cancel();
    return Promise.reject(new Error(`unexpected POST ${path}`));
  });
});

const type = async (q: string) => {
  await fireEvent.changeText(screen.getByLabelText('Type your question'), q);
  await fireEvent.press(screen.getByLabelText('Send'));
};
const posted = () => mockPost.mock.calls.map((c) => c[0]).filter((p) => p !== '/assistant/chat');
const toolResult = () =>
  mockPost.mock.calls
    .filter((c) => c[0] === '/assistant/chat')
    .at(-1)![1]
    .body.messages.at(-1).content[0].content as string;
async function open(question = 'add ramesh 9876543210') {
  const view = await render(<AssistantScreen />, { wrapper });
  await type(question);
  return view;
}

test('nothing is written before the confirm button; the card shows the server rows; then approve and execute', async () => {
  await open();
  await screen.findByText('Name: Ramesh (from the server)');
  expect(posted()).toEqual(['/assistant/proposals']);
  expect(mockPost.mock.calls[1][1]).toMatchObject({
    body: {
      action: 'customer.create',
      origin: 'model',
      arguments: { name: 'Ramesh', mobile: '9876543210' },
    },
    idempotencyKey: expect.any(String),
  });
  await type('yes');
  expect(posted()).toEqual(['/assistant/proposals']);

  await fireEvent.press(screen.getByLabelText('Add customer'));
  await screen.findByText('Saved: the customer was added.');
  await screen.findByText('Model finished.');
  expect(posted()).toEqual([
    '/assistant/proposals',
    `/assistant/proposals/${PID}/approval`,
    `/assistant/proposals/${PID}/execute`,
  ]);
  const calls = mockPost.mock.calls.filter((c) => c[0] !== '/assistant/chat');
  expect(calls[1]![1].body).toEqual({ confirmation: { payloadHash: HASH } });
  expect(new Set(calls.map((c) => c[1].idempotencyKey)).size).toBe(3);
  expect(toolResult()).toBe('Customer created (id r-1).');
  expect(posted()).not.toContain('/customers');
});

test('Cancel cancels the proposal on the server and writes nothing', async () => {
  await open();
  await fireEvent.press(await screen.findByLabelText('Cancel'));
  await screen.findByText('Model finished.');
  expect(posted()).toEqual(['/assistant/proposals', `/assistant/proposals/${PID}/cancel`]);
  expect(toolResult()).toBe('The person said no. Nothing was changed.');
});

test('leaving the screen cancels the waiting proposal', async () => {
  const view = await open();
  await screen.findByText('Add customer Ramesh?');
  await view.unmount();
  await waitFor(() =>
    expect(posted()).toEqual(['/assistant/proposals', `/assistant/proposals/${PID}/cancel`]),
  );
});

test('an expired card disappears; the server decides expiry, so nothing is sent', async () => {
  server.expiresIn = 300;
  await open();
  await screen.findByText('That request expired. Nothing was changed.');
  await screen.findByText('Model finished.');
  expect(posted()).toEqual(['/assistant/proposals']);
  expect(screen.queryByLabelText('Add customer')).toBeNull();
});

test('a server that does not ask for approval: nothing is proposed', async () => {
  server.capabilities = { chatWrites: true };
  await open();
  await screen.findByText('Model finished.');
  expect(posted()).toEqual([]);
});

test('a refused execution whose state can be cancelled is reported as not saved', async () => {
  server.execute = () =>
    Promise.reject(new ApiError(409, { title: 'DUPLICATE_MOBILE', detail: 'mobile already used' }));
  await open();
  await fireEvent.press(await screen.findByLabelText('Add customer'));
  await screen.findByText('The customer was not added. mobile already used');
  expect(toolResult()).toBe('Not done: mobile already used Nothing was changed.');
  expect(screen.queryByText('Saved: the customer was added.')).toBeNull();
});

test('a lost answer is settled by reading the state; nothing is executed twice', async () => {
  server.execute = () => Promise.reject(new ApiError(0, null));
  server.state = () => ({ id: PID, state: 'EXECUTED', domainRef: 'r-9' });
  await open();
  await fireEvent.press(await screen.findByLabelText('Add customer'));
  await screen.findByText('Saved: the customer was added.');
  expect(posted().filter((p) => p.endsWith('/execute'))).toHaveLength(1);
});

test('when nobody can say, it is said so and "saved" is never claimed', async () => {
  server.execute = () => Promise.reject(new ApiError(0, null));
  server.state = () => {
    throw new ApiError(0, null);
  };
  await open();
  await fireEvent.press(await screen.findByLabelText('Add customer'));
  await screen.findByText(/I could not confirm whether the customer was added/);
  await screen.findByText('Model finished.');
  expect(toolResult()).toMatch(/^Unknown: .*Do not try again\.$/);
  expect(screen.queryByText('Saved: the customer was added.')).toBeNull();
});

test('an unverified answer is not success', async () => {
  server.execute = () => Promise.resolve({ result: { ref: 'r-1' }, verification: { verified: false } });
  await open();
  await fireEvent.press(await screen.findByLabelText('Add customer'));
  await screen.findByText(/The customer was not added\./);
  expect(screen.queryByText('Saved: the customer was added.')).toBeNull();
});

test('a payment goes through the proposal with the amount as a string and the only branch', async () => {
  server.tool = { name: 'record_payment', input: { customerId: CID, amount: 500, mode: 'CASH' } };
  await open('received 500 from ramesh in cash');
  await fireEvent.press(await screen.findByLabelText('Record ₹500.00'));
  await screen.findByText('Saved: the payment was recorded.');
  expect(mockPost.mock.calls[1][1].body).toEqual({
    action: 'receipt.create',
    origin: 'model',
    arguments: { customerId: CID, branchId: 'b-1', modeCode: 'CASH', amount: '500.00' },
  });
  expect(posted()).not.toContain('/receipts');
});

test('with several branches the model does not choose: the person is asked', async () => {
  server.branches = [
    { id: 'b-1', name: 'Main', status: 'ACTIVE' },
    { id: 'b-2', name: 'Market', status: 'ACTIVE' },
  ];
  server.tool = {
    name: 'record_payment',
    input: { customerId: CID, amount: 500, mode: 'CASH', branch: 'Market' },
  };
  await open('received 500 from ramesh in cash');
  await screen.findByText('Model finished.');
  expect(posted()).toEqual([]);
  expect(toolResult()).toMatch(/which branch/);
});

test('the branch rules', () => {
  const two = [
    { id: 'b-1', name: 'Main', code: 'MN', status: 'ACTIVE' },
    { id: 'b-2', name: 'Market', code: 'MK', status: 'ACTIVE' },
    { id: 'b-3', name: 'Old', status: 'INACTIVE' },
  ];
  expect(pickBranch(two, '').branch).toBeNull();
  expect(pickBranch(two, 'market branch').branch?.id).toBe('b-2');
  expect(pickBranch(two, 'Old').branch).toBeNull();
  expect(pickBranchForModel(two, 'Market', 'cash at market branch').branch?.id).toBe('b-2');
  expect(pickBranchForModel(two, 'Market', 'cash at main').branch).toBeNull();
  expect(pickBranchForModel(two, 'Market', 'main or market').branch).toBeNull();
});
