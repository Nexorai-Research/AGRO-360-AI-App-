import { useState } from 'react';
import { Text } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/errors';
import { formatINR } from '@/money';
import { useFailureText } from '../hr/kit';
import { Btn, Card, Check, Field, Notice, kit, useStk } from './kit';
import {
  COLUMNS,
  MAX_ROWS,
  REQUIRED,
  emptyRow,
  isClean,
  toCsvText,
  type CheckResult,
  type Column,
  type Row,
} from './bulk-logic';

const PAGE = 10;

/** The words for a refused request: the scan codes in plain language, then the server's own sentence. */
export function useBulkError() {
  const { t } = useStk();
  const failText = useFailureText();
  return (e: unknown) => {
    const known = e instanceof ApiError ? t(`wp49.err.${e.code}`, { defaultValue: '' }) : '';
    const said = e instanceof ApiError && e.status > 0 && e.message !== e.code ? ` (${e.message})` : '';
    return `${known || failText(e)}${said}`;
  };
}

/** One request at a time, with its own words for what went wrong. Everything read by these screens is read again afterwards. */
export function useRun() {
  const text = useBulkError();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  async function run(fn: () => Promise<string | void>) {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    setDone(null);
    try {
      setDone((await fn()) || null);
    } catch (e) {
      setFailure(text(e));
    } finally {
      void qc.invalidateQueries({ queryKey: ['stk'] });
      setBusy(false);
    }
  }
  return { busy, failure, done, run };
}

export function Said({ r }: { r: { failure: string | null; done: string | null } }) {
  return (
    <>
      {r.done ? <Notice tone="ok" text={r.done} /> : null}
      {r.failure ? <Notice tone="error" text={r.failure} /> : null}
    </>
  );
}

/**
 * The rows of a purchase file, to correct, check (nothing is saved) and then save all at once. Saving is offered only after a check of
 * exactly these rows found nothing wrong.
 */
export function BulkRows({
  initial,
  locked = [],
  blocked = false,
  check,
  save,
  onSaved,
}: {
  initial: Row[];
  locked?: readonly Column[];
  /** Saving and checking wait for something else (a scan not yet confirmed). */
  blocked?: boolean;
  check: (csv: string) => Promise<CheckResult>;
  save: (csv: string) => Promise<CheckResult>;
  onSaved: (r: CheckResult) => void;
}) {
  const { t } = useStk();
  const act = useRun();
  const [rows, setRows] = useState<Row[]>(initial);
  const [page, setPage] = useState(0);
  const [all, setAll] = useState(false);
  const [checked, setChecked] = useState<{ csv: string; result: CheckResult } | null>(null);
  const csv = toCsvText(rows);
  const result = checked?.csv === csv ? checked.result : null;
  const sized = rows.length >= 1 && rows.length <= MAX_ROWS;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const at = Math.min(page, pages - 1);
  const set = (i: number, c: Column, v: string) =>
    setRows(rows.map((r, k) => (k === i ? { ...r, [c]: v } : r)));
  const problemsAt = (line: number) => (result?.problems ?? []).filter((p) => p.line === line);
  // the header is line 1 of the file, so row i is line i + 2
  const elsewhere = (result?.problems ?? []).filter((p) => p.line < 2 || p.line > rows.length + 1);

  return (
    <>
      <Check label={t('wp49.allColumns')} value={all} onChange={setAll} />
      {rows.slice(at * PAGE, at * PAGE + PAGE).map((r, k) => {
        const i = at * PAGE + k;
        return (
          <Card key={i}>
            <Text style={kit.name}>{t('wp49.row', { n: i + 1 })}</Text>
            {problemsAt(i + 2).map((p, n) => (
              <Notice key={n} tone="error" text={`${p.field}: ${p.message}`} />
            ))}
            {COLUMNS.filter((c) => all || REQUIRED.includes(c) || initial[i]?.[c]).map((c) =>
              locked.includes(c) ? (
                <Text key={c} style={kit.sub}>{`${t(`wp49.col.${c}`)}: ${r[c]}`}</Text>
              ) : (
                <Field
                  key={c}
                  label={`${t(`wp49.col.${c}`)} (${i + 1})`}
                  value={r[c]}
                  onChange={(v) => set(i, c, v)}
                />
              ),
            )}
            <Btn
              kind="ghost"
              label={t('wp49.removeRow', { n: i + 1 })}
              onPress={() => setRows(rows.filter((_, k2) => k2 !== i))}
            />
          </Card>
        );
      })}
      {pages > 1 ? (
        <Card>
          <Text style={kit.sub}>{t('wp49.page', { n: at + 1, of: pages })}</Text>
          <Btn
            kind="ghost"
            label={t('wp49.prev')}
            disabled={at === 0}
            onPress={() => setPage(at - 1)}
          />
          <Btn
            kind="ghost"
            label={t('wp49.next')}
            disabled={at >= pages - 1}
            onPress={() => setPage(at + 1)}
          />
        </Card>
      ) : null}
      <Btn
        kind="ghost"
        label={t('wp49.addRow')}
        onPress={() => {
          // a new line of the same bill starts with what the whole bill shares
          const last = rows[rows.length - 1];
          const next = emptyRow();
          if (last)
            for (const c of ['supplier', 'supplierInvoiceNo', 'invoiceDate', 'branch', 'warehouse'] as const)
              next[c] = last[c];
          setRows([...rows, next]);
          setPage(Math.floor(rows.length / PAGE));
        }}
      />
      {result ? (
        <Card>
          <Text style={kit.name}>{t('wp49.checked', { valid: result.valid, invalid: result.invalid })}</Text>
          {result.bills.map((b, n) => (
            <Text key={n} style={kit.sub}>
              {[b.supplier, b.supplierInvoiceNo, b.total ? formatINR(b.total) : null, b.ok === false ? '✕' : '✓']
                .filter(Boolean)
                .join(' · ')}
            </Text>
          ))}
          {elsewhere.map((p, n) => (
            <Notice key={n} tone="error" text={`${p.field}: ${p.message}`} />
          ))}
        </Card>
      ) : null}
      <Said r={act} />
      <Btn
        label={t('wp49.check')}
        disabled={act.busy || blocked || !sized}
        onPress={() =>
          void act.run(async () => {
            setChecked({ csv, result: await check(csv) });
          })
        }
      />
      <Btn
        label={t('wp49.saveAll')}
        disabled={act.busy || blocked || !result || !isClean(result)}
        onPress={() =>
          void act.run(async () => {
            const r = await save(csv);
            if (!r.posted) {
              setChecked({ csv, result: r });
              return;
            }
            onSaved(r);
          })
        }
      />
    </>
  );
}
