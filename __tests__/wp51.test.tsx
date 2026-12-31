import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { i18n, setLanguage } from '../src/i18n';
import adm from '../i18n-parts/adm.json';
import wp51 from '../i18n-parts/wp51.json';
import { buildRules } from '../src/features/adm/fieldcfg';
import ConfigurationScreen from '../src/features/adm/ConfigurationScreen';
import ComplaintFormScreen from '../src/features/complaints/ComplaintFormScreen';

const mockGet = jest.fn();
const mockPut = jest.fn();
const mockDelete = jest.fn();
let mockId = 0;
const mockClient = {
  get: (...a: unknown[]) => mockGet(...a),
  put: (...a: unknown[]) => mockPut(...a),
  delete: (...a: unknown[]) => mockDelete(...a),
};
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({ me: { userId: 'u-1', roles: [] }, client: mockClient }),
}));
jest.mock('../src/device', () => ({ newId: () => `key-${++mockId}` }));
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }) }));

const field = (name: string, over: object = {}) => ({
  field: name,
  label: name,
  locked: false,
  visible: true,
  required: null,
  enabled: true,
  editable: true,
  labels: {},
  sortOrder: null,
  ...over,
});

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
beforeAll(() => {
  for (const l of ['en', 'hi', 'mr'] as const) {
    i18n.addResourceBundle(l, 'translation', adm[l], true, true);
    i18n.addResourceBundle(l, 'translation', wp51[l], true, true);
  }
});
beforeEach(async () => {
  [mockGet, mockPut, mockDelete].forEach((m) => m.mockReset());
  mockId = 0;
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await setLanguage('en');
});

describe('form rules', () => {
  const rules = (mode: 'add' | 'edit') =>
    buildRules(
      {
        mode,
        fields: [
          field('hidden', { visible: false }),
          field('off', { enabled: false }),
          field('fixed', { editable: false }),
          field('need', { required: true, labels: { en: 'My name' } }),
          field('locked', { locked: true, visible: false, required: true }),
        ],
      },
      `x.${mode === 'edit' ? 'edit' : 'create'}`,
      'en',
      () => '',
    );

  test('hidden and switched-off fields are not sent; "cannot change" only counts on edit', () => {
    const body = { hidden: 1, off: 2, fixed: 3, need: 4, locked: 5 };
    expect(rules('add').strip(body)).toEqual({ fixed: 3, need: 4, locked: 5 });
    expect(rules('edit').strip(body)).toEqual({ need: 4, locked: 5 });
  });

  test('required fields that are empty are named, with the franchise label', () => {
    const r = rules('add');
    expect(r.missing({ need: ' ', hidden: '' }, {})).toEqual(['My name']);
    expect(r.missing({ need: 'x' }, {})).toEqual([]);
    expect(r.label('need', 'Name')).toBe('My name *');
  });

  test('no configuration changes nothing', () => {
    const r = buildRules(undefined, 'x.create', 'en', () => '');
    expect(r.strip({ a: 1 })).toEqual({ a: 1 });
    expect(r.missing({ a: '' }, {})).toEqual([]);
  });
});

test('complaint form: a hidden field is not drawn', async () => {
  mockGet.mockImplementation(async (path: string) =>
    path === '/config/fields/complaints.create'
      ? { mode: 'add', fields: [field('batchNo', { visible: false })] }
      : [],
  );
  await render(<ComplaintFormScreen />, { wrapper });
  await screen.findByText('What happened', { exact: false }).catch(() => null);
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByLabelText(i18n.t('complaints.batch'))).toBeNull();
});

describe('form configuration screen', () => {
  const cfg = { screen: 'products.edit', mode: 'edit', fields: [field('mrp', { label: 'MRP' })] };
  beforeEach(() => {
    mockGet.mockImplementation(async (path: string) => {
      if (path === '/config/modules')
        return {
          items: [
            {
              key: 'operations',
              label: 'Operations',
              description: '',
              submodules: [
                {
                  key: 'products',
                  label: 'Products',
                  description: '',
                  screens: [{ screen: 'products.edit', mode: 'edit', fields: 1, customised: 0 }],
                },
              ],
            },
          ],
        };
      if (path === '/config/fields') return { items: [{ screen: 'products.edit', fields: 1 }] };
      return cfg;
    });
  });

  test('saves switched on and can be changed with one Idempotency-Key', async () => {
    mockPut.mockResolvedValue(cfg);
    await render(<ConfigurationScreen />, { wrapper });
    await fireEvent.press(await screen.findByLabelText('MRP: can be changed'));
    await fireEvent.press(screen.getByLabelText('MRP: switched on'));
    await fireEvent.press(screen.getByLabelText('Save field setup'));
    await screen.findByText('Field setup saved.');
    expect(mockPut.mock.calls[0]![0]).toBe('/config/fields/products.edit');
    expect(mockPut.mock.calls[0]![1].body.fields[0]).toMatchObject({ enabled: false, editable: false });
    expect(mockPut.mock.calls[0]![1].idempotencyKey).toBe('key-1');
  });

  test('reset asks first, then deletes', async () => {
    mockDelete.mockResolvedValue(cfg);
    await render(<ConfigurationScreen />, { wrapper });
    await fireEvent.press(await screen.findByLabelText('Reset to default'));
    expect(mockDelete).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Reset'));
    await screen.findByText('Form reset to default.');
    expect(mockDelete.mock.calls[0]![0]).toBe('/config/fields/products.edit');
    expect(mockDelete.mock.calls[0]![1].idempotencyKey).toBeTruthy();
  });
});
