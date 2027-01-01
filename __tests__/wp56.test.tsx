import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { i18n, setLanguage } from '../src/i18n';
import wp56 from '../i18n-parts/wp56.json';
import ShopSetupScreen from '../src/features/shopsetup/ShopSetupScreen';
import {
  guideSteps,
  nextBillExample,
  previewWithShop,
  shopForm,
  shopProblems,
} from '../src/features/shopsetup/logic';
import { useOpensSetupFirst } from '../src/features/shopsetup/useOpensSetupFirst';
import { CopyButton } from '../src/ui/CopyButton';
import { Ready } from '../src/features/credentials/CredentialForms';
import { CredentialsCard } from '../src/features/platform/PlatformScreens';
import ProductFormScreen from '../src/features/products/ProductFormScreen';

const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPut = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockCopy = jest.fn(async (_: string) => true);
const mockPrint = jest.fn(async (_: { html: string }) => ({ uri: 'file://p.pdf' }));
let mockId = 0;
let mockPerms: string[] | undefined;
let mockUser = 'u-1';
const mockClient = {
  get: (...a: unknown[]) => mockGet(...a),
  post: (...a: unknown[]) => mockPost(...a),
  put: (...a: unknown[]) => mockPut(...a),
};
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({ me: { userId: mockUser, roles: [], permissions: mockPerms }, client: mockClient }),
}));
jest.mock('../src/auth/impersonation', () => ({ useImpersonation: () => null }));
jest.mock('../src/device', () => ({ newId: () => `key-${++mockId}` }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => {},
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: (v: string) => mockCopy(v) }));
jest.mock('expo-print', () => ({ printToFileAsync: (o: { html: string }) => mockPrint(o) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: jest.fn() }));

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);
beforeAll(() => {
  for (const l of ['en', 'hi', 'mr'] as const) i18n.addResourceBundle(l, 'translation', wp56[l], true, true);
});
beforeEach(async () => {
  jest.clearAllMocks();
  mockId = 0;
  mockPerms = undefined;
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await setLanguage('en');
});

const company = {
  version: 4,
  legalName: 'Kisan Agro',
  tradeName: null,
  address: null,
  contactPhone: '9876543210',
  contactEmail: null,
  gstin: null,
  stateCode: '27',
};
const template = {
  docType: 'TAX_INVOICE',
  paper: 'A4',
  showBatch: true,
  showExpiry: false,
  footer: null,
  version: 2,
};
function shopApi(over: Record<string, unknown> = {}) {
  const data: Record<string, unknown> = {
    '/settings/company': company,
    '/finance/bank-accounts': { items: [] },
    '/products': { items: [{ id: 'p' }] },
    '/inventory/stock': { items: [] },
    '/sales/invoices': { items: [] },
    '/settings/print-templates': { items: [template] },
    '/branches': { items: [{ id: 'b1', name: 'Main' }] },
    '/financial-years': { items: [{ id: 'y', label: '2026-27', status: 'OPEN' }] },
    '/settings/number-series': {
      items: [
        {
          id: 's1',
          branchId: 'b1',
          docType: 'TAX_INVOICE',
          fy: '2026-27',
          prefix: 'INV/',
          padding: 4,
          nextNumber: 1,
          issued: 0,
          nextExample: 'INV/0001',
          version: 1,
        },
      ],
    },
    ...over,
  };
  mockGet.mockImplementation(async (path: string) => {
    if (!(path in data)) return { mode: 'add', fields: [] };
    return data[path];
  });
}

