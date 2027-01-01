import { useState, type ReactNode } from 'react';
import { ScrollView, Text } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import type { ApiClient } from '@/api/client';
import { formatINR } from '@/money';
import { Card, Chips, Gate, Line, Notice, isNetwork, kit, useCan } from '../hr/kit';
import { shortDate } from '../hr/logic';
import { todayIST } from '../collections/receipt';
import { ShareButton, shareCsv } from '../accounts/Parity11';
import { rangeOf } from '../reports/api';
import { StateView } from '../stock/StateView';
import {
  GAP_PERMS,
  INVENTORY_TYPES,
  fetchAuditReport,
  fetchBillProfit,
  fetchConsolidation,
  fetchForecast,
  fetchInventoryReport,
  fetchTaxReconciliation,
  type InventoryType,
} from './api';

const KINDS = ['consolidation', 'tax', 'forecast', 'inventory', 'bills', 'audit'] as const;
type Kind = (typeof KINDS)[number];
const NEEDS: Record<Kind, string> = {
  consolidation: GAP_PERMS.financial,
  tax: GAP_PERMS.financial,
  forecast: GAP_PERMS.financial,
  inventory: GAP_PERMS.stock,
  bills: GAP_PERMS.financial,
  audit: GAP_PERMS.audit,
};
const money = (v: string | null) => (v === null ? '-' : formatINR(v));

/** The same report as a CSV file (`format=csv`), like the web's download button. */
function Csv({ path, query, file }: { path: string; query: Record<string, string>; file: string }) {
  const { t } = useTranslation();
  const { client } = useAuth();
  return (
    <ShareButton
      label={t('wp11.csv')}
      load={() => shareCsv(client!, path, { ...query, format: 'csv' }, `${file}.csv`)}
    />
  );
}

/** One query per view; the loading, denied, offline and error states are shared. */
function View1<T>({
  name,
  load,
  children,
}: {
  name: string;
  load: (c: ApiClient, signal: AbortSignal) => Promise<T>;
  children: (d: T) => ReactNode;
}) {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const q = useQuery({
    queryKey: ['webgap', me?.userId ?? '', name],
    queryFn: ({ signal }) => load(client!, signal),
    enabled: client !== null && me !== null,
    retry: (n, e) => isNetwork(e) && n < 1,
  });
  return (
    <Gate query={q} denied={false} deniedText={t('reports.denied')} offlineText={t('reports.offline')}>
      {q.data ? children(q.data) : null}
    </Gate>
  );
}

function Consolidated() {
  const { t } = useTranslation();
  return (
    <View1 name="consolidation" load={fetchConsolidation}>
      {(d) => (
        <>
          {!d.eliminated ? (
            <Notice tone="warn" text={t('wp62.notEliminated', { amount: money(d.eliminationDifference) })} />
          ) : null}
          {[{ branchName: t('wp62.allBranches'), ...d.consolidated }, ...d.columns].map((x) => (
            <Card key={x.branchName}>
              <Text style={kit.name}>{x.branchName}</Text>
              <Line label={t('wp62.income')} value={money(x.income)} />
              <Line label={t('wp62.expense')} value={money(x.expense)} />
              <Line label={t('wp62.profit')} value={money(x.profit)} strong />
              <Line label={t('wp62.assets')} value={money(x.assets)} />
              <Line label={t('wp62.liabilities')} value={money(x.liabilitiesAndEquity)} />
            </Card>
          ))}
        </>
      )}
    </View1>
  );
}

function TaxRec() {
  const { t } = useTranslation();
  return (
    <View1 name="tax" load={fetchTaxReconciliation}>
      {(d) => (
        <>
          <Text style={kit.sub}>{`${shortDate(d.from)} - ${shortDate(d.to)}`}</Text>
          {(['output', 'input'] as const).map((k) => (
            <Card key={k}>
              <Text style={kit.name}>{t(`wp62.${k}Tax`)}</Text>
              <Line label={t('wp62.registers')} value={money(d[k].register)} />
              <Line label={t('wp62.books')} value={money(d[k].books)} />
              <Line label={t('wp62.difference')} value={money(d[k].difference)} strong />
              <Notice
                tone={d[k].reconciled ? 'ok' : 'warn'}
                text={t(d[k].reconciled ? 'wp62.agrees' : 'wp62.differs')}
              />
            </Card>
          ))}
          <Card>
            <Line label={t('wp62.netRegisters')} value={money(d.netPayableByRegisters)} />
            <Line label={t('wp62.netBooks')} value={money(d.netPayableByBooks)} />
          </Card>
          <Text style={kit.sub}>{d.note}</Text>
        </>
      )}
    </View1>
  );
}

