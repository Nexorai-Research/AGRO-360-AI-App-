import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { strToU8, zipSync } from 'fflate';
import * as DocumentPicker from 'expo-document-picker';
import { ApiError } from '../src/api/errors';
import { setLanguage } from '../src/i18n';
import BulkPurchaseScreen from '../src/features/stk/BulkPurchaseScreen';
import { BulkRows } from '../src/features/stk/BulkRows';
import { emptyRow, gridToRows } from '../src/features/stk/bulk-logic';
import { MAX_ENTRY_BYTES, MAX_XLSX_BYTES, XlsxError, xlsxToGrid } from '../src/features/stk/xlsx';
import {
  applyMade,
  draftProblem,
  guessCategory,
  missingItems,
  namesakes,
  priceFromMargin,
} from '../src/features/stk/new-items-logic';

const mockGet = jest.fn();
const mockPost = jest.fn();
let mockPerms: string[] | undefined;
let mockId = 0;
const mockClient = { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a) };
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'signedIn',
    me: { userId: 'u-1', roles: [], permissions: mockPerms },
    client: mockClient,
  }),
}));
jest.mock('../src/device', () => ({ newId: () => `key-${++mockId}` }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
const mockFile = { bytes: new Uint8Array(), text: '', size: 0 };
jest.mock('expo-file-system', () => ({
  File: class {
    get size() {
      return mockFile.size;
    }
    bytes = async () => mockFile.bytes;
    text = async () => mockFile.text;
  },
  Paths: { cache: '' },
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } })}>
    {children}
  </QueryClientProvider>
);
beforeEach(async () => {
  mockGet.mockReset();
  mockPost.mockReset();
  mockPerms = undefined;
  mockId = 0;
  await setLanguage('en');
});

const sheet = (rows: string, shared = '') =>
  zipSync({
    'xl/workbook.xml': strToU8('<workbook><sheets><sheet name="B" sheetId="2" r:id="rId7"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<Relationships><Relationship Id="rId7" Target="worksheets/sheet9.xml"/></Relationships>',
    ),
    'xl/sharedStrings.xml': strToU8(`<sst>${shared}</sst>`),
    'xl/worksheets/sheet1.xml': strToU8('<sheetData><row><c r="A1" t="inlineStr"><is><t>wrong</t></is></c></row></sheetData>'),
    'xl/worksheets/sheet9.xml': strToU8(`<sheetData>${rows}</sheetData>`),
  });
const billSheet = sheet(
  '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="inlineStr"><is><t>Rate</t></is></c></row>' +
    '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>46387</v></c><c r="D2"><v>12.50</v></c></row>',
  '<si><t>Party</t></si><si><t>Invoice date</t></si><si><r><t>A &amp; </t></r><r><t>Sons</t></r></si>',
);