describe('shop setup rules (copied from the web)', () => {
  test('problems of the shop form', () => {
    expect(shopProblems(shopForm({}))).toEqual({
      legalName: 'required',
      address: 'required',
      stateCode: 'state',
      contactPhone: 'required',
    });
    const ok = shopForm({ legalName: 'A', address: 'B', stateCode: '27', contactPhone: '9876543210' });
    expect(shopProblems(ok)).toEqual({});
    expect(shopProblems({ ...ok, contactPhone: '12345678901' }).contactPhone).toBe('phone');
    expect(shopProblems({ ...ok, gstin: '29ABCDE1234F1Z5' }).gstin).toBe('gstinState');
  });

  test('next bill number and the preview heading', () => {
    expect(nextBillExample('INV/', '7', '4')).toBe('INV/0007');
    expect(nextBillExample('INV/', '0', '4')).toBe('');
    const html = '<div class="c"><strong>Old</strong><br>Old road</div> GSTIN: X<br>';
    expect(previewWithShop(html, { legalName: 'A<b>', contactPhone: '9876543210', gstin: 'G1' })).toBe(
      '<div class="c"><strong>A&lt;b&gt;</strong><br>Old road<br>Mob: 9876543210</div> GSTIN: G1<br>',
    );
  });

  test('a task that could not be read is left out; skipping counts', () => {
    const steps = guideSteps({ company: company, hasBank: false, hasProduct: undefined }, new Set(['bank']));
    expect(steps[0]!.tasks.map((x) => x.status)).toEqual(['now', 'skipped']);
    expect(steps[1]!.tasks).toEqual([]);
  });
});