function CashForecast() {
  const { t } = useTranslation();
  const [days, setDays] = useState<'30' | '90' | '180'>('90');
  return (
    <>
      <Chips
        label={t('wp62.period')}
        options={(['30', '90', '180'] as const).map((id) => ({ id, label: t('wp62.days', { n: id }) }))}
        value={days}
        onChange={setDays}
      />
      <View1 name={`forecast-${days}`} load={(c, s) => fetchForecast(c, days, s)}>
        {(d) => (
          <>
            {d.lines.map((l) => (
              <Card key={l.label}>
                <Line label={l.label} value={money(l.amount)} strong />
                <Text style={kit.sub}>{l.assumption}</Text>
              </Card>
            ))}
            <Card>
              <Line label={t('wp62.closing', { date: shortDate(d.to) })} value={money(d.closing)} strong />
            </Card>
          </>
        )}
      </View1>
    </>
  );
}

/** The columns of each inventory report, and which of them are money. */
const COLUMNS: Record<InventoryType, [string, boolean][]> = {
  stock: [['quantity', false], ['reserved', false], ['available', false], ['value', true], ['saleValue', true]],
  expiry: [['batchNo', false], ['expiry', false], ['daysLeft', false], ['quantity', false], ['value', true]],
  ageing: [['quantity', false], ['upTo30', true], ['d31to60', true], ['d61to90', true], ['over180', true], ['total', true]],
  movement: [['opening', false], ['in', false], ['out', false], ['closing', false], ['closingValue', true]],
  slow: [['quantity', false], ['value', true], ['lastSale', false]],
  lowstock: [['quantity', false], ['reorderLevel', false], ['shortfall', false]],
};

function Inventory() {
  const { t } = useTranslation();
  const [type, setType] = useState<InventoryType>('stock');
  return (
    <>
      <Chips
        label={t('wp62.report')}
        options={INVENTORY_TYPES.map((id) => ({ id, label: t(`wp62.inv.${id}`) }))}
        value={type}
        onChange={setType}
      />
      <Csv key={type} path={`/reports/inventory/${type}`} query={{}} file={`inventory-${type}`} />
      <View1 name={`inventory-${type}`} load={(c, s) => fetchInventoryReport(c, type, s)}>
        {(d) => (
          <>
            {d.rows.length === 0 ? <StateView state="empty" message={t('wp62.nothing')} /> : null}
            {d.rows.map((r, i) => (
              <Card key={i}>
                <Text style={kit.name}>{String(r.label ?? r.product ?? '')}</Text>
                {COLUMNS[type].map(([key, isMoney]) =>
                  r[key] === null || r[key] === undefined ? null : (
                    <Line
                      key={key}
                      label={t(`wp62.col.${key}`)}
                      value={isMoney ? formatINR(String(r[key])) : String(r[key])}
                    />
                  ),
                )}
              </Card>
            ))}
          </>
        )}
      </View1>
    </>
  );
}