describe('wp59 excel', () => {
  it('reads the first sheet of the workbook, shared and inline text, gaps and dates', () => {
    const grid = xlsxToGrid(billSheet);
    expect(grid).toEqual([
      ['Party', 'Invoice date', '', 'Rate'],
      ['A & Sons', '46387', '', '12.50'],
    ]);
    expect(gridToRows(grid).rows[0]).toMatchObject({ supplier: 'A & Sons', invoiceDate: '2026-12-31', rate: '12.50' });
  });
  it('refuses what is not a workbook, a file that is too large, and a part that unzips too large', () => {
    const why = (b: Uint8Array) => {
      try {
        xlsxToGrid(b);
      } catch (e) {
        return (e as XlsxError).reason;
      }
    };
    expect(why(strToU8('a,b,c'))).toBe('NOT_XLSX');
    expect(why(new Uint8Array(MAX_XLSX_BYTES + 1))).toBe('TOO_BIG');
    const bomb = zipSync({ 'xl/sharedStrings.xml': new Uint8Array(MAX_ENTRY_BYTES + 1) });
    expect(bomb.length).toBeLessThan(MAX_XLSX_BYTES);
    expect(why(bomb)).toBe('TOO_BIG');
  });
  it('a picked .xlsx file fills the rows; an .xls file and a damaged one are refused in words', async () => {
    const pick = DocumentPicker.getDocumentAsync as jest.Mock;
    const asset = (name: string, size: number) => ({ canceled: false, assets: [{ uri: 'file:///f', name, size }] });
    mockPerms = ['purchase.bill.direct'];
    await render(<BulkPurchaseScreen />, { wrapper });

    pick.mockResolvedValue(asset('old.xls', 10));
    await fireEvent.press(screen.getByText('Pick a CSV or Excel file'));
    expect(await screen.findByText(/Save the \.xls file as \.xlsx or CSV/)).toBeTruthy();

    mockFile.bytes = strToU8('not a zip at all, only text');
    pick.mockResolvedValue(asset('bad.xlsx', 27));
    await fireEvent.press(screen.getByText('Pick a CSV or Excel file'));
    expect(await screen.findByText(/not an Excel \(\.xlsx\) file that can be read/)).toBeTruthy();

    pick.mockResolvedValue(asset('huge.xlsx', MAX_XLSX_BYTES + 1));
    await fireEvent.press(screen.getByText('Pick a CSV or Excel file'));
    expect(await screen.findByText(/too large for the phone/)).toBeTruthy();

    mockFile.bytes = billSheet;
    pick.mockResolvedValue(asset('bills.xlsx', billSheet.length));
    await fireEvent.press(screen.getByText('Pick a CSV or Excel file'));
    expect(await screen.findByDisplayValue('A & Sons')).toBeTruthy();
    expect(screen.getByDisplayValue('2026-12-31')).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
  });
});

const row = (over: object = {}) => ({
  ...emptyRow(),
  itemOnInvoice: 'Neem Oil 1.5 L',
  hsn: '380891',
  gstPct: '18',
  unit: 'BAG',
  rate: '100',
  invoiceDate: '2026-01-05',
  ...over,
});

