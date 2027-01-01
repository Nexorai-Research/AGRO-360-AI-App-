import { FilterBox } from '@/ui/FilterBox';
import { CostCentrePicker } from '../webgap/CostCentre';
import { ConfirmBox } from '@/ui/ConfirmBox';
import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Missing, useFieldRules } from '../adm/fieldcfg';
import { ApiError } from '@/api/errors';
import { formatINR } from '@/money';
import { ReadBox } from '@/ui/ReadBox';
import { Check } from '@/ui/kit';
import { Gate, Line } from '../hr/kit';
import { shortDate } from '../hr/logic';
import { todayIST } from '../collections/receipt';
import { StateView } from '../stock/StateView';
import {
  FP,
  createExpense,
  expensePay,
  expenseReject,
  expenseReverse,
  deleteExpense,
  expenseStep,
  getExpense,
  listAccounts,
  listBranches,
  listExpenses,
  updateExpense,
  type Expense,
} from './api';
import {
  Ask,
  Button,
  Card,
  Chips,
  Field,
  Notice,
  Page,
  Picker,
  Result,
  Tap,
  kit,
  useFin,
  useWrite,
} from './kit';
import {
  buildExpense,
  cashBankAccounts,
  checkExpense,
  expenseAccounts,
  expenseActions,
  expenseToDraft,
  isDate,
  type ExpenseDraft,
} from './logic';

const STATUSES = ['', 'DRAFT', 'SUBMITTED', 'APPROVED', 'PAID', 'REJECTED', 'REVERSED'] as const;
type Mode = { m: 'list' } | { m: 'new' } | { m: 'detail'; id: string } | { m: 'edit'; e: Expense };

