// Settings, Configuration, My account, Users, Roles, Audit trail and the Security centre (web: setup-, admin-, security-dashboard.js).
import { humanCode } from '@/format';
import { shortDate } from '../hr/logic';
import { allPages, cards, tiles, type Ctx, type Items } from './ctx';
import * as m from './models';
import type { Dash } from './types';

const AREAS = ['ai', 'crm', 'hr', 'org', 'pos', 'comms'];
const areaName = (c: Ctx, a: string) => (AREAS.includes(a) ? c.t(`area_${a}`) : c.code(a));

export async function settings(c: Ctx): Promise<Dash> {
  interface Branch {
    id: string;
    name: string;
    status: string;
  }
  interface Warehouse {
    branchId: string;
    status: string;
    kind: string;
  }
  type List<T> = Items<T> | T[];
  const rows = <T>(p: { data?: List<T> } | null): T[] | undefined =>
    p?.data === undefined ? undefined : Array.isArray(p.data) ? p.data : p.data.items;
  const [branches, warehouses, licences, years, modes, company] = await Promise.all([
    c.read<List<Branch>>('/branches'),
    c.read<List<Warehouse>>('/warehouses'),
    c.read<List<m.LicenceRow>>('/licences'),
    c.read<List<{ status: string; label: string }>>('/financial-years'),
    c.read<List<{ code: string; enabled: boolean }>>('/settings/payment-modes'),
    c.read<Record<string, unknown>>('/settings/company', undefined, c.can('org.company.manage')),
  ]);
  const open = rows(branches)?.filter((b) => b.status === 'ACTIVE');
  const stores = rows(warehouses)?.filter((w) => w.status === 'ACTIVE');
  const lic = rows(licences) ? m.licenceModel(rows(licences)!) : null;
  const yrs = rows(years);
  const openYear = yrs ? (yrs.find((y) => y.status === 'OPEN')?.label ?? '') : null;
  const names = new Map((open ?? []).map((b) => [b.id, b.name]));
  const noStore = open && stores ? open.filter((b) => !stores.some((w) => w.branchId === b.id)).length : undefined;
  const missing = company?.data
    ? ['gstin', 'pan', 'stateCode', 'address', 'contactPhone', 'contactEmail'].filter((k) => !company.data![k])
    : undefined;
  return {
    tiles: tiles(
      c.tile('branches', open?.length, { note: c.t('activeNote'), to: '/setup-branches' }),
      c.tile('warehouses', stores?.length, { note: c.t('activeNote'), to: '/setup-warehouses' }),
      c.tile('licencesTile', lic?.total, {
        note: lic ? c.t('expiredSoon', { e: lic.expired, s: lic.expiring }) : c.t('noLoad'),
        tone: lic && (lic.expired || lic.expiring) ? 'warn' : undefined,
        to: '/licences',
      }),
      c.tile('finYear', openYear, {
        note: c.t(openYear === '' ? 'noYearOpen' : openYear === null ? 'noLoad' : 'openNow'),
        tone: openYear === '' ? 'bad' : undefined,
        to: '/setup-years',
      }),
    ),
    cards: cards(
      c.todo('needsAttention', [
        { label: 'licencesExpired', count: lic?.expired, tone: 'bad', to: '/licences' },
        { label: 'licencesExpiring', count: lic?.expiring, to: '/licences' },
        { label: 'branchNoStore', count: noStore, to: '/setup-warehouses' },
        company && { label: 'companyMissing', count: missing?.length, to: '/settings' },
      ]),
      missing && missing.length > 0
        ? {
            title: c.t('companyFill'),
            sub: c.t('usedOnBills'),
            rows: missing.map((k) => ({ name: c.t(`co_${k}`), shown: c.t('missing'), tone: 'warn' as const, to: '/settings' })),
          }
        : null,
      c.card('payModes', modes, () => rows(modes)!.map((x) => ({
        name: c.code(x.code),
        shown: c.t(x.enabled ? 'on' : 'off'),
        tone: x.enabled ? ('ok' as const) : ('warn' as const),
        to: '/settings',
      })), { empty: 'noModes' }),
      c.card('storesByType', warehouses, () => c.counts(m.countBy(stores!, (w) => c.code(w.kind)), '/setup-warehouses'), { empty: 'noStore' }),
      c.card(
        'storesByBranch',
        warehouses,
        () => c.counts(m.countBy(stores!.filter((w) => names.has(w.branchId)), (w) => names.get(w.branchId)!), '/setup-warehouses'),
        { empty: 'noStore' },
      ),
    ),
  };
}

