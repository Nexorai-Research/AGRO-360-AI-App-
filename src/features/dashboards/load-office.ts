// Accounting, Staff & payroll, Compliance & tax and AI (web: finance-, hr-, compliance-, ai-dashboard.js).
import { dec } from '@/money';
import { humanCode } from '@/format';
import { shortDate } from '../hr/logic';
import { cards, tiles, type Ctx, type Items } from './ctx';
import * as m from './models';
import type { Dash } from './types';

export async function finance(c: Ctx): Promise<Dash> {
  const reports = c.can('reports.financial');
  type Pl = {
    from: string;
    to: string;
    current: Record<'netSales' | 'costOfSales' | 'grossProfit' | 'operatingExpenses' | 'otherIncome' | 'netProfit', string>;
  };
  type Flow = { from: string; to: string; inflow: string; outflow: string; categories: { label: string; inflow: string; outflow: string }[] };
  type Count = Items<unknown>;
  const [cash, pl, flow, capital, submitted, approved, vouchers, exceptions] = await Promise.all([
    c.read<{ total: string; branches: { negative?: boolean }[] }>('/reports/cash-by-branch', undefined, reports),
    c.read<Pl>('/reports/profit-loss', undefined, reports),
    c.read<Flow>('/reports/cash-flow', undefined, reports),
    c.read<{ workingCapital: string; currentRatio: string | null }>('/reports/working-capital', undefined, reports),
    c.read<Count>('/finance/expenses', { status: 'SUBMITTED', limit: 500 }),
    c.read<Count>('/finance/expenses', { status: 'APPROVED', limit: 500 }),
    c.read<Count>('/finance/vouchers', { status: 'PENDING_APPROVAL', limit: 500 }),
    c.read<Count>('/finance/exceptions', { status: 'OPEN' }),
  ]);
  const year = pl?.data;
  const now = year?.current;
  const wc = capital?.data;
  const negative = cash?.data?.branches.some((b) => b.negative);
  const to = '/accounts';
  const loss = now ? dec(now.netProfit).lt(0) : false;
  const side = (title: string, key: 'inflow' | 'outflow') =>
    flow &&
    c.card(
      title,
      flow,
      (f) =>
        f.categories
          .filter((x) => dec(x[key]).gt(0))
          .sort((a, b) => dec(b[key]).comparedTo(a[key]))
          .map((x) => ({ name: x.label, shown: c.money(x[key]), weight: x[key], to })),
      {
        sub: flow.data && `${shortDate(flow.data.from)} – ${shortDate(flow.data.to)} · ${c.money(flow.data[key])}`,
        empty: 'noCashMove',
      },
    );
  return {
    tiles: reports
      ? tiles(
          c.tile('cashInHand', cash?.data && c.money(cash.data.total), {
            note: c.t(!cash?.data ? 'noLoad' : negative ? 'branchNegative' : 'allBranches'),
            tone: negative ? 'bad' : undefined,
            to,
          }),
          c.tile('salesYear', now && c.money(now.netSales), {
            note: year ? `${shortDate(year.from)} – ${shortDate(year.to)}` : c.t('noLoad'),
            to,
          }),
          c.tile(loss ? 'lossYear' : 'profitYear', now && c.money(now.netProfit), {
            note: now ? c.t('grossProfit', { amount: c.money(now.grossProfit) }) : c.t('noLoad'),
            tone: loss ? 'bad' : undefined,
            to,
          }),
          c.tile('workingCapital', wc && c.money(wc.workingCapital), {
            note: wc ? c.t('currentRatio', { n: wc.currentRatio ?? '—' }) : c.t('noLoad'),
            to,
          }),
        )
      : [],
    cards: cards(
      reports &&
        c.card(
          'profitThisYear',
          pl,
          (p) =>
            (['netSales', 'costOfSales', 'grossProfit', 'operatingExpenses', 'otherIncome', 'netProfit'] as const).map((k) => ({
              name: c.t(`pl_${k}`),
              shown: c.money(p.current[k]),
              weight: dec(p.current[k]).gt(0) ? p.current[k] : 0,
              to,
            })),
          { sub: c.t('postedBooks') },
        ),
      c.todo('waitingAction', [
        { label: 'vouchersWaiting', count: vouchers?.data?.items.length, to: '/finance-vouchers' },
        { label: 'expensesWaiting', count: submitted?.data?.items.length, to: '/finance-expenses' },
        { label: 'expensesToPay', count: approved?.data?.items.length, to: '/finance-expenses' },
        { label: 'exceptionsOpen', count: exceptions?.data?.items.length, tone: 'bad', to: '/finance-control' },
      ]),
      reports && side('moneyIn', 'inflow'),
      reports && side('moneyOut', 'outflow'),
    ),
  };
}