describe('wp59 new items of a bill', () => {
  it('works the selling price out in decimals, guesses the category and fills every row of the item', () => {
    expect(priceFromMargin('100', '18', '10', false)).toBe('110');
    expect(priceFromMargin('100', '18', '10', true)).toBe('130');
    expect(priceFromMargin('4.1', '', '10', false)).toBe('4.51');
    expect(priceFromMargin('', '18', '10', false)).toBe('');
    expect(priceFromMargin('100', '18', 'x', false)).toBe('');
    expect(guessCategory('380891', [{ id: 'c1', name: 'Insecticide' }])).toBe('c1');
    const rows = [row(), row(), row({ itemOnInvoice: 'Urea', product: 'U1' })];
    expect(missingItems(rows).map((m) => m.name)).toEqual(['Neem Oil 1.5 L']);
    const same = namesakes(rows, [{ code: 'N15', name: 'neem oil-1.5 L' }]);
    expect(applyMade(rows, same).map((r) => r.product)).toEqual(['N15', 'N15', 'U1']);
    expect(namesakes(rows, [{ code: 'N15', name: 'Neem Oil 15 L' }])).toEqual({});
    const d = { name: 'a', categoryId: 'c', baseUomId: 'u', hsnCode: '', taxCode: '', mrp: '90', sellingPrice: '100' };
    expect(draftProblem(d)).toBe('aboveMrp');
  });

  const serve = (path: string) => {
    if (path === '/products') return { items: [{ id: 'p0', code: 'U1', name: 'Urea' }] };
    if (path === '/product-categories') return { items: [{ id: 'c1', name: 'Insecticide', level: 1 }] };
    if (path === '/uoms') return { items: [{ id: 'u1', code: 'KG', name: 'Kg' }] };
    if (path === '/settings/tax-rates') return { current: [{ code: 'GST18', name: 'GST 18', ratePct: '18.00' }] };
    if (path === '/settings/general') return { settings: {} };
    return { items: [] };
  };

  it('adds the unit and the product from the bill, asks about a twin, and puts the code in the row', async () => {
    mockGet.mockImplementation(async (p: string) => serve(p));
    let products = 0;
    mockPost.mockImplementation(async (path: string) => {
      if (path === '/uoms') return { id: 'u9', code: 'BAG' };
      if (path === '/products' && ++products === 1)
        throw new ApiError(409, { title: 'DUPLICATE_WARNING' });
      return { code: 'NEEM-1' };
    });
    const check = jest.fn().mockResolvedValue({ rows: 1, valid: 1, invalid: 0, bills: [], problems: [] });
    await render(<BulkRows initial={[row()]} check={check} save={jest.fn()} onSaved={jest.fn()} />, { wrapper });
    await fireEvent.press(screen.getByText('Add missing products'));
    expect(await screen.findByDisplayValue('110')).toBeTruthy();
    await fireEvent.press(screen.getByText('Add the products'));
    await fireEvent.press(await screen.findByText('Create anyway'));
    await waitFor(() => expect(screen.getByDisplayValue('NEEM-1')).toBeTruthy());
    expect(screen.getByDisplayValue('BAG')).toBeTruthy();

    const body = {
      name: 'Neem Oil 1.5 L',
      categoryId: 'c1',
      baseUomId: 'u9',
      sellingPrice: '110',
      mrpControlled: false,
      hsnCode: '380891',
      taxCode: 'GST18',
      taxEffectiveFrom: '2026-01-05',
    };
    expect(mockPost.mock.calls.map((c) => [c[0], c[1].body])).toEqual([
      ['/uoms', { code: 'BAG', name: 'Bag', precision: 2 }],
      ['/products', body],
      ['/products', { ...body, confirmDuplicate: true }],
    ]);
    const keys = mockPost.mock.calls.map((c) => c[1].idempotencyKey);
    expect(new Set(keys).size).toBe(3);
    expect(JSON.stringify(mockPost.mock.calls)).not.toMatch(/tenant/i);
  });

  it('keeps the key when the same product is sent again after a lost answer', async () => {
    mockGet.mockImplementation(async (p: string) => serve(p));
    mockPost.mockRejectedValueOnce(new ApiError(0, null)).mockResolvedValue({ code: 'NEEM-1' });
    await render(
      <BulkRows initial={[row({ unit: 'KG' })]} check={jest.fn()} save={jest.fn()} onSaved={jest.fn()} />,
      { wrapper },
    );
    await fireEvent.press(screen.getByText('Add missing products'));
    await fireEvent.press(await screen.findByText('Add the products'));
    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1));
    await fireEvent.press(screen.getByText('Add the products'));
    await waitFor(() => expect(screen.getByDisplayValue('NEEM-1')).toBeTruthy());
    expect(mockPost.mock.calls[0]![1].idempotencyKey).toBe(mockPost.mock.calls[1]![1].idempotencyKey);
  });

  it('only says so when the person may not add products', async () => {
    mockPerms = ['product.view'];
    mockGet.mockImplementation(async (p: string) => serve(p));
    await render(<BulkRows initial={[row()]} check={jest.fn()} save={jest.fn()} onSaved={jest.fn()} />, { wrapper });
    await fireEvent.press(screen.getByText('Add missing products'));
    expect(await screen.findByText(/needs the permission product\.create/)).toBeTruthy();
  });

  const scanJob = (extracted: object) => ({
    id: 'j1',
    status: 'REVIEW',
    branchId: 'b',
    warehouseId: null,
    fileName: 'bill.pdf',
    version: 1,
    createdAt: '2027-01-01',
    decidedAt: null,
    lastError: null,
    result: null,
    source: null,
    extracted,
  });
  const csv = 'supplier,supplierInvoiceNo,product,qty,rate\r\n27ABCDE1234F1Z5,INV-1,U1,1,10\r\n';
  const seller = { name: 'New Traders', gstin: '27ABCDE1234F1Z5', stateCode: '27', mobile: '9000000000', address: null };
  const openScan = async (extracted: object, hold: object | null = null) => {
    mockGet.mockImplementation(async (p: string) => {
      if (p === '/ai/ocr/bulk-purchase/jobs') return { items: [scanJob({})] };
      if (p === '/ai/ocr/bulk-purchase/jobs/j1') return { job: scanJob(extracted), hold };
      return serve(p);
    });
    await render(<BulkPurchaseScreen />, { wrapper });
    await fireEvent.press(await screen.findByText('Open bill.pdf'));
  };

  it('offers the seller of an unsigned scan as a new supplier, keeps the mobile, and puts the name in the rows', async () => {
    mockPost.mockImplementation(async (path: string) =>
      path === '/procurement/suppliers'
        ? { id: 's9', code: 'S9', name: 'New Traders', status: 'ACTIVE' }
        : { rows: 1, valid: 1, invalid: 0, bills: [], problems: [] },
    );
    await openScan({ csv, bills: [{ invoiceNo: 'INV-1', newSupplier: seller, seller }] });
    expect(await screen.findByDisplayValue('New Traders')).toBeTruthy();
    await fireEvent.press(screen.getByText('Add supplier'));
    await waitFor(() => expect(screen.queryByText('Add supplier')).toBeNull());
    expect(mockPost.mock.calls[0]![0]).toBe('/procurement/suppliers');
    expect(mockPost.mock.calls[0]![1].body).toMatchObject({
      name: 'New Traders',
      gstin: '27ABCDE1234F1Z5',
      stateCode: '27',
    });
    expect(mockPost.mock.calls[1]).toEqual([
      '/procurement/suppliers/s9/contacts',
      { body: { name: 'New Traders', phone: '9000000000', isPrimary: true }, idempotencyKey: expect.any(String) },
    ]);
    await fireEvent.press(screen.getByText('Check (saves nothing)'));
    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(3));
    expect(mockPost.mock.calls[2]![1].body.csv).toContain('New Traders,INV-1');
  });

  it('adds the supplier of a signed scan and chooses it for the bill; a twin is asked about first', async () => {
    let tries = 0;
    mockPost.mockImplementation(async (path: string) => {
      if (path !== '/procurement/suppliers') return {};
      if (++tries === 1) throw new ApiError(409, { title: 'DUPLICATE_WARNING' });
      return { id: 's9', code: 'S9', name: 'New Traders', status: 'ACTIVE', gstin: seller.gstin };
    });
    await openScan({
      csv,
      bills: [{ invoiceNo: 'INV-1', seller: { ...seller, mobile: null } }],
      evidence: {
        evidenceHash: 'h',
        payload: {
          revision: 1,
          bills: [{ index: 0, invoiceNo: 'INV-1', supplierName: 'New Traders', supplierGstin: seller.gstin }],
        },
      },
    });
    await fireEvent.press(await screen.findByText('Supplier not in list: add it (bill 1)'));
    await fireEvent.press(screen.getByText('Add supplier'));
    await fireEvent.press(await screen.findByText('Save anyway'));
    expect(await screen.findByText('Chosen: New Traders')).toBeTruthy();
    expect(mockPost.mock.calls[1]![1].body.confirmDuplicate).toBe(true);
    await fireEvent.press(screen.getByText('Confirm the bills'));
    await waitFor(() =>
      expect(mockPost).toHaveBeenLastCalledWith(
        '/ai/ocr/bulk-purchase/jobs/j1/confirm',
        expect.objectContaining({
          body: { expected: { revision: 1, evidenceHash: 'h' }, bills: [{ supplierId: 's9', buyerGstin: '' }] },
        }),
      ),
    );
  });
});