export async function configuration(c: Ctx): Promise<Dash> {
  interface Field {
    visible: boolean;
    required: boolean;
    locked?: boolean;
    labels?: Record<string, unknown>;
  }
  const [list, menu] = await Promise.all([
    c.get<Items<{ screen: string }>>('/config/fields'),
    c.get<Items<{ labels?: Record<string, unknown> }>>('/config/menu'),
  ]);
  const screens = await Promise.all(
    list.items.map((s) => c.get<{ screen: string; fields?: Field[] }>(`/config/fields/${s.screen}`)),
  );
  const named = (x?: Record<string, unknown>) => Object.keys(x ?? {}).length > 0;
  const per = screens.map((s) => {
    const f = s.fields ?? [];
    return {
      name: humanCode(s.screen),
      fields: f.length,
      hidden: f.filter((x) => !x.visible).length,
      required: f.filter((x) => x.required && !x.locked).length,
      renamed: f.filter((x) => named(x.labels)).length,
    };
  });
  type Key = 'fields' | 'hidden' | 'required' | 'renamed';
  const sum = (k: Key) => per.reduce((n, r) => n + r[k], 0);
  const to = '/configuration';
  const card = (title: string, k: Key, empty: string) => ({
    title: c.t(title),
    empty: c.t(empty),
    rows: sum(k) ? per.map((r) => ({ name: r.name, shown: String(r[k]), weight: r[k], to })) : [],
  });
  return {
    tiles: tiles(
      c.tile('fields', sum('fields'), { note: c.t('onForms', { n: per.length }), to }),
      c.tile('hidden', sum('hidden'), { tone: sum('hidden') ? 'warn' : 'ok', to }),
      c.tile('madeRequired', sum('required'), { to }),
      c.tile('menuRenamed', menu.items.filter((x) => named(x.labels)).length, { note: c.t('ofEntries', { n: menu.items.length }), to }),
    ),
    cards: cards(
      card('fieldsPerForm', 'fields', 'noForm'),
      card('hiddenPerForm', 'hidden', 'noHidden'),
      card('requiredAdded', 'required', 'noRequired'),
      card('renamedPerForm', 'renamed', 'noRenamed'),
    ),
  };
}

export async function account(c: Ctx): Promise<Dash> {
  interface Session {
    lastAccessAt: string;
    browser?: string | null;
    location?: string | null;
  }
  interface Device {
    name: string;
    status: string;
    lastSeenAt?: string | null;
    registeredAt: string;
  }
  const [sessions, devices] = await Promise.all([c.read<Items<Session>>('/auth/sessions'), c.read<Items<Device>>('/devices')]);
  const s = sessions?.data?.items;
  const d = devices?.data?.items;
  const registered = d?.filter((x) => x.status === 'REGISTERED');
  const old = s?.filter((x) => !m.since(x.lastAccessAt, c.now, 7)).length;
  return {
    tiles: tiles(
      c.tile('sessions', s?.length, {
        note: s ? c.t('usedDay', { n: s.filter((x) => m.since(x.lastAccessAt, c.now, 1)).length }) : c.t('noLoad'),
        to: '/account',
      }),
      c.tile('staleSessions', old, { tone: old ? 'warn' : 'ok', to: '/account' }),
      c.tile('myDevices', registered?.length, { to: '/devices' }),
      c.tile('revokedDevices', d && registered && d.length - registered.length, { to: '/devices' }),
    ),
    cards: cards(
      c.todo('needsAttention', [
        { label: 'staleSessions', count: old, to: '/account' },
        { label: 'neverSeen', count: registered?.filter((x) => !x.lastSeenAt).length, to: '/devices' },
      ]),
      c.card(
        'registeredDevices',
        devices,
        () => registered!.map((x) => ({ name: x.name, shown: shortDate(x.registeredAt.slice(0, 10)), to: '/devices' })),
        { empty: 'noDevice' },
      ),
      c.card('byBrowser', sessions, () => c.counts(m.countBy(s!, (x) => x.browser || c.t('unknown')), '/account'), { empty: 'noSession' }),
      c.card('byPlace', sessions, () => c.counts(m.countBy(s!, (x) => x.location || c.t('unknown')), '/account'), { empty: 'noSession' }),
    ),
  };
}

interface User {
  id: string;
  fullName?: string | null;
  username?: string | null;
  email?: string | null;
  status: string;
  createdAt: string;
  allBranches?: boolean;
  roleIds?: string[];
  branchIds?: string[];
}
interface Role {
  id: string;
  name: string;
  systemKey?: string | null;
  isSystem?: boolean;
  assignedUsers?: number;
  permissions?: unknown[];
  limits?: Record<string, unknown>;
}

