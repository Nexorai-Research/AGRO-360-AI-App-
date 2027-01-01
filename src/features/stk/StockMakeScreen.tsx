import { useState } from 'react';
import { Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { fetchBatches } from '../inventory/api';
import {
  Btn,
  Card,
  Chips,
  Empty,
  Field,
  Msgs,
  Page,
  ProductPick,
  Read,
  blank,
  kit,
  useStk,
  useWarehouses,
  useWrite,
  validDay,
  type PickedProduct,
} from './kit';
import { Missing, useFieldRules } from '../adm/fieldcfg';
import { bomOk, isQty, type Bom, type Conversion, type Material, type Run } from './stock-make';

type Tab = 'convert' | 'recipes' | 'produce';

function WarehousePick({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { t } = useStk();
  const w = useWarehouses();
  return (
    <Chips
      label={t('wp45.warehouse')}
      options={(w.data ?? []).map((x) => ({ id: x.id, label: x.name }))}
      value={value}
      onChange={onChange}
    />
  );
}

/** One product turned into another (a bag into kilo packs, say). */
function Convert() {
  const { t, can, client, userId, ready } = useStk();
  const w = useWrite();
  const [warehouse, setWarehouse] = useState('');
  const [from, setFrom] = useState<PickedProduct | null>(null);
  const [batch, setBatch] = useState('');
  const [fromQty, setFromQty] = useState('');
  const [to, setTo] = useState<PickedProduct | null>(null);
  const [toQty, setToQty] = useState('');
  const [toBatch, setToBatch] = useState('');
  const [memo, setMemo] = useState('');
  const fc = useFieldRules(can('inventory.adjust.create') ? 'unit_conversions.create' : null);
  const missing = fc.missing({ memo }, { memo: t('wp56.field.memo') });
  const batches = useQuery({
    queryKey: ['stk', userId, 'make-batches'],
    queryFn: ({ signal }) => fetchBatches(client!, signal),
    enabled: ready && !!from,
    retry: false,
  });
  const mine = (batches.data ?? []).filter((b) => b.skuId === from?.id);
  const ok = !!warehouse && !!from && !!to && from.id !== to.id && isQty(fromQty) && isQty(toQty);
  return (
    <>
      {can('inventory.adjust.create') ? (
        <Card>
          <WarehousePick value={warehouse} onChange={setWarehouse} />
          <ProductPick label={t('wp45.from')} value={from} onPick={(p) => (setFrom(p), setBatch(''))} />
          {mine.length > 0 ? (
            <Chips
              label={t('wp45.batch')}
              options={mine.map((b) => ({ id: b.id, label: `${b.batchNo} (${b.available})` }))}
              value={batch}
              onChange={setBatch}
            />
          ) : null}
          <Field label={t('wp45.fromQty')} value={fromQty} onChange={setFromQty} keyboard="decimal-pad" />
          <ProductPick label={t('wp45.to')} value={to} onPick={setTo} />
          <Field label={t('wp45.toQty')} value={toQty} onChange={setToQty} keyboard="decimal-pad" />
          <Field label={t('wp45.toBatch')} value={toBatch} onChange={setToBatch} />
          {fc.wrap('memo', t('wp56.field.memo'), (label) => (
            <Field label={label} value={memo} onChange={setMemo} />
          ))}
          <Missing names={missing} />
          <Msgs w={w} />
          <Btn
            label={t('wp45.convert')}
            disabled={w.busy || !ok || missing.length > 0}
            onPress={() =>
              void w.post(
                '/inventory/conversions',
                fc.strip({
                  warehouseId: warehouse,
                  fromSkuId: from!.id,
                  ...(batch ? { fromBatchId: batch } : {}),
                  fromQty: fromQty.trim(),
                  toSkuId: to!.id,
                  toQty: toQty.trim(),
                  ...(blank(toBatch) ? { toBatchNo: toBatch.trim() } : {}),
                  ...(memo.trim() ? { memo: memo.trim() } : {}),
                }),
                t('wp45.converted'),
                { after: () => (setFromQty(''), setToQty(''), setToBatch(''), setBatch(''), setMemo('')) },
              )
            }
          />
        </Card>
      ) : null}
      {can('inventory.adjust.view') ? (
        <Read<{ items: Conversion[] }> path="/inventory/conversions" query={{ limit: 20 }}>
          {(d) => (
            <>
              {d.items.length === 0 ? <Empty text={t('wp45.noConversions')} /> : null}
              {d.items.map((x) => (
                <Card key={x.id}>
                  <Text style={kit.name}>
                    {x.fromQty} {x.fromProduct} → {x.toQty} {x.toProduct}
                  </Text>
                  <Text style={kit.sub}>{`${x.businessDate} · ${x.warehouse}`}</Text>
                </Card>
              ))}
            </>
          )}
        </Read>
      ) : null}
    </>
  );
}

/** The recipes (materials of one finished product); add one, or switch one off. */
function Recipes() {
  const { t, can } = useStk();
  const w = useWrite();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [finished, setFinished] = useState<PickedProduct | null>(null);
  const [output, setOutput] = useState('');
  const [lines, setLines] = useState<Material[]>([]);
  const [part, setPart] = useState<PickedProduct | null>(null);
  const [partQty, setPartQty] = useState('');
  const manage = can('inventory.adjust.create');
  return (
    <>
      {manage ? <Btn label={t('wp45.newRecipe')} onPress={() => setOpen((v) => !v)} /> : null}
      <Msgs w={w} />
      {open ? (
        <Card>
          <Field label={t('wp45.recipeName')} value={name} onChange={setName} />
          <ProductPick label={t('wp45.finished')} value={finished} onPick={setFinished} />
          <Field label={t('wp45.output')} value={output} onChange={setOutput} keyboard="decimal-pad" />
          {lines.map((l) => (
            <Btn
              key={l.skuId}
              kind="ghost"
              label={`✕ ${l.name} · ${l.qty}`}
              onPress={() => setLines(lines.filter((x) => x.skuId !== l.skuId))}
            />
          ))}
          <ProductPick label={t('wp45.material')} value={part} onPick={setPart} />
          <Field label={t('wp45.materialQty')} value={partQty} onChange={setPartQty} keyboard="decimal-pad" />
          <Btn
            kind="ghost"
            label={t('wp45.addMaterial')}
            disabled={!part || !isQty(partQty) || lines.some((l) => l.skuId === part.id)}
            onPress={() => {
              setLines([...lines, { skuId: part!.id, name: part!.name, qty: partQty.trim() }]);
              setPart(null);
              setPartQty('');
            }}
          />
          <Btn
            label={t('wp45.saveRecipe')}
            disabled={w.busy || !bomOk(name, finished?.id ?? '', output, lines)}
            onPress={() =>
              void w.post(
                '/inventory/boms',
                {
                  name: name.trim(),
                  finishedSkuId: finished!.id,
                  outputQty: output.trim(),
                  lines: lines.map((l) => ({ componentSkuId: l.skuId, qty: l.qty })),
                },
                t('wp45.recipeSaved'),
                {
                  after: () => (setOpen(false), setName(''), setFinished(null), setOutput(''), setLines([])),
                },
              )
            }
          />
        </Card>
      ) : null}
      <Read<{ items: Bom[] }> path="/inventory/boms">
        {(d) => (
          <>
            {d.items.length === 0 ? <Empty text={t('wp45.noRecipes')} /> : null}
            {d.items.map((b) => (
              <Card key={b.id}>
                <Text style={kit.name}>{b.name}</Text>
                <Text style={kit.sub}>{`${b.outputQty} ${b.finishedProduct} · ${b.status}`}</Text>
                {b.lines.map((l) => (
                  <Text key={l.componentSkuId} style={kit.sub}>{`${l.qty} ${l.component}`}</Text>
                ))}
                {manage && b.status === 'ACTIVE' ? (
                  <Btn
                    kind="ghost"
                    label={t('wp45.stop', { name: b.name })}
                    disabled={w.busy}
                    onPress={() => void w.post(`/inventory/boms/${b.id}/deactivate`, {}, t('wp45.stopped'))}
                  />
                ) : null}
              </Card>
            ))}
          </>
        )}
      </Read>
    </>
  );
}

/** Make a quantity from a recipe: the server takes the materials (earliest expiry first) and adds the finished stock. */
function Produce() {
  const { t, can } = useStk();
  const w = useWrite();
  const [warehouse, setWarehouse] = useState('');
  const [bom, setBom] = useState('');
  const [qty, setQty] = useState('');
  const [batch, setBatch] = useState('');
  const [expiry, setExpiry] = useState('');
  const ok = !!warehouse && !!bom && isQty(qty) && (expiry.trim() === '' || validDay(expiry));
  return (
    <>
      {can('inventory.adjust.create') ? (
        <Card>
          <WarehousePick value={warehouse} onChange={setWarehouse} />
          <Read<{ items: Bom[] }> path="/inventory/boms" query={{ activeOnly: 'true' }}>
            {(d) => (
              <View>
                <Chips
                  label={t('wp45.recipe')}
                  options={d.items.map((b) => ({ id: b.id, label: b.name }))}
                  value={bom}
                  onChange={setBom}
                />
              </View>
            )}
          </Read>
          <Field label={t('wp45.makeQty')} value={qty} onChange={setQty} keyboard="decimal-pad" />
          <Field label={t('wp45.newBatch')} value={batch} onChange={setBatch} />
          <Field label={t('wp45.expiry')} value={expiry} onChange={setExpiry} placeholder="YYYY-MM-DD" />
          <Msgs w={w} />
          <Btn
            label={t('wp45.make')}
            disabled={w.busy || !ok}
            onPress={() =>
              void w.post(
                '/inventory/production',
                {
                  bomId: bom,
                  warehouseId: warehouse,
                  finishedQty: qty.trim(),
                  ...(blank(batch) ? { batchNo: batch.trim() } : {}),
                  ...(blank(expiry) ? { expiryDate: expiry.trim() } : {}),
                },
                t('wp45.made'),
                { after: () => (setQty(''), setBatch(''), setExpiry('')) },
              )
            }
          />
        </Card>
      ) : null}
      <Read<{ items: Run[] }> path="/inventory/production" query={{ limit: 20 }}>
        {(d) => (
          <>
            {d.items.length === 0 ? <Empty text={t('wp45.noRuns')} /> : null}
            {d.items.map((r) => (
              <Card key={r.id}>
                <Text style={kit.name}>{`${r.finishedQty} · ${r.bomName}`}</Text>
                <Text style={kit.sub}>
                  {[r.businessDate, r.warehouse, r.finishedBatchNo].filter(Boolean).join(' · ')}
                </Text>
              </Card>
            ))}
          </>
        )}
      </Read>
    </>
  );
}

export default function StockMakeScreen() {
  const { t, can } = useStk();
  const [tab, setTab] = useState<Tab>('convert');
  return (
    <Page title={t('wp45.title')} allowed={can('inventory.view') || can('inventory.adjust.view')}>
      <Chips
        label={t('wp45.which')}
        options={(['convert', 'recipes', 'produce'] as const).map((id) => ({
          id,
          label: t(`wp45.${id}Tab`),
        }))}
        value={tab}
        onChange={(v) => setTab(v as Tab)}
      />
      {tab === 'convert' ? <Convert /> : tab === 'recipes' ? <Recipes /> : <Produce />}
    </Page>
  );
}
