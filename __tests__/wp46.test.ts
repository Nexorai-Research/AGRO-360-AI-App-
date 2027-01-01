import { calcGst, interestErrors } from '../src/features/creditadmin/calc';

describe('web parity 46: calculators', () => {
  it('works GST exactly, both ways', () => {
    expect(calcGst('1000', '5', 'add')).toEqual({ net: '1000.00', gst: '50.00', total: '1050.00' });
    expect(calcGst('118', '18', 'remove')).toEqual({ net: '100.00', gst: '18.00', total: '118.00' });
    expect(calcGst('100', '3', 'remove')).toEqual({ net: '97.09', gst: '2.91', total: '100.00' });
    expect(calcGst('1.005', '5', 'add')).toBeNull();
    expect(calcGst('10', '101', 'add')).toBeNull();
  });
  it('checks the interest form as the server does', () => {
    const f = { from: '2027-01-01', to: '2027-01-31', rate: '18', graceDays: '' };
    expect(interestErrors(f)).toEqual([]);
    expect(interestErrors({ ...f, to: '2026-12-31', rate: '0', graceDays: '366' })).toEqual([
      'to',
      'rate',
      'graceDays',
    ]);
  });
});
