import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { i18n, setLanguage } from '../src/i18n';
import wp56 from '../i18n-parts/wp56.json';
import VillagesScreen from '../src/features/customers/VillagesScreen';
import EngagementScreen from '../src/features/customers/EngagementScreen';
import DevicesScreen from '../src/features/adm/DevicesScreen';
import { UserForm } from '../src/features/admin/UserAdmin';
import { NewCredentials } from '../src/features/credentials/CredentialForms';
import { UploadForm } from '../src/features/admin/DocAdmin';
import BankScreen from '../src/features/finance/BankScreen';
import ChartScreen from '../src/features/finance/ChartScreen';
import { NewLeaveType } from '../src/features/hr/NewLeaveType';
import ReceiptFormScreen from '../src/features/collections/ReceiptFormScreen';
import BillBooksScreen from '../src/features/pos/BillBooksScreen';
import ChallanScreen from '../src/features/pos/ChallanScreen';
import BranchesScreen from '../src/features/setup/BranchesScreen';
import WarehousesScreen from '../src/features/setup/WarehousesScreen';
import TaxScreen from '../src/features/setup/TaxScreen';
import YearsScreen from '../src/features/setup/YearsScreen';
import { FarmEditor } from '../src/features/customers/FarmEditor';
import { ServicePanel } from '../src/features/customers/ServicePanel';
import { CustomerExtras } from '../src/features/customers/CustomerExtras';
import { PlansPanel } from '../src/features/customers/PlansPanel';
import { SupplierNotes } from '../src/features/stk/Parity2';
import StockMakeScreen from '../src/features/stk/StockMakeScreen';

const mockGet = jest.fn();
const mockPost = jest.fn();
let mockId = 0;
const mockClient = {
  get: (...a: unknown[]) => mockGet(...a),
  post: (...a: unknown[]) => mockPost(...a),
  patch: jest.fn(),
  put: jest.fn(),
};
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    me: { userId: 'u-1', tenantId: 't', roles: [], permissions: undefined },
    client: mockClient,
  }),
}));
jest.mock('../src/auth/impersonation', () => ({ useImpersonation: () => null }));
jest.mock('../src/device', () => ({ newId: () => `key-${++mockId}` }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => {},
}));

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
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await setLanguage('en');
});

type Rule = { visible?: boolean; required?: boolean; enabled?: boolean };
/** The server answers these forms' configuration; every other read gets what `data` says, else an empty list. */
function api(forms: Record<string, Record<string, Rule>>, data: Record<string, unknown> = {}) {
  mockGet.mockImplementation(async (path: string) => {
    if (path.startsWith('/config/fields/')) {
      const screenName = path.slice('/config/fields/'.length);
      return {
        mode: screenName.endsWith('.edit') ? 'edit' : 'add',
        fields: Object.entries(forms[screenName] ?? {}).map(([field, r]) => ({
          field,
          label: field,
          locked: false,
          visible: r.visible ?? true,
          required: r.required ?? null,
          enabled: r.enabled ?? true,
          editable: true,
          labels: {},
          sortOrder: null,
        })),
      };
    }
    return path in data ? data[path] : { items: [] };
  });
}
const gone = { visible: false };
const asked = (form: string) =>
  waitFor(() => expect(mockGet.mock.calls.some((c) => c[0] === `/config/fields/${form}`)).toBe(true));
const press = async (label: string | RegExp) => fireEvent.press(await screen.findByLabelText(label));
const hidden = (label: string) => waitFor(() => expect(screen.queryByLabelText(label)).toBeNull());
const t = (k: string) => i18n.t(k);

test('villages: a hidden PIN is not drawn or sent; a required one blocks saving', async () => {
  api({ 'villages.create': { pin: { required: true } } });
  mockPost.mockResolvedValue({});
  await render(<VillagesScreen />, { wrapper });
  await press(t('cus.villages.add'));
  await fireEvent.changeText(screen.getByLabelText(t('cus.villages.district')), 'Pune');
  await fireEvent.changeText(screen.getByLabelText(t('cus.villages.taluka')), 'Haveli');
  await fireEvent.changeText(screen.getByLabelText(t('cus.villages.village')), 'Wagholi');
  expect(await screen.findByLabelText(`${t('cus.villages.pin')} *`)).toBeTruthy();
  expect(screen.getByText(new RegExp('Fill in'))).toBeTruthy();
  await press(t('cus.save'));
  expect(mockPost).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText(`${t('cus.villages.pin')} *`), '412207');
  await press(t('cus.save'));
  await waitFor(() => expect(mockPost).toHaveBeenCalled());
  expect(mockPost.mock.calls[0]![1].body.pin).toBe('412207');
});

