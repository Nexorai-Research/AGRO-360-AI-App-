import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { setLanguage } from '../src/i18n';
import { InvoiceDocs } from '../src/features/pos/InvoiceDocs';
import { ewayErrors, ewayQuery, refErrors } from '../src/features/pos/invoice-docs-api';

const mockGet = jest.fn();
const mockPut = jest.fn();
const mockShare = jest.fn();
const mockPrint = jest.fn();
jest.mock('../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    me: { userId: 'u-1', roles: [], permissions: undefined },
    client: { get: (...a: unknown[]) => mockGet(...a), put: (...a: unknown[]) => mockPut(...a) },
  }),
}));
jest.mock('../src/device', () => ({ newId: () => 'key-1' }));
jest.mock('../src/features/admin/usr-files', () => ({
  saveTextAndShare: (...a: unknown[]) => mockShare(...a),
}));
jest.mock('expo-print', () => ({ printAsync: (...a: unknown[]) => mockPrint(...a) }));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);
const irn = 'a'.repeat(64);
const none = { irn: '', ackNo: '', ackDate: '', ewbNo: '', ewbDate: '', ewbValidUpto: '' };

beforeEach(async () => {
  [mockGet, mockPut, mockShare, mockPrint].forEach((m) => m.mockReset());
  mockShare.mockResolvedValue(true);
  await setLanguage('en');
});

describe('web parity 41: a bill’s GST files and memo', () => {
  it('checks the pairs of portal numbers and the distance', () => {
    expect(refErrors({ ...none, irn })).toEqual(['ackNo', 'ackDate']);
    expect(refErrors({ ...none, ewbNo: '123456789012', ewbDate: '2027-01-01' })).toEqual([]);
    expect(refErrors(none)).toEqual(['irn']);
    const e = { distanceKm: '4001', vehicleNo: '', transporterId: '', transporterName: '' };
    expect(ewayErrors(e)).toEqual(['distanceKm']);
    expect(ewayQuery({ ...e, distanceKm: ' 12 ' })).toEqual({ distanceKm: '12' });
  });

  it('prints the memo and shares the e-invoice and e-way files', async () => {
    mockGet.mockResolvedValue('<html></html>');
    await render(<InvoiceDocs id="i1" number="A/1" />, { wrapper });
    await fireEvent.press(screen.getByText('Pesticide sale memo'));
    await waitFor(() => expect(mockPrint).toHaveBeenCalledWith({ html: '<html></html>' }));
    mockGet.mockResolvedValue({ Version: '1.1' });
    await fireEvent.press(screen.getByText('E-invoice file'));
    await waitFor(() => expect(mockShare).toHaveBeenCalledTimes(1));
    expect(mockShare.mock.calls[0]?.[0]).toBe('einvoice-A_1.json');
    await fireEvent.press(screen.getByText('E-way bill file'));
    await fireEvent.changeText(screen.getByLabelText('Distance (km)'), '25');
    await fireEvent.press(screen.getByText('Make the file'));
    await waitFor(() =>
      expect(mockGet).toHaveBeenCalledWith('/sales/invoices/i1/eway-json', {
        query: { distanceKm: '25' },
      }),
    );
  });

  it('saves only the filled portal numbers with one key', async () => {
    mockGet.mockResolvedValue({ refs: { ewbNo: '123456789012', ewbDate: '2027-01-01' } });
    mockPut.mockResolvedValue({});
    await render(<InvoiceDocs id="i1" number="A/1" />, { wrapper });
    await fireEvent.press(screen.getByText('Portal numbers'));
    await screen.findByDisplayValue('123456789012');
    await fireEvent.press(screen.getByText('Save the numbers'));
    await waitFor(() =>
      expect(mockPut).toHaveBeenCalledWith('/sales/invoices/i1/gst-refs', {
        body: { ewbNo: '123456789012', ewbDate: '2027-01-01' },
        idempotencyKey: 'key-1',
      }),
    );
  });
});
