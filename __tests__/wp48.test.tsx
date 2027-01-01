import {
  createKeyKeeper,
  creditLeft,
  emptyCart,
  firstCartError,
  reminderOk,
  toInvoiceBody,
  type Cart,
} from '../src/features/pos/cart';
import {
  bookError,
  createBookBody,
  editCart,
  fyOf,
  newBookForm,
  postEditBill,
  updateBookBody,
  type BillToEdit,
} from '../src/features/pos/counter-api';
import { estimateTotal } from '../src/features/offline/offline';

const bill: BillToEdit = {
  id: 'i-9',
  number: 'INV-9',
  status: 'FINALIZED',
  branchId: 'b-1',
  customerId: 'c-1',
  customerName: 'A',
  salesmanId: 'e-1',
  freightAmount: '40.00',
  postageAmount: '0.00',
  lines: [
    {
      skuId: 's',
      skuCode: 'S',
      skuName: 'Seed',
      warehouseId: 'w',
      qty: '2.000000',
      unitPrice: '10.1234',
      discountAmount: '1.5000',
    },
  ],
};

describe('bill extras', () => {
  const cart: Cart = {
    ...emptyCart,
    branchId: 'b',
    freight: '40',
    postage: '0',
    billBookId: 'bk',
    salesmanId: 'e',
    rateType: 'WHOLESALE',
  };

  test('are sent as strings; blank and zero charges are left out; no tenant id', () => {
    const b = toInvoiceBody(cart, '2027-01-01');
    expect(b).toMatchObject({ freightAmount: '40', billBookId: 'bk', salesmanId: 'e', rateType: 'WHOLESALE' });
    expect(b).not.toHaveProperty('postageAmount');
    expect(b).not.toHaveProperty('reminderDate');
    expect(JSON.stringify(b)).not.toMatch(/tenant/i);
  });

  test('credit left and the reminder day', () => {
    expect(creditLeft('100.30', [{ mode: 'CASH', amount: '100.10' }])).toBe('0.20');
    expect(creditLeft('100.00', [{ mode: 'CASH', amount: '150.00' }])).toBe('0.00');
    expect(reminderOk('2027-01-05', '2027-01-01')).toBe(true);
    expect(reminderOk('2026-12-31', '2027-01-01')).toBe(false);
    expect(reminderOk('2027-02-30', '2027-01-01')).toBe(false);
  });

  test('the offline estimate adds freight and postage and takes off a line discount amount', () => {
    const line = { qty: '2', unitPrice: '10', discountPct: '', discountAmount: '1.50' };
    expect(estimateTotal([line], '', ['40', ''])).toBe('58.50');
  });
});

describe('edit bill', () => {
  test('the old bill goes on the counter with its price, discount, charges and salesman', () => {
    const c = editCart(bill, 'wrong qty');
    expect(firstCartError(c)).toBeNull();
    expect(toInvoiceBody(c, '2027-01-01')).toEqual({
      branchId: 'b-1',
      invoiceDate: '2027-01-01',
      customerId: 'c-1',
      freightAmount: '40.00',
      salesmanId: 'e-1',
      lines: [{ skuId: 's', warehouseId: 'w', qty: '2', unitPrice: '10.1234', discountAmount: '1.50' }],
    });
    // a newly typed price still has at most 2 decimals
    c.lines[0]!.unitPrice = '10.555';
    expect(firstCartError(c)?.error).toBe('price');
  });

  test('posts to the edit route with the reason and the caller’s key; a retry keeps the key', async () => {
    const post = jest.fn().mockResolvedValue({});
    let n = 0;
    const keeper = createKeyKeeper(() => `k${++n}`);
    const body = { ...toInvoiceBody(editCart(bill, 'wrong qty'), '2027-01-01'), reason: 'wrong qty' };
    const key = keeper.keyFor(body);
    expect(keeper.keyFor({ ...body })).toBe(key);
    await postEditBill({ post } as never, 'i-9', body, key);
    expect(post).toHaveBeenCalledWith('/sales/invoices/i-9/edit', { body, idempotencyKey: 'k1' });
  });
});

describe('bill books', () => {
  const form = { ...newBookForm('2027-01-01', 'b'), code: 'seed', name: 'Seeds', prefix: 'SD/' };

  test('financial year runs April to March', () => {
    expect(fyOf('2027-01-01')).toBe('2026-27');
    expect(fyOf('2027-04-01')).toBe('2027-28');
  });

  test('the server’s checks and bodies', () => {
    expect(bookError(form, false)).toBeNull();
    expect(bookError({ ...form, prefix: 'ABCDEFGHIJKL', padding: '6' }, false)).toBe('tooLong');
    expect(bookError({ ...form, padding: '11' }, false)).toBe('padding');
    expect(createBookBody(form)).toMatchObject({ code: 'SEED', padding: 6, nextNumber: 1, fy: '2026-27' });
    expect(updateBookBody(form, true)).toEqual({ name: 'Seeds', status: 'ACTIVE' });
  });
});
