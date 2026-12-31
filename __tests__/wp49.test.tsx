import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { setLanguage } from '../src/i18n';
import { BulkRows } from '../src/features/stk/BulkRows';
import {
  confirmBody,
  emptyRow,
  evidenceOf,
  fillBody,
  gridToRows,
  parseCsvText,
  scanRows,
  toCsvText,
  type ScanJob,
} from '../src/features/stk/bulk-logic';

jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'signedIn', me: { userId: 'u-1', roles: [], permissions: [] }, client: {} }),
}));
jest.mock('../src/device', () => ({ newId: () => 'key-1' }));
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })}>
    {children}
  </QueryClientProvider>
);

const job = {
  status: 'REVIEW',
  extracted: {
    evidence: {
      evidenceHash: 'h',
      payload: {
        revision: 2,
        bills: [{ index: 0, invoiceNo: 'INV-1', total: '105.00', supplierGstin: '27ABCDE1234F1Z5' }],
        fills: [{ billIndex: 0, field: 'total', value: '110.00' }],
      },
    },
  },
} as unknown as ScanJob;

describe('web parity 49: bulk purchase entry', () => {
  it('writes rows the way the server reads them, and takes other column names', () => {
    const { rows, unused } = gridToRows(parseCsvText('Bill No,Party,Qty,Colour\r\n"A,1",S1,2,red\r\n,,,\r\n'));
    expect(unused).toEqual(['Colour']);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ supplierInvoiceNo: 'A,1', supplier: 'S1', qty: '2' });
    expect(gridToRows(parseCsvText(toCsvText(rows))).rows).toEqual(rows);
  });

  it('builds the confirm and fill bodies from the signed reading only when they are complete', () => {
    const ev = evidenceOf(job)!;
    expect(ev.bills[0]).toMatchObject({ total: '110.00', filled: ['total'] });
    expect(confirmBody(ev, {})).toBeNull();
    expect(confirmBody(ev, { 0: { supplierId: 's', buyerGstin: '12' } })).toBeNull();
    expect(confirmBody(ev, { 0: { supplierId: 's', buyerGstin: '27abcde1234f1z5' } })).toEqual({
      expected: { revision: 2, evidenceHash: 'h' },
      bills: [{ supplierId: 's', buyerGstin: '27ABCDE1234F1Z5' }],
    });
    expect(fillBody(ev, { '0:invoiceDate': '2027-01-01' }, '')).toBeNull();
    expect(fillBody(ev, { '0:invoiceNo': 'X' }, 'why')).toBeNull();
    expect(fillBody(ev, { '0:invoiceDate': '2027-01-01' }, 'why')?.fills).toHaveLength(1);
    const row = { ...emptyRow(), supplierInvoiceNo: 'inv 1', supplier: 'as printed' };
    expect(scanRows(ev, [row], { 0: 'SUP-1' })[0]).toMatchObject({ supplier: 'SUP-1', billTotal: '110.00' });
  });

  it('saves only rows that were checked and found clean, and asks again after an edit', async () => {
    await setLanguage('en');
    const ok = { rows: 1, valid: 1, invalid: 0, bills: [{ ok: true }], problems: [] };
    const check = jest.fn().mockResolvedValue(ok);
    const save = jest.fn().mockResolvedValue({ ...ok, posted: true });
    const onSaved = jest.fn();
    await render(
      <BulkRows initial={[{ ...emptyRow(), qty: '2' }]} check={check} save={save} onSaved={onSaved} />,
      { wrapper },
    );
    await fireEvent.press(screen.getByText('Save all bills'));
    expect(save).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Check (saves nothing)'));
    await screen.findByText('Checked: 1 bills fine, 0 with problems.');
    await fireEvent.changeText(screen.getByLabelText('Quantity (1)'), '3');
    await fireEvent.press(screen.getByText('Save all bills'));
    expect(save).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Check (saves nothing)'));
    await screen.findByText('Checked: 1 bills fine, 0 with problems.');
    await fireEvent.press(screen.getByText('Save all bills'));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(save.mock.calls[0]![0]).toContain(',3,');
  });
});
