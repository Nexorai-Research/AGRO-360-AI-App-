import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Button } from '@/ui/Button';
import { Card, Check, Chips, Field, Notice, kit, useActionKey } from '@/ui/kit';
import { StateView } from '../stock/StateView';
import { useSal } from '../collections/sal-hook';
import { StatePicker } from '../platform/StatePicker';
import { fetchCompanyFull, saveCompany, type CompanyFull } from '../adm/api';
import {
  PAPERS,
  SP,
  fetchBranchList,
  fetchSeries,
  fetchTemplates,
  fetchYears,
  saveSeries,
  saveTemplate,
  type Branch,
  type FinancialYear,
  type PrintTemplate,
} from '../setup/api';
import { seriesErrors } from '../setup/logic';
import {
  SHOP_FIELDS,
  firstOpenStep,
  guideSteps,
  nextBillExample,
  previewWithShop,
  shopBody,
  shopForm,
  shopMissing,
  shopProblems,
  type GuideTask,
  type ShopField,
  type ShopForm,
  type TaskKey,
} from './logic';
import { readSkipped, writeLater, writeSkipped } from './memory';

// Web parity (apps/web/src/pages/shop-setup.js): a guided first run and one screen for the shop's bill settings. It reuses the routes and
// permissions of Settings; the parts with their own screen (licences, products, bank accounts) are opened, not rebuilt.

const MANAGE = 'org.company.manage';
const OPEN: Record<Exclude<TaskKey, 'details'>, string> = {
  bank: '/finance-bank',
  products: '/products',
  shelf: '/inventory-opening',
  bill: '/pos',
  account: '/account',
};
const key = (userId: string, what: string, extra = '') => ['shopsetup', userId, what, extra] as const;

export default function ShopSetupScreen() {
  const { t } = useTranslation();
  const s = useSal();
  const [view, setView] = useState<'guide' | 'settings'>('guide');
  if (!s.can(MANAGE)) return <StateView state="denied" message={t('wp56.setup.denied')} />;
  const tabs = (
    <Chips
      label={t('wp56.setup.title')}
      value={view}
      onChange={setView}
      options={[
        { id: 'guide', label: t('wp56.setup.tabGuide') },
        { id: 'settings', label: t('wp56.setup.tabSettings') },
      ]}
    />
  );
  return view === 'guide' ? (
    <Guide tabs={tabs} onSettings={() => setView('settings')} />
  ) : (
    <ShopSettings tabs={tabs} />
  );
}