test('a hidden choice does not stop a greeting from being saved (engagement)', async () => {
  api({ 'crm_greetings.create': { channel: gone } });
  mockPost.mockResolvedValue({});
  await render(<EngagementScreen />, { wrapper });
  await press(t('cus.eng.tabGreetings'));
  await press(t('cus.eng.addGreeting'));
  await asked('crm_greetings.create');
  await hidden('SMS');
  await fireEvent.changeText(screen.getByLabelText(t('cus.eng.greetName')), 'Diwali');
  await press(t('cus.eng.onBirthday'));
  await fireEvent.changeText(screen.getByLabelText(t('cus.eng.greetText')), 'Happy birthday');
  await press(t('cus.save'));
  await waitFor(() => expect(mockPost).toHaveBeenCalled());
  expect(mockPost.mock.calls[0]![1].body).not.toHaveProperty('channel');
});

test('devices: a switched-off type is not sent', async () => {
  api({ 'devices.create': { platform: { enabled: false } } });
  mockPost.mockResolvedValue({ device: { id: 'd' }, deviceKey: 'k' });
  await render(<DevicesScreen />, { wrapper });
  expect(await screen.findByText(t('wp51.cfg.switchedOff'))).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText(t('dev.name')), 'Counter phone');
  await press(t('dev.registerNow'));
  await waitFor(() => expect(mockPost).toHaveBeenCalled());
  expect(mockPost.mock.calls[0]![1].body).toEqual({ name: 'Counter phone' });
});

test('users: a hidden email is not drawn (add user, both ways)', async () => {
  api({ 'users.create': { email: gone } });
  const add = await render(
    <UserForm client={mockClient as never} roles={[]} branches={[]} onDone={() => {}} onCancel={() => {}} />,
    { wrapper },
  );
  await hidden(t('usr.emailLabel'));
  await add.unmount();
  await render(
    <NewCredentials client={mockClient as never} onSaved={() => {}} onCancel={() => {}} />,
    { wrapper },
  );
  await hidden(t('wp47.email'));
});

test('documents: hidden expiry and a required note', async () => {
  api({ 'documents.upload': { expiresOn: gone, notes: { required: true } } });
  await render(<UploadForm client={mockClient as never} onDone={() => {}} onCancel={() => {}} />, { wrapper });
  expect(await screen.findByLabelText(`${t('dcm.notes')} *`)).toBeTruthy();
  expect(screen.queryByLabelText(t('dcm.expiry'))).toBeNull();
});

test('bank account: a hidden UPI address is not drawn', async () => {
  api({ 'bank_accounts.create': { upiVpa: gone } });
  await render(<BankScreen />, { wrapper });
  await press(t('fin.bank.add'));
  await asked('bank_accounts.create');
  await hidden(t('fin.bank.upi'));
});

test('ledger account: a hidden description is not drawn', async () => {
  api({ 'ledger_accounts.create': { description: gone } });
  await render(<ChartScreen />, { wrapper });
  await press(t('fin.chart.addAccount'));
  await asked('ledger_accounts.create');
  await hidden(t('fin.description'));
});

test('leave type: a hidden "carry forward" is not drawn or sent', async () => {
  api({ 'leave_types.create': { carryForward: gone } });
  mockPost.mockResolvedValue({});
  await render(<NewLeaveType />, { wrapper });
  await press(t('wp9.lt.new'));
  await asked('leave_types.create');
  await hidden(t('wp9.lt.carry'));
  await fireEvent.changeText(screen.getByLabelText(t('wp9.lt.code')), 'CL');
  await fireEvent.changeText(screen.getByLabelText(t('wp9.lt.name')), 'Casual');
  await fireEvent.changeText(screen.getByLabelText(t('wp9.lt.quota')), '8');
  await press(t('wp9.lt.save'));
  await waitFor(() => expect(mockPost).toHaveBeenCalled());
  expect(mockPost.mock.calls[0]![1].body).not.toHaveProperty('carryForward');
});

test('receipt: a hidden reference is not drawn', async () => {
  api({ 'receipts.create': { reference: gone } }, { '/settings/payment-modes': { items: [] } });
  await render(<ReceiptFormScreen />, { wrapper });
  await asked('receipts.create');
  await hidden(t('collections.receipt.reference'));
});

test('bill book: hidden digits are not drawn', async () => {
  api({ 'bill_books.create': { padding: gone } }, { '/branches': { items: [{ id: 'b', name: 'Main' }] } });
  await render(<BillBooksScreen />, { wrapper });
  await press(t('wp48.books.add'));
  await asked('bill_books.create');
  await hidden(t('wp48.books.padding'));
  expect(screen.getByLabelText(t('wp48.books.nextNumber'))).toBeTruthy();
});

test('gate pass: a hidden driver is not drawn', async () => {
  api({ 'gate_passes.create': { driverName: gone } });
  await render(<ChallanScreen />, { wrapper });
  await press(t('wp52.challan.new'));
  await asked('gate_passes.create');
  await hidden(t('wp52.challan.driver'));
});

test('branch edit: a hidden phone is not drawn', async () => {
  const branch = { id: 'b', code: 'B1', name: 'Main', status: 'ACTIVE', isHeadOffice: true, version: 1 };
  api({ 'branches.edit': { phone: gone } }, { '/branches': { items: [branch] } });
  await render(<BranchesScreen />, { wrapper });
  await press(`${t('setup.edit')} Main`);
  await asked('branches.edit');
  await hidden(t('setup.branch.phone'));
});

