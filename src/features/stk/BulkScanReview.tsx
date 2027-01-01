import { useState } from 'react';
import { Text } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '@/api/errors';
import { formatINR } from '@/money';
import { useActionKey } from '@/ui/kit';
import { saveAndShare } from '../admin/usr-files';
import { Btn, Card, Field, Notice, Page, kit, useStk } from './kit';
import { SupplierPick, type Supplier } from './PurchaseScreens';
import { BulkRows, Said, useRun } from './BulkRows';
import { NewSupplier } from './NewSupplier';
import type { Made, Seller } from './new-items-logic';
import {
  UNVERIFIED,
  canRelease,
  confirmBody,
  evidenceOf,
  fillBody,
  invoiceKey,
  isNote,
  problemsOf,
  rowsFromCsv,
  scanRows,
  totalCorrectable,
  unresolved,
  type BillHold,
  type CheckResult,
  type Evidence,
  type EvidenceBill,
  type Pick,
  type ScanJob,
} from './bulk-logic';

const base = (id: string) => `/ai/ocr/bulk-purchase/jobs/${encodeURIComponent(id)}`;

/** A write of this scan, with one Idempotency-Key per action, kept for a retry of the same action. */
function useScanPost(jobId: string) {
  const { client } = useStk();
  const ak = useActionKey();
  return async <T,>(path: string, body: unknown, version?: number): Promise<T> => {
    const out = await client!.post<T>(`${base(jobId)}/${path}`, {
      body,
      version,
      idempotencyKey: ak.keyFor(`${path}|${JSON.stringify(body)}`),
    });
    ak.reset();
    return out;
  };
}
type Post = ReturnType<typeof useScanPost>;

const nameKey = (v: string | null) => (v ?? '').normalize('NFKC').toLowerCase().replace(/[\s.,&()/_-]+/g, '');
/** The one supplier of the list a bill can only be from: by its GSTIN, else by its name. */
function onlyMatch(b: EvidenceBill, list: Supplier[]): Supplier | undefined {
  const active = list.filter((s) => s.status === 'ACTIVE');
  const gstin = (b.supplierGstin ?? '').toUpperCase();
  let same = active.filter((s) => gstin !== '' && (s.gstin ?? '').toUpperCase() === gstin);
  if (same.length === 0)
    same = active.filter(
      (s) => (gstin === '' || !s.gstin) && nameKey(b.supplierName) !== '' && nameKey(s.name) === nameKey(b.supplierName),
    );
  return same.length === 1 ? same[0] : undefined;
}