function Bills() {
  const { t } = useTranslation();
  const [days, setDays] = useState<'7' | '30' | '90'>('30');
  const [pay, setPay] = useState<'ALL' | 'CASH' | 'CREDIT'>('ALL');
  const range = rangeOf(todayIST(), Number(days));
  return (
    <>
      <Chips
        label={t('wp62.period')}
        options={(['7', '30', '90'] as const).map((id) => ({ id, label: t('wp62.days', { n: id }) }))}
        value={days}
        onChange={setDays}
      />
      <Chips
        label={t('wp62.payType')}
        options={(['ALL', 'CASH', 'CREDIT'] as const).map((id) => ({ id, label: t(`wp62.pay.${id}`) }))}
        value={pay}
        onChange={setPay}
      />
      <Csv
        key={`${days}-${pay}`}
        path="/reports/profitability/bills"
        query={{ ...range, ...(pay === 'ALL' ? {} : { payType: pay }) }}
        file="profit-loss-by-bill"
      />
      <View1 name={`bills-${days}-${pay}`} load={(c, s) => fetchBillProfit(c, range, pay, s)}>
        {(d) => (
          <>
            <Card>
              <Line label={t('wp62.billCount')} value={String(d.totals.bills)} />
              <Line label={t('wp62.netSales')} value={money(d.totals.netSales)} />
              <Line label={t('wp62.cost')} value={money(d.totals.cost)} />
              <Line label={t('wp62.margin')} value={money(d.totals.margin)} strong />
            </Card>
            {d.rows.map((r) => (
              <Card key={r.docId}>
                <Text style={kit.name}>{r.number}</Text>
                <Text style={kit.sub}>{[shortDate(r.date), r.customer].filter(Boolean).join(' · ')}</Text>
                <Line label={t('wp62.netSales')} value={money(r.netSales)} />
                <Line label={t('wp62.cost')} value={money(r.cost)} />
                <Line
                  label={t('wp62.margin')}
                  value={r.marginPct === null ? money(r.margin) : `${money(r.margin)} (${r.marginPct}%)`}
                  strong
                />
              </Card>
            ))}
            {d.truncated ? <Text style={kit.sub}>{t('wp62.cut')}</Text> : null}
          </>
        )}
      </View1>
    </>
  );
}

function Audit() {
  const { t } = useTranslation();
  const [days, setDays] = useState<'1' | '7' | '30'>('1');
  const range = rangeOf(todayIST(), Number(days));
  return (
    <>
      <Chips
        label={t('wp62.period')}
        options={(['1', '7', '30'] as const).map((id) => ({ id, label: t('wp62.days', { n: id }) }))}
        value={days}
        onChange={setDays}
      />
      <Csv key={days} path="/reports/audit" query={{ ...range }} file="audit-trail" />
      <View1 name={`audit-${days}`} load={(c, s) => fetchAuditReport(c, range, s)}>
        {(d) => (
          <>
            {d.items.length === 0 ? <StateView state="empty" message={t('wp62.nothing')} /> : null}
            {d.items.map((r) => (
              <Card key={r.id}>
                <Text style={kit.name}>{r.action}</Text>
                <Text style={kit.sub}>
                  {[shortDate(r.at.slice(0, 10)), r.actorName, r.targetType, r.outcome].filter(Boolean).join(' · ')}
                </Text>
              </Card>
            ))}
            {d.truncated ? <Text style={kit.sub}>{t('wp62.cut')}</Text> : null}
          </>
        )}
      </View1>
    </>
  );
}

const VIEWS: Record<Kind, () => ReactNode> = {
  consolidation: Consolidated,
  tax: TaxRec,
  forecast: CashForecast,
  inventory: Inventory,
  bills: Bills,
  audit: Audit,
};

export default function ExtraReportsScreen() {
  const { t } = useTranslation();
  const can = useCan();
  const kinds = KINDS.filter((k) => can(NEEDS[k]));
  const [picked, setKind] = useState<Kind>('consolidation');
  const kind = kinds.includes(picked) ? picked : kinds[0];
  const Body = kind ? VIEWS[kind] : null;
  return (
    <ScrollView contentContainerStyle={kit.page}>
      <Text style={kit.title} accessibilityRole="header">
        {t('wp62.reportsTitle')}
      </Text>
      {Body && kind ? (
        <>
          <Chips
            label={t('wp62.report')}
            options={kinds.map((id) => ({ id, label: t(`wp62.kind.${id}`) }))}
            value={kind}
            onChange={setKind}
          />
          <Body key={kind} />
        </>
      ) : (
        <StateView state="denied" message={t('reports.denied')} />
      )}
    </ScrollView>
  );
}
