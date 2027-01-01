import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import parts from '../i18n-parts/wp58.json';
import { i18n, setLanguage } from '../src/i18n';
import { ApiError } from '../src/api/errors';
import { offlineOps, openOffline, resetOffline, resetSyncBackoff } from '../src/features/offline/offline';
import PosScreen from '../src/features/pos/PosScreen';
import FollowUpScreen from '../src/features/collections/FollowUpScreen';
import { counterPromise } from '../src/features/collections/promise-flow';

const mockGet = jest.fn();
const mockPost = jest.fn();
let mockId = 0;
let mockPerms: string[] | undefined;
const mockClient = { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a) };
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'signedIn',
    me: { userId: 'u-1', roles: [], permissions: mockPerms },
    client: mockClient,
  }),
}));
jest.mock('../src/device', () => ({
  newId: () => `id-${++mockId}`,
  getDeviceId: () => Promise.resolve('dev-12345678'),
  getAppVersion: () => '1.0.0',
}));
jest.mock('../src/features/stock/BarcodeScanner', () => ({ BarcodeScanner: () => null }));
jest.mock('expo-secure-store', () => {
  const m = new Map<string, string>();
  return {
    getItemAsync: (k: string) => Promise.resolve(m.get(k) ?? null),
    setItemAsync: (k: string, v: string) => {
      if (!/^[A-Za-z0-9._-]+$/.test(k)) return Promise.reject(new Error(`bad key ${k}`));
      if (v.length > 2048) return Promise.reject(new Error('too big'));
      m.set(k, v);
      return Promise.resolve();
    },
    deleteItemAsync: (k: string) => Promise.resolve(void m.delete(k)),
    __m: m,
  };
});
jest.mock('expo-file-system', () => {
  const files = new Map<string, string>();
  class File {
    name: string;
    constructor(_dir: unknown, name: string) {
      this.name = name;
    }
    get exists() {
      return files.has(this.name);
    }
    create() {
      files.set(this.name, '');
    }
    write(s: string) {
      files.set(this.name, s);
    }
    text() {
      return Promise.resolve(files.get(this.name) ?? '');
    }
  }
  return { File, Paths: { document: 'doc' }, __files: files };
});

const urea = {
  id: 'p-1',
  code: 'URE-50',
  name: 'Urea 50kg',
  status: 'ACTIVE',
  sellable: true,
  saleBlocked: false,
  banned: false,
  mrp: '300.00',
  sellingPrice: '280.00',
  baseUomCode: 'BAG',
  primaryBarcode: '890',
};
const preview = {
  docType: 'TAX_INVOICE',
  placeOfSupply: '27',
  totals: {
    gross: '280.00',
    discount: '0.00',
    taxable: '280.00',
    cgst: '0.00',
    sgst: '0.00',
    igst: '0.00',
    roundOff: '0.00',
    total: '280.00',
  },
};
const pending = {
  id: 'p-9',
  customerId: 'c-1',
  customerName: 'Sita',
  promisedAmount: '500.00',
  promiseDate: '2099-01-05',
  madeOn: '2026-12-01',
  status: 'PENDING',
  receivedAmount: '0.00',
  receivedLive: '100.00',
  note: null,
};
let waiting: unknown[];
let offline: boolean;
let promisePost: () => Promise<unknown>;

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
beforeAll(() => {
  for (const lg of ['en', 'hi', 'mr'] as const)
    i18n.addResourceBundle(lg, 'translation', (parts as Record<string, object>)[lg], true, true);
});
beforeEach(async () => {
  mockGet.mockReset();
  mockPost.mockReset();
  mockId = 0;
  mockPerms = undefined;
  waiting = [];
  offline = false;
  promisePost = () => Promise.resolve({ id: 'pr-1' });
  resetOffline();
  resetSyncBackoff();
  (jest.requireMock('expo-secure-store') as { __m: Map<string, string> }).__m.clear();
  (jest.requireMock('expo-file-system') as { __files: Map<string, string> }).__files.clear();
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retryDelay: 0 } } });
  await setLanguage('en');
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/branches') return { items: [{ id: 'b-1', name: 'Main', status: 'ACTIVE' }] };
    if (path === '/warehouses')
      return { items: [{ id: 'w-1', branchId: 'b-1', name: 'Shop', status: 'ACTIVE', sellable: true }] };
    if (path === '/settings/payment-modes') return { items: [{ code: 'CASH', enabled: true }] };
    if (path === '/products') return { items: [urea] };
    if (path === '/customers') return { items: [{ id: 'c-1', name: 'Sita' }] };
    if (path === '/credit/promises') return { items: waiting };
    return { items: [] };
  });
  mockPost.mockImplementation(async (path: string) => {
    if (path === '/sales/invoices/preview') {
      if (offline) throw new ApiError(0, null);
      return preview;
    }
    if (path === '/sales/invoices')
      return {
        invoiceId: 'i-1',
        number: 'INV-1',
        total: '280.00',
        creditAmount: '180.00',
        changeDue: '0.00',
      };
    return promisePost();
  });
});

