import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, Share, Text } from 'react-native';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/Button';
import { StateView } from '../stock/StateView';
import { fmtWhen } from '../admin/logic';
import { queryState } from '../admin/kit';
import { P, admKey, fetchImportJobs, fetchImportReport, type ImportJob } from './api';
import { Banner, Card, k, useAccess, useRun } from './kit';
import { ProductImportCard } from '../stk/Parity7';
import { ListFilters } from '../lists/ListFilters';
import { distinct, emptyFilter, filterRows, type ListFilter } from '../lists/list-filter';

function outcome(j: ImportJob, t: (k: string, o?: Record<string, unknown>) => string): string {
  if (!j.result) return j.status === 'VALIDATED' ? t('imp.checkedOnly') : '-';
  return t('imp.outcome', {
    created: j.result.created,
    updated: j.result.updated,
    unchanged: j.result.unchanged,
    failed: j.result.failed,
  });
}

/** The search, status and date filters of the web's import history: file name, status, the day it was made. */
export const importAccessors = {
  text: (j: ImportJob) => `${j.filename ?? ''} ${j.status} ${j.mode ?? ''} ${j.createdBy ?? ''}`,
  status: (j: ImportJob) => j.status,
  date: (j: ImportJob) => j.createdAt,
};

export default function ImportHistoryScreen() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<ListFilter>(emptyFilter());
  const { client, can, userId } = useAccess();
  const r = useRun(userId);
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const ready = client !== null && userId !== '' && can(P.productImport);

  const jobs = useInfiniteQuery({
    queryKey: admKey(userId, 'imports'),
    queryFn: ({ pageParam, signal }) => fetchImportJobs(client!, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.next_cursor ?? undefined,
    enabled: ready,
    retry: false,
  });

  if (!can(P.productImport)) return <StateView state="denied" message={t('imp.denied')} />;
  const early = queryState(jobs, t, t('imp.offline'));
  if (early) return early;
  const all = jobs.data?.pages.flatMap((p) => p.items) ?? [];
  const rows = filterRows(all, filter, importAccessors);

  // The error report is a CSV of the failed rows. It is handed to the phone's share sheet; the app keeps no copy.
  const report = (j: ImportJob) =>
    void r.run(async () => {
      const csv = await fetchImportReport(client!, j.id);
      await Share.share({ title: `import-report-${j.id.slice(0, 8)}.csv`, message: csv });
    }, t('imp.reportReady'));

  return (
    <ScrollView ref={page} contentContainerStyle={k.page}>
      <Text style={k.title}>{t('imp.title')}</Text>
      <Text style={k.sub}>{t('imp.hint')}</Text>
      <Banner msg={r.msg} failure={r.failure} />
      {editing !== null ? <Text style={k.sub}>{t('wp54.imports.editHint', { file: editing })}</Text> : null}
      <ProductImportCard />
      <ListFilters
        value={filter}
        onChange={setFilter}
        searchLabel={t('wp31.imports.search')}
        statuses={distinct(all, (j) => j.status)}
        statusLabel={(x) => t(x === 'COMMITTED' ? 'imp.applied' : 'imp.checked')}
        dates
      />
      {all.length === 0 ? <StateView state="empty" message={t('imp.empty')} /> : null}
      {all.length > 0 && rows.length === 0 ? <StateView state="empty" message={t('wp31.noMatch')} /> : null}
      {rows.map((j) => (
        <Card key={j.id}>
          <Text style={k.name}>{t('imp.what', { file: j.filename ?? '-' })}</Text>
          <Text style={k.sub}>
            {fmtWhen(j.createdAt)} · {t(j.status === 'COMMITTED' ? 'imp.applied' : 'imp.checked')}
          </Text>
          <Text style={k.sub}>{t('imp.rows', { total: j.totalRows, errors: j.errorRows })}</Text>
          <Text style={k.sub}>{outcome(j, t as never)}</Text>
          {j.status === 'COMMITTED' ? <Text style={k.sub}>{t('wp31.imports.applied')}</Text> : null}
          {j.status !== 'COMMITTED' ? (
            // as on the web: a checked file that was never applied is fixed and checked again on the import card
            <Button
              kind="ghost"
              label={t('wp54.imports.edit')}
              onPress={() => {
                setEditing(j.filename ?? '-');
                page.current?.scrollTo({ y: 0, animated: true });
              }}
            />
          ) : null}
          <Button kind="ghost" label={t('imp.report')} disabled={r.busy} onPress={() => report(j)} />
        </Card>
      ))}
      {jobs.hasNextPage ? (
        <Button
          kind="ghost"
          label={t('imp.more')}
          disabled={jobs.isFetchingNextPage}
          onPress={() => void jobs.fetchNextPage()}
        />
      ) : null}
      <Text style={k.sub}>{t('imp.notBuilt')}</Text>
    </ScrollView>
  );
}
