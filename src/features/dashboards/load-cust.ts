// Customers, Collections, Complaints, Engagement, Villages & territories and Customer tools (web: customers-, collections-, complaints-,
// engagement-, territories-dashboard.js and setup-dashboards.js).
import { dec } from '@/money';
import { shortDate } from '../hr/logic';
import { cards, tiles, type Ctx, type Items } from './ctx';
import * as m from './models';
import type { Dash, Target } from './types';

const customerTo = (c: Ctx, id: string | null | undefined, fallback: Target): Target =>
  id && c.can('customer.view') ? `/customers/${id}` : fallback;

export async function customers(c: Ctx): Promise<Dash> {
  type Analytics = {
    summary: { customers: number; newCustomers: number; returningCustomers: number; avgSpendPerCustomer: string };
    top: { customerId: string | null; label: string; spend: string; bills: number }[];
    villages: { label: string; netSales: string; customers: number }[];
  };
  const [byCategory, analytics, list, duplicates, tasks, bookings, greetings] = await Promise.all([
    c.read<{ items: { name: string; customers: number }[] }>('/reports/customers/by-category'),
    c.read<Analytics>('/reports/customers/analytics', undefined, c.can('reports.sales')),
    c.read<Items<{ creditHold?: boolean }>>('/customers', { status: 'ACTIVE', limit: 500 }),
    c.read<Items<unknown>>('/customers/duplicates'),
    c.read<Items<unknown>>('/crm/tasks', { status: 'OPEN' }, c.can('customer.interaction')),
    c.read<Items<unknown>>('/crm/bookings', { status: 'REQUESTED' }),
    c.read<{ due: unknown[] }>('/crm/greetings/due', undefined, c.can('crm.greeting.manage')),
  ]);
  const a = analytics?.data;
  const active = list?.data?.items.length;
  const onHold = list?.data?.items.filter((x) => x.creditHold).length;
  const more = active === 500 ? '+' : '';
  const to = '/customers';
  return {
    tiles: tiles(
      c.tile('activeCustomers', list?.data && `${active}${more}`, { note: c.t(!list?.data ? 'noLoad' : more ? 'moreThanPage' : 'onRegister'), to }),
      analytics &&
        c.tile('bought90', a?.summary.customers, {
          note: a ? c.t('newReturning', { n: a.summary.newCustomers, r: a.summary.returningCustomers }) : c.t('noLoad'),
        }),
      analytics && c.tile('avgSpend', a && c.money(a.summary.avgSpendPerCustomer), { note: c.t(a ? 'in90' : 'noLoad') }),
      c.tile('onHold', list?.data && `${onHold}${more}`, { tone: onHold ? 'bad' : undefined, note: c.t(list?.data ? 'cashOnly' : 'noLoad'), to }),
    ),
    cards: cards(
      c.card(
        'byCustomerCategory',
        byCategory,
        (d) => c.counts(m.largest(d.items.map((r) => ({ name: r.name, total: Number(r.customers || 0) }))), to),
        { empty: 'noCategorised' },
      ),
      analytics &&
        c.card(
          'byVillageSales',
          analytics,
          (d) =>
            d.villages.slice(0, 8).map((v) => ({
              name: v.label === 'Unknown' ? c.t('noVillage') : v.label,
              shown: c.money(v.netSales),
              weight: v.netSales,
              note: c.t('customersN', { n: v.customers }),
              to: v.label === 'Unknown' ? to : undefined,
            })),
          { sub: c.t('named90'), empty: 'noNamedSales' },
        ),
      c.todo('needsAttention', [
        { label: 'duplicates', count: duplicates?.data?.items.length, to: '/crm/tools' },
        tasks && { label: 'followupTasks', count: tasks.data?.items.length, to: '/crm/engagement' },
        { label: 'bookings', count: bookings?.data?.items.length, to: '/crm/engagement' },
        greetings && { label: 'greetings', count: greetings.data?.due.length, to: '/crm/engagement' },
      ]),
      c.card(
        'bestCustomers',
        analytics,
        (d) =>
          d.top.slice(0, 10).map((x) => ({
            name: x.label,
            shown: c.money(x.spend),
            weight: x.spend,
            note: c.t('bills', { n: x.bills }),
            to: x.customerId ? `/customers/${x.customerId}` : undefined,
          })),
        { sub: c.t('spend90'), empty: 'noNamedSales' },
      ),
    ),
  };
}

