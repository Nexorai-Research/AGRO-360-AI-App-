import { buildExpense, buildVoucher, budgetBody, type VoucherDraft } from '../src/features/finance/logic';
import { templateBody } from '../src/features/finance/fx-logic';
import { buildPromise } from '../src/features/collections/extras-logic';
import { plotBody } from '../src/features/customers/farm-api';

const line = { accountId: 'a1', debit: '10.00', credit: '', amount: '', narration: '', costCentreId: 'cc1' };
const draft: VoucherDraft = {
  kind: 'JOURNAL',
  date: '2027-01-01',
  narration: 'test',
  branchId: '',
  ref: '',
  lines: [line, { ...line, debit: '', credit: '10.00', costCentreId: '' }],
  bankAccountId: '',
  fromAccountId: '',
  toAccountId: '',
  amount: '',
};

it('sends the cost centre only where one was chosen', () => {
  const lines = (buildVoucher(draft) as { lines: Record<string, string>[] }).lines;
  expect(lines[0]!.costCentreId).toBe('cc1');
  expect(lines[1]).not.toHaveProperty('costCentreId');
  const expense = { date: '2027-01-01', accountId: 'a', payee: 'P', amount: '1', tax: '', eligible: false, docNo: '', ref: '', branchId: '', notes: '' };
  expect(buildExpense({ ...expense, costCentreId: 'cc1' }, false).costCentreId).toBe('cc1');
  expect(buildExpense(expense, false)).not.toHaveProperty('costCentreId');
  const budget = budgetBody({ name: 'B', fyLabel: '2026-27', rows: [{ accountId: 'a', monthly: '5', costCentreId: 'cc1' }] });
  expect(budget.lines).toHaveLength(12);
  expect(budget.lines[0]!.costCentreId).toBe('cc1');
  const tpl = { name: 'Rent', accountId: 'a', payee: 'P', amount: '5', dayOfMonth: '1', startDate: '2027-01-01' };
  expect(templateBody({ ...tpl, costCentreId: 'cc1' }).costCentreId).toBe('cc1');
});

it('asks for the reminder and sends the survey number only when filled', () => {
  expect(buildPromise({ amount: '5', date: '2027-02-01', note: '', remind: true }).remindDaysBefore).toBe(3);
  expect(buildPromise({ amount: '5', date: '2027-02-01', note: '' })).not.toHaveProperty('remindDaysBefore');
  const plot = { farmId: 'f', name: 'P', areaValue: '1', areaUnit: 'ACRE', soilType: '', irrigationSource: '' };
  expect(plotBody({ ...plot, surveyNo: ' 12/3 ' }).surveyNo).toBe('12/3');
  expect(plotBody(plot)).not.toHaveProperty('surveyNo');
});