/** The signed reading: fill what is missing, confirm each bill, then check and save the rows from the scan itself. */
function Signed({
  job,
  ev,
  hold,
  post,
  onSaved,
}: {
  job: ScanJob;
  ev: Evidence;
  hold: BillHold | null;
  post: Post;
  onSaved: (r: CheckResult) => void;
}) {
  const { t, can, client, userId, ready } = useStk();
  const act = useRun();
  const [values, setValues] = useState<Record<string, string>>({});
  const [totals, setTotals] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [chosen, setChosen] = useState<Record<number, Supplier>>({});
  const [typed, setTyped] = useState<Record<number, string>>({});
  const [confirmed, setConfirmed] = useState('');
  const [made, setMade] = useState<Record<string, Made>>({});
  // the new-supplier form of a bill: opened or closed by the person
  const [asking, setAsking] = useState<Record<number, boolean>>({});
  const [added, setAdded] = useState<Supplier[]>([]);
  const single = hold?.selfReview === true;
  const ownUpload = hold?.selfUploaded === true && !single;
  const review = can('purchase.bill.create') && !ownUpload;
  const suppliers = useQuery({
    queryKey: ['stk', userId, 'bulk-suppliers'],
    queryFn: ({ signal }) =>
      client!.get<{ items: Supplier[] }>('/procurement/suppliers', { query: { limit: 500 }, signal }),
    enabled: ready && review,
    retry: false,
  });
  // one of each: a supplier added here is also in the list once it is read again
  const known = [...new Map([...(suppliers.data?.items ?? []), ...added].map((s) => [s.id, s])).values()];
  const supplierOf = (b: EvidenceBill) => chosen[b.index] ?? (single ? onlyMatch(b, known) : undefined);
  const noSupplier = (b: EvidenceBill) =>
    can('purchase.supplier.manage') && !!suppliers.data && !supplierOf(b) && !onlyMatch(b, known);
  const sellerOf = (b: EvidenceBill): Seller => {
    const gstin = /^\d{2}[0-9A-Z]{13}$/.test((b.supplierGstin ?? '').toUpperCase())
      ? b.supplierGstin!.toUpperCase()
      : null;
    return {
      ...job.extracted?.bills?.[b.index]?.seller,
      ...(b.supplierName ? { name: b.supplierName } : {}),
      ...(gstin ? { gstin, stateCode: gstin.slice(0, 2) } : {}),
    };
  };
  const sameSeller = (a: EvidenceBill, b: EvidenceBill) =>
    a.supplierGstin
      ? a.supplierGstin.toUpperCase() === (b.supplierGstin ?? '').toUpperCase()
      : nameKey(a.supplierName) !== '' && nameKey(a.supplierName) === nameKey(b.supplierName);
  // where one person does it all, the form is already open for the first bill of each seller who is not in the list
  const formOpen = (b: EvidenceBill) =>
    asking[b.index] ??
    (single && ev.bills.find((x) => !isNote(x) && !entered(x) && sameSeller(b, x))?.index === b.index);
  // where one person does it all, a value that leaves no choice is filled in for them to check
  const buyerOf = (b: EvidenceBill) =>
    typed[b.index] ??
    (single && new Set(b.buyerReadings.filter((x) => x.trim())).size === 1 ? b.buyerReadings[0]! : '');
  const picks: Record<number, Pick> = {};
  for (const b of ev.bills)
    picks[b.index] = { supplierId: supplierOf(b)?.id ?? '', buyerGstin: buyerOf(b) };
  const body = confirmBody(ev, picks);
  const fingerprint = JSON.stringify([ev.evidenceHash, picks]);
  const isConfirmed = confirmed === fingerprint;
  const fill = fillBody(ev, values, reason);
  const correct = fillBody(ev, totals, reason);
  const entered = (b: EvidenceBill) => job.extracted?.bills?.[b.index]?.duplicateOf ?? null;
  const nothingNew = ev.bills.every((b) => isNote(b) || entered(b));

  const sendFill = (b: NonNullable<typeof fill>) =>
    void act.run(async () => {
      await post('fill', b);
      setValues({});
      setTotals({});
      setConfirmed('');
      return t('wp49.filled');
    });
  const rows = scanRows(
    ev,
    rowsFromCsv(job.extracted?.csv ?? ''),
    Object.fromEntries(ev.bills.map((b) => [b.index, supplierOf(b)?.code])),
  );

  return (
    <>
      {ownUpload ? <Notice tone="warn" text={t('wp49.ownUpload')} /> : null}
      {nothingNew ? <Notice tone="warn" text={t('wp49.nothingNew')} /> : null}
      {ev.bills.map((b) => {
        const dup = entered(b);
        return (
          <Card key={b.index}>
            <Text style={kit.name}>{t('wp49.bill', { n: b.index + 1, invoice: b.invoiceNo ?? '-' })}</Text>
            <Text style={kit.sub}>
              {[b.invoiceDate, b.supplierName, b.supplierGstin, b.total ? formatINR(b.total) : null]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <Text style={kit.sub}>
              {t('wp49.buyerRead', { gstin: b.buyerReadings.filter((x) => x.trim()).join(', ') || '-' })}
            </Text>
            {isNote(b) ? <Notice tone="warn" text={t('wp49.creditNote')} /> : null}
            {dup ? <Notice tone="warn" text={t('wp49.already', { number: dup.number ?? '-' })} /> : null}
            {review && !isNote(b) && !dup ? (
              <>
                {unresolved(b).map((f) => (
                  <Field
                    key={f}
                    label={t('wp49.missing', { field: t(`wp49.fill.${f}`), n: b.index + 1 })}
                    value={values[`${b.index}:${f}`] ?? ''}
                    onChange={(v) => setValues({ ...values, [`${b.index}:${f}`]: v })}
                  />
                ))}
                {totalCorrectable(b) ? (
                  <Field
                    label={t('wp49.correctTotal', { n: b.index + 1 })}
                    value={totals[`${b.index}:total`] ?? ''}
                    onChange={(v) => setTotals({ ...totals, [`${b.index}:total`]: v })}
                    keyboard="decimal-pad"
                  />
                ) : null}
                <SupplierPick
                  value={supplierOf(b) ?? null}
                  onPick={(s) => setChosen({ ...chosen, [b.index]: s })}
                />
                {noSupplier(b) && formOpen(b) ? (
                  <NewSupplier
                    seller={sellerOf(b)}
                    onCancel={() => setAsking({ ...asking, [b.index]: false })}
                    onAdded={(s) => {
                      setAdded([...added, s]);
                      const theirs = ev.bills.filter((x) => x.index === b.index || (single && sameSeller(b, x)));
                      setChosen({ ...chosen, ...Object.fromEntries(theirs.map((x) => [x.index, s])) });
                    }}
                  />
                ) : noSupplier(b) ? (
                  <Btn
                    kind="ghost"
                    label={t('wp59.supplierNotListed', { n: b.index + 1 })}
                    onPress={() => setAsking({ ...asking, [b.index]: true })}
                  />
                ) : null}
                <Field
                  label={t('wp49.buyerTyped', { n: b.index + 1 })}
                  value={buyerOf(b)}
                  onChange={(v) => setTyped({ ...typed, [b.index]: v })}
                />
              </>
            ) : null}
          </Card>
        );
      })}
      {review ? (
        <Card>
          <Field label={t('wp49.reason')} value={reason} onChange={setReason} />
          {fill ? <Btn label={t('wp49.saveFill')} disabled={act.busy} onPress={() => sendFill(fill)} /> : null}
          {correct ? (
            <Btn label={t('wp49.saveTotal')} disabled={act.busy} onPress={() => sendFill(correct)} />
          ) : null}
          <Said r={act} />
          {isConfirmed ? <Notice tone="ok" text={t('wp49.confirmed')} /> : null}
          {!nothingNew && !isConfirmed ? (
            <Btn
              label={t('wp49.confirm')}
              disabled={act.busy || !body}
              onPress={() =>
                void act.run(async () => {
                  try {
                    await post('confirm', body);
                  } catch (e) {
                    // the same choice was confirmed before: the server checks that confirmation again when it posts
                    if (!(e instanceof ApiError && e.code === 'SCAN_ALREADY_CONFIRMED')) throw e;
                  }
                  setConfirmed(fingerprint);
                })
              }
            />
          ) : null}
        </Card>
      ) : null}
      {can('purchase.bill.direct') && !nothingNew && !ownUpload ? (
        <>
          {!isConfirmed ? <Text style={kit.sub}>{t('wp49.confirmFirst')}</Text> : null}
          <BulkRows
            key={fingerprint}
            made={made}
            onMade={(m) => setMade((x) => ({ ...x, ...m }))}
            initial={rows}
            locked={['supplier', 'supplierInvoiceNo']}
            blocked={!isConfirmed}
            check={async (csv) => {
              const r = await client!.post<CheckResult>(`${base(job.id)}/check`, { body: { csv } });
              return { ...r, problems: problemsOf(r.problems) };
            }}
            save={async (csv) => {
              try {
                const r = await post<{ bills: CheckResult['bills'] }>('post', { csv });
                return { posted: true, bills: r.bills, problems: [], valid: r.bills.length, invalid: 0, rows: 0 };
              } catch (e) {
                // the rows stopped the post and nothing was saved: ask the check which rows, to mark them
                if (!(e instanceof ApiError && e.code === 'SCAN_POST_INVALID')) throw e;
                const r = await client!.post<CheckResult>(`${base(job.id)}/check`, { body: { csv } });
                if (!r.problems?.length) throw e;
                return { ...r, posted: false, problems: problemsOf(r.problems) };
              }
            }}
            onSaved={onSaved}
          />
        </>
      ) : null}
    </>
  );
}

/** A scan read before readings were signed: the rows go through the ordinary import, and the bills are then tied to the scan. */
function Unsigned({ job, post, onSaved }: { job: ScanJob; post: Post; onSaved: (r: CheckResult) => void }) {
  const { t, can, client } = useStk();
  const ak = useActionKey();
  // GSTIN -> the name of the supplier added here; and the sellers the person left out
  const [added, setAdded] = useState<Record<string, string>>({});
  const [left, setLeft] = useState<Record<string, boolean>>({});
  const offered = new Map<string, Seller>();
  if (can('purchase.supplier.manage'))
    for (const b of job.extracted?.bills ?? []) {
      const s = b.newSupplier;
      const gstin = s?.gstin?.toUpperCase();
      if (s && gstin && !added[gstin] && !left[gstin]) offered.set(gstin, { ...b.seller, ...s });
    }
  if (!can('purchase.bill.direct')) return <Notice tone="warn" text={t('wp49.noPost')} />;
  const send = async (csv: string, dryRun: boolean) =>
    client!.post<CheckResult>('/procurement/purchase-bills/import', {
      body: dryRun ? { csv, dryRun: true } : { csv },
      idempotencyKey: ak.keyFor(`${dryRun}|${csv}`),
    });
  return (
    <>
    {[...offered].map(([gstin, seller]) => (
      <NewSupplier
        key={gstin}
        seller={seller}
        onCancel={() => setLeft((x) => ({ ...x, [gstin]: true }))}
        onAdded={(s) => setAdded((x) => ({ ...x, [gstin]: s.name }))}
      />
    ))}
    <BulkRows
      suppliers={added}
      initial={rowsFromCsv(job.extracted?.csv ?? '')}
      check={(csv) => send(csv, true)}
      save={async (csv) => {
        const r = await send(csv, false);
        if (!r.posted) return r;
        ak.reset();
        const read = new Set((job.extracted?.bills ?? []).map((b) => invoiceKey(b.invoiceNo)).filter(Boolean));
        const billIds = r.bills
          .filter((b) => b.billId && read.has(invoiceKey(b.supplierInvoiceNo)))
          .map((b) => b.billId!);
        // the bills are saved; a failed link only leaves the scan in the list, so it is told and not repeated
        const linked = billIds.length
          ? await post('link', { csv, billIds }).then(
              () => true,
              () => false,
            )
          : true;
        return linked ? r : { ...r, problems: [{ line: 0, field: 'link', message: t('wp49.linkFailed') }] };
      }}
      onSaved={onSaved}
    />
    </>
  );
}

export function ScanJobView({ jobId, onBack }: { jobId: string; onBack: () => void }) {
  const { t, can, client, userId, ready } = useStk();
  const post = useScanPost(jobId);
  const act = useRun();
  const [reason, setReason] = useState('');
  const [saved, setSaved] = useState<CheckResult | null>(null);
  const q = useQuery({
    queryKey: ['stk', userId, 'bulk-job', jobId],
    queryFn: ({ signal }) => client!.get<{ job: ScanJob; hold: BillHold | null }>(base(jobId), { signal }),
    enabled: ready,
    refetchInterval: (s) => {
      const status = s.state.data?.job.status;
      return status === 'QUEUED' || status === 'PROCESSING' ? 1500 : false;
    },
  });
  const job = q.data?.job;
  const hold = q.data?.hold ?? null;
  const ev = evidenceOf(job);
  const unverified = job?.status === 'FAILED' && job.lastError === UNVERIFIED;
  const mayReview = can('purchase.bill.create') && !(hold?.selfUploaded && !hold.selfReview);
  const rejectable = !!job && (job.status === 'REVIEW' || unverified) && mayReview;
  const typed = reason.trim().length >= 1 && reason.trim().length <= 500;

  return (
    <Page title={job?.fileName ?? t('wp49.scan')}>
      <Btn kind="ghost" label={t('wp49.back')} onPress={onBack} />
      {q.error ? <Notice tone="error" text={t('wp49.loadFailed')} /> : null}
      {job ? (
        <>
          <Text style={kit.sub}>{t(`wp49.status.${job.status}`, { defaultValue: job.status })}</Text>
          <Btn
            kind="ghost"
            label={t('wp49.original')}
            disabled={act.busy}
            onPress={() =>
              void act.run(async () => {
                const f = await client!.get<{ filename: string; contentType: string; contentBase64: string }>(
                  `${base(jobId)}/file`,
                );
                if (!(await saveAndShare(f.filename, f.contentType, f.contentBase64))) return t('wp49.noShare');
              })
            }
          />
          <Said r={act} />
          {(job.status === 'QUEUED' || job.status === 'PROCESSING') && can('purchase.bill.direct') ? (
            <Btn
              label={t('wp49.readAgain')}
              disabled={act.busy}
              onPress={() => void act.run(async () => void (await client!.post(`${base(jobId)}/read`)))}
            />
          ) : null}
          {job.lastError ? <Notice tone="error" text={job.lastError} /> : null}
          {(job.extracted?.notes ?? []).map((n, i) => (
            <Notice key={i} tone="warn" text={n} />
          ))}
          {(job.extracted?.bills ?? []).flatMap((b, i) =>
            (b.notes ?? []).map((n, k) => (
              <Notice key={`${i}-${k}`} tone="warn" text={`${b.invoiceNo ? `${b.invoiceNo}: ` : ''}${n}`} />
            )),
          )}
          {saved ? (
            <Card>
              <Notice tone="ok" text={t('wp49.saved', { count: saved.bills.length })} />
              {saved.problems.map((p, i) => (
                <Notice key={i} tone="error" text={p.message} />
              ))}
            </Card>
          ) : ev ? (
            <Signed job={job} ev={ev} hold={hold} post={post} onSaved={setSaved} />
          ) : job.status === 'REVIEW' ? (
            <Unsigned job={job} post={post} onSaved={setSaved} />
          ) : null}
          {job.status === 'POSTED'
            ? (job.result?.bills ?? []).map((b, i) => (
                <Text key={i} style={kit.sub}>{`${b.invoiceNo ?? ''} → ${b.number ?? '-'}`}</Text>
              ))
            : null}
          {rejectable && !saved ? (
            <Card>
              <Field label={t('wp49.rejectReason')} value={reason} onChange={setReason} />
              <Btn
                kind="ghost"
                label={t('wp49.reject')}
                disabled={act.busy || !typed}
                onPress={() =>
                  void act.run(async () => {
                    await post('reject', { expectedVersion: job.version, reason: reason.trim() }, job.version);
                    setReason('');
                    return t('wp49.rejected');
                  })
                }
              />
            </Card>
          ) : null}
          {job.status === 'REJECTED' ? (
            <Card>
              {hold?.rejection ? (
                <Text style={kit.sub}>{t('wp49.rejectedBecause', { reason: hold.rejection.reason })}</Text>
              ) : null}
              <Text style={kit.sub}>{t(hold?.released ? 'wp49.released' : 'wp49.held')}</Text>
              {canRelease(job, hold) && can('purchase.bill.create') ? (
                <>
                  <Field label={t('wp49.releaseReason')} value={reason} onChange={setReason} />
                  <Btn
                    label={t('wp49.release')}
                    disabled={act.busy || !typed}
                    onPress={() =>
                      void act.run(async () => {
                        await post('release', { reason: reason.trim() });
                        setReason('');
                      })
                    }
                  />
                </>
              ) : null}
            </Card>
          ) : null}
        </>
      ) : null}
    </Page>
  );
}