export async function collections(c: Ctx): Promise<Dash> {
  // the ageing report carries the franchise's business date, so "today" is the same day as the dues
  const aging = await c.get<m.Receivables>('/reports/receivables/aging');
  const asOn = aging.asOn ?? c.today;
  type Eff = {
    totals: { collected: string; due: string; efficiencyPct: number | string | null };
    promises: { kept: number; made: number; pending: number; broken: number } | null;
  };
  const [efficiency, villages, tasks, promises, cheques] = await Promise.all([
    c.read<Eff>('/reports/collections/efficiency'),
    c.read<{ rows: { label: string | null; outstanding: string }[] }>('/reports/collections/efficiency', { groupBy: 'village', limit: 1000 }),
    c.read<Items<unknown>>('/credit/tasks', { status: 'OPEN', limit: 500 }, c.can('credit.followup')),
    c.read<Items<{ status: string; promiseDate: string }>>(
      '/credit/promises',
      { status: 'PENDING', dueBy: asOn, limit: 500 },
      c.can('credit.promise.view'),
    ),
    c.read<Items<{ readyToDeposit?: boolean }>>('/cheques', { status: 'RECEIVED', limit: 500 }, c.can('credit.cheque.view')),
  ]);
  const d = m.duesModel(aging);
  const eff = efficiency?.data;
  const kept = eff?.promises;
  const due = (promises?.data?.items ?? []).filter((p) => p.status === 'PENDING' && p.promiseDate <= asOn);
  const v = villages?.data ? m.villageModel(villages.data, c.t('unknown')) : null;
  const to = '/collections';
  return {
    tiles: tiles(
      c.tile('totalDues', c.money(d.total), {
        note: c.t('oweN', { n: d.debtorCount }) + (dec(d.advance).gt(0) ? ` · ${c.t('advanceHeld', { amount: c.money(d.advance) })}` : ''),
        to,
      }),
      c.tile('overdue', c.money(d.overdue), {
        note: c.t('overdueNote', { pct: d.overduePct, n: d.overdueCount }),
        tone: d.overdueCount ? 'bad' : undefined,
        to,
      }),
      c.tile('recovered30', eff && c.money(eff.totals.collected), {
        note: !eff
          ? c.t('noLoad')
          : eff.totals.efficiencyPct === null
            ? c.t('nothingDue')
            : c.t('ofDue', { pct: eff.totals.efficiencyPct, amount: c.money(eff.totals.due) }),
      }),
      c.tile('promisesKept', kept ? `${kept.kept} / ${kept.made}` : null, {
        note: !eff ? c.t('noLoad') : !kept ? c.t('notForBranch') : c.t('pendingBroken', { n: kept.pending, b: kept.broken }),
        to: c.can('credit.promise') ? '/collections/follow-up' : undefined,
      }),
    ),
    cards: cards(
      {
        title: c.t('howOld'),
        sub: c.t('byDaysPastDue'),
        empty: c.t('nothingOwed'),
        rows: dec(d.total).isZero()
          ? []
          : d.buckets.map((b, i) => ({
              name: c.t(`due_${b.key}`),
              shown: c.money(b.amount),
              weight: b.amount,
              note: c.t('customersN', { n: b.customers }),
              tone: i === 0 ? ('ok' as const) : i > 2 ? ('bad' as const) : ('warn' as const),
              to,
            })),
      },
      c.todo('todaysWork', [
        tasks && { label: 'openFollowups', count: tasks.data?.items.length, to: '/collections/follow-up' },
        promises && {
          label: 'promisesToday',
          count: promises.data && due.filter((p) => p.promiseDate === asOn).length,
          to: '/collections/follow-up',
        },
        promises && {
          label: 'promisesLate',
          count: promises.data && due.filter((p) => p.promiseDate < asOn).length,
          tone: 'bad',
          to: '/collections/follow-up',
        },
        cheques && { label: 'chequesReady', count: cheques.data?.items.filter((x) => x.readyToDeposit).length, to: '/cheques' },
      ]),
      c.card('villageDues', villages, () => c.amounts(v!.villages, to), {
        sub: v?.omitted ? c.t('moreVillages', { n: v.omitted }) : c.t('dueByToday'),
        empty: 'nothingPastDue',
      }),
      {
        title: c.t('whoOwes'),
        sub: c.t('topOf', { n: d.debtors.length, of: d.debtorCount }),
        empty: c.t('nothingOwed'),
        rows: d.debtors.map((x) => ({
          name: x.name,
          shown: c.money(x.total),
          weight: x.total,
          note: dec(x.overdue).gt(0) && x.oldest ? c.t('overdueOldest', { amount: c.money(x.overdue), age: c.t(`due_${x.oldest}`) }) : undefined,
          to: customerTo(c, x.customerId, to),
        })),
      },
    ),
  };
}

