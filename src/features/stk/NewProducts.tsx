// The items of a bill that are not products of the shop yet, all in one place (the web's pages/bulk-new-products.js): filled from
// the bill, checked by the person, added with one press. Nothing is added without that press.
import { useRef, useState } from 'react';
import { Text } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '@/api/errors';
import { newId } from '@/device';
import { formatINR } from '@/money';
import { ConfirmBox } from '@/ui/ConfirmBox';
import { fetchCategories, fetchUoms } from '../products/api';
import { Btn, Card, Check, Chips, Field, Notice, kit, useStk } from './kit';
import { useBulkError } from './bulk-error';
import {
  NEW_UNIT,
  canBeNewUnit,
  draftProblem,
  guessCategory,
  priceFromMargin,
  productBody,
  unitCode,
  type Made,
  type MissingItem,
} from './new-items-logic';

export interface ShopProduct {
  id: string;
  code: string;
  name: string;
}
interface TaxRate {
  code: string;
  name: string;
  ratePct: string | number;
}
/** What the person typed; a field left out keeps what the bill says. */
interface Edit {
  use?: boolean;
  name?: string;
  categoryId?: string;
  unit?: string;
  hsn?: string;
  taxCode?: string;
  mrp?: string;
  price?: string;
  existing?: string;
}
interface Question {
  title: string;
  text: string;
  confirm: string;
  answer: (yes: boolean) => void;
}

