import { useState } from 'react';
import { Text } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useActionKey } from '@/ui/kit';
import { saveTextAndShare } from '../admin/usr-files';
import { SCAN_TYPES, pickScan } from '../ai/file-g4';
import { Btn, Card, Chips, Empty, Notice, Page, Read, kit, useBranches, useStk, useWarehouses } from './kit';
import { BulkRows, Said, useRun } from './BulkRows';
import { ScanJobView } from './BulkScanReview';
import {
  MAX_ROWS,
  emptyRow,
  gridToRows,
  parseCsvText,
  type CheckResult,
  type Row,
  type ScanJob,
} from './bulk-logic';
import { MAX_XLSX_BYTES, XlsxError, xlsxToGrid } from './xlsx';

type Tab = 'scans' | 'sheet';
const STATUSES = ['REVIEW', 'QUEUED', 'PROCESSING', 'FAILED', 'REJECTED', 'POSTED'] as const;

/** Send a PDF or photo of supplier bills to be read, and the list of the scans with their state. */
function Scans({ open }: { open: (id: string) => void }) {
  const { t, can, client } = useStk();
  const act = useRun();
  const ak = useActionKey();
  const branches = useBranches();
  const warehouses = useWarehouses();
  const [branch, setBranch] = useState('');
  const [warehouse, setWarehouse] = useState('');
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('REVIEW');
  const stores = (warehouses.data ?? []).filter((w) => w.branchId === branch && w.sellable !== false);
  return (
    <>
      {can('purchase.bill.direct') && can('ai.assistant.use') ? (
        <Card>
          <Text style={kit.sub}>{t('wp49.uploadHint')}</Text>
          <Chips
            label={t('wp49.branch')}
            options={(branches.data ?? []).map((b) => ({ id: b.id, label: b.name }))}
            value={branch}
            onChange={(v) => (setBranch(v), setWarehouse(''))}
          />
          {stores.length > 0 ? (
            <Chips
              label={t('wp49.warehouse')}
              options={stores.map((w) => ({ id: w.id, label: w.name }))}
              value={warehouse}
              onChange={setWarehouse}
            />
          ) : null}
          <Said r={act} />
          <Btn
            label={t('wp49.pickScan')}
            disabled={act.busy || !branch}
            onPress={() =>
              void act.run(async () => {
                const r = await pickScan(SCAN_TYPES);
                if (!r.ok) return r.reason === 'CANCELLED' ? undefined : t(`wp49.file.${r.reason}`);
                const out = await client!.post<{ duplicate: boolean; job: ScanJob }>(
                  '/ai/ocr/bulk-purchase/jobs',
                  {
                    body: {
                      filename: r.file.name,
                      contentBase64: r.file.base64,
                      branchId: branch,
                      ...(warehouse ? { warehouseId: warehouse } : {}),
                    },
                    idempotencyKey: ak.keyFor(`${branch}|${warehouse}|${r.file.name}|${r.file.base64}`),
                  },
                );
                ak.reset();
                open(out.job.id);
              })
            }
          />
        </Card>
      ) : null}
      <Chips
        label={t('wp49.show')}
        options={STATUSES.map((s) => ({ id: s, label: t(`wp49.status.${s}`) }))}
        value={status}
        onChange={setStatus}
      />
      <Read<{ items: ScanJob[] }> path="/ai/ocr/bulk-purchase/jobs" query={{ status, limit: 100 }}>
        {(d) => (
          <>
            {d.items.length === 0 ? <Empty text={t('wp49.noScans')} /> : null}
            {d.items.map((j) => (
              <Card key={j.id}>
                <Text style={kit.name}>{j.fileName}</Text>
                <Text style={kit.sub}>{j.createdAt.slice(0, 10)}</Text>
                <Btn kind="ghost" label={t('wp49.open', { name: j.fileName })} onPress={() => open(j.id)} />
              </Card>
            ))}
          </>
        )}
      </Read>
    </>
  );
}

/** The grid of a picked CSV or Excel file, or the words for why it cannot be read. */
async function readGrid(a: DocumentPicker.DocumentPickerAsset): Promise<string[][] | XlsxError['reason']> {
  const file = new File(a.uri);
  if (/\.csv$/i.test(a.name)) return parseCsvText(await file.text());
  // the size is looked at before the file is read into memory
  if ((a.size ?? file.size ?? 0) > MAX_XLSX_BYTES) return 'TOO_BIG';
  try {
    return xlsxToGrid(await file.bytes());
  } catch (e) {
    if (e instanceof XlsxError) return e.reason;
    throw e;
  }
}