function Detail({ id, onBack, onEdit }: { id: string; onBack: () => void; onEdit: (e: Expense) => void }) {
  const { t } = useTranslation();
  const { can, uid, client } = useFin();
  const w = useWrite();
  const [ask, setAsk] = useState<'reject' | 'reverse' | 'pay' | 'delete' | null>(null);
  const [payFrom, setPayFrom] = useState('');
  const [paidOn, setPaidOn] = useState(todayIST());
  const accts = useQuery({
    queryKey: ['fin', uid, 'accounts'],
    queryFn: ({ signal }) => listAccounts(client!, false, signal),
    enabled: client !== null && ask === 'pay',
  });
  return (
    <>
      <Button kind="ghost" label={t('fin.back')} onPress={onBack} />
      <ReadBox
        queryKey={['fin', uid, 'expense', id]}
        client={client}
        enabled
        load={(c, s) => getExpense(c, id, s)}
        deniedText={t('fin.denied')}
        offlineText={t('fin.offline')}
      >
        {(e) => {
          const a = expenseActions(e, can);
          const step = (s: 'submit' | 'approve', done: string) =>
            void w.go(`${s}|${e.id}|${e.version}`, done, (c, k) => expenseStep(c, k, e.id, s));
          return (
            <>
              <Card>
                <Text style={kit.name}>{`${e.expenseNo} · ${e.payee}`}</Text>
                <Text
                  style={kit.sub}
                >{`${shortDate(e.expenseDate)} · ${t(`fin.status.${e.status}`, { defaultValue: e.status })}`}</Text>
                <Text style={kit.sub}>{`${e.accountCode} ${e.accountName}`}</Text>
                <Line label={t('fin.expenses.amount')} value={formatINR(e.amount)} />
                <Line label={t('fin.expenses.tax')} value={formatINR(e.taxAmount)} />
                <Line label={t('fin.total')} value={formatINR(e.total)} strong />
                {e.documentNo ? (
                  <Text style={kit.sub}>{t('fin.expenses.billNo', { no: e.documentNo })}</Text>
                ) : null}
                {e.needsApproval ? <Text style={kit.sub}>{t('fin.expenses.needsApproval')}</Text> : null}
                {e.decisionNote ? (
                  <Text style={kit.sub}>{t('fin.note', { text: e.decisionNote })}</Text>
                ) : null}
                {e.reverseReason ? (
                  <Text style={kit.sub}>{t('fin.reversedBecause', { text: e.reverseReason })}</Text>
                ) : null}
              </Card>
              <Result w={w} />
              {ask === 'pay' ? (
                <Card>
                  <Gate
                    query={accts}
                    denied={false}
                    deniedText={t('fin.denied')}
                    offlineText={t('fin.offline')}
                  >
                    <Picker
                      label={t('fin.expenses.paidFrom')}
                      options={cashBankAccounts(accts.data?.items ?? []).map((x) => ({
                        id: x.id,
                        label: `${x.code} ${x.name}`,
                      }))}
                      value={payFrom}
                      onChange={setPayFrom}
                    />
                    <Field
                      label={t('fin.expenses.paidOn')}
                      value={paidOn}
                      onChange={setPaidOn}
                      placeholder="YYYY-MM-DD"
                    />
                    <View style={kit.row}>
                      <Button
                        label={t('fin.expenses.pay')}
                        disabled={w.busy || !payFrom || !isDate(paidOn)}
                        onPress={() =>
                          void w.go(
                            `pay|${e.id}|${payFrom}|${paidOn}`,
                            t('fin.expenses.paid'),
                            (c, k) => expensePay(c, k, e.id, payFrom, paidOn),
                            () => setAsk(null),
                          )
                        }
                      />
                      <Button kind="ghost" label={t('fin.cancel')} onPress={() => setAsk(null)} />
                    </View>
                  </Gate>
                </Card>
              ) : ask === 'delete' ? (
                <Card>
                  <ConfirmBox
                    title={t('wp29.deleteExpenseTitle')}
                    text={t('wp29.deleteExpenseAsk', { no: e.expenseNo, payee: e.payee })}
                    confirm={t('wp29.delete')}
                    cancel={t('fin.cancel')}
                    busy={w.busy}
                    onConfirm={() =>
                      void w.go(
                        `delete|${e.id}`,
                        t('wp29.expenseDeleted'),
                        (c, k) => deleteExpense(c, k, e.id),
                        onBack,
                      )
                    }
                    onCancel={() => setAsk(null)}
                  />
                </Card>
              ) : ask ? (
                <Ask
                  label={ask === 'reject' ? t('fin.reasonReject') : t('fin.reasonReverse')}
                  confirm={ask === 'reject' ? t('fin.reject') : t('fin.reverse')}
                  busy={w.busy}
                  onCancel={() => setAsk(null)}
                  onConfirm={(text) =>
                    void w.go(
                      `${ask}|${e.id}|${text}`,
                      ask === 'reject' ? t('fin.rejected') : t('fin.reversed'),
                      (c, k) =>
                        ask === 'reject' ? expenseReject(c, k, e.id, text) : expenseReverse(c, k, e.id, text),
                      () => setAsk(null),
                    )
                  }
                />
              ) : (
                <View style={kit.row}>
                  {e.status === 'DRAFT' && can(FP.expCreate) ? (
                    <Button kind="ghost" label={t('wp9.e.edit')} onPress={() => onEdit(e)} />
                  ) : null}
                  {e.status === 'DRAFT' && can(FP.expCreate) ? (
                    <Button kind="ghost" label={t('wp29.delete')} onPress={() => setAsk('delete')} />
                  ) : null}
                  {a.submit ? (
                    <Button
                      label={t('fin.submit')}
                      disabled={w.busy}
                      onPress={() => step('submit', t('fin.submitted'))}
                    />
                  ) : null}
                  {a.approve ? (
                    <Button
                      label={t('fin.approve')}
                      disabled={w.busy}
                      onPress={() => step('approve', t('fin.approved'))}
                    />
                  ) : null}
                  {a.reject ? (
                    <Button kind="ghost" label={t('fin.reject')} onPress={() => setAsk('reject')} />
                  ) : null}
                  {a.pay ? <Button label={t('fin.expenses.pay')} onPress={() => setAsk('pay')} /> : null}
                  {a.reverse ? (
                    <Button kind="ghost" label={t('fin.reverse')} onPress={() => setAsk('reverse')} />
                  ) : null}
                </View>
              )}
            </>
          );
        }}
      </ReadBox>
    </>
  );
}