export async function staff(c: Ctx): Promise<Dash> {
  type Employee = { id: string; status?: string; branchName?: string | null };
  type Record_ = { employeeId: string; status: string };
  const [employees, attendance, leaves, advances, runs] = await Promise.all([
    c.read<Items<Employee>>('/hr/employees', { limit: 500 }, c.can('hr.employee.manage')),
    c.read<Items<Record_>>('/hr/attendance', { from: c.today, to: c.today }, c.can('hr.attendance.view')),
    c.read<Items<unknown>>('/hr/leaves', { status: 'SUBMITTED' }, c.can('hr.leave.approve')),
    c.read<Items<unknown>>('/hr/advances', { status: 'PENDING' }, c.can('hr.advance.manage')),
    c.read<Items<{ period: string; status: string; netTotal: string }>>('/hr/payroll-runs', undefined, c.can('hr.payroll.prepare')),
  ]);
  const noBranch = c.t('noBranch');
  const records = attendance?.data?.items;
  const everyone = employees?.data ? m.attendanceModel(employees.data.items, records ?? [], noBranch) : null;
  const marked = everyone && records ? everyone : null;
  const pay = runs?.data ? m.payrollModel(runs.data.items) : null;
  // a role may see attendance without the employee list: it then gets what has been marked, and no "not marked" count
  const seen =
    marked ?? (!employees && records ? m.attendanceModel(records.map((r) => ({ id: r.employeeId })), records, noBranch) : null);
  const leaveCount = leaves?.data?.items.length;
  return {
    tiles: tiles(
      employees && c.tile('employees', everyone?.active, { note: c.t(everyone ? 'workingNow' : 'noLoad'), to: '/staff' }),
      attendance &&
        employees &&
        c.tile('presentToday', marked ? `${marked.present + marked.halfDay} / ${marked.active}` : null, {
          note: marked ? c.t('notMarkedN', { n: marked.notMarked }) : c.t('noLoad'),
          to: '/attendance-register',
        }),
      leaves && c.tile('leaveToApprove', leaveCount, { to: '/leave' }),
      runs &&
        c.tile('latestPayroll', pay?.latest ? c.money(pay.latest.total) : null, {
          note: !pay ? c.t('noLoad') : pay.latest ? c.t('monthIs', { month: pay.latest.period }) : c.t('noRun'),
        }),
    ),
    cards: cards(
      attendance && {
        title: c.t('todaysAttendance'),
        sub: employees ? undefined : c.t('markedSoFar'),
        to: '/attendance-register',
        empty: c.t('noAttendance'),
        error: !seen ? (attendance.error ?? employees?.error) : undefined,
        rows:
          seen && seen.present + seen.halfDay + seen.onLeave + seen.absent + (employees ? seen.notMarked : 0) > 0
            ? (
                [
                  ['att_present', seen.present, 'ok'],
                  ['att_half', seen.halfDay, 'ok'],
                  ['att_leave', seen.onLeave, 'warn'],
                  ['att_absent', seen.absent, 'bad'],
                  ...(employees ? ([['att_unmarked', seen.notMarked, 'warn']] as const) : []),
                ] as const
              ).map(([name, n, tone]) => ({ name: c.t(name), shown: String(n), weight: n, tone, to: '/attendance-register' }))
            : [],
      },
      c.todo('waitingYou', [
        leaves && { label: 'leaveDecide', count: leaveCount, to: '/leave' },
        advances && { label: 'advancesWaiting', count: advances.data?.items.length, to: '/advance-desk' },
      ]),
      employees &&
        c.card('staffByBranch', employees, () => c.counts(everyone!.byBranch, '/staff'), { empty: 'noEmployee' }),
      runs &&
        c.card('netPayByMonth', runs, () => pay!.series.map((p) => ({ name: p.period, shown: c.money(p.total), weight: p.total })), {
          sub: pay ? c.t('runsWaiting', { a: pay.toApprove, p: pay.toPay }) : undefined,
          empty: 'noRun',
        }),
    ),
  };
}