/** A CSV or Excel file of many bills: pick (or type) the rows, check them, then save all or none. */
function Sheet() {
  const { t, client } = useStk();
  const act = useRun();
  const ak = useActionKey();
  const [file, setFile] = useState<{ n: number; name: string; rows: Row[]; unused: string[] } | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const load = (name: string, rows: Row[], unused: string[]) => {
    setSaved(null);
    setFile({ n: (file?.n ?? 0) + 1, name, rows, unused });
  };
  const send = (csv: string, dryRun: boolean) =>
    client!.post<CheckResult>('/procurement/purchase-bills/import', {
      body: dryRun ? { csv, dryRun: true } : { csv },
      idempotencyKey: ak.keyFor(`${dryRun}|${csv}`),
    });
  return (
    <>
      <Card>
        <Text style={kit.sub}>{t('wp49.sheetHint')}</Text>
        <Btn
          kind="ghost"
          label={t('wp49.template')}
          disabled={act.busy}
          onPress={() =>
            void act.run(async () => {
              const text = await client!.get<string>('/procurement/purchase-bills/import-template', {
                as: 'text',
              });
              if (!(await saveTextAndShare('bulk-purchase-template.csv', 'text/csv', text)))
                return t('wp49.noShare');
            })
          }
        />
        <Btn
          label={t('wp49.pickCsv')}
          disabled={act.busy}
          onPress={() =>
            void act.run(async () => {
              const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
              const a = r.canceled ? undefined : r.assets[0];
              if (!a) return;
              if (/\.xls$/i.test(a.name)) return t('wp59.oldExcel');
              if (!/\.(csv|xlsx)$/i.test(a.name)) return t('wp49.csvOnly');
              const grid = await readGrid(a);
              if (typeof grid === 'string') return t(`wp59.xlsx.${grid}`);
              const { rows, unused } = gridToRows(grid);
              if (rows.length === 0 || rows.length > MAX_ROWS) return t('wp49.rowCount', { max: MAX_ROWS });
              load(a.name, rows, unused);
            })
          }
        />
        <Btn kind="ghost" label={t('wp49.typeRows')} onPress={() => load('', [emptyRow()], [])} />
        <Said r={act} />
      </Card>
      {saved !== null ? <Notice tone="ok" text={t('wp49.saved', { count: saved })} /> : null}
      {file ? (
        <>
          {file.name ? <Text style={kit.name}>{file.name}</Text> : null}
          {file.unused.length > 0 ? (
            <Notice tone="warn" text={t('wp49.unused', { names: file.unused.join(', ') })} />
          ) : null}
          <BulkRows
            key={file.n}
            initial={file.rows}
            check={(csv) => send(csv, true)}
            save={async (csv) => {
              const r = await send(csv, false);
              if (r.posted) ak.reset();
              return r;
            }}
            onSaved={(r) => (setFile(null), setSaved(r.bills.length))}
          />
        </>
      ) : null}
    </>
  );
}

export default function BulkPurchaseScreen() {
  const { t, can } = useStk();
  const scans = can('ai.assistant.use') && (can('purchase.bill.direct') || can('purchase.bill.create'));
  const sheet = can('purchase.bill.direct');
  const [tab, setTab] = useState<Tab>('scans');
  const [job, setJob] = useState('');
  const shown: Tab = !scans ? 'sheet' : !sheet ? 'scans' : tab;
  if (job) return <ScanJobView key={job} jobId={job} onBack={() => setJob('')} />;
  return (
    <Page title={t('wp49.title')} allowed={scans || sheet}>
      {scans && sheet ? (
        <Chips
          label={t('wp49.which')}
          options={[
            { id: 'scans' as const, label: t('wp49.scansTab') },
            { id: 'sheet' as const, label: t('wp49.sheetTab') },
          ]}
          value={shown}
          onChange={setTab}
        />
      ) : null}
      {shown === 'scans' ? <Scans open={setJob} /> : <Sheet />}
    </Page>
  );
}
