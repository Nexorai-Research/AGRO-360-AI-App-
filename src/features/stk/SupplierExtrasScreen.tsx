import { useState } from 'react';
import { Text } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useActionKey } from '@/ui/kit';
import {
  Area,
  Btn,
  Card,
  Chips,
  Empty,
  Field,
  Page,
  ProductPick,
  Read,
  blank,
  kit,
  useStk,
  type PickedProduct,
} from './kit';
import { SupplierPick, type Supplier } from './PurchaseScreens';
import { Said, useRun } from './BulkRows';

type Tab = 'codes' | 'messages';
interface ItemCode {
  id: string;
  supplierId: string;
  skuId: string;
  supplierItemCode: string;
  supplierItemName: string | null;
  status: 'PROPOSED' | 'VERIFIED' | 'DISABLED';
  createdBy: string | null;
}
const BASE = '/procurement/supplier-item-codes';
const STATUSES = ['PROPOSED', 'VERIFIED', 'DISABLED'] as const;

/** A write with one Idempotency-Key per action. */
function useSend() {
  const { client } = useStk();
  const ak = useActionKey();
  return async <T,>(path: string, body?: unknown): Promise<T> => {
    const out = await client!.post<T>(path, {
      body,
      idempotencyKey: ak.keyFor(`${path}|${JSON.stringify(body ?? null)}`),
    });
    ak.reset();
    return out;
  };
}

function ProductName({ id }: { id: string }) {
  const { client, userId, ready } = useStk();
  const q = useQuery({
    queryKey: ['stk', userId, 'sku-name', id],
    queryFn: ({ signal }) => client!.get<{ code: string; name: string }>(`/products/${id}`, { signal }),
    enabled: ready,
    retry: false,
  });
  return <Text style={kit.sub}>{q.data ? `${q.data.code} ${q.data.name}` : '…'}</Text>;
}