/** One product, the customer Sita, the payment panel open. */
async function counter(paid?: string) {
  await render(<PosScreen />, { wrapper });
  await fireEvent.changeText(await screen.findByLabelText(i18n.t('pos.searchProduct')), 'urea');
  await fireEvent.press(await screen.findByLabelText('Urea 50kg', {}, { timeout: 3000 }));
  await fireEvent.changeText(screen.getByLabelText(i18n.t('pos.searchCustomer')), 'sita');
  await fireEvent.press(await screen.findByLabelText('Sita', {}, { timeout: 3000 }));
  await screen.findByText(offline ? 'Estimate: ₹280.00' : 'Total ₹280.00', {}, { timeout: 3000 });
  await fireEvent.press(screen.getByLabelText('Take payment'));
  if (paid) await fireEvent.changeText(screen.getByLabelText('Amount in CASH'), paid);
}
const day = () => screen.getByLabelText(i18n.t('wp48.reminder'));
const TICK = 'The customer promises to pay by this date';
const posts = (p: string) => mockPost.mock.calls.filter((c) => c[0] === p);
const PROMISES = '/customers/c-1/promises';

describe('the counter promise', () => {
  test('ticked: the credit left is recorded for the reminder day after the bill is saved', async () => {
    await counter('100');
    expect(screen.queryByLabelText(TICK)).toBeNull(); // no date, nothing to promise
    await fireEvent.changeText(day(), '2099-03-01');
    await fireEvent.press(screen.getByLabelText(TICK));
    expect(posts(PROMISES)).toHaveLength(0);
    await fireEvent.press(screen.getByLabelText('Finalize bill'));
    expect(await screen.findByText('Promise recorded.')).toBeTruthy();
    expect(posts(PROMISES)[0]![1]).toEqual({
      body: {
        amount: '180.00',
        promiseDate: '2099-03-01',
        note: 'Promised at the counter, bill INV-1',
        replaces: [],
      },
      idempotencyKey: expect.any(String),
    });
  });

  test('not ticked: no promise', async () => {
    await counter('100');
    await fireEvent.changeText(day(), '2099-03-01');
    await fireEvent.press(screen.getByLabelText('Finalize bill'));
    await screen.findByText('Bill INV-1 saved');
    expect(posts(PROMISES)).toHaveLength(0);
  });

  test('without the right to record promises there is no tick', async () => {
    mockPerms = ['sales.pos.use'];
    await counter('100');
    await fireEvent.changeText(day(), '2099-03-01');
    expect(screen.queryByLabelText(TICK)).toBeNull();
  });

  test('an earlier pending promise is replaced only after the person says so', async () => {
    waiting = [pending];
    await counter('100');
    await fireEvent.changeText(day(), '2099-03-01');
    await fireEvent.press(screen.getByLabelText(TICK));
    await fireEvent.press(screen.getByLabelText('Finalize bill'));
    expect(await screen.findByText('Replace the pending promise?')).toBeTruthy();
    expect(screen.getByText('₹500.00 due 2099-01-05 (received so far ₹100.00)')).toBeTruthy();
    expect(posts(PROMISES)).toHaveLength(0);
    await fireEvent.press(screen.getByLabelText('Keep the earlier one'));
    expect(await screen.findByText('The promise was not recorded: the earlier one was kept.')).toBeTruthy();
    expect(posts(PROMISES)).toHaveLength(0);
  });

  test('a lost answer is not called a failure or a success', async () => {
    promisePost = () => Promise.reject(new ApiError(0, null));
    await counter('100');
    await fireEvent.changeText(day(), '2099-03-01');
    await fireEvent.press(screen.getByLabelText(TICK));
    await fireEvent.press(screen.getByLabelText('Finalize bill'));
    expect(await screen.findByText(/Could not confirm whether the promise was recorded/)).toBeTruthy();
    expect(screen.getByText('Bill INV-1 saved')).toBeTruthy();
  });

  test('why nothing is recorded', () => {
    const base = { creditAmount: '10.00', reminderDate: '2099-01-02', billNumber: 'X', today: '2099-01-01' };
    expect(counterPromise({ ...base, creditAmount: '0.00' })).toEqual({ why: 'nothingOwed' });
    expect(counterPromise({ ...base, reminderDate: '' })).toEqual({ why: 'noDate' });
    expect(counterPromise({ ...base, reminderDate: '2099-01-01' })).toEqual({ why: 'dateNotLater' });
  });
});