const SEVERITY: Record<string, 'ok' | 'warn' | 'bad'> = { LOW: 'ok', MEDIUM: 'warn', HIGH: 'bad', CRITICAL: 'bad' };

export async function complaints(c: Ctx): Promise<Dash> {
  interface Ticket {
    ticketNo: string;
    customerName: string;
    category: string;
    severity: string;
    status: string;
    createdAt: string;
    slaDueAt?: string | null;
    overdue?: boolean;
    assigneeUserId?: string | null;
  }
  const [list, trends] = await Promise.all([
    c.get<Items<Ticket>>('/complaints', { open: 'true', limit: 500 }),
    c.read<{ avgResolutionHours: number | string | null; avgRating: number | string | null }>(
      '/crm/complaints/trends',
      undefined,
      c.can('customer.complaint.resolve'),
    ),
  ]);
  const all = list.items;
  const late = all.filter((x) => x.overdue).length;
  const serious = all.filter((x) => x.severity === 'HIGH' || x.severity === 'CRITICAL').length;
  const capped = all.length === 500;
  const tr = trends?.data;
  const hours = tr?.avgResolutionHours;
  const resolved = hours !== null && hours !== undefined;
  const to = '/complaints';
  const waited = (x: Ticket) => Math.max(0, Math.floor((c.now - Date.parse(x.createdAt)) / 86_400_000));
  return {
    tiles: tiles(
      c.tile('openTickets', `${all.length}${capped ? '+' : ''}`, { note: c.t(capped ? 'newest500' : 'notResolved'), to }),
      c.tile('late', late, { tone: late ? 'bad' : 'ok', to }),
      c.tile('serious', serious, { tone: serious ? 'warn' : undefined, to }),
      trends &&
        c.tile('avgResolve', resolved ? c.t('hoursN', { n: dec(hours).toFixed(0) }) : null, {
          note: !tr
            ? c.t('noLoad')
            : !resolved
              ? c.t('noneResolved')
              : tr.avgRating === null
                ? c.t('openedToResolved')
                : c.t('avgRating', { n: dec(tr.avgRating).toFixed(1) }),
        }),
    ),
    cards: cards(
      { title: c.t('about'), sub: c.t('openOnly'), empty: c.t('noTicket'), rows: c.counts(m.countBy(all, (x) => c.code(x.category)), to) },
      {
        title: c.t('howSerious'),
        sub: c.t('openOnly'),
        empty: c.t('noTicket'),
        rows: m.countBy(all, (x) => x.severity).map((r) => ({
          name: c.code(r.name),
          shown: String(r.total),
          weight: r.total,
          tone: SEVERITY[r.name],
          to,
        })),
      },
      c.todo('needsAttention', [
        { label: 'unassigned', count: all.filter((x) => !x.assigneeUserId).length, to },
        { label: 'lateTickets', count: late, tone: 'bad', to },
        { label: 'withSupplier', count: all.filter((x) => x.status === 'ESCALATED_SUPPLIER').length, to },
      ]),
      {
        title: c.t('waiting'),
        sub: c.t('lateFirst'),
        empty: c.t('noTicket'),
        to,
        // late ones first, then the longest waiting
        rows: [...all]
          .sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.createdAt.localeCompare(b.createdAt))
          .slice(0, 8)
          .map((x) => ({
            name: `${x.ticketNo} · ${x.customerName}`,
            shown: c.t('daysN', { n: waited(x) }),
            weight: Math.max(1, waited(x)),
            note: x.overdue && x.slaDueAt ? c.t('lateDue', { date: shortDate(x.slaDueAt.slice(0, 10)) }) : undefined,
            tone: x.overdue ? ('bad' as const) : undefined,
            to,
          })),
      },
      trends?.error ? c.card('averages', trends, () => []) : null,
    ),
  };
}