test('warehouse bins: a hidden rack is not drawn', async () => {
  const wh = { id: 'w', branchId: 'b', code: 'W', name: 'Godown', kind: 'GODOWN', status: 'ACTIVE', version: 1 };
  api({ 'bins.create': { rack: gone } }, { '/warehouses': { items: [wh] } });
  await render(<WarehousesScreen />, { wrapper });
  await press(`${t('setup.wh.bins')} Godown`);
  await press(t('setup.wh.addBin'));
  await asked('bins.create');
  await hidden(t('setup.wh.rack'));
  expect(screen.getByLabelText(t('setup.wh.shelf'))).toBeTruthy();
});

test('tax rate: a hidden reason is not drawn', async () => {
  api(
    { 'tax_rates.create': { reason: gone } },
    {
      '/settings/tax-rates': { current: [], history: [] },
      '/settings/hsn-tax': { current: [], history: [] },
      '/settings/tax': { compositionScheme: false, rounding: 'PAISA', version: 1 },
    },
  );
  await render(<TaxScreen />, { wrapper });
  await press(t('setup.tax.addRate'));
  await asked('tax_rates.create');
  await hidden(t('setup.tax.reasonOpt'));
});

test('financial year: a hidden end date is not drawn', async () => {
  api({ 'financial_years.create': { endDate: gone } });
  await render(<YearsScreen />, { wrapper });
  await press(t('setup.years.add'));
  await asked('financial_years.create');
  await hidden(t('setup.years.end'));
});

test('farm and plot: hidden choices are not drawn', async () => {
  api({ 'farms.create': { ownership: gone }, 'plots.create': { soilType: gone } });
  await render(<FarmEditor customerId="c1" />, { wrapper });
  await press(t('farm.addFarm'));
  await asked('farms.create');
  await hidden(t('farm.ownership'));
  await press(t('pos.back'));
  await press(t('farm.addPlot'));
  await hidden(t('farm.soil'));
});

test('territory: a required village list blocks saving', async () => {
  api({ 'territories.create': { villageIds: { required: true } } });
  await render(<VillagesScreen />, { wrapper });
  await press(t('cus.villages.tabTerritories'));
  await press(t('cus.villages.newTerritory'));
  expect(await screen.findByText(/Fill in/)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText(t('cus.villages.territoryName')), 'East');
  await press(t('cus.save'));
  expect(mockPost).not.toHaveBeenCalled();
});

test('customer phone: a hidden relation is not drawn', async () => {
  api({ 'customer_phones.create': { relation: gone } });
  await render(<ServicePanel customerId="c1" />, { wrapper });
  await press(`▸ ${t('customers.service.contactsTitle')}`);
  await press(t('customers.service.addContact'));
  await asked('customer_phones.create');
  await hidden(t('customers.service.relation'));
});

test('inputs applied and customer documents: hidden boxes are not drawn', async () => {
  api({ 'crop_applications.create': { method: gone }, 'customer_documents.create': { number: gone } });
  await render(<CustomerExtras customerId="c1" />, { wrapper });
  await press(`▸ ${t('wp1.inputs.title')}`);
  await press(t('wp1.inputs.record'));
  await asked('crop_applications.create');
  await hidden(t('wp1.inputs.method'));
  expect(screen.getByLabelText(t('wp1.inputs.batch'))).toBeTruthy();
  await press(`▸ ${t('wp1.docs.title')}`);
  await press(t('wp1.docs.upload'));
  await asked('customer_documents.create');
  await hidden(t('wp1.docs.number'));
});

test('crop plan and purchase plan: hidden boxes are not drawn', async () => {
  api({ 'crop_plans.create': { intercrop: gone }, 'purchase_plans.create': { neededBy: gone } });
  await render(<PlansPanel customerId="c1" />, { wrapper });
  await press(`▸ ${t('customers.plans.cropTitle')}`);
  await press(t('customers.plans.addCrop'));
  await asked('crop_plans.create');
  await waitFor(() => expect(screen.queryByText(t('customers.plans.intercrop'))).toBeNull());
  await press(`▸ ${t('customers.plans.buyTitle')}`);
  await press(t('customers.plans.newBuy'));
  await asked('purchase_plans.create');
  await hidden(t('customers.plans.neededBy'));
});

test('supplier note: a hidden date is not drawn', async () => {
  api({ 'supplier_notes.create': { adjustmentDate: gone } });
  await render(<SupplierNotes />, { wrapper });
  await press(t('wp2.note.new'));
  await asked('supplier_notes.create');
  await hidden(t('wp2.note.date'));
});

test('unit conversion: the note box is there and follows the rules', async () => {
  api({ 'unit_conversions.create': { memo: { required: true } } });
  await render(<StockMakeScreen />, { wrapper });
  expect(await screen.findByLabelText(`${t('wp56.field.memo')} *`)).toBeTruthy();
});