export async function compliance(c: Ctx): Promise<Dash> {
  const month = c.today.slice(0, 7);
  type Records = Items<{ status?: string }>;
  const [gstr, licences, alerts, renewals, recalls, cases, incidents, quarantine, samples] = await Promise.all([
    c.read<Parameters<typeof m.gstModel>[0]>('/gst/gstr3b', { period: month }, c.can('compliance.gst_summary.view')),
    c.read<Items<m.LicenceRow & { validTo: string }>>('/licences', undefined, c.can('org.config.view')),
    c.read<Records>('/compliance/alerts', { open: 'true' }, c.can('compliance.vault.view')),
    c.read<Records>('/compliance/renewal-tasks', { status: 'OPEN' }, c.can('compliance.vault.view')),
    c.read<Records>('/compliance/recalls', undefined, c.can('compliance.recall.manage')),
    c.read<Records>('/compliance/cases', undefined, c.can('compliance.case.manage')),
    c.read<Records>('/compliance/incidents', undefined, c.can('compliance.incident.view')),
    c.read<Records>('/compliance/quarantine', { status: 'QUARANTINED' }, c.can('compliance.quarantine.manage')),
    c.read<Records>('/compliance/samples', undefined, c.can('compliance.sample.manage')),
  ]);
  const gst = gstr?.data ? m.gstModel(gstr.data) : null;
  const lic = licences?.data ? m.licenceModel(licences.data.items) : null;
  const unfinished = (p: { data?: Records } | null) => p?.data?.items.filter((x) => x.status !== 'CLOSED').length;
  const to = '/compliance';
  return {
    tiles: tiles(
      gstr && c.tile('gstPayable', gst && c.money(gst.payable), { note: gst ? c.t('indicative', { month }) : c.t('noLoad'), to }),
      licences &&
        c.tile('licencesRenew', lic && lic.expired + lic.expiring, {
          note: lic ? c.t('licenceNote', { e: lic.expired, s: lic.expiring, n: lic.total }) : c.t('noLoad'),
          tone: lic?.expired ? 'bad' : undefined,
          to: '/licences',
        }),
      alerts && c.tile('expiryAlerts', alerts.data?.items.length, { to }),
      recalls && c.tile('recallsOpen', unfinished(recalls), { to }),
    ),
    cards: cards(
      c.card(
        'gstMonth',
        gstr,
        () =>
          (['taxable', 'exempt', 'liability', 'credit', 'payable'] as const).map((k) => ({
            name: c.t(dec(gst![k]).lt(0) ? `gst_${k}_neg` : `gst_${k}`),
            shown: c.money(gst![k]),
            weight: dec(gst![k]).gt(0) ? gst![k] : 0,
            to,
          })),
        { sub: c.t('fromGstr3b'), to },
      ),
      c.card(
        'licences',
        licences,
        () =>
          lic!.soonest.map((l) => ({
            name: `${humanCode(l.licenceType)} · ${l.number}`,
            shown: l.daysToExpiry < 0 ? c.t('expired') : c.t('daysN', { n: l.daysToExpiry }),
            weight: Math.max(1, l.daysToExpiry),
            tone: l.state === 'EXPIRED' ? ('bad' as const) : l.state === 'EXPIRING' ? ('warn' as const) : ('ok' as const),
            to: '/licences',
          })),
        { empty: 'noLicence', to: '/licences' },
      ),
      c.todo('waitingAction', [
        renewals && { label: 'renewalsOpen', count: renewals.data?.items.length, to },
        quarantine && { label: 'quarantined', count: quarantine.data?.items.length, tone: 'bad', to },
        cases && { label: 'casesOpen', count: unfinished(cases), to },
        incidents && { label: 'incidentsOpen', count: unfinished(incidents), tone: 'bad', to },
        samples && { label: 'samplesOpen', count: unfinished(samples), to },
      ]),
    ),
  };
}

