import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { ApiError, errorMessage, type ErrorMessage } from '@/api/errors';
import { newId } from '@/device';
import { formatINR } from '@/money';
import { Button } from '@/ui/Button';
import { colors, radius, lineStrong, surface } from '@/ui/theme';
import { BarcodeScanner } from '../stock/BarcodeScanner';
import { StateView } from '../stock/StateView';
import { todayIST } from '../collections/receipt';
import { XPERM } from '../collections/extras-api';
import {
  PERM,
  fetchBranches,
  fetchPayModes,
  fetchWarehouses,
  postInvoice,
  posKey,
  previewInvoice,
  productByBarcode,
  searchCustomers,
  searchProducts,
  type CustomerLite,
  type InvoiceResult,
  type Preview,
  type ProductLite,
} from './api';
import LineExtras from './LineExtras';
import BillExtras from './BillExtras';
import { MIN_REASON, editCart, loadBillToEdit, postEditBill } from './counter-api';
import {
  PERM2,
  RESERVE_PERM,
  dropHeld,
  fetchActiveReservations,
  fetchHeld,
  getHeld,
  holdBill,
  key2,
  quickCustomer,
  type HeldRow,
} from './api-more';
import {
  addProduct,
  applyReservation,
  changeFor,
  chargeOk,
  creditLeft,
  reminderOk,
  checkPayment,
  createKeyKeeper,
  emptyCart,
  firstCartError,
  patchLine,
  removeLine,
  reservationStillOn,
  toInvoiceBody,
  toTenders,
  usableReservations,
  type Cart,
  type TenderInputs,
} from './cart';
import { humanCode } from '@/format';
import {
  estimateTotal,
  orCached,
  readiness,
  saveOfflineSale,
  searchOrCached,
  type Readiness,
} from '../offline/offline';
import { counterPromise, recordPromise } from '../collections/promise-flow';
import { useReplaceAsk } from '../collections/ReplaceAsk';
import { offlineKey } from '../offline/useOfflineSync';
import type { Op } from '../offline/journal';

const isNetwork = (e: unknown) => e instanceof ApiError && e.code === 'NETWORK';

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const h = setTimeout(() => setV(value), ms);
    return () => clearTimeout(h);
  }, [value, ms]);
  return v;
}

/** Reads the reorder hand-off (web parity 11.7): `{ customerId, lines: [{ code, qty }] }`, or null when it is not that. */
export function parseReorder(
  s: string | undefined,
): { customerId: string; lines: { code: string; qty: number }[] } | null {
  if (!s) return null;
  try {
    const x = JSON.parse(s) as { customerId?: unknown; lines?: unknown };
    if (typeof x.customerId !== 'string' || !Array.isArray(x.lines)) return null;
    const lines = (x.lines as { code?: unknown; qty?: unknown }[])
      .filter((l) => typeof l.code === 'string' && typeof l.qty === 'number' && l.qty > 0)
      .map((l) => ({ code: l.code as string, qty: l.qty as number }));
    return { customerId: x.customerId, lines };
  } catch {
    return null;
  }
}