function NewExpense({
  onDone,
  onBack,
  existing,
}: {
  onDone: (id: string) => void;
  onBack: () => void;
  /** Web parity 9: a draft expense opened for editing (PUT with its version). */
  existing?: Expense;
}) {
  const { t } = useTranslation();
  const { client, uid } = useFin();
  const w = useWrite();
  const accts = useQuery({
    queryKey: ['fin', uid, 'accounts'],
    queryFn: ({ signal }) => listAccounts(client!, false, signal),
    enabled: client !== null,
  });
  const branches = useQuery({
    queryKey: ['fin', uid, 'branches'],
    queryFn: ({ signal }) => listBranches(client!, signal),
    enabled: client !== null,
    retry: false,
  });
  const [d, setD] = useState<ExpenseDraft>(() =>
    existing
      ? expenseToDraft(existing)
      : {
          date: todayIST(),
          accountId: '',
          payee: '',
          amount: '',
          tax: '',
          eligible: false,
          docNo: '',
          ref: '',
          branchId: '',
          notes: '',
        },
  );
  const [dup, setDup] = useState(false);
  const [shown, setShown] = useState(false);
  // the web configures only the New expense form
  const fc = useFieldRules(existing ? null : 'expenses.create');
  const missing = fc.missing(
    {
      taxAmount: d.tax,
      inputTaxEligible: d.eligible,
      documentNo: d.docNo,
      attachmentRef: d.ref,
      ...(branches.data && branches.data.items.length > 1 ? { branchId: d.branchId } : {}),
      notes: d.notes,
    },
    {
      taxAmount: t('fin.expenses.tax'),
      inputTaxEligible: t('fin.expenses.eligible'),
      documentNo: t('fin.expenses.docNo'),
      attachmentRef: t('fin.expenses.ref'),
      branchId: t('fin.branch'),
      notes: t('fin.expenses.notes'),
    },
  );
  const set = (p: Partial<ExpenseDraft>) => {
    setD((x) => ({ ...x, ...p }));
    setDup(false);
  };
  const err = checkExpense(d);
  const created = useRef('');
  const save = (confirm: boolean) => {
    setShown(true);
    if (err || missing.length > 0) return;
    const body = fc.strip(buildExpense(d, confirm));
    void w.go(
      existing
        ? `edit|${existing.id}|${existing.version}|${JSON.stringify(body)}`
        : `new|${JSON.stringify(body)}`,
      existing ? t('wp9.e.updated') : t('fin.expenses.saved'),
      async (c, k) => {
        try {
          created.current = (
            existing ? await updateExpense(c, k, existing, body) : await createExpense(c, k, body)
          ).id;
        } catch (e) {
          if (e instanceof ApiError && e.code === 'DUPLICATE_WARNING') setDup(true);
          throw e;
        }
      },
      () => onDone(created.current),
    );
  };
  return (
    <>
      <Button kind="ghost" label={t('fin.back')} onPress={onBack} />
      <Gate query={accts} denied={false} deniedText={t('fin.denied')} offlineText={t('fin.offline')}>
        <Field
          label={t('fin.date')}
          value={d.date}
          onChange={(v) => set({ date: v })}
          placeholder="YYYY-MM-DD"
        />
        <Picker
          label={t('fin.expenses.category')}
          options={expenseAccounts(accts.data?.items ?? []).map((a) => ({
            id: a.id,
            label: `${a.code} ${a.name}`,
          }))}
          value={d.accountId}
          onChange={(v) => set({ accountId: v })}
        />
        <Field label={t('fin.expenses.payee')} value={d.payee} onChange={(v) => set({ payee: v })} />
        <CostCentrePicker value={d.costCentreId ?? ''} onChange={(v) => set({ costCentreId: v })} />
        <Field
          label={t('fin.expenses.amountBeforeTax')}
          value={d.amount}
          onChange={(v) => set({ amount: v })}
          keyboard="decimal-pad"
        />
        {fc.wrap('taxAmount', t('fin.expenses.tax'), (label) => (
          <Field label={label} value={d.tax} onChange={(v) => set({ tax: v })} keyboard="decimal-pad" />
        ))}
        {fc.wrap('inputTaxEligible', t('fin.expenses.eligible'), (label) => (
          <Check label={label} value={d.eligible} onChange={(v) => set({ eligible: v })} />
        ))}
        {fc.wrap('documentNo', t('fin.expenses.docNo'), (label) => (
          <Field label={label} value={d.docNo} onChange={(v) => set({ docNo: v })} />
        ))}
        {fc.wrap('attachmentRef', t('fin.expenses.ref'), (label) => (
          <Field label={label} value={d.ref} onChange={(v) => set({ ref: v })} />
        ))}
        {branches.data && branches.data.items.length > 1
          ? fc.wrap('branchId', t('fin.branch'), (label) => (
              <Picker
                label={label}
                blank={t('fin.wholeFranchise')}
                options={branches.data.items.map((b) => ({ id: b.id, label: b.name }))}
                value={d.branchId}
                onChange={(v) => set({ branchId: v })}
              />
            ))
          : null}
        {fc.wrap('notes', t('fin.expenses.notes'), (label) => (
          <Field label={label} value={d.notes} onChange={(v) => set({ notes: v })} />
        ))}
        <Missing names={missing} />
        {shown && err ? <Notice tone="error" text={t(`fin.expenses.err_${err}`)} /> : null}
        <Result w={w} />
        {dup ? <Notice tone="warn" text={t('fin.expenses.duplicate')} /> : null}
        <Button
          label={dup ? t('fin.expenses.recordAnyway') : t('fin.expenses.save')}
          disabled={w.busy}
          onPress={() => save(dup)}
        />
      </Gate>
    </>
  );
}