export async function ai(c: Ctx): Promise<Dash> {
  interface Risk {
    status: string;
    severity: string;
    kind: string;
    title: string;
  }
  const view = c.can('ai.recommendation.view');
  const [risks, overdue, recs, inbox, quota] = await Promise.all([
    c.read<Items<Risk>>('/ai/risks', { limit: 500 }, view),
    c.read<Items<unknown>>('/ai/risks-overdue', undefined, view),
    c.read<Items<unknown>>('/ai/recommendations', { status: 'PRESENTED', limit: 200 }, view),
    c.read<{ unread?: number }>('/ai/inbox', { unread: 'true', limit: 200 }),
    c.read<{ used: number; effectiveQuota: number | null }>('/ai/quota', undefined, c.can('ai.governance.manage')),
  ]);
  // still to be dealt with; the API already lists the most severe first
  const open = risks?.data?.items.filter((r) => r.status === 'OPEN' || r.status === 'ACKNOWLEDGED');
  const urgent = open?.filter((r) => r.severity === 'HIGH').length;
  const unclaimed = open?.filter((r) => r.status === 'OPEN').length;
  const waiting = recs?.data?.items.length;
  const q = quota?.data;
  const toRisks = '/ai-risks';
  const toRecs = '/ai-recommendations';
  return {
    tiles: tiles(
      risks &&
        c.tile('openRisks', open?.length, {
          note: open ? c.t('unclaimedN', { n: unclaimed }) : c.t('noLoad'),
          tone: open?.length ? 'warn' : 'ok',
          to: toRisks,
        }),
      risks && c.tile('urgent', urgent, { note: c.t(open ? 'highOpen' : 'noLoad'), tone: urgent ? 'bad' : 'ok', to: toRisks }),
      recs && c.tile('proposals', waiting, { note: c.t(waiting === undefined ? 'noLoad' : 'personDecides'), to: toRecs }),
      quota &&
        c.tile('aiUsed', q?.used, {
          note: !q ? c.t('noLoad') : q.effectiveQuota === null ? c.t('noLimit') : c.t('ofUnits', { n: q.effectiveQuota }),
          to: '/ai-governance',
        }),
    ),
    cards: cards(
      c.todo('needsAttention', [
        { label: 'unreadInbox', count: inbox?.data?.unread, to: '/ai-digest' },
        risks && { label: 'risksUntaken', count: unclaimed, to: toRisks },
        overdue && { label: 'risksOverdue', count: overdue.data?.items.length, tone: 'bad', to: toRisks },
        recs && { label: 'proposalsWaiting', count: waiting, to: toRecs },
      ]),
      c.card('riskKinds', risks, () => c.counts(m.countBy(open!, (r) => c.code(r.kind)), toRisks), { empty: 'noRisk', to: toRisks }),
      open && {
        title: c.t('howSerious'),
        empty: c.t('noRisk'),
        rows: m.countBy(open, (r) => r.severity).map((r) => ({
          name: c.code(r.name),
          shown: String(r.total),
          weight: r.total,
          tone: r.name === 'HIGH' ? ('bad' as const) : r.name === 'MEDIUM' ? ('warn' as const) : ('ok' as const),
          to: toRisks,
        })),
      },
      open && {
        title: c.t('lookFirst'),
        empty: c.t('noRisk'),
        rows: open.slice(0, 8).map((r) => ({ name: r.title, shown: '›', to: toRisks })),
      },
    ),
  };
}