export default function PosScreen({
  reorder,
  editId,
  editReason,
}: { reorder?: string; editId?: string; editReason?: string } = {}) {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const userId = me?.userId ?? '';
  const allowed = me?.permissions === undefined || me.permissions.includes(PERM.pos);
  const ready = client !== null && me !== null && allowed;

  const [cart, setCart] = useState<Cart>(emptyCart);
  const [customer, setCustomer] = useState<CustomerLite | null>(null);
  const [search, setSearch] = useState('');
  const [custSearch, setCustSearch] = useState('');
  const [scan, setScan] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [priced, setPriced] = useState<{
    body: string;
    preview: Preview | null;
    err: ErrorMessage | null;
    /** The bill could not be priced because there is no network (the offline path opens). */
    offline?: boolean;
  } | null>(null);
  const [billDate, setBillDate] = useState(() => todayIST());
  const [paying, setPaying] = useState(false);
  const [tender, setTender] = useState<TenderInputs>({});
  const [reference, setReference] = useState('');
  const [failure, setFailure] = useState<ErrorMessage | null>(null);
  const [lostAnswer, setLostAnswer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<InvoiceResult | null>(null);
  const [replaced, setReplaced] = useState<string | null>(null);
  const [savedOffline, setSavedOffline] = useState<Op | null>(null);
  const [offlineReady, setOfflineReady] = useState<Readiness | null>(null);
  const [holdLabel, setHoldLabel] = useState<string | null>(null);
  const [quick, setQuick] = useState<{ name: string; mobile: string; village: string } | null>(null);
  const qc = useQueryClient();
  const sideKey = useRef<{ k: string; fp: string } | null>(null);
  const sideKeyFor = (fp: string) => {
    if (!sideKey.current || sideKey.current.fp !== fp) sideKey.current = { k: newId(), fp };
    return sideKey.current.k;
  };

  const canReserve = me?.permissions === undefined || me.permissions.includes(RESERVE_PERM);
  const [resOpen, setResOpen] = useState(false);
  const reservations = useQuery({
    queryKey: posKey(userId, 'reservations'),
    queryFn: ({ signal }) => fetchActiveReservations(client!, signal),
    enabled: ready && canReserve && resOpen,
    retry: false,
  });

  const keeper = useRef(createKeyKeeper(newId));
  const sending = useRef(false);
  // web parity 58: "the customer promises to pay by this date", recorded once the bill is saved
  const [promised, setPromised] = useState(false);
  const [promiseNote, setPromiseNote] = useState<string | null>(null);
  const [promising, setPromising] = useState(false);
  const replace = useReplaceAsk();
  const seq = useRef(0);

  const q = useDebounced(search.trim(), 300);
  const cq = useDebounced(custSearch.trim(), 300);
  const retry = (n: number, e: unknown) => isNetwork(e) && n < 1;

  // web parity 14: the counter keeps working without a network, from what was kept the last time it was online
  const branches = useQuery({
    queryKey: posKey(userId, 'branches'),
    queryFn: ({ signal }) => orCached(userId, 'branches', () => fetchBranches(client!, signal)),
    enabled: ready,
    staleTime: 5 * 60_000,
    retry,
  });
  const warehouses = useQuery({
    queryKey: posKey(userId, 'warehouses'),
    queryFn: ({ signal }) => orCached(userId, 'warehouses', () => fetchWarehouses(client!, signal)),
    enabled: ready,
    staleTime: 5 * 60_000,
    retry,
  });
  const modes = useQuery({
    queryKey: posKey(userId, 'modes'),
    queryFn: ({ signal }) => orCached(userId, 'modes', () => fetchPayModes(client!, signal)),
    enabled: ready,
    staleTime: 5 * 60_000,
    retry,
  });
  const products = useQuery({
    queryKey: posKey(userId, 'products', q),
    queryFn: ({ signal }) => searchOrCached(userId, q, () => searchProducts(client!, q, signal)),
    enabled: ready && q.length >= 2,
    staleTime: 30_000,
    retry,
  });
  const customers = useQuery({
    queryKey: posKey(userId, 'customers', cq),
    queryFn: ({ signal }) => searchCustomers(client!, cq, signal),
    enabled: ready && cq.length >= 2 && customer === null,
    staleTime: 30_000,
    retry,
  });

  const held = useQuery({
    queryKey: key2(userId, 'held'),
    queryFn: ({ signal }) => fetchHeld(client!, cart.branchId || branches.data?.[0]?.id || '', signal),
    enabled: ready && !!(cart.branchId || branches.data?.[0]?.id),
    retry,
  });

  const scope =
    me && Array.isArray(me.branchScope)
      ? (me.branchScope as unknown[]).filter((x): x is string => typeof x === 'string')
      : [];
  const branchId = cart.branchId || branches.data?.[0]?.id || (scope.length === 1 ? scope[0]! : '');
  const effective: Cart = { ...cart, branchId };
  const whOf = (b: string) => warehouses.data?.find((w) => w.branchId === b)?.id ?? '';
  const lineErr = firstCartError(effective);

  // The server prices the bill (tax, round-off, place of supply). Only the newest answer may draw the total, and an answer
  // for an older cart is ignored because it is matched to the exact request body.
  const chargesOk = chargeOk(effective.freight) && chargeOk(effective.postage);
  const priceable = ready && !!client && effective.lines.length > 0 && !lineErr && chargesOk && !!branchId;
  const body = JSON.stringify(toInvoiceBody(effective, billDate));
  useEffect(() => {
    if (!priceable || !client) return;
    const mine = ++seq.current;
    const ctl = new AbortController();
    previewInvoice(client, JSON.parse(body), ctl.signal)
      .then((p) => {
        if (mine === seq.current) setPriced({ body, preview: p, err: null });
      })
      .catch((e) => {
        if (mine === seq.current && !ctl.signal.aborted)
          setPriced({ body, preview: null, err: errorMessage(e), offline: isNetwork(e) });
      });
    return () => ctl.abort();
  }, [body, client, priceable]);
  const current = priceable && priced?.body === body ? priced : null;
  const preview = current?.preview ?? null;
  const previewErr = current?.err ?? null;

  const changed = () => {
    setFailure(null);
    setLostAnswer(false);
  };
  const add = (p: ProductLite) => {
    const wh = whOf(branchId);
    if (!wh) {
      setNote(t('pos.noWarehouse'));
      return;
    }
    setNote(null);
    setCart((c) => addProduct({ ...c, branchId }, p, wh));
    setSearch('');
    changed();
  };

  async function onScanned(code: string) {
    setScan(false);
    try {
      add(await productByBarcode(client!, code));
    } catch (e) {
      setNote(
        e instanceof ApiError && e.status === 404
          ? t('pos.barcodeNotFound', { code })
          : t(errorMessage(e).key, {
              ...errorMessage(e).params,
              correlationId: errorMessage(e).params.correlationId ?? '-',
            }),
      );
    }
  }

  // web parity 11.7: a cart made from the customer's purchase history, once, when the branch and warehouses are known
  const reorderDone = useRef(false);
  const wh0 = whOf(branchId);
  useEffect(() => {
    const r = parseReorder(reorder);
    if (reorderDone.current || !r || !client || !branchId || !wh0) return;
    reorderDone.current = true;
    void (async () => {
      const c = await client
        .get<CustomerLite>(`/customers/${encodeURIComponent(r.customerId)}`)
        .catch(() => ({ id: r.customerId, name: t('pos.customerFallback') }));
      let next: Cart = { ...emptyCart, branchId, customerId: c.id };
      const missing: string[] = [];
      for (const l of r.lines) {
        const p = (await searchProducts(client, l.code).catch(() => [])).find(
          (x) => x.code.toLowerCase() === l.code.toLowerCase(),
        );
        if (!p) {
          missing.push(l.code);
          continue;
        }
        next = addProduct(next, p, wh0);
        const i = next.lines.findIndex((x) => x.skuId === p.id && x.warehouseId === wh0);
        next = patchLine(next, i, { qty: String(l.qty) });
      }
      setCustomer(c);
      setCart(next);
      setNote(
        missing.length ? t('wp11.reorder.missing', { codes: missing.join(', ') }) : t('wp11.reorder.ready'),
      );
    })();
  }, [reorder, client, branchId, wh0, t]);

  // web parity 48: "Edit bill" from the invoices list puts that bill's customer and lines on the counter, once
  const editDone = useRef(false);
  const mayEdit = me?.permissions === undefined || me.permissions.includes(PERM2.cancel);
  useEffect(() => {
    const why = editReason?.trim() ?? '';
    if (editDone.current || !editId || !client || !ready || !mayEdit || why.length < MIN_REASON) return;
    editDone.current = true;
    void loadBillToEdit(client, editId)
      .then(({ bill, customer: c }) => {
        if (bill.status !== 'FINALIZED' || (bill.returns ?? []).length) {
          setNote(t('wp48.cannotEdit'));
          return;
        }
        setCustomer(c);
        setCart(editCart(bill, why));
        setNote(null);
      })
      .catch((e) => {
        const m = errorMessage(e);
        setNote(t(m.key, { ...m.params, correlationId: m.params.correlationId ?? '-' }));
      });
  }, [editId, editReason, client, ready, mayEdit, t]);

  // web parity 14: no network to price the bill. It can be saved to the journal and booked by the server later, but only when no
  // online attempt was made for this bill (a lost answer is retried online with the same key, never saved a second time offline).
  const offlineMode = !!current?.offline && !lostAnswer;
  const estimate = offlineMode
    ? estimateTotal(effective.lines, effective.billDiscountPct, [effective.freight, effective.postage])
    : null;
  useEffect(() => {
    if (!offlineMode || !userId) return;
    let live = true;
    void readiness(userId)
      .then((r) => live && setOfflineReady(r))
      .catch(() => live && setOfflineReady({ ok: false, reason: 'NOT_PREPARED' }));
    return () => {
      live = false;
    };
  }, [offlineMode, userId]);

  const tenders = toTenders(tender, reference);
  const total = preview?.totals.total ?? estimate ?? '0.00';
  const payCheck = checkPayment(total, tenders, customer !== null);
  const change = changeFor(total, tenders);
  // an edit cancels and reissues on the server in one step, so it is never saved offline
  const canSaveOffline =
    offlineMode && !cart.editing && offlineReady?.ok === true && (estimate !== null || customer !== null);
  // a reminder day is asked only when something is left on credit (the server refuses it on a paid bill). Offline the total is only
  // an estimate, so it is asked only when nothing is paid now: a wrong guess would make the server hold the whole bill back.
  const onCredit =
    !offlineMode && !!preview && customer !== null && Number(creditLeft(preview.totals.total, tenders)) > 0;
  const onCreditOffline = offlineMode && !cart.editing && customer !== null && tenders.length === 0;
  const reminder = onCredit || onCreditOffline ? (cart.reminderDate?.trim() ?? '') : '';
  const reminderBad = reminder !== '' && !reminderOk(reminder, billDate);
  const canPromise = me?.permissions === undefined || me.permissions.includes(XPERM.promise);
  const showPromise = onCredit && !cart.editing && canPromise && reminder !== '' && !reminderBad;

  /** The bill is saved whatever happens here: a promise that cannot be recorded is said in words, never as a bill error. */
  async function recordCounterPromise(bill: InvoiceResult, customerId: string, day: string) {
    const p = counterPromise({
      creditAmount: String(bill.creditAmount),
      reminderDate: day,
      billNumber: bill.number,
      today: todayIST(),
    });
    if ('why' in p) {
      setPromiseNote(t(`wp58.promise.${p.why}`));
      return;
    }
    setPromising(true);
    try {
      // one key per request body: a changed list of replaced promises is a different request
      const keys = createKeyKeeper(newId);
      const out = await recordPromise({
        client: client!,
        customerId,
        body: p.body,
        confirmReplace: replace.confirmReplace,
        keyFor: (b) => keys.keyFor(b),
      });
      setPromiseNote(t(out.done ? 'wp58.promise.done' : 'wp58.promiseKept'));
    } catch (e) {
      const m = errorMessage(e);
      setPromiseNote(
        isNetwork(e)
          ? t('wp58.promise.unknown')
          : `${t('wp58.promise.failed')} ${t(m.key, { ...m.params, correlationId: m.params.correlationId ?? '-' })}`,
      );
    } finally {
      setPromising(false);
    }
  }

  async function saveOffline() {
    if (sending.current || !canSaveOffline) return;
    if (payCheck !== 'ok' || reminderBad) return;
    sending.current = true;
    setBusy(true);
    try {
      const b = toInvoiceBody(effective, billDate, tenders);
      if (reminder) b.reminderDate = reminder;
      const op = await saveOfflineSale(userId, b, {
        ...(estimate ? { estimate } : {}),
        ...(customer ? { customerName: customer.name } : {}),
        lines: effective.lines.length,
      });
      void qc.invalidateQueries({ queryKey: offlineKey(userId) });
      setSavedOffline(op);
    } catch (e) {
      setFailure(errorMessage(e));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function finalize() {
    if (sending.current || !client || !preview) return;
    if (payCheck !== 'ok' || reminderBad) return;
    sending.current = true;
    setBusy(true);
    setFailure(null);
    setLostAnswer(false);
    const b = toInvoiceBody(effective, billDate, tenders);
    if (reminder) b.reminderDate = reminder;
    const editing = effective.editing;
    const key = keeper.current.keyFor(editing ? { editing, b } : b);
    try {
      if (editing) {
        const out = await postEditBill(client, editing.id, { ...b, reason: editing.reason }, key);
        setReplaced(editing.number);
        setDone(out.invoice);
        void qc.invalidateQueries({ queryKey: ['pos2'] });
      } else {
        const saved = await postInvoice(client, b, key);
        setDone(saved);
        if (showPromise && promised) void recordCounterPromise(saved, customer!.id, reminder);
      }
      keeper.current.reset();
    } catch (e) {
      setFailure(errorMessage(e));
      setLostAnswer(isNetwork(e));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function newBill() {
    keeper.current.reset();
    setBillDate(todayIST());
    setCart({ ...emptyCart, branchId });
    setCustomer(null);
    setCustSearch('');
    setTender({});
    setReference('');
    setPaying(false);
    setPriced(null);
    setFailure(null);
    setLostAnswer(false);
    setDone(null);
    setSavedOffline(null);
    setReplaced(null);
    setPromised(false);
    setPromiseNote(null);
  }

  async function hold() {
    if (!client || !holdLabel?.trim() || sending.current) return;
    sending.current = true;
    try {
      const b = toInvoiceBody(effective, billDate);
      await holdBill(
        client,
        branchId,
        holdLabel.trim(),
        b,
        sideKeyFor(JSON.stringify([holdLabel.trim(), b])),
      );
      sideKey.current = null;
      void qc.invalidateQueries({ queryKey: key2(userId, 'held') });
      setCart({ ...emptyCart, branchId });
      setCustomer(null);
      setHoldLabel(null);
      setNote(t('pos.held'));
    } catch (e) {
      setFailure(errorMessage(e));
    } finally {
      sending.current = false;
    }
  }

  async function resume(h: HeldRow) {
    if (!client) return;
    try {
      const r = await getHeld(client, h.id);
      const names = await client
        .get<{ items: ProductLite[] }>('/products', { query: { limit: 500 } })
        .then((x) => new Map(x.items.map((p) => [p.id, p])))
        .catch(() => new Map<string, ProductLite>());
      const lines = (r.cart.lines ?? []).map((l) => ({
        skuId: l.skuId,
        code: names.get(l.skuId)?.code ?? '',
        name: names.get(l.skuId)?.name ?? l.skuId,
        warehouseId: l.warehouseId,
        qty: l.qty,
        unitPrice: l.unitPrice ?? '',
        discountPct: l.discountPct ?? '',
        ...(l.discountAmount ? { discountAmount: l.discountAmount } : {}),
        ...(l.crop ? { crop: l.crop, targetPest: l.targetPest ?? '', dose: l.dose ?? '' } : {}),
        ...(l.batchId
          ? { batchId: l.batchId, batchNo: '', fefoOverrideReason: l.fefoOverrideReason ?? '' }
          : {}),
      }));
      // the customer and the bill discount belong to the held bill: a credit sale must not turn into a walk-in sale
      let c: CustomerLite | null = null;
      if (r.cart.customerId) {
        c = await client
          .get<CustomerLite>(`/customers/${r.cart.customerId}`)
          .catch(() => ({ id: r.cart.customerId!, name: t('pos.customerFallback') }));
      }
      setCustomer(c);
      setCart({
        branchId,
        customerId: c?.id ?? '',
        billDiscountPct: r.cart.billDiscountPct ?? '',
        lines,
        wholesale: !!r.cart.wholesale,
        freight: r.cart.freightAmount ?? '',
        postage: r.cart.postageAmount ?? '',
        billBookId: r.cart.billBookId ?? '',
        salesmanId: r.cart.salesmanId ?? '',
        rateType: r.cart.rateType ?? '',
      });
      await dropHeld(client, h.id);
      void qc.invalidateQueries({ queryKey: key2(userId, 'held') });
      setNote(r.problem ?? null);
      changed();
    } catch (e) {
      setFailure(errorMessage(e));
    }
  }

  async function saveQuick() {
    if (!client || !quick || sending.current) return;
    sending.current = true;
    try {
      const b = { name: quick.name.trim(), mobile: quick.mobile.trim(), village: quick.village.trim() };
      const c = await quickCustomer(client, b, sideKeyFor(JSON.stringify(b)));
      sideKey.current = null;
      setCustomer(c);
      setCart({ ...effective, customerId: c.id });
      setQuick(null);
      changed();
    } catch (e) {
      setFailure(errorMessage(e));
    } finally {
      sending.current = false;
    }
  }

  if (!allowed) return <StateView state="denied" message={t('pos.denied')} />;

  if (savedOffline) {
    return (
      <ScrollView contentContainerStyle={s.page}>
        <View style={s.card} accessibilityRole="alert">
          <Text style={s.ok}>{t('wp14.pos.saved', { number: savedOffline.localNumber })}</Text>
          {savedOffline.note?.estimate ? (
            <Text style={s.line}>
              {t('wp14.pos.estimateLine', { amount: formatINR(savedOffline.note.estimate) })}
            </Text>
          ) : null}
          <Text style={s.line}>{t('wp14.pos.savedHint')}</Text>
        </View>
        <Button label={t('pos.newBill')} onPress={newBill} />
      </ScrollView>
    );
  }

  if (done) {
    return (
      <ScrollView contentContainerStyle={s.page}>
        <View style={s.card} accessibilityRole="alert">
          <Text style={s.ok}>{t('pos.success', { number: done.number })}</Text>
          {replaced ? <Text style={s.line}>{t('wp48.replaces', { number: replaced })}</Text> : null}
          <Text style={s.line}>{t('pos.totalLine', { amount: formatINR(done.total) })}</Text>
          {Number(done.changeDue) > 0 ? (
            <Text style={s.line}>{t('pos.changeLine', { amount: formatINR(done.changeDue) })}</Text>
          ) : null}
          {Number(done.creditAmount) > 0 ? (
            <Text style={s.line}>{t('pos.creditLine', { amount: formatINR(done.creditAmount) })}</Text>
          ) : null}
        </View>
        {replace.box}
        {promiseNote ? <Text style={s.line}>{promiseNote}</Text> : null}
        <Button label={t('pos.newBill')} disabled={promising} onPress={newBill} />
      </ScrollView>
    );
  }

  const loading = [branches, warehouses, modes].some((x) => x.isPending && x.fetchStatus !== 'idle');
  const loadErr = branches.error ?? warehouses.error ?? modes.error;
  if (loadErr && isNetwork(loadErr))
    return (
      <StateView
        state="offline"
        message={t('pos.offline')}
        onRetry={() => {
          void branches.refetch();
          void warehouses.refetch();
          void modes.refetch();
        }}
      />
    );
  if (loadErr) {
    const m = errorMessage(loadErr);
    return (
      <StateView
        state={m.key === 'errors.FORBIDDEN' ? 'denied' : 'error'}
        message={t(m.key, { ...m.params, correlationId: m.params.correlationId ?? '-' })}
        onRetry={() => void branches.refetch()}
      />
    );
  }
  if (loading) return <StateView state="loading" />;

  const err = (k: string) => <Text style={s.fieldError}>{t(`pos.v.${k}`)}</Text>;

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>{t('pos.title')}</Text>
      {note ? <Text style={s.error}>{note}</Text> : null}
      {cart.editing ? (
        <View style={s.card} accessibilityRole="alert">
          <Text style={s.line}>
            {t('wp48.editing', { number: cart.editing.number, reason: cart.editing.reason })}
          </Text>
          <Button kind="ghost" label={t('wp48.stopEditing')} onPress={newBill} />
        </View>
      ) : null}

      {(branches.data?.length ?? 0) > 1 && !cart.editing ? (
        <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel={t('pos.branch')}>
          {branches.data!.map((b) => (
            <Pressable
              key={b.id}
              accessibilityRole="radio"
              accessibilityLabel={b.name}
              accessibilityState={{ selected: branchId === b.id }}
              onPress={() => {
                // lines hold a warehouse of one branch, so a different branch starts an empty bill
                setCart({ ...emptyCart, branchId: b.id });
                changed();
              }}
              style={[s.chip, branchId === b.id && s.chipOn]}
            >
              <Text style={[s.chipTxt, branchId === b.id && s.chipTxtOn]}>{b.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={s.row}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={t('pos.searchProduct')}
          accessibilityLabel={t('pos.searchProduct')}
          autoCorrect={false}
          style={[s.input, s.grow]}
        />
        <Button kind="ghost" label={t('pos.scan')} onPress={() => setScan(true)} />
      </View>
      {canReserve ? (
        <Button kind="ghost" label={t('wp1.res.button')} onPress={() => setResOpen((v) => !v)} />
      ) : null}
      {reservationStillOn(effective) ? (
        <View style={s.row}>
          <Text style={s.name}>{t('wp1.res.using', { number: effective.reservation!.number })}</Text>
          <Button
            kind="ghost"
            label={t('wp1.res.drop')}
            onPress={() => (setCart({ ...cart, reservation: null }), changed())}
          />
        </View>
      ) : null}
      {resOpen ? (
        <View style={s.card}>
          <Text style={s.sub}>{t('wp1.res.intro')}</Text>
          {reservations.isFetching ? <ActivityIndicator color={colors.brand} /> : null}
          {reservations.isError ? <Text style={s.error}>{t('wp1.res.failed')}</Text> : null}
          {reservations.data && usableReservations(reservations.data, branchId).length === 0 ? (
            <Text style={s.sub}>{t('wp1.res.none')}</Text>
          ) : null}
          {usableReservations(reservations.data ?? [], branchId).map((x) => (
            <Pressable
              key={x.id}
              accessibilityRole="button"
              accessibilityLabel={`${t('wp1.res.use')} ${x.number}`}
              onPress={() => {
                setCart(applyReservation(effective, x));
                setResOpen(false);
                changed();
              }}
              style={s.result}
            >
              <Text style={s.name}>
                {x.number} · {x.skuName ?? x.skuCode ?? '-'} × {Number(x.qty)}
              </Text>
              <Text style={s.sub}>
                {t('wp1.res.until', { at: x.expiresAt.slice(0, 16).replace('T', ' ') })}
                {x.note ? ` · ${x.note}` : ''}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {products.isFetching ? <ActivityIndicator color={colors.brand} /> : null}
      {q.length >= 2 && products.data && products.data.length === 0 ? (
        <Text style={s.sub}>{t('pos.noProducts')}</Text>
      ) : null}
      {(products.data ?? []).map((p) => (
        <Pressable
          key={p.id}
          accessibilityRole="button"
          accessibilityLabel={p.name}
          onPress={() => add(p)}
          style={s.result}
        >
          <Text style={s.name}>{p.name}</Text>
          <Text style={s.sub}>
            {[p.code, p.sellingPrice ? formatINR(p.sellingPrice) : null].filter(Boolean).join(' · ')}
          </Text>
        </Pressable>
      ))}

      {effective.lines.length === 0 ? <Text style={s.sub}>{t('pos.emptyCart')}</Text> : null}
      {effective.lines.map((l, i) => (
        <View // an edited bill can hold the same product twice (one line per batch)
          key={`${l.skuId}-${l.warehouseId}-${effective.lines.slice(0, i).filter((x) => x.skuId === l.skuId && x.warehouseId === l.warehouseId).length}`}
          style={s.card}
        >
          <View style={s.row}>
            <Text style={[s.name, s.grow]}>{l.name}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('pos.remove', { name: l.name })}
              onPress={() => {
                setCart(removeLine(effective, i));
                changed();
              }}
              style={s.link}
            >
              <Text style={s.linkTxt}>{t('pos.removeShort')}</Text>
            </Pressable>
          </View>
          <View style={s.row}>
            <View style={s.grow}>
              <Text style={s.label}>{t('pos.qty')}</Text>
              <TextInput
                value={l.qty}
                onChangeText={(v) => {
                  setCart(patchLine(effective, i, { qty: v }));
                  changed();
                }}
                accessibilityLabel={t('pos.qtyFor', { name: l.name })}
                keyboardType="decimal-pad"
                style={s.input}
              />
            </View>
            <View style={s.grow}>
              <Text style={s.label}>{t('pos.discountPct')}</Text>
              <TextInput
                value={l.discountPct}
                onChangeText={(v) => {
                  setCart(patchLine(effective, i, { discountPct: v, discountAmount: undefined }));
                  changed();
                }}
                accessibilityLabel={t('pos.discountFor', { name: l.name })}
                keyboardType="decimal-pad"
                style={s.input}
              />
            </View>
          </View>
          <LineExtras
            line={l}
            canBatch={me?.permissions === undefined || me.permissions.includes('inventory.view')}
            onPatch={(p) => {
              setCart(patchLine(effective, i, p));
              changed();
            }}
          />
          {l.discountAmount && !l.discountPct ? (
            <Text style={s.sub}>{t('wp48.lineDiscount', { amount: formatINR(l.discountAmount) })}</Text>
          ) : null}
          {lineErr?.index === i ? err(lineErr.error) : null}
        </View>
      ))}

      <BillExtras
        cart={effective}
        ready={ready}
        onPatch={(p) => {
          setCart((c) => ({ ...c, ...p }));
          changed();
        }}
      />

      {effective.lines.length > 0 ? (
        <View style={s.card} accessibilityLiveRegion="polite">
          {offlineMode ? (
            <>
              <Text style={s.error}>{t('wp14.pos.noNetwork')}</Text>
              <Text style={s.grand}>
                {estimate
                  ? t('wp14.pos.estimate', { amount: formatINR(estimate) })
                  : t('wp14.pos.noEstimate')}
              </Text>
              <Text style={s.sub}>{t('wp14.pos.estimateHint')}</Text>
              {cart.rateType === 'CREDIT' || cart.rateType === 'WHOLESALE' ? (
                <Text style={s.sub}>{t('wp58.rateNotInEstimate')}</Text>
              ) : null}
            </>
          ) : previewErr ? (
            <Text style={s.error}>
              {t(previewErr.key, {
                ...previewErr.params,
                correlationId: previewErr.params.correlationId ?? '-',
              })}
            </Text>
          ) : preview ? (
            <>
              <Text style={s.sub}>{t('pos.supply', { place: preview.placeOfSupply })}</Text>
              {(
                [
                  'gross',
                  'discount',
                  'taxable',
                  'cgst',
                  'sgst',
                  'igst',
                  'roundOff',
                  'freight',
                  'postage',
                ] as const
              )
                .filter((k) => Number(preview.totals[k] ?? 0) !== 0)
                .map((k) => (
                  <Text key={k} style={s.line}>
                    {t(k === 'freight' || k === 'postage' ? `wp48.tot.${k}` : `pos.tot.${k}`)}:{' '}
                    {formatINR(preview.totals[k])}
                  </Text>
                ))}
              <Text style={s.grand}>{t('pos.total', { amount: formatINR(preview.totals.total) })}</Text>
            </>
          ) : lineErr || !chargesOk ? null : (
            <ActivityIndicator color={colors.brand} />
          )}
        </View>
      ) : null}

      <Text style={s.label}>{t('pos.customer')}</Text>
      {customer ? (
        <View style={s.selected}>
          <Text style={s.name}>{customer.name}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('pos.walkIn')}
            onPress={() => {
              setCustomer(null);
              setCart({ ...effective, customerId: '' });
              changed();
            }}
            style={s.link}
          >
            <Text style={s.linkTxt}>{t('pos.walkIn')}</Text>
          </Pressable>
          {me?.permissions === undefined || me.permissions.includes('sales.wholesale') ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={t('pos.wholesale')}
              accessibilityState={{ checked: !!effective.wholesale }}
              onPress={() => {
                setCart({ ...effective, wholesale: !effective.wholesale });
                changed();
              }}
              style={s.link}
            >
              <Text style={s.linkTxt}>{`${effective.wholesale ? '☑' : '☐'} ${t('pos.wholesale')}`}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <>
          <TextInput
            value={custSearch}
            onChangeText={setCustSearch}
            placeholder={t('pos.searchCustomer')}
            accessibilityLabel={t('pos.searchCustomer')}
            autoCorrect={false}
            style={s.input}
          />
          {(customers.data ?? []).map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={c.name}
              onPress={() => {
                setCustomer(c);
                setCart({ ...effective, customerId: c.id });
                changed();
              }}
              style={s.result}
            >
              <Text style={s.name}>{c.name}</Text>
              {c.village || c.mobile ? (
                <Text style={s.sub}>{[c.village, c.mobile].filter(Boolean).join(' · ')}</Text>
              ) : null}
            </Pressable>
          ))}
          {cq.length >= 2 &&
          customers.data &&
          customers.data.length === 0 &&
          !quick &&
          me?.permissions?.includes(PERM2.quickCustomer) !== false ? (
            <Button
              kind="ghost"
              label={t('pos.quickAdd')}
              onPress={() => setQuick({ name: custSearch.trim(), mobile: '', village: '' })}
            />
          ) : null}
          {quick ? (
            <View style={s.card}>
              {(['name', 'mobile', 'village'] as const).map((f) => (
                <TextInput
                  key={f}
                  value={quick[f]}
                  onChangeText={(v) => setQuick({ ...quick, [f]: v })}
                  placeholder={t(`pos.quick.${f}`)}
                  accessibilityLabel={t(`pos.quick.${f}`)}
                  keyboardType={f === 'mobile' ? 'number-pad' : 'default'}
                  style={s.input}
                />
              ))}
              {quick.mobile !== '' && !/^[6-9]\d{9}$/.test(quick.mobile.trim()) ? (
                <Text style={s.fieldError}>{t('pos.quick.badMobile')}</Text>
              ) : null}
              <Button
                label={t('pos.quick.save')}
                disabled={
                  !quick.name.trim() || !quick.village.trim() || !/^[6-9]\d{9}$/.test(quick.mobile.trim())
                }
                onPress={() => void saveQuick()}
              />
            </View>
          ) : null}
        </>
      )}

      {effective.lines.length > 0 && !cart.editing && me?.permissions?.includes(PERM2.pos) !== false ? (
        holdLabel === null ? (
          <Button kind="ghost" label={t('pos.hold')} onPress={() => setHoldLabel('')} />
        ) : (
          <View style={s.card}>
            <TextInput
              value={holdLabel}
              onChangeText={setHoldLabel}
              placeholder={t('pos.holdLabel')}
              accessibilityLabel={t('pos.holdLabel')}
              style={s.input}
            />
            <Button label={t('pos.holdNow')} disabled={!holdLabel.trim()} onPress={() => void hold()} />
          </View>
        )
      ) : null}
      {(held.data ?? []).length > 0 && !cart.editing ? (
        <View style={s.card}>
          <Text style={s.label}>{t('pos.heldBills')}</Text>
          {held.data!.map((h) => (
            <View key={h.id} style={s.row}>
              <Text style={[s.name, s.grow]}>{h.label}</Text>
              <Button kind="ghost" label={t('pos.resume')} onPress={() => void resume(h)} />
            </View>
          ))}
        </View>
      ) : null}

      {!paying ? (
        <Button
          label={t('pos.pay')}
          disabled={(!preview && !offlineMode) || effective.lines.length === 0}
          onPress={() => setPaying(true)}
        />
      ) : (
        <View style={s.card}>
          <Text style={s.label}>{t('pos.payments')}</Text>
          <Text style={s.sub}>{customer ? t('pos.creditHint') : t('pos.walkInHint')}</Text>
          {(modes.data ?? []).map((m) => (
            <View key={m.code} style={s.row}>
              <Text style={[s.name, s.grow]}>{humanCode(m.code)}</Text>
              <TextInput
                value={tender[m.code] ?? ''}
                onChangeText={(v) => {
                  setTender((x) => ({ ...x, [m.code]: v }));
                  changed();
                }}
                placeholder="0.00"
                accessibilityLabel={t('pos.amountFor', { mode: m.code })}
                keyboardType="decimal-pad"
                style={[s.input, s.grow]}
              />
            </View>
          ))}
          <TextInput
            value={reference}
            onChangeText={setReference}
            placeholder={t('pos.reference')}
            accessibilityLabel={t('pos.reference')}
            autoCorrect={false}
            style={s.input}
          />
          {Number(change) > 0 ? (
            <Text style={s.line}>{t('pos.changeLine', { amount: formatINR(change) })}</Text>
          ) : null}
          {payCheck === 'none' ? err('payNone') : null}
          {payCheck === 'short' ? err('payShort') : null}
          {onCredit || onCreditOffline ? (
            <View>
              <Text style={s.label}>{t('wp48.reminder')}</Text>
              <TextInput
                value={cart.reminderDate ?? ''}
                onChangeText={(v) => {
                  setCart({ ...effective, reminderDate: v });
                  changed();
                }}
                placeholder="YYYY-MM-DD"
                accessibilityLabel={t('wp48.reminder')}
                autoCorrect={false}
                style={s.input}
              />
              {reminderBad ? <Text style={s.fieldError}>{t('wp48.reminderBad')}</Text> : null}
              {showPromise ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={t('wp58.promise.tick')}
                  accessibilityState={{ checked: promised }}
                  onPress={() => setPromised((v) => !v)}
                  style={s.link}
                >
                  <Text style={s.linkTxt}>{`${promised ? '☑' : '☐'} ${t('wp58.promise.tick')}`}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {offlineMode && cart.editing ? <Text style={s.error}>{t('wp48.editOnline')}</Text> : null}
          {failure ? (
            <View accessibilityRole="alert">
              <Text style={s.error}>
                {t(failure.key, { ...failure.params, correlationId: failure.params.correlationId ?? '-' })}
              </Text>
              {lostAnswer ? <Text style={s.line}>{t('pos.lostAnswer')}</Text> : null}
            </View>
          ) : null}
          {offlineMode ? (
            <>
              {offlineReady && !offlineReady.ok ? (
                <Text style={s.error}>{t(`wp14.notReady.${offlineReady.reason}`)}</Text>
              ) : null}
              {offlineReady?.ok && estimate === null && !customer ? (
                <Text style={s.error}>{t('wp14.pos.needPrice')}</Text>
              ) : null}
              <Button
                label={busy ? t('common.loading') : t('wp14.pos.save')}
                disabled={busy || payCheck !== 'ok' || reminderBad || !canSaveOffline}
                onPress={() => void saveOffline()}
              />
            </>
          ) : (
            <Button
              label={busy ? t('common.loading') : t(cart.editing ? 'wp48.saveEdit' : 'pos.finalize')}
              disabled={busy || payCheck !== 'ok' || reminderBad || !preview}
              onPress={() => void finalize()}
            />
          )}
          <Button kind="ghost" label={t('pos.back')} onPress={() => setPaying(false)} />
        </View>
      )}

      <BarcodeScanner visible={scan} onScanned={(c) => void onScanned(c)} onClose={() => setScan(false)} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 10, backgroundColor: colors.bg },
  title: { fontSize: 24, fontWeight: '700', color: colors.ink, letterSpacing: -0.3 },
  card: {
    ...surface.card,
    padding: 14,
    gap: 8,
  },
  row: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  grow: { flex: 1 },
  label: { fontSize: 14, color: colors.muted, fontWeight: '600' },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: lineStrong,
    borderRadius: radius,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: '#fff',
    color: colors.ink,
  },
  name: { fontSize: 16, color: colors.ink, fontWeight: '600' },
  sub: { fontSize: 14, color: colors.muted },
  line: { fontSize: 16, color: colors.ink },
  grand: { fontSize: 20, fontWeight: '700', color: colors.ink },
  ok: { fontSize: 18, fontWeight: '700', color: colors.ok },
  error: { fontSize: 15, color: colors.danger },
  fieldError: { fontSize: 14, color: colors.danger },
  result: {
    minHeight: 48,
    padding: 12,
    borderRadius: radius,
    borderWidth: 1.5,
    borderColor: colors.edge,
    backgroundColor: colors.card,
  },
  selected: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  link: { minHeight: 48, minWidth: 48, justifyContent: 'center', paddingHorizontal: 8 },
  linkTxt: { color: colors.info, fontSize: 15, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.edge,
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  chipOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipTxt: { fontSize: 15, color: colors.ink },
  chipTxtOn: { color: colors.brandInk, fontWeight: '600' },
});