export async function users(c: Ctx): Promise<Dash> {
  const [all, roles, branches] = await Promise.all([
    allPages<User>(c, '/users', {}, 10),
    c.get<Items<Role>>('/roles'),
    c.read<Items<{ id: string; name: string }>>('/branches'),
  ]);
  const list = all.items;
  const more = all.capped ? '+' : '';
  const live = list.filter((u) => u.status !== 'DEACTIVATED');
  const is = (s: string) => list.filter((u) => u.status === s).length;
  const roleName = new Map(roles.items.map((r) => [r.id, r.name]));
  const branchName = new Map((branches?.data?.items ?? []).map((b) => [b.id, b.name]));
  const flat = (ids: (u: User) => string[], names: Map<string, string>) =>
    m.countBy(live.flatMap((u) => ids(u).filter((id) => names.has(id))), (id) => names.get(id)!);
  const invited = is('PENDING_INVITE');
  const to = '/users';
  return {
    tiles: tiles(
      c.tile('activeUsers', `${is('ACTIVE')}${more}`, { note: c.t('loginsAll', { n: list.length }), to }),
      c.tile('invitePending', invited, { tone: invited ? 'warn' : 'ok', to }),
      c.tile('deactivated', is('DEACTIVATED'), { to }),
      c.tile('added30', list.filter((u) => m.since(u.createdAt, c.now, 30)).length, {
        note: c.t('allBranchesN', { n: live.filter((u) => u.allBranches).length }),
        to,
      }),
    ),
    cards: cards(
      c.todo('needsAttention', [
        { label: 'invitesOpen', count: invited, to },
        { label: 'noRole', count: live.filter((u) => !u.roleIds?.length).length, tone: 'bad', to },
        { label: 'userNoBranch', count: live.filter((u) => !u.allBranches && !u.branchIds?.length).length, to },
        { label: 'noEmail', count: live.filter((u) => !u.email).length, to },
      ]),
      { title: c.t('usersByRole'), sub: c.t('activeInvited'), empty: c.t('noUserRole'), rows: c.counts(flat((u) => u.roleIds ?? [], roleName), to) },
      c.card('usersByBranch', branches, () => c.counts(flat((u) => (u.allBranches ? [] : (u.branchIds ?? [])), branchName), to), {
        sub: c.t('limitedBranches'),
        empty: 'noUserBranch',
      }),
    ),
  };
}

export async function roles(c: Ctx): Promise<Dash> {
  const [r, p] = await Promise.all([
    c.get<Items<Role>>('/roles'),
    c.get<Items<{ module: string; enabled?: boolean }>>('/permissions'),
  ]);
  const used = p.items.filter((x) => x.enabled !== false);
  const off = p.items.length - used.length;
  const unused = r.items.filter((x) => !x.assignedUsers).length;
  const by = (value: (x: Role) => number) => m.largest(r.items.map((x) => ({ name: x.name, total: value(x) })));
  const to = '/roles';
  return {
    tiles: tiles(
      c.tile('roles', r.items.length, { note: c.t('customN', { n: r.items.filter((x) => !x.isSystem).length }), to }),
      c.tile('rolesUnused', unused, { tone: unused ? 'warn' : 'ok', to }),
      c.tile('permissions', used.length, { note: off ? c.t('offByPlan', { n: off }) : c.t('openToYou'), to }),
      c.tile('rolesLimits', r.items.filter((x) => Object.keys(x.limits ?? {}).length).length, { to }),
    ),
    cards: cards(
      { title: c.t('usersByRole'), empty: c.t('noUserRole'), rows: c.counts(by((x) => x.assignedUsers ?? 0), to) },
      { title: c.t('permByArea'), empty: c.t('noPerm'), rows: c.counts(m.countBy(used, (x) => areaName(c, x.module)), to) },
      { title: c.t('permByRole'), empty: c.t('noPerm'), rows: c.counts(by((x) => x.permissions?.length ?? 0), to) },
    ),
  };
}

interface Audit {
  at: string;
  action: string;
  outcome: string;
  actorId?: string | null;
  actorName?: string | null;
}

export async function audit(c: Ctx): Promise<Dash> {
  const { items, capped } = await allPages<Audit>(c, '/audit', { from: new Date(m.windowStart(c.now)).toISOString() }, 10);
  const start = m.windowStart(c.now);
  const list = items.filter((e) => Date.parse(e.at) >= start);
  const bad = list.filter((e) => e.outcome !== 'SUCCESS');
  const more = capped ? '+' : '';
  const note = c.t(capped ? 'newestEvents' : 'last7days');
  // days of the phone's own calendar, oldest first
  const days = Array.from({ length: 7 }, (_, i) => new Date(c.now - (6 - i) * 86_400_000));
  const perDay = days.map((d) => ({
    day: d,
    total: list.filter((e) => new Date(e.at).toDateString() === d.toDateString()).length,
  }));
  const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const to = '/audit';
  return {
    tiles: tiles(
      c.tile('events', `${list.length}${more}`, { note, to }),
      c.tile('failedRefused', `${bad.length}${more}`, { note, tone: bad.length ? 'warn' : 'ok', to }),
      c.tile('peopleActive', new Set(list.flatMap((e) => (e.actorId ? [e.actorId] : []))).size, { note, to }),
      c.tile('busiestDay', Math.max(...perDay.map((d) => d.total)), { note: c.t('inOneDay'), to }),
    ),
    cards: cards(
      {
        title: c.t('eventsPerDay'),
        sub: c.t('last7days'),
        rows: perDay.map((d) => ({ name: shortDate(local(d.day)), shown: String(d.total), weight: d.total })),
      },
      { title: c.t('failedActions'), empty: c.t('nothingFailed'), rows: c.counts(m.countBy(bad, (e) => e.action), to) },
      {
        title: c.t('byArea'),
        empty: c.t('noEvents'),
        rows: c.counts(m.countBy(list, (e) => areaName(c, String(e.action).split('.')[0] ?? e.action)), to),
      },
      {
        title: c.t('mostActive'),
        empty: c.t('noEvents'),
        rows: c.counts(
          m.countBy(list, (e) => e.actorName || (e.actorId ? c.t('userShort', { id: e.actorId.slice(0, 8) }) : c.t('system'))),
          to,
        ),
      },
    ),
  };
}