test('guide: shows what is missing, skips bank for cash shops, and opens the screens', async () => {
  shopApi();
  await render(<ShopSetupScreen />, { wrapper });
  expect(await screen.findByText('Step 1 of 4')).toBeTruthy();
  expect(screen.getByText('Do this now')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Next: Your stock'));
  expect(screen.getByText('Step 2 of 4')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Enter stock'));
  expect(mockPush).toHaveBeenCalledWith('/inventory-opening');
  await fireEvent.press(screen.getByLabelText("I'll finish setup later"));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/'));
});

test('settings: saves with If-Match and one key, and previews what is typed', async () => {
  shopApi();
  mockPut.mockResolvedValue({ profile: company });
  mockPost.mockResolvedValue({ html: '<div class="c"><strong>Saved</strong><br>Saved road</div>' });
  await render(<ShopSetupScreen />, { wrapper });
  await fireEvent.press(await screen.findByLabelText('Shop settings'));
  expect(await screen.findByText(/Still empty: Address/)).toBeTruthy();
  // not saved while the address is empty
  await fireEvent.press(screen.getByLabelText('Save shop details'));
  expect(mockPut).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Address *'), 'Main road');
  await fireEvent.press(screen.getByLabelText('Preview bill'));
  await waitFor(() => expect(mockPrint).toHaveBeenCalled());
  expect(mockPrint.mock.calls[0]![0].html).toContain('Main road');
  expect(mockPost.mock.calls[0]![0]).toBe('/settings/print-templates:preview');
  await fireEvent.press(screen.getByLabelText('Save shop details'));
  await waitFor(() => expect(mockPut).toHaveBeenCalled());
  expect(mockPut.mock.calls[0]![0]).toBe('/settings/company');
  expect(mockPut.mock.calls[0]![1]).toMatchObject({
    version: 4,
    idempotencyKey: expect.any(String),
    body: { legalName: 'Kisan Agro', address: 'Main road', tradeName: null, stateCode: '27' },
  });
});

test('settings: bill settings and numbering are saved', async () => {
  shopApi();
  mockPut.mockResolvedValue({});
  await render(<ShopSetupScreen />, { wrapper });
  await fireEvent.press(await screen.findByLabelText('Shop settings'));
  await fireEvent.press(await screen.findByLabelText('Save bill settings'));
  await waitFor(() => expect(mockPut).toHaveBeenCalledTimes(1));
  expect(mockPut.mock.calls[0]![0]).toBe('/settings/print-templates');
  expect(mockPut.mock.calls[0]![1]).toMatchObject({
    version: 2,
    body: { docType: 'TAX_INVOICE', paper: 'A4', showBatch: true, showExpiry: false, footer: null },
  });
  await fireEvent.changeText(await screen.findByLabelText('Next number'), '12');
  expect(screen.getByText('Next bill number: INV/0012')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Save numbering'));
  await waitFor(() => expect(mockPut).toHaveBeenCalledTimes(2));
  expect(mockPut.mock.calls[1]![1].body).toEqual({
    branchId: 'b1',
    docType: 'TAX_INVOICE',
    fy: '2026-27',
    prefix: 'INV/',
    padding: 4,
    nextNumber: 12,
  });
});

test('shop setup is closed without the company permission', async () => {
  mockPerms = ['sales.view'];
  await render(<ShopSetupScreen />, { wrapper });
  expect(screen.getByText('You do not have permission to set up the shop.')).toBeTruthy();
  expect(mockGet).not.toHaveBeenCalled();
});

test('a sign-in starts on the guide only while no bill was made', async () => {
  function Probe() {
    useOpensSetupFirst();
    return null;
  }
  // u-1 chose "later" in an earlier test, so this is another person
  mockUser = 'u-9';
  mockPerms = ['sales.view', 'org.company.manage'];
  mockGet.mockResolvedValue({ items: [] });
  await render(<Probe />, { wrapper });
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/shop-setup'));
});

describe('copy buttons', () => {
  test('says so, and says when it could not', async () => {
    await render(<CopyButton label="Copy login ID" value="a@b" />);
    await fireEvent.press(screen.getByLabelText('Copy login ID'));
    expect(mockCopy).toHaveBeenCalledWith('a@b');
    expect(await screen.findByText(/^Copied/)).toBeTruthy();
    mockCopy.mockRejectedValueOnce(new Error('no'));
    await fireEvent.press(screen.getByLabelText('Copy login ID'));
    expect(await screen.findByText(/^Could not copy/)).toBeTruthy();
  });

  test("the owner's login: id, password, and both", async () => {
    await render(
      <CredentialsCard
        c={{ status: 'READY', loginId: 'own@kisan', temporaryPassword: 'Tmp#12345', mustChangePassword: true }}
        name="Kisan"
        onDone={() => {}}
      />,
    );
    await fireEvent.press(screen.getByLabelText('Copy login ID'));
    await fireEvent.press(screen.getByLabelText('Copy password'));
    await fireEvent.press(screen.getByLabelText('Copy both'));
    expect(mockCopy.mock.calls.map((c) => c[0])).toEqual([
      'own@kisan',
      'Tmp#12345',
      'Login ID: own@kisan\nTemporary password: Tmp#12345',
    ]);
  });

  test('credentials just made', async () => {
    await render(<Ready loginId="r@k" password="Pass#word1" onDone={() => {}} />);
    await fireEvent.press(screen.getByLabelText('Copy username'));
    await fireEvent.press(screen.getByLabelText('Copy password'));
    expect(mockCopy.mock.calls.map((c) => c[0])).toEqual(['r@k', 'Pass#word1']);
  });
});

test('new product: the HSN code is suggested, ticked as confirmed when unknown, and sent', async () => {
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/hsn/suggest')
      return {
        suggestion: {
          hsn: '3105',
          label: 'Fertiliser',
          basis: 'NAME',
          taxCode: 'GST5',
          taxNote: '5% GST.',
          inLibrary: false,
          taxKnown: true,
        },
      };
    if (path === '/product-categories') return { items: [{ id: 'c1', name: 'Fert' }] };
    if (path === '/uoms') return { items: [{ id: 'm1', name: 'Kg', code: 'KG' }] };
    if (path === '/brands') return { items: [] };
    return { mode: 'add', fields: [] };
  });
  mockPost.mockResolvedValue({ name: 'Urea' });
  await render(<ProductFormScreen />, { wrapper });
  await fireEvent.changeText(screen.getByLabelText(i18n.t('products.name')), 'Urea');
  expect(await screen.findByDisplayValue('3105', {}, { timeout: 3000 })).toBeTruthy();
  expect(screen.getByDisplayValue('GST5')).toBeTruthy();
  expect(screen.getByLabelText('HSN not in library - confirm').props.accessibilityState.checked).toBe(true);
  await fireEvent.press(await screen.findByLabelText('Fert'));
  await fireEvent.press(screen.getByLabelText('KG'));
  await fireEvent.changeText(screen.getByLabelText(i18n.t('products.selling')), '300');
  await fireEvent.changeText(screen.getByLabelText('MRP'), '320');
  await fireEvent.press(screen.getByLabelText(i18n.t('products.save')));
  await waitFor(() => expect(mockPost).toHaveBeenCalled());
  expect(mockPost.mock.calls[0]![1].body).toMatchObject({
    hsnCode: '3105',
    taxCode: 'GST5',
    hsnConfirmed: true,
  });
});