export async function engagement(c: Ctx): Promise<Dash> {
  type Purpose = Parameters<typeof m.consentModel>[1][number];
  type Event = Parameters<typeof m.eventModel>[0][number];
  const [tiers, purposes, events, coverage, messages] = await Promise.all([
    c.get<Items<unknown>>('/crm/loyalty/tiers'),
    c.get<Items<Purpose>>('/crm/consent/purposes'),
    c.get<Items<Event>>('/crm/events', { from: c.today }),
    c.read<NonNullable<Parameters<typeof m.consentModel>[0]>>('/crm/consent/coverage', undefined, c.can('privacy.consent.manage')),
    c.read<{ items: { status: string }[]; providerConfigured?: boolean }>('/crm/messages', { limit: 200 }, c.can('crm.greeting.manage')),
  ]);
  const consent = m.consentModel(coverage?.data, purposes.items);
  const calendar = m.eventModel(events.items, c.today);
  const sent = messages?.data?.items;
  const offers = consent.purposes.find((p) => p.code === 'PROMOTIONAL');
  const to = '/crm/engagement';
  return {
    tiles: tiles(
      coverage &&
        c.tile('agreedOffers', coverage.data && (offers?.granted ?? 0), {
          note: coverage.data ? c.t('ofActive', { n: consent.customers }) : c.t('noLoad'),
          to,
        }),
      c.tile('tiers', tiers.items.length, { to }),
      c.tile('eventsSoon', calendar.soon, { note: c.t('next30'), to }),
      messages &&
        c.tile('msgWaiting', sent && sent.filter((x) => x.status === 'QUEUED').length, {
          note: !sent ? c.t('noLoad') : c.t(messages.data!.providerConfigured ? 'queued' : 'noProvider'),
          to,
        }),
    ),
    cards: cards(
      c.card(
        'whoAgreed',
        coverage,
        () =>
          consent.purposes.map((p) => ({
            name: p.name,
            shown: `${p.granted} · ${p.pct}%`,
            weight: p.granted,
            note: c.code(p.channel),
            to,
          })),
        { empty: 'noConsent', to },
      ),
      c.todo('needsAttention', [
        { label: 'noWording', count: consent.noWording, tone: 'bad', to },
        { label: 'draftWording', count: consent.draftWording, to },
        messages && { label: 'msgFailed', count: sent && sent.filter((x) => x.status === 'FAILED').length, tone: 'bad', to },
      ]),
      {
        title: c.t('comingUp'),
        empty: c.t('noEvent'),
        to,
        rows: calendar.next.map((e) => ({
          name: e.title,
          shown: e.inDays === 0 ? c.t('today') : c.t('daysN', { n: e.inDays }),
          weight: Math.max(1, e.inDays),
          note: `${shortDate(e.startDate)} · ${c.code(e.kind)}`,
          to,
        })),
      },
      c.card('messages', messages, (x) => c.counts(m.countBy(x.items, (y) => c.code(y.status)), to), {
        sub: sent?.length === 200 ? c.t('newestN', { n: 200 }) : undefined,
        empty: 'noMessage',
      }),
    ),
  };
}