const localDay = () => {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

export function NewProducts({
  items,
  products,
  onDone,
}: {
  items: MissingItem[];
  products: ShopProduct[];
  /** The bill's wording -> the product it now has (added or chosen). */
  onDone: (made: Record<string, Made>) => void;
}) {
  const { t, can, client, userId, ready } = useStk();
  const failText = useBulkError();
  const refs = useQuery({
    queryKey: ['stk', userId, 'new-product-refs'],
    queryFn: async ({ signal }) => {
      const [cats, uoms, taxes, withTax] = await Promise.all([
        fetchCategories(client!, signal),
        fetchUoms(client!, signal),
        client!.get<{ current?: TaxRate[] }>('/settings/tax-rates', { signal }).then(
          (r) => r.current ?? [],
          () => [] as TaxRate[],
        ),
        // does the selling price hold the GST already? Who may not read the policies gets the default (it does not)
        client!
          .get<{ settings?: Record<string, { value?: unknown }> }>('/settings/general', { signal })
          .then(
            (p) => p.settings?.['sales.price_includes_tax']?.value === true,
            () => false,
          ),
      ]);
      return { cats: cats.filter((c) => c.level === 1), uoms, taxes, withTax };
    },
    enabled: ready,
    staleTime: Infinity,
  });
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [margin, setMargin] = useState('10');
  const [everyCategory, setEveryCategory] = useState('');
  const [made, setMade] = useState<Record<string, Made>>({});
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  const keys = useRef(new Map<string, string>());
  const units = useRef(new Map<string, { id: string; code: string }>());
  const hsnYes = useRef(new Set<string>());

  if (refs.error) return <Notice tone="error" text={failText(refs.error)} />;
  if (!refs.data) return <Text style={kit.sub}>{t('wp59.loading')}</Text>;
  const { cats, uoms, taxes, withTax } = refs.data;

  const draftOf = (m: MissingItem) => {
    const e = edits[m.name] ?? {};
    const billTax = taxes.find((x) => m.taxPct !== '' && Number(x.ratePct) === Number(m.taxPct));
    const taxCode = e.taxCode ?? billTax?.code ?? '';
    const code = unitCode(m.unit);
    const own = uoms.find((u) => (u.code ?? '').toUpperCase() === code);
    const newUnit = !own && canBeNewUnit(code) && can('product.uom.manage') ? code : '';
    const rate = String(taxes.find((x) => x.code === taxCode)?.ratePct ?? m.taxPct);
    return {
      use: e.use ?? true,
      existing: e.existing ?? '',
      newUnit,
      taxCode,
      name: e.name ?? m.name,
      categoryId: (e.categoryId ?? guessCategory(m.hsn, cats)) || everyCategory,
      baseUomId: e.unit ?? own?.id ?? (newUnit ? NEW_UNIT : ''),
      hsnCode: e.hsn ?? m.hsn,
      mrp: e.mrp ?? '',
      // a price the person wrote is theirs: a new margin does not change it
      sellingPrice: e.price || priceFromMargin(m.rate, rate, margin, withTax),
    };
  };
  const set = (name: string, patch: Edit) => {
    setEdits((x) => ({ ...x, [name]: { ...x[name], ...patch } }));
    setWrong((x) => ({ ...x, [name]: '' }));
  };
  /** One key per thing sent, kept for a retry of exactly that. */
  const keyFor = (what: string) => {
    const k = keys.current.get(what) ?? newId();
    keys.current.set(what, k);
    return k;
  };
  const ask = (title: string, text: string, confirm: string) =>
    new Promise<boolean>((resolve) =>
      setQuestion({
        title,
        text,
        confirm,
        answer: (yes) => {
          setQuestion(null);
          resolve(yes);
        },
      }),
    );
  const existingOf = (typed: string) => {
    const s = typed.trim().toLowerCase();
    return products.find((p) => p.code.toLowerCase() === s || p.name.toLowerCase() === s);
  };

  async function create(m: MissingItem): Promise<Made> {
    const d = draftOf(m);
    let uom = uoms.find((u) => u.id === d.baseUomId)?.code ?? '';
    let baseUomId = d.baseUomId;
    if (baseUomId === NEW_UNIT) {
      let unit = units.current.get(d.newUnit);
      if (!unit) {
        const body = {
          code: d.newUnit,
          name: d.newUnit.charAt(0) + d.newUnit.slice(1).toLowerCase(),
          precision: 2,
        };
        const r = await client!.post<{ id: string }>('/uoms', {
          body,
          idempotencyKey: keyFor(`uom|${JSON.stringify(body)}`),
        });
        unit = { id: r.id, code: d.newUnit };
        units.current.set(d.newUnit, unit);
      }
      baseUomId = unit.id;
      uom = unit.code;
    }
    const body = productBody(d, m, baseUomId, localDay());
    const hsn = String(body.hsnCode ?? '');
    // the server refuses what needs a person's yes; each is asked and the same request repeated with the yes
    let extra: Record<string, boolean> = hsnYes.current.has(hsn) ? { hsnConfirmed: true } : {};
    for (;;) {
      const sent = { ...body, ...extra };
      try {
        const p = await client!.post<{ code: string }>('/products', {
          body: sent,
          idempotencyKey: keyFor(`product|${JSON.stringify(sent)}`),
        });
        return { code: p.code, unit: uom };
      } catch (e) {
        const code = e instanceof ApiError ? e.code : '';
        if (code === 'HSN_NOT_IN_LIBRARY' && !extra.hsnConfirmed) {
          const yes = await ask(t('wp59.hsnTitle'), t('wp59.hsnText', { hsn, name: d.name }), t('wp59.useHsn'));
          if (!yes) throw new Error(t('wp59.hsnNo'));
          hsnYes.current.add(hsn);
          extra = { ...extra, hsnConfirmed: true };
        } else if (code === 'DUPLICATE_WARNING' && !extra.confirmDuplicate) {
          const yes = await ask(
            t('wp59.dupTitle'),
            t('wp59.dupProduct', { name: d.name }),
            t('wp59.createAnyway'),
          );
          if (!yes) throw new Error(t('wp59.dupNo'));
          extra = { ...extra, confirmDuplicate: true };
        } else throw e;
      }
    }
  }

  async function addAll() {
    if (busy) return;
    const todo = items.filter((m) => !made[m.name] && draftOf(m).use);
    if (todo.length === 0) return onDone(made);
    const problems: Record<string, string> = {};
    for (const m of todo) {
      const d = draftOf(m);
      const typed = d.existing.trim();
      if (typed) {
        if (!existingOf(typed)) problems[m.name] = t('wp59.problem.existing');
      } else {
        const p = draftProblem(d);
        if (p) problems[m.name] = t(`wp59.problem.${p}`);
      }
    }
    setWrong(problems);
    if (Object.keys(problems).length > 0) return;
    setBusy(true);
    const done = { ...made };
    let failed = 0;
    for (const m of todo) {
      const own = existingOf(draftOf(m).existing);
      try {
        done[m.name] = own ? { code: own.code, unit: '' } : await create(m);
        setMade({ ...done });
      } catch (e) {
        failed++;
        const said = e instanceof ApiError ? failText(e) : (e as Error).message;
        setWrong((x) => ({ ...x, [m.name]: said }));
      }
    }
    setBusy(false);
    if (failed === 0) onDone(done);
  }

  return (
    <Card>
      <Text style={kit.name}>{t('wp59.newProducts', { count: items.length })}</Text>
      <Text style={kit.sub}>{t('wp59.newProductsHint')}</Text>
      <Text style={kit.sub}>{t(withTax ? 'wp59.withTax' : 'wp59.beforeTax')}</Text>
      <Field label={t('wp59.margin')} value={margin} onChange={setMargin} keyboard="decimal-pad" />
      <Chips
        label={t('wp59.everyCategory')}
        options={cats.map((c) => ({ id: c.id, label: c.name }))}
        value={everyCategory}
        onChange={setEveryCategory}
      />
      {items.map((m, i) => {
        const d = draftOf(m);
        const n = i + 1;
        const added = made[m.name];
        const search = d.existing.trim().toLowerCase();
        const picked = existingOf(d.existing);
        const near =
          search && !picked
            ? products.filter((p) => `${p.code} ${p.name}`.toLowerCase().includes(search)).slice(0, 5)
            : [];
        return (
          <Card key={m.name}>
            <Text style={kit.name}>{m.name}</Text>
            {m.rate ? <Text style={kit.sub}>{t('wp59.billRate', { rate: formatINR(m.rate) })}</Text> : null}
            {added ? <Notice tone="ok" text={t('wp59.added', { code: added.code })} /> : null}
            {wrong[m.name] ? <Notice tone="error" text={wrong[m.name]!} /> : null}
            {added ? null : (
              <>
                <Check
                  label={t('wp59.include', { n })}
                  value={d.use}
                  onChange={(v) => set(m.name, { use: v })}
                />
                {d.use ? (
                  <>
                    <Field
                      label={t('wp59.inList', { n })}
                      value={d.existing}
                      onChange={(v) => set(m.name, { existing: v })}
                    />
                    {near.map((p) => (
                      <Btn
                        key={p.id}
                        kind="ghost"
                        label={`${p.code} ${p.name}`}
                        onPress={() => set(m.name, { existing: p.code })}
                      />
                    ))}
                    {picked ? <Text style={kit.sub}>{t('wp59.taken', { name: picked.name })}</Text> : null}
                  </>
                ) : null}
                {d.use && !d.existing.trim() ? (
                  <>
                    <Field label={t('wp59.name', { n })} value={d.name} onChange={(v) => set(m.name, { name: v })} />
                    <Chips
                      label={t('wp59.category', { n })}
                      options={cats.map((c) => ({ id: c.id, label: c.name }))}
                      value={d.categoryId}
                      onChange={(v) => set(m.name, { categoryId: v })}
                    />
                    <Chips
                      label={t('wp59.unit', { n })}
                      options={[
                        ...(d.newUnit
                          ? [{ id: NEW_UNIT, label: t('wp59.newUnit', { code: d.newUnit }) }]
                          : []),
                        ...uoms.map((u) => ({ id: u.id, label: u.code ?? u.name })),
                      ]}
                      value={d.baseUomId}
                      onChange={(v) => set(m.name, { unit: v })}
                    />
                    <Field label={t('wp59.hsn', { n })} value={d.hsnCode} onChange={(v) => set(m.name, { hsn: v })} />
                    <Chips
                      label={t('wp59.gst', { n })}
                      options={taxes.map((x) => ({ id: x.code, label: `${Number(x.ratePct)}%` }))}
                      value={d.taxCode}
                      onChange={(v) => set(m.name, { taxCode: v })}
                    />
                    <Field
                      label={t('wp59.mrp', { n })}
                      value={d.mrp}
                      onChange={(v) => set(m.name, { mrp: v })}
                      keyboard="decimal-pad"
                    />
                    <Field
                      label={t('wp59.price', { n })}
                      value={d.sellingPrice}
                      onChange={(v) => set(m.name, { price: v })}
                      keyboard="decimal-pad"
                    />
                  </>
                ) : null}
              </>
            )}
          </Card>
        );
      })}
      {question ? (
        <ConfirmBox
          title={question.title}
          text={question.text}
          confirm={question.confirm}
          cancel={t('wp59.no')}
          onConfirm={() => question.answer(true)}
          onCancel={() => question.answer(false)}
        />
      ) : null}
      <Btn label={t('wp59.addProducts')} disabled={busy} onPress={() => void addAll()} />
      <Btn kind="ghost" label={t('wp59.continueWithout')} disabled={busy} onPress={() => onDone(made)} />
    </Card>
  );
}