describe('a bill saved offline', () => {
  async function ready() {
    const { store } = await openOffline('u-1');
    const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
    await store.put('meta:grant', {
      grant: JSON.stringify({ v: 1, deviceId: 'dev-12345678', expiresAt }),
      signature: 'sig',
      expiresAt,
    });
    offline = true;
  }

  test('all on credit: the reminder date goes with the saved bill; no promise tick', async () => {
    await ready();
    await counter();
    await fireEvent.changeText(day(), '2099-03-01');
    expect(screen.queryByLabelText(TICK)).toBeNull();
    await fireEvent.press(await screen.findByText('Save bill offline'));
    await screen.findByText(/Saved offline as/);
    const [op] = await offlineOps('u-1');
    expect(op!.payload).toMatchObject({ customerId: 'c-1', reminderDate: '2099-03-01' });
  });

  test('something paid now: no reminder date, as the server could find the bill fully paid', async () => {
    await ready();
    await counter();
    await fireEvent.changeText(day(), '2099-03-01');
    await fireEvent.changeText(screen.getByLabelText('Amount in CASH'), '100');
    expect(screen.queryByLabelText(i18n.t('wp48.reminder'))).toBeNull();
    await fireEvent.press(await screen.findByText('Save bill offline'));
    await screen.findByText(/Saved offline as/);
    expect((await offlineOps('u-1'))[0]!.payload).not.toHaveProperty('reminderDate');
  });

  test('a date that is not a day stops the save', async () => {
    await ready();
    await counter();
    await fireEvent.changeText(day(), '2099-02-30');
    await waitFor(() =>
      expect(screen.getByLabelText('Save bill offline').props.accessibilityState?.disabled).toBe(true),
    );
  });

  test('a credit rate chosen offline: the estimate says the rate is not in it', async () => {
    await ready();
    await counter();
    await fireEvent.press(screen.getByLabelText(i18n.t('wp48.rate.credit')));
    expect(
      await screen.findByText('The credit or wholesale rate is not included in this estimate.'),
    ).toBeTruthy();
  });
});

describe('a new promise on the follow-up screen', () => {
  async function fill() {
    await render(<FollowUpScreen />, { wrapper });
    await fireEvent.press(screen.getByLabelText('Promises'));
    await fireEvent.press(await screen.findByLabelText('New promise to pay'));
    await fireEvent.changeText(screen.getByLabelText('Search customer'), 'sit');
    await fireEvent.press(await screen.findByLabelText('Sita'));
    await fireEvent.changeText(screen.getByLabelText('Amount promised'), '900');
    await fireEvent.changeText(screen.getByLabelText(i18n.t('followup.promiseDate')), '2099-03-10');
    await fireEvent.press(screen.getByLabelText('Save promise'));
  }

  test('asks before replacing, and sends the ids that were shown', async () => {
    waiting = [pending];
    await fill();
    expect(await screen.findByText('Replace the pending promise?')).toBeTruthy();
    expect(posts(PROMISES)).toHaveLength(0);
    await fireEvent.press(screen.getByLabelText('Replace it'));
    await waitFor(() => expect(posts(PROMISES)).toHaveLength(1));
    expect(posts(PROMISES)[0]![1].body).toMatchObject({ amount: '900', replaces: ['p-9'] });
  });

  test('keeping the earlier one sends nothing and keeps the form', async () => {
    waiting = [pending];
    await fill();
    await fireEvent.press(await screen.findByLabelText('Keep the earlier one'));
    expect(await screen.findByText('The promise was not recorded: the earlier one was kept.')).toBeTruthy();
    expect(posts(PROMISES)).toHaveLength(0);
    expect(screen.getByLabelText('Amount promised').props.value).toBe('900');
  });

  test('the list changed meanwhile: it looks and asks again, with a new key', async () => {
    waiting = [pending];
    let n = 0;
    promisePost = () => {
      if (++n > 1) return Promise.resolve({});
      waiting = [pending, { ...pending, id: 'p-10' }];
      return Promise.reject(new ApiError(409, { title: 'REPLACE_CHANGED' }));
    };
    await fill();
    await fireEvent.press(await screen.findByLabelText('Replace it'));
    await screen.findByText(/already has 2 promises waiting/);
    await fireEvent.press(screen.getByLabelText('Replace it'));
    await waitFor(() => expect(posts(PROMISES)).toHaveLength(2));
    expect(posts(PROMISES)[1]![1].body.replaces).toEqual(['p-9', 'p-10']);
    expect(posts(PROMISES)[1]![1].idempotencyKey).not.toBe(posts(PROMISES)[0]![1].idempotencyKey);
  });

  test('someone who may not see promises is not asked; the server replaces as before', async () => {
    const before = mockGet.getMockImplementation()!;
    mockGet.mockImplementation((path: string, o?: { query?: { status?: string } }) =>
      path === '/credit/promises' && o?.query?.status
        ? Promise.reject(new ApiError(403, null))
        : before(path, o),
    );
    await fill();
    await waitFor(() => expect(posts(PROMISES)).toHaveLength(1));
    expect(posts(PROMISES)[0]![1].body).not.toHaveProperty('replaces');
  });
});