export async function territories(c: Ctx): Promise<Dash> {
  interface Village {
    status: string;
    territoryId?: string | null;
    district?: string | null;
  }
  interface Territory {
    name: string;
    status: string;
    assignees?: unknown[];
    villageCount?: number | string;
    customerCount?: number | string;
  }
  const [villages, terr, customers, dues] = await Promise.all([
    c.get<Items<Village>>('/villages', { limit: 5000 }),
    c.get<Items<Territory>>('/territories'),
    c.read<Items<{ status: string; villageId?: string | null; village?: string | null }>>('/customers', { limit: 500 }),
    c.read<{ rows: { label: string | null; outstanding: string }[] }>(
      '/reports/collections/efficiency',
      { groupBy: 'village', limit: 1000 },
      c.can('reports.receivables'),
    ),
  ]);
  const v = villages.items.filter((x) => x.status === 'ACTIVE');
  const t = terr.items.filter((x) => x.status === 'ACTIVE');
  const staffed = t.filter((x) => x.assignees?.length).length;
  const unassigned = v.filter((x) => !x.territoryId).length;
  const act = customers?.data?.items.filter((x) => x.status === 'ACTIVE');
  const linked = act?.filter((x) => x.villageId);
  const unlinked = act && linked ? act.length - linked.length : undefined;
  const capped = customers?.data?.items.length === 500;
  const owed = dues?.data ? m.villageModel(dues.data, c.t('unknown')) : null;
  const to = '/crm/villages';
  return {
    tiles: tiles(
      c.tile('villages', v.length, { to }),
      c.tile('inNoTerritory', unassigned, { tone: unassigned ? 'warn' : 'ok', to }),
      c.tile('staffed', `${staffed} / ${t.length}`, { note: c.t('withoutOfficer', { n: t.length - staffed }), to }),
      c.tile('activeCustomers', act && `${act.length}${capped ? '+' : ''}`, {
        note: !act ? c.t('noLoad') : capped ? c.t('countedFirstN', { n: 500 }) : c.t('unlinkedN', { n: unlinked }),
        to: '/customers',
      }),
    ),
    cards: cards(
      c.todo('toSetUp', [
        { label: 'villagesNoTerritory', count: unassigned, to },
        { label: 'terrNoOfficer', count: t.length - staffed, tone: 'bad', to },
        { label: 'terrNoVillage', count: t.filter((x) => !Number(x.villageCount)).length, to },
        { label: 'custNoVillage', count: unlinked, to: '/customers' },
      ]),
      c.card('whereCustomers', customers, () => c.counts(m.countBy(linked!, (x) => x.village || c.t('unknown')), '/customers'), {
        empty: 'noLinked',
      }),
      {
        title: c.t('custByTerritory'),
        empty: c.t('noTerritoryCustomer'),
        rows: t
          .filter((x) => Number(x.customerCount) > 0)
          .sort((a, b) => Number(b.customerCount) - Number(a.customerCount))
          .slice(0, 8)
          .map((x) => ({
            name: x.name,
            shown: String(x.customerCount),
            weight: Number(x.customerCount),
            note: c.t('villagesN', { n: Number(x.villageCount || 0) }),
            to,
          })),
      },
      c.card('villageMoney', dues, () => c.amounts(owed!.villages, '/collections'), {
        sub: owed?.omitted ? c.t('moreVillages', { n: owed.omitted }) : undefined,
        empty: 'nothingPastDue',
      }),
      { title: c.t('byDistrict'), empty: c.t('noVillageYet'), rows: c.counts(m.countBy(v, (x) => x.district || c.t('unknown')), to) },
    ),
  };
}

export async function customerTools(c: Ctx): Promise<Dash> {
  interface Group {
    name: string;
    kind: string;
    status: string;
    memberCount?: number | string;
  }
  const [duplicates, merges, segments, groups, jobs] = await Promise.all([
    c.read<Items<unknown>>('/customers/duplicates'),
    c.read<Items<{ status: string; mergedAt: string }>>('/customers/merges', undefined, c.can('customer.merge')),
    c.read<Items<{ status: string }>>('/customer-segments', undefined, c.can('customer.segment')),
    c.read<Items<Group>>('/customer-groups'),
    c.read<Items<{ status: string }>>('/customers/import-jobs', undefined, c.can('customer.import')),
  ]);
  const live = groups?.data?.items.filter((g) => g.status === 'ACTIVE');
  const dup = duplicates?.data?.items.length;
  const notApplied = jobs?.data?.items.filter((j) => j.status !== 'COMMITTED').length;
  const to = '/crm/tools';
  return {
    tiles: tiles(
      c.tile('possibleDup', dup, { tone: dup ? 'warn' : 'ok', to }),
      c.tile('activeGroups', live?.length, {
        note: c.t('membersN', { n: (live ?? []).reduce((n, g) => n + Number(g.memberCount ?? 0), 0) }),
        to,
      }),
      segments && c.tile('segments', segments.data?.items.filter((s) => s.status === 'ACTIVE').length, { to }),
      jobs &&
        c.tile('custImports', jobs.data?.items.length, { note: notApplied === undefined ? c.t('noLoad') : c.t('notAppliedN', { n: notApplied }), to }),
    ),
    cards: cards(
      c.todo('needsAttention', [
        { label: 'possibleDup', count: dup, to },
        { label: 'emptyGroups', count: live?.filter((g) => !Number(g.memberCount)).length, to },
        merges && {
          label: 'undoable',
          count: merges.data?.items.filter((x) => x.status === 'MERGED' && m.since(x.mergedAt, c.now, 7)).length,
          to,
        },
        jobs && { label: 'importsNotApplied', count: notApplied, to },
      ]),
      c.card(
        'largestGroups',
        groups,
        () => c.counts(m.largest(live!.map((g) => ({ name: g.name, total: Number(g.memberCount ?? 0) }))), to),
        { empty: 'noMember' },
      ),
      c.card('groupsByType', groups, () => c.counts(m.countBy(live!, (g) => c.code(g.kind)), to), { empty: 'noGroup' }),
    ),
  };
}