export default function ExpensesScreen() {
  const { t } = useTranslation();
  const { client, can, uid } = useFin();
  const [mode, setMode] = useState<Mode>({ m: 'list' });
  const [status, setStatus] = useState('');
  return (
    <Page title={t('fin.expenses.title')} perm={FP.view}>
      {mode.m === 'edit' ? (
        <NewExpense
          existing={mode.e}
          onBack={() => setMode({ m: 'detail', id: mode.e.id })}
          onDone={() => setMode({ m: 'detail', id: mode.e.id })}
        />
      ) : mode.m === 'new' ? (
        <NewExpense
          onBack={() => setMode({ m: 'list' })}
          onDone={(id) => setMode(id ? { m: 'detail', id } : { m: 'list' })}
        />
      ) : mode.m === 'detail' ? (
        <Detail
          id={mode.id}
          onBack={() => setMode({ m: 'list' })}
          onEdit={(e) => setMode({ m: 'edit', e })}
        />
      ) : (
        <>
          {can(FP.expCreate) ? (
            <Button label={t('fin.expenses.new')} onPress={() => setMode({ m: 'new' })} />
          ) : null}
          <FilterBox active={status !== ''}>
            <Chips
              label={t('fin.statusFilter')}
              options={STATUSES.map((s) => ({ id: s, label: s ? t(`fin.status.${s}`) : t('fin.all') }))}
              value={status}
              onChange={setStatus}
            />
          </FilterBox>
          <ReadBox
            queryKey={['fin', uid, 'expenses', status]}
            client={client}
            enabled
            load={(c, s) => listExpenses(c, status, s)}
            deniedText={t('fin.denied')}
            offlineText={t('fin.offline')}
          >
            {(d) =>
              d.items.length === 0 ? (
                <StateView state="empty" message={t('fin.expenses.empty')} />
              ) : (
                <>
                  {d.items.map((e) => (
                    <Tap key={e.id} label={e.expenseNo} onPress={() => setMode({ m: 'detail', id: e.id })}>
                      <Text style={kit.name}>{`${e.expenseNo} · ${e.payee}`}</Text>
                      <Text
                        style={kit.sub}
                      >{`${shortDate(e.expenseDate)} · ${e.accountCode} ${e.accountName} · ${t(`fin.status.${e.status}`, { defaultValue: e.status })}`}</Text>
                      <Line label={t('fin.total')} value={formatINR(e.total)} strong />
                    </Tap>
                  ))}
                  <Text style={kit.sub}>{t('fin.expenses.last100')}</Text>
                </>
              )
            }
          </ReadBox>
        </>
      )}
    </Page>
  );
}
