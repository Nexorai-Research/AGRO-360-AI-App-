import { overdueDays, pickedTotal, spread, type Due } from '../src/features/stk/supplier-dues';

const bill = (id: string, outstanding: string): Due => ({
  id,
  number: id,
  invoiceNo: id,
  invoiceDate: '2026-12-01',
  dueDate: '2026-12-15',
  outstanding,
});
const bills = [bill('a', '100.0050'), bill('b', '50.0000'), bill('c', '10.0000')];

describe('web parity 43: paying chosen supplier bills', () => {
  it('adds the ticked bills in decimals', () => {
    expect(pickedTotal(bills, new Set(['a', 'b']))).toBe('150.01');
    expect(pickedTotal(bills, new Set())).toBe('');
  });
  it('spreads the amount oldest first and settles a part of a paisa exactly', () => {
    expect(spread(bills, new Set(['a', 'b']), '150.01')).toEqual({
      amount: '150.005',
      allocations: [
        { billId: 'a', amount: '100.005' },
        { billId: 'b', amount: '50' },
      ],
    });
    expect(spread(bills, new Set(['a', 'b']), '120')).toEqual({
      amount: '120',
      allocations: [
        { billId: 'a', amount: '100.005' },
        { billId: 'b', amount: '19.995' },
      ],
    });
  });
  it('leaves the choice to the server when nothing is ticked', () => {
    expect(spread(bills, new Set(), '99')).toEqual({ allocations: null, amount: '99' });
  });
  it('counts overdue days', () => {
    expect(overdueDays('2026-12-15', '2027-01-01')).toBe(17);
    expect(overdueDays('2027-02-01', '2027-01-01')).toBe(0);
  });
});