/** A supplier's own code for one of our products: proposed by one person, verified by another, never deleted (only switched off). */
function Codes() {
  const { t, can, client, userId, ready } = useStk();
  const act = useRun();
  const send = useSend();
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('PROPOSED');
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [product, setProduct] = useState<PickedProduct | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const manage = can('purchase.supplier.manage');
  const suppliers = useQuery({
    queryKey: ['stk', userId, 'bulk-suppliers'],
    queryFn: ({ signal }) =>
      client!.get<{ items: Supplier[] }>('/procurement/suppliers', { query: { limit: 500 }, signal }),
    enabled: ready,
    retry: false,
  });
  const supplierName = (id: string) => suppliers.data?.items.find((s) => s.id === id)?.name ?? '…';
  const ok = !!supplier && !!product && code.trim().length >= 1 && code.trim().length <= 60 && name.length <= 200;
  return (
    <>
      {manage ? (
        <Card>
          <SupplierPick value={supplier} onPick={setSupplier} />
          <Field label={t('wp49.itemCode')} value={code} onChange={setCode} />
          <Field label={t('wp49.itemName')} value={name} onChange={setName} />
          <ProductPick label={t('wp49.ourProduct')} value={product} onPick={setProduct} />
          <Btn
            label={t('wp49.propose')}
            disabled={act.busy || !ok}
            onPress={() =>
              void act.run(async () => {
                await send(BASE, {
                  supplierId: supplier!.id,
                  skuId: product!.id,
                  supplierItemCode: code.trim(),
                  ...(blank(name) ? { supplierItemName: name.trim() } : {}),
                });
                setCode('');
                setName('');
                return t('wp49.proposed');
              })
            }
          />
        </Card>
      ) : null}
      <Said r={act} />
      <Chips
        label={t('wp49.show')}
        options={STATUSES.map((s) => ({ id: s, label: t(`wp49.codeStatus.${s}`) }))}
        value={status}
        onChange={setStatus}
      />
      <Read<{ items: ItemCode[] }>
        path={BASE}
        query={{ status, ...(supplier ? { supplierId: supplier.id } : {}) }}
      >
        {(d) => (
          <>
            {d.items.length === 0 ? <Empty text={t('wp49.noCodes')} /> : null}
            {d.items.map((c) => (
              <Card key={c.id}>
                <Text style={kit.name}>
                  {c.supplierItemCode}
                  {c.supplierItemName ? ` · ${c.supplierItemName}` : ''}
                </Text>
                <Text style={kit.sub}>{supplierName(c.supplierId)}</Text>
                <ProductName id={c.skuId} />
                {manage && c.status === 'PROPOSED' && c.createdBy !== userId ? (
                  <Btn
                    label={t('wp49.verify', { code: c.supplierItemCode })}
                    disabled={act.busy}
                    onPress={() => void act.run(async () => void (await send(`${BASE}/${c.id}/verify`)))}
                  />
                ) : null}
                {manage && c.status === 'PROPOSED' && c.createdBy === userId ? (
                  <Text style={kit.sub}>{t('wp49.otherVerifies')}</Text>
                ) : null}
                {manage && c.status !== 'DISABLED' ? (
                  <Btn
                    kind="ghost"
                    label={t('wp49.disable', { code: c.supplierItemCode })}
                    disabled={act.busy}
                    onPress={() => void act.run(async () => void (await send(`${BASE}/${c.id}/disable`)))}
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

interface Broadcast {
  id: string;
  channel: string;
  message: string;
  queued: number;
  suppressed: number;
  createdAt: string;
}

/** One message to chosen suppliers or to every active one, by SMS or WhatsApp. Numbers that opted out are skipped by the server. */
function Messages() {
  const { t } = useStk();
  const act = useRun();
  const send = useSend();
  const [to, setTo] = useState<'all' | 'some'>('some');
  const [picked, setPicked] = useState<Supplier[]>([]);
  const [channel, setChannel] = useState<'SMS' | 'WHATSAPP'>('SMS');
  const [language, setLanguage] = useState<'en' | 'hi' | 'mr'>('en');
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState(false);
  const text = message.trim();
  const ok = text.length >= 1 && text.length <= 1000 && (to === 'all' || picked.length > 0);
  return (
    <>
      <Card>
        <Chips
          label={t('wp49.sendTo')}
          options={[
            { id: 'some' as const, label: t('wp49.chosen') },
            { id: 'all' as const, label: t('wp49.allActive') },
          ]}
          value={to}
          onChange={(v) => (setTo(v), setConfirm(false))}
        />
        {to === 'some' ? (
          <>
            <SupplierPick
              value={null}
              onPick={(s) => setPicked(picked.some((p) => p.id === s.id) ? picked : [...picked, s])}
            />
            {picked.map((s) => (
              <Btn
                key={s.id}
                kind="ghost"
                label={`✕ ${s.name}`}
                onPress={() => setPicked(picked.filter((p) => p.id !== s.id))}
              />
            ))}
          </>
        ) : null}
        <Chips
          label={t('wp49.channel')}
          options={[
            { id: 'SMS' as const, label: 'SMS' },
            { id: 'WHATSAPP' as const, label: 'WhatsApp' },
          ]}
          value={channel}
          onChange={setChannel}
        />
        <Chips
          label={t('wp49.language')}
          options={[
            { id: 'en' as const, label: 'English' },
            { id: 'hi' as const, label: 'हिन्दी' },
            { id: 'mr' as const, label: 'मराठी' },
          ]}
          value={language}
          onChange={setLanguage}
        />
        <Area label={t('wp49.message')} value={message} onChange={(v) => (setMessage(v), setConfirm(false))} />
        <Said r={act} />
        {/* a message to every supplier is asked for twice */}
        <Btn
          label={t(to === 'all' && confirm ? 'wp49.sendAllYes' : 'wp49.send')}
          disabled={act.busy || !ok}
          onPress={() => {
            if (to === 'all' && !confirm) return setConfirm(true);
            setConfirm(false);
            void act.run(async () => {
              const r = await send<{ queued: number; suppressed: number; reasons: Record<string, number> }>(
                '/supplier-broadcasts',
                {
                  channel,
                  language,
                  message: text,
                  ...(to === 'all' ? { allActive: true } : { supplierIds: picked.map((s) => s.id) }),
                },
              );
              setMessage('');
              const why = Object.entries(r.reasons ?? {})
                .map(([k, n]) => `${n} ${t(`wp49.why.${k}`, { defaultValue: k })}`)
                .join(', ');
              return `${t('wp49.queued', { queued: r.queued, skipped: r.suppressed })}${why ? ` (${why})` : ''}`;
            });
          }}
        />
      </Card>
      <Read<{ items: Broadcast[] }> path="/supplier-broadcasts">
        {(d) => (
          <>
            {d.items.length === 0 ? <Empty text={t('wp49.noMessages')} /> : null}
            {d.items.map((b) => (
              <Card key={b.id}>
                <Text style={kit.name}>{b.message}</Text>
                <Text style={kit.sub}>
                  {`${b.createdAt.slice(0, 10)} · ${b.channel} · ${t('wp49.queued', { queued: b.queued, skipped: b.suppressed })}`}
                </Text>
              </Card>
            ))}
          </>
        )}
      </Read>
    </>
  );
}

export default function SupplierExtrasScreen() {
  const { t, can } = useStk();
  const codes = can('purchase.view');
  const messages = can('comms.campaign.manage');
  const [tab, setTab] = useState<Tab>('codes');
  const shown: Tab = !codes ? 'messages' : !messages ? 'codes' : tab;
  return (
    <Page title={t('wp49.extrasTitle')} allowed={codes || messages}>
      {codes && messages ? (
        <Chips
          label={t('wp49.which')}
          options={[
            { id: 'codes' as const, label: t('wp49.codesTab') },
            { id: 'messages' as const, label: t('wp49.messagesTab') },
          ]}
          value={shown}
          onChange={setTab}
        />
      ) : null}
      {shown === 'codes' ? <Codes /> : <Messages />}
    </Page>
  );
}