export async function security(c: Ctx): Promise<Dash> {
  interface Event {
    type: string;
    at: string;
    userId?: string | null;
  }
  const [events, incidents, policy, people, roleList] = await Promise.all([
    c.get<Items<Event>>('/security/events', { limit: 200 }),
    c.get<Items<{ status: string; severity: string }>>('/security/incidents'),
    c.get<{ mfaRequiredRoles: string[] }>('/settings/security'),
    c.attempt(c.can('identity.user.manage'), () => allPages<User>(c, '/users', {}, 10)),
    c.read<Items<Role>>('/roles', undefined, c.can('identity.role.manage')),
  ]);
  const s = m.signInModel(events.items, c.now);
  const open = incidents.items.filter((i) => i.status === 'OPEN' || i.status === 'INVESTIGATING');
  const serious = open.filter((i) => i.severity === 'HIGH' || i.severity === 'CRITICAL').length;
  const u = people?.data?.items;
  const is = (x: string) => u?.filter((y) => y.status === x).length;
  const names = new Map((u ?? []).map((x) => [x.id, x.fullName || x.username || x.id.slice(0, 8)]));
  const more = s.capped ? '+' : '';
  const note = c.t(s.capped ? 'newestEvents' : 'last7days');
  const to = '/security';
  return {
    tiles: tiles(
      people &&
        c.tile('activeLogins', u && `${is('ACTIVE')}${people.data!.capped ? '+' : ''}`, {
          note: u ? c.t('invitedDeact', { n: is('PENDING_INVITE'), d: is('DEACTIVATED') }) : c.t('noLoad'),
          to: '/users',
        }),
      c.tile('signIns', `${s.signIns}${more}`, { note, to }),
      c.tile('failedSignIns', `${s.failed}${s.failed ? more : ''}`, { note, tone: s.failed ? 'warn' : 'ok', to }),
      c.tile('openIncidents', open.length, { note: c.t('highCritical', { n: serious }), tone: open.length ? 'bad' : 'ok', to }),
    ),
    cards: cards(
      c.todo('needsAttention', [
        { label: 'incidentsUnresolved', count: open.length, tone: 'bad', to },
        { label: 'locked', count: s.locked, tone: 'bad', to },
        { label: 'refused', count: s.refused, to },
        people && { label: 'invitesOpen', count: is('PENDING_INVITE'), to: '/users' },
      ]),
      { title: c.t('whatHappened'), sub: c.t('last7days'), empty: c.t('noEvents'), rows: c.counts(s.byType, to, c.code) },
      c.card('loginsByRole', roleList, (d) =>
        d.items
          .filter((r) => (r.assignedUsers ?? 0) > 0)
          .sort((a, b) => b.assignedUsers! - a.assignedUsers!)
          .map((r) => ({
            name: r.name,
            shown: String(r.assignedUsers),
            weight: r.assignedUsers,
            note: c.t(policy.mfaRequiredRoles.includes(String(r.systemKey)) ? 'twoStepReq' : 'twoStepNot'),
            to: '/roles',
          })),
        { sub: c.t('twoStepRoles', { n: policy.mfaRequiredRoles.length }), empty: 'noRoleLogin' },
      ),
      {
        title: c.t('whoFailed'),
        sub: c.t('last7days'),
        empty: c.t('noFailed'),
        rows: c.counts(s.failedBy, to, (id) => names.get(id) ?? c.t('userShort', { id: id.slice(0, 8) })),
      },
      open.length > 0 && {
        title: c.t('incidentsBySeverity'),
        rows: c.counts(m.countBy(open, (i) => c.code(i.severity)), to),
      },
      people?.error ? c.card('logins', people, () => []) : null,
    ),
  };
}