function Guide({ tabs, onSettings }: { tabs: React.ReactNode; onSettings: () => void }) {
  const { t } = useTranslation();
  const s = useSal();
  const router = useRouter();
  const [chosen, setChosen] = useState<number | null>(null);
  const [skipped, setSkipped] = useState<Set<string> | null>(null);
  useEffect(() => {
    void readSkipped(s.userId).then(setSkipped);
  }, [s.userId]);

  const useRead = <T,>(what: string, allowed: boolean, read: () => Promise<T>) =>
    useQuery({
      queryKey: key(s.userId, what),
      queryFn: read,
      enabled: s.ready && allowed,
      retry: false,
    });
  const some = async (path: string, query?: Record<string, number>) => {
    const r = await s.client!.get<{ items: unknown[] }>(path, { query });
    return r.items.length > 0;
  };
  const company = useRead('company', true, () => fetchCompanyFull(s.client!));
  const banks = useRead('banks', s.can('finance.account.view'), () => some('/finance/bank-accounts'));
  const products = useRead('products', s.can('product.view'), () => some('/products', { limit: 1 }));
  const stock = useRead('stock', s.can('inventory.view'), () => some('/inventory/stock', { limit: 1 }));
  const bills = useRead('bills', s.can('sales.view'), () => some('/sales/invoices', { limit: 1 }));
  const reads = [company, banks, products, stock, bills];
  const again = () => reads.forEach((q) => void (q.isEnabled && q.refetch()));
  // coming back from Products, Bank accounts or a first bill shows what is done now
  useFocusEffect(
    useCallback(() => {
      again();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  if (skipped === null || reads.some((q) => q.isLoading)) return <StateView state="loading" />;

  const steps = guideSteps(
    {
      company: company.data,
      hasBank: banks.data,
      hasProduct: products.data,
      hasStock: stock.data,
      hasBill: bills.data,
    },
    skipped,
  );
  const step = chosen ?? firstOpenStep(steps);
  const cur = steps[step]!;
  const next = step < steps.length - 1 ? steps[step + 1]! : null;
  const main = cur.tasks.find((x) => x.status === 'now') ?? cur.tasks.find((x) => x.status === 'todo');
  const open = (task: GuideTask) =>
    task.key === 'details' ? onSettings() : router.push(OPEN[task.key] as never);
  const skip = (k: string, on: boolean) => {
    const set = new Set(skipped);
    if (on) set.add(k);
    else set.delete(k);
    setSkipped(set);
    void writeSkipped(s.userId, set);
  };
  const title = (k: string) => t(`wp56.setup.step.${k}.title`);

  return (
    <ScrollView
      contentContainerStyle={kit.page}
      refreshControl={<RefreshControl refreshing={reads.some((q) => q.isRefetching)} onRefresh={again} />}
    >
      <Text style={kit.title} accessibilityRole="header">
        {t('wp56.setup.title')}
      </Text>
      {tabs}
      <Chips
        label={t('wp56.setup.steps')}
        value={String(step)}
        onChange={(v) => setChosen(Number(v))}
        options={steps.map((x, i) => ({
          id: String(i),
          label: `${x.tasks.length > 0 && x.tasks.every((y) => y.status === 'done' || y.status === 'skipped') ? '✓ ' : ''}${title(x.key)}`,
        }))}
      />
      <Text style={kit.sub}>{t('wp56.setup.stepOf', { n: step + 1, total: steps.length })}</Text>
      <Text style={kit.name}>{title(cur.key)}</Text>
      <Text style={kit.sub}>
        {t(`wp56.setup.step.${cur.key}.about`)} {t('wp56.setup.minutes', { n: cur.minutes })}
      </Text>
      {cur.complete ? <Notice tone="ok" text={t('wp56.setup.allDone')} /> : null}
      {cur.tasks.length === 0 ? <Text style={kit.sub}>{t('wp56.setup.noTask')}</Text> : null}
      {cur.tasks.map((x) => (
        <Card key={x.key}>
          <Text style={kit.name}>{t(`wp56.setup.task.${x.key}.title`)}</Text>
          <Text style={kit.sub}>{t(`wp56.setup.status.${x.status}`)}</Text>
          {x.status === 'done' ? (
            <Button
              kind="ghost"
              label={t('wp56.setup.open', { what: t(`wp56.setup.task.${x.key}.title`) })}
              onPress={() => open(x)}
            />
          ) : x.status === 'skipped' ? (
            <Button kind="ghost" label={t('wp56.setup.doNow')} onPress={() => skip(x.key, false)} />
          ) : (
            <>
              <Text style={kit.sub}>{t(`wp56.setup.task.${x.key}.about`)}</Text>
              <Button
                kind={x === main ? 'primary' : 'ghost'}
                label={t(`wp56.setup.task.${x.key}.button`)}
                onPress={() => open(x)}
              />
              {x === main && x.skippable ? (
                <Button kind="ghost" label={t('wp56.setup.cashOnly')} onPress={() => skip(x.key, true)} />
              ) : null}
            </>
          )}
        </Card>
      ))}
      {step > 0 ? (
        <Button kind="ghost" label={t('wp56.setup.back')} onPress={() => setChosen(step - 1)} />
      ) : null}
      {next ? (
        <Button
          kind={main ? 'ghost' : 'primary'}
          label={t('wp56.setup.next', { title: title(next.key) })}
          onPress={() => setChosen(step + 1)}
        />
      ) : (
        <Button label={t('wp56.setup.home')} onPress={() => router.replace('/')} />
      )}
      <Button
        kind="ghost"
        label={t('wp56.setup.later')}
        onPress={() => void writeLater(s.userId).then(() => router.replace('/'))}
      />
    </ScrollView>
  );
}

function ShopSettings({ tabs }: { tabs: React.ReactNode }) {
  const { t } = useTranslation();
  const s = useSal();
  const router = useRouter();
  const company = useQuery({
    queryKey: key(s.userId, 'company'),
    queryFn: ({ signal }) => fetchCompanyFull(s.client!, signal),
    enabled: s.ready,
    retry: false,
  });
  const templates = useQuery({
    queryKey: key(s.userId, 'templates'),
    queryFn: ({ signal }) => fetchTemplates(s.client!, signal),
    enabled: s.ready && s.can(SP.view),
    retry: false,
  });
  const numbering = s.can(SP.numbering);
  const branches = useQuery({
    queryKey: key(s.userId, 'branches'),
    queryFn: ({ signal }) => fetchBranchList(s.client!, signal),
    enabled: s.ready && numbering,
    retry: false,
  });
  const years = useQuery({
    queryKey: key(s.userId, 'years'),
    queryFn: ({ signal }) => fetchYears(s.client!, signal),
    enabled: s.ready && numbering,
    retry: false,
  });
  const tpl = templates.data?.find((x) => x.docType === 'TAX_INVOICE');

  if (company.isLoading || templates.isLoading) return <StateView state="loading" />;
  if (!company.data)
    return (
      <ScrollView contentContainerStyle={kit.page}>
        {tabs}
        <StateView state="error" message="wp56.setup.loadFailed" onRetry={() => void company.refetch()} />
      </ScrollView>
    );
  return (
    <ScrollView contentContainerStyle={kit.page} keyboardShouldPersistTaps="handled">
      <Text style={kit.title} accessibilityRole="header">
        {t('wp56.setup.title')}
      </Text>
      {tabs}
      {/* the shop form and the bill settings share the preview: what is typed shows on it before Save */}
      <ShopAndBill company={company.data} tpl={tpl} />
      <Card>
        <Text style={kit.name}>{t('wp56.setup.licences')}</Text>
        <Text style={kit.sub}>{t('wp56.setup.licencesAbout')}</Text>
        <Button
          kind="ghost"
          label={t('wp56.setup.openLicences')}
          onPress={() => router.push('/licences' as never)}
        />
      </Card>
      {numbering && branches.data && years.data ? (
        <Numbering branches={branches.data} years={years.data} />
      ) : null}
    </ScrollView>
  );
}

function ShopAndBill({ company, tpl }: { company: CompanyFull; tpl: PrintTemplate | undefined }) {
  const { t } = useTranslation();
  const s = useSal();
  const qc = useQueryClient();
  const print = s.can(SP.print);
  const ak = useActionKey();
  const billKey = useActionKey();
  const [f, setF] = useState<ShopForm>(() => shopForm(company));
  const [touched, setTouched] = useState<Partial<Record<ShopField, boolean>>>({});
  const [tried, setTried] = useState(false);
  const [paper, setPaper] = useState(tpl?.paper ?? 'A4');
  const [showBatch, setShowBatch] = useState(tpl?.showBatch ?? false);
  const [showExpiry, setShowExpiry] = useState(tpl?.showExpiry ?? false);
  const [footer, setFooter] = useState(tpl?.footer ?? '');
  const problems = shopProblems(f);
  const missing = shopMissing(company);
  const set = (k: ShopField) => (v: string) => {
    const x = k === 'gstin' ? v.toUpperCase() : k === 'contactPhone' ? v.replace(/\D/g, '') : v;
    setF((o) => ({ ...o, [k]: x }));
    setTouched((o) => ({ ...o, [k]: true }));
  };
  const err = (k: ShopField) =>
    problems[k] && (tried || touched[k]) ? t(`wp56.setup.v.${problems[k]}`) : null;
  const choices = { paper, showBatch, showExpiry, footer: footer.trim() || null };

  function saveShop() {
    setTried(true);
    if (Object.keys(problems).length > 0) return;
    const body = shopBody(f);
    void s.act(t('wp56.setup.shopSaved'), async () => {
      const r = await saveCompany(
        s.client!,
        company.version,
        body,
        ak.keyFor(`${company.version}|${JSON.stringify(body)}`),
      );
      ak.reset();
      await qc.invalidateQueries({ queryKey: ['shopsetup'] });
      return r;
    });
  }
  function saveBill() {
    if (!tpl) return;
    const body = { docType: 'TAX_INVOICE', ...choices };
    void s.act(t('wp56.setup.billSaved'), async () => {
      await saveTemplate(
        s.client!,
        tpl.version,
        body,
        billKey.keyFor(`${tpl.version}|${JSON.stringify(body)}`),
      );
      billKey.reset();
      await qc.invalidateQueries({ queryKey: ['shopsetup'] });
    });
  }
  // the preview is the server's own renderer with the unsaved print choices; the typed shop details are put into its heading
  function preview() {
    void s.act(t('wp56.setup.previewReady'), async () => {
      const p = await s.client!.post<{ html: string }>('/settings/print-templates:preview', {
        body: { docType: 'TAX_INVOICE', ...choices },
      });
      const { uri } = await Print.printToFileAsync({ html: previewWithShop(p.html, f) });
      if (!(await Sharing.isAvailableAsync())) throw new Error('NO_SHARE');
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    });
  }
  return (
    <View style={{ gap: 10 }}>
      {s.msg ? <Notice tone="ok" text={s.msg} /> : null}
      {s.failure ? <Notice tone="error" text={s.failure} /> : null}
      <Card>
        <Text style={kit.name}>{t('wp56.setup.identity')}</Text>
        {missing.length > 0 ? (
          <Notice
            tone="warn"
            text={t('wp56.setup.notFinished', {
              fields: missing.map((k) => t(`wp56.setup.field.${k}`)).join(', '),
            })}
          />
        ) : null}
        {SHOP_FIELDS.filter((k) => k !== 'stateCode').map((k) => (
          <Field
            key={k}
            label={t(`wp56.setup.field.${k}`)}
            value={f[k]}
            onChange={set(k)}
            keyboard={k === 'contactPhone' ? 'phone-pad' : undefined}
            error={err(k)}
          />
        ))}
        <StatePicker
          label={t('wp56.setup.field.stateCode')}
          value={f.stateCode}
          onChange={set('stateCode')}
          error={err('stateCode')}
        />
        {err('stateCode') ? <Notice tone="error" text={err('stateCode')!} /> : null}
        <Text style={kit.sub}>{t('wp56.setup.taxHint')}</Text>
        <Button label={t('wp56.setup.saveShop')} disabled={s.busy} onPress={saveShop} />
      </Card>
      {tpl ? (
        <Card>
          <Text style={kit.name}>{t('wp56.setup.billTitle')}</Text>
          {print ? (
            <>
              <Chips
                label={t('wp56.setup.paper')}
                value={paper}
                onChange={setPaper}
                options={PAPERS.map((p) => ({ id: p, label: t(`setup.print.paper.${p}`) }))}
              />
              <Check label={t('wp56.setup.showBatch')} value={showBatch} onChange={setShowBatch} />
              <Check label={t('wp56.setup.showExpiry')} value={showExpiry} onChange={setShowExpiry} />
              <Field label={t('wp56.setup.footer')} value={footer} onChange={(v) => setFooter(v.slice(0, 500))} />
            </>
          ) : (
            <Text style={kit.sub}>{t(`setup.print.paper.${tpl.paper}`)}</Text>
          )}
          <Text style={kit.sub}>{t('wp56.setup.billHint')}</Text>
          {print ? (
            <>
              <Button label={t('wp56.setup.saveBill')} disabled={s.busy} onPress={saveBill} />
              <Button kind="ghost" label={t('wp56.setup.preview')} disabled={s.busy} onPress={preview} />
            </>
          ) : (
            <Text style={kit.sub}>{t('wp56.setup.noPreview')}</Text>
          )}
        </Card>
      ) : null}
    </View>
  );
}

function Numbering({ branches, years }: { branches: Branch[]; years: FinancialYear[] }) {
  const { t } = useTranslation();
  const s = useSal();
  const [branch, setBranch] = useState('');
  const year = years.find((y) => y.status === 'OPEN') ?? years[0];
  const branchId = branch || branches[0]?.id || '';
  const series = useQuery({
    queryKey: key(s.userId, 'series', `${branchId}|${year?.label}`),
    queryFn: ({ signal }) => fetchSeries(s.client!, branchId, year!.label, signal),
    enabled: s.ready && !!branchId && !!year,
    retry: false,
  });
  const one = series.data?.find((x) => x.docType === 'TAX_INVOICE');
  return (
    <Card>
      <Text style={kit.name}>{t('wp56.setup.numbering')}</Text>
      {!branchId || !year ? (
        <Text style={kit.sub}>{t('wp56.setup.needYear')}</Text>
      ) : (
        <>
          <Chips
            label={t('wp56.setup.branch', { year: year.label })}
            value={branchId}
            onChange={setBranch}
            options={branches.map((b) => ({ id: b.id, label: b.name }))}
          />
          {series.isLoading ? <Text style={kit.sub}>{t('common.loading')}</Text> : null}
          {series.isError ? <Notice tone="error" text={t('wp56.setup.loadFailed')} /> : null}
          {series.data && !one ? <Text style={kit.sub}>{t('wp56.setup.noSeries')}</Text> : null}
          {one && one.issued > 0 ? (
            <>
              <Text style={kit.name}>{t('wp56.setup.nextBill', { number: one.nextExample })}</Text>
              <Text style={kit.sub}>{t('wp56.setup.issued', { n: one.issued })}</Text>
            </>
          ) : null}
          {one && one.issued === 0 ? <SeriesForm key={`${one.id}|${one.version}`} series={one} /> : null}
        </>
      )}
    </Card>
  );
}

function SeriesForm({ series }: { series: Awaited<ReturnType<typeof fetchSeries>>[number] }) {
  const { t } = useTranslation();
  const s = useSal();
  const qc = useQueryClient();
  const ak = useActionKey();
  const [f, setF] = useState({
    prefix: series.prefix,
    nextNumber: String(series.nextNumber),
    padding: String(series.padding),
  });
  const errs = seriesErrors(series.docType, f);
  function save() {
    if (errs.length > 0) return;
    const body = {
      branchId: series.branchId,
      docType: series.docType,
      fy: series.fy,
      prefix: f.prefix.trim(),
      padding: Number(f.padding),
      nextNumber: Number(f.nextNumber),
    };
    void s.act(t('wp56.setup.numberSaved'), async () => {
      await saveSeries(s.client!, body, ak.keyFor(JSON.stringify(body)));
      ak.reset();
      await qc.invalidateQueries({ queryKey: ['shopsetup'] });
    });
  }
  return (
    <>
      {s.msg ? <Notice tone="ok" text={s.msg} /> : null}
      {s.failure ? <Notice tone="error" text={s.failure} /> : null}
      <Field label={t('wp56.setup.prefix')} value={f.prefix} onChange={(prefix) => setF({ ...f, prefix })} />
      <Field
        label={t('wp56.setup.nextNumber')}
        value={f.nextNumber}
        onChange={(nextNumber) => setF({ ...f, nextNumber })}
        keyboard="number-pad"
      />
      <Field
        label={t('wp56.setup.digits')}
        value={f.padding}
        onChange={(padding) => setF({ ...f, padding })}
        keyboard="number-pad"
      />
      <Text style={kit.name}>
        {t('wp56.setup.nextBill', { number: nextBillExample(f.prefix, f.nextNumber, f.padding) || '—' })}
      </Text>
      {errs.length > 0 ? <Notice tone="error" text={t('wp56.setup.badSeries')} /> : null}
      <Button label={t('wp56.setup.saveNumber')} disabled={s.busy || errs.length > 0} onPress={save} />
    </>
  );
}
