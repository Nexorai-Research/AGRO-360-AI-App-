import { useState } from 'react';
import { Text } from 'react-native';
import { todayIST } from '../collections/receipt';
import { Missing, useFieldRules } from '../adm/fieldcfg';
import { Btn, Card, Chips, Field, Msgs, Notice, Page, Read, kit, useStk, useWrite } from '../stk/kit';
import {
  SETTINGS_PERM,
  bookError,
  bookForm,
  createBookBody,
  newBookForm,
  updateBookBody,
  type BillBook,
  type BookForm,
} from './counter-api';

interface Branch {
  id: string;
  name: string;
}

/** Bill books, like the web's Bill books tab: list, add and change (sales.settings.manage). */
export default function BillBooksScreen() {
  const { t, can } = useStk();
  return (
    <Page title={t('wp48.books.title')} hint={t('wp48.books.hint')} allowed={can(SETTINGS_PERM)}>
      <Read<{ items: Branch[] }> path="/branches">
        {(branches) => <Books branches={branches.items} />}
      </Read>
    </Page>
  );
}

function Books({ branches }: { branches: Branch[] }) {
  const { t } = useStk();
  const w = useWrite();
  const [edit, setEdit] = useState<{ book: BillBook | null; form: BookForm } | null>(null);
  const [tried, setTried] = useState(false);
  const locked = !!edit?.book && edit.book.issued > 0;
  const error = edit ? bookError(edit.form, locked) : null;
  const fc = useFieldRules(edit?.book ? 'bill_books.edit' : 'bill_books.create');
  const missing =
    edit && !locked
      ? fc.missing(
          { padding: edit.form.padding, nextNumber: edit.form.nextNumber },
          { padding: t('wp48.books.padding'), nextNumber: t('wp48.books.nextNumber') },
        )
      : [];
  const set = (p: Partial<BookForm>) => edit && setEdit({ ...edit, form: { ...edit.form, ...p } });
  const open = (book: BillBook | null) => {
    setTried(false);
    setEdit({
      book,
      form: book ? bookForm(book) : newBookForm(todayIST(), branches.length === 1 ? branches[0]!.id : ''),
    });
  };
  function save() {
    if (!edit) return;
    setTried(true);
    if (error || missing.length > 0) return;
    const after = () => setEdit(null);
    if (edit.book)
      void w.patch(`/sales/bill-books/${edit.book.id}`, fc.strip(updateBookBody(edit.form, locked)), t('wp48.books.saved'), {
        version: edit.book.version,
        after,
      });
    else void w.post('/sales/bill-books', fc.strip(createBookBody(edit.form)), t('wp48.books.added'), { after });
  }
  const branchName = (id: string) => branches.find((b) => b.id === id)?.name ?? '';

  return (
    <>
      <Msgs w={w} />
      {edit ? (
        <Card>
          <Text style={kit.name}>{edit.book ? edit.book.name : t('wp48.books.add')}</Text>
          {edit.book ? (
            <Text style={kit.sub}>
              {[branchName(edit.book.branchId), edit.book.code, edit.book.fy].join(' · ')}
            </Text>
          ) : (
            <>
              <Chips
                label={t('wp48.books.branch')}
                options={branches.map((b) => ({ id: b.id, label: b.name }))}
                value={edit.form.branchId}
                onChange={(branchId) => set({ branchId })}
              />
              <Field label={t('wp48.books.code')} value={edit.form.code} onChange={(code) => set({ code })} />
            </>
          )}
          <Field label={t('wp48.books.name')} value={edit.form.name} onChange={(name) => set({ name })} />
          {edit.book ? null : (
            <Field label={t('wp48.books.fy')} value={edit.form.fy} onChange={(fy) => set({ fy })} />
          )}
          {locked ? (
            <Text style={kit.sub}>{t('wp48.books.locked')}</Text>
          ) : (
            <>
              <Field label={t('wp48.books.prefix')} value={edit.form.prefix} onChange={(prefix) => set({ prefix })} />
              {fc.wrap('padding', t('wp48.books.padding'), (label) => (
                <Field
                  label={label}
                  value={edit.form.padding}
                  onChange={(padding) => set({ padding })}
                  keyboard="number-pad"
                />
              ))}
              {fc.wrap('nextNumber', t('wp48.books.nextNumber'), (label) => (
                <Field
                  label={label}
                  value={edit.form.nextNumber}
                  onChange={(nextNumber) => set({ nextNumber })}
                  keyboard="number-pad"
                />
              ))}
              <Missing names={missing} />
            </>
          )}
          {edit.book ? (
            <Chips<BookForm['status']>
              label={t('wp48.books.status')}
              options={[
                { id: 'ACTIVE', label: t('wp48.books.active') },
                { id: 'INACTIVE', label: t('wp48.books.inactive') },
              ]}
              value={edit.form.status}
              onChange={(status) => set({ status })}
            />
          ) : null}
          {tried && error ? <Notice tone="error" text={t(`wp48.books.v.${error}`)} /> : null}
          <Btn label={t('wp48.books.save')} disabled={w.busy} onPress={save} />
          <Btn kind="ghost" label={t('wp48.books.close')} onPress={() => setEdit(null)} />
        </Card>
      ) : (
        <Btn label={t('wp48.books.add')} onPress={() => open(null)} />
      )}
      <Read<{ items: BillBook[] }> path="/sales/bill-books">
        {(d) =>
          d.items.length === 0 ? (
            <Text style={kit.sub}>{t('wp48.books.none')}</Text>
          ) : (
            d.items.map((b) => (
              <Card key={b.id}>
                <Text style={kit.name}>
                  {b.name} ({b.code})
                </Text>
                <Text style={kit.sub}>
                  {[branchName(b.branchId), b.fy, t(b.status === 'ACTIVE' ? 'wp48.books.active' : 'wp48.books.inactive')]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                <Text style={kit.sub}>{t('wp48.books.next', { number: b.nextExample, count: b.issued })}</Text>
                <Btn kind="ghost" label={t('wp48.books.change', { name: b.name })} onPress={() => open(b)} />
              </Card>
            ))
          )
        }
      </Read>
    </>
  );
}
