// The board view of Invoices: five cards (this month against last month), one filter bar and a paged table. The plain list is the other view.
import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import type { ApiClient } from '@/api/client';
import { ApiError, errorMessage } from '@/api/errors';
import { formatINR } from '@/money';
import { Button } from '@/ui/Button';
import { Card, Chips, Field, kit } from '@/ui/kit';
import { colors, surface } from '@/ui/theme';
import { todayIST } from '../collections/receipt';
import { shortDate } from '../hr/logic';
import { rangeProblem } from '../lists/list-filter';
import { key2, PERM2 } from './api-more';
import {
  BOARD_CAP,
  BOARD_PAGE,
  boardCsv,
  change,
  figures,
  matching,
  monthWindows,
  noFilter,
  ordered,
  paidWords,
  payState,
  type BoardRow,
  type SortKey,
} from './invoice-board';

/** Every invoice of a period, in pages of 500 up to the cap. */
export async function fetchPeriod(c: ApiClient, range: { from: string; to: string }, signal?: AbortSignal) {
  const items: BoardRow[] = [];
  for (let offset = 0; offset < BOARD_CAP; offset += BOARD_PAGE) {
    const r = await c.get<{ items: BoardRow[] }>('/sales/invoices', {
      query: { ...range, limit: BOARD_PAGE, offset },
      signal,
    });
    items.push(...r.items);
    if (r.items.length < BOARD_PAGE) return { items, capped: false };
  }
  return { items, capped: true };
}

const STATUSES = ['FINALIZED', 'CANCELLED', 'DRAFT'];
const MODES = ['CASH', 'UPI_MANUAL', 'CARD_SLIP', 'CREDIT', 'MIXED'];
const SIZES = [10, 25, 50, 100];

export default function InvoiceBoard({ onOpen }: { onOpen: (bill: BoardRow) => void }) {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const can = (p: string) => me?.permissions === undefined || me.permissions.includes(p);
  const userId = me?.userId ?? '';
  const today = todayIST();
  const windows = monthWindows(today);
  const walkIn = t('invoices.walkIn');

  const [filter, setFilter] = useState(noFilter);
  const [from, setFrom] = useState(windows.now.from);
  const [to, setTo] = useState(today);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: '', dir: 1 });
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);

  const problem = rangeProblem(from, to) ?? (!from.trim() || !to.trim() ? 'format' : to.trim() > today ? 'future' : null);
  const period = (range: { from: string; to: string }, enabled = true) => ({
    queryKey: key2(userId, `board:${range.from}:${range.to}`),
    queryFn: ({ signal }: { signal: AbortSignal }) => fetchPeriod(client!, range, signal),
    enabled: enabled && client !== null && me !== null,
    retry: (n: number, e: unknown) => e instanceof ApiError && e.code === 'NETWORK' && n < 1,
  });
  const month = useQuery(period(windows.now));
  const before = useQuery(period(windows.before));
  const chosen = useQuery(period({ from: from.trim(), to: to.trim() }, problem === null));
  const branches = useQuery({
    queryKey: ['pos2', userId, 'board-branches'],
    queryFn: ({ signal }) => client!.get<{ items: { id: string; name: string }[] }>('/branches', { signal }),
    enabled: client !== null && me !== null && can('org.config.view'),
    staleTime: 5 * 60_000,
  });
  const branchName = (id?: string) => branches.data?.items?.find((b) => b.id === id)?.name;

  const change_ = (next: Partial<typeof filter>) => {
    setFilter((f) => ({ ...f, ...next }));
    setPage(0);
  };
  /** A card shows this month and narrows the list to what it counts. */
  const pick = (next: Partial<typeof filter>) => {
    setFilter({ ...noFilter(), ...next });
    setFrom(windows.now.from);
    setTo(today);
    setPage(0);
  };
  const reset = () => {
    pick({});
    setSort({ key: '', dir: 1 });
  };

  const now = month.data && figures(month.data.items);
  const then = before.data && figures(before.data.items);
  const trend = (a?: string | number, b?: string | number) => {
    const c = a === undefined || b === undefined || month.data?.capped || before.data?.capped ? null : change(a, b);
    if (c === null) return t('wp55.board.thisMonth');
    if (c === '0') return t('wp55.board.same');
    const down = c.startsWith('-');
    return t(down ? 'wp55.board.down' : 'wp55.board.up', { pct: c.replace('-', '') });
  };
  const cards = [
    { id: 'bills', value: now && String(now.bills), note: trend(now?.bills, then?.bills), filter: { status: 'FINALIZED' } },
    { id: 'amount', value: now && formatINR(now.amount), note: trend(now?.amount, then?.amount), filter: { status: 'FINALIZED' } },
    { id: 'paid', value: now && String(now.paid), note: trend(now?.paid, then?.paid), filter: { pay: 'PAID' } },
    { id: 'credit', value: now && String(now.credit), note: trend(now?.credit, then?.credit), filter: { pay: 'ANY_CREDIT' } },
    { id: 'cancelled', value: now && String(now.cancelled), note: trend(now?.cancelled, then?.cancelled), filter: { status: 'CANCELLED' } },
  ];

  const all = problem ? [] : ordered(matching(chosen.data?.items ?? [], filter, walkIn), sort.key, sort.dir, walkIn);
  const pages = Math.max(1, Math.ceil(all.length / size));
  const at = Math.min(page, pages - 1);
  const shown = all.slice(at * size, at * size + size);
  const words = (i: BoardRow) =>
    paidWords(i)
      .map((w) => t(`wp55.board.way.${w}`, { defaultValue: w }))
      .join(' + ');
  const statusName = (v: string) => t(`wp55.board.status.${v}`, { defaultValue: v });

  const share = () =>
    Share.share({
      title: t('wp55.board.file'),
      message: boardCsv(
        ['Number', 'Date', 'Customer', 'Branch', 'Total', 'Credit', 'Method', 'Status'],
        all.map((i) => [
          i.number,
          i.invoiceDate,
          i.customerName ?? walkIn,
          branchName(i.branchId) ?? '',
          i.total,
          i.creditAmount,
          words(i),
          i.status,
        ]),
      ),
    });

  const error = chosen.error ?? month.error;
  const message = error ? errorMessage(error) : null;
  const any = (label: string) => ({ id: '' as string, label });

  return (
    <View style={s.gap}>
      {can(PERM2.pos) ? <Button label={t('wp55.board.newBill')} onPress={() => router.push('/pos')} /> : null}
      <View style={s.cards}>
        {cards.map((c) => (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            accessibilityLabel={`${t(`wp55.board.card.${c.id}`)}: ${c.value ?? '—'}`}
            onPress={() => pick(c.filter)}
            style={s.tile}
          >
            <Text style={kit.sub}>{t(`wp55.board.card.${c.id}`)}</Text>
            <Text style={s.figure}>{c.value ?? '—'}</Text>
            <Text style={kit.sub}>{c.note}</Text>
          </Pressable>
        ))}
      </View>

      <Card>
        <Field label={t('wp55.board.search')} value={filter.q} onChange={(q) => change_({ q })} />
        <Chips
          label={t('wp55.board.statusLabel')}
          options={[any(t('wp55.board.allStatus')), ...STATUSES.map((v) => ({ id: v, label: statusName(v) }))]}
          value={filter.status}
          onChange={(status) => change_({ status })}
        />
        <Chips
          label={t('wp55.board.payment')}
          options={[
            any(t('wp55.board.allPay')),
            ...['PAID', 'ANY_CREDIT', 'PART', 'CREDIT'].map((v) => ({ id: v, label: t(`wp55.board.pay.${v}`) })),
          ]}
          value={filter.pay}
          onChange={(pay) => change_({ pay })}
        />
        <Chips
          label={t('wp55.board.method')}
          options={[
            any(t('wp55.board.allMethods')),
            ...MODES.map((v) => ({
              id: v,
              label: t(`wp55.board.mode.${v}`),
            })),
          ]}
          value={filter.mode}
          onChange={(mode) => change_({ mode })}
        />
        <Field
          label={t('wp55.board.from')}
          value={from}
          onChange={(v) => (setFrom(v), setPage(0))}
          placeholder="YYYY-MM-DD"
        />
        <Field label={t('wp55.board.to')} value={to} onChange={(v) => (setTo(v), setPage(0))} placeholder="YYYY-MM-DD" />
        {problem ? <Text style={s.error}>{t(`wp55.board.bad.${problem}`)}</Text> : null}
        <Button kind="ghost" label={t('wp55.board.reset')} onPress={reset} />
      </Card>

      <Chips
        label={t('wp55.board.sort')}
        options={(['number', 'customer', 'date', 'total'] as const).map((k) => ({
          id: k,
          label: `${t(`wp55.board.col.${k}`)}${sort.key === k ? (sort.dir > 0 ? ' ▲' : ' ▼') : ''}`,
        }))}
        value={sort.key}
        onChange={(key) => setSort((x) => ({ key, dir: x.key === key ? (x.dir === 1 ? -1 : 1) : 1 }))}
      />
      {chosen.data?.capped ? <Text style={kit.sub}>{t('wp55.board.capped', { n: BOARD_CAP })}</Text> : null}
      {message ? (
        <>
          <Text style={s.error} accessibilityRole="alert">
            {t(message.key, { ...message.params, correlationId: message.params.correlationId ?? '-' })}
          </Text>
          <Button label={t('common.retry')} onPress={() => (void chosen.refetch(), void month.refetch())} />
        </>
      ) : null}
      {chosen.isPending && chosen.fetchStatus !== 'idle' ? <Text style={kit.sub}>{t('common.loading')}</Text> : null}
      {chosen.data && !problem && all.length === 0 ? (
        <Text style={kit.sub}>{t(chosen.data.items.length ? 'wp55.board.noMatch' : 'wp55.board.empty')}</Text>
      ) : null}
      {shown.map((i) => (
        <Pressable
          key={i.id}
          accessibilityRole="button"
          accessibilityLabel={t('wp55.board.open', { number: i.number })}
          onPress={() => onOpen(i)}
          style={s.row}
        >
          <View style={s.line}>
            <Text style={kit.name}>{i.number}</Text>
            <Text style={kit.name}>{formatINR(i.total)}</Text>
          </View>
          <Text style={kit.sub}>
            {[i.customerName ?? walkIn, branchName(i.branchId), shortDate(i.invoiceDate)].filter(Boolean).join(' · ')}
          </Text>
          <Text style={kit.sub}>
            {[
              statusName(i.status),
              i.status === 'CANCELLED' ? null : t(`wp55.board.pay.${payState(i)}`),
              words(i),
              payState(i) === 'PAID' ? null : t('wp55.board.creditOf', { amount: formatINR(i.creditAmount) }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </Pressable>
      ))}
      {chosen.data && !problem ? (
        <>
          <Text style={kit.sub}>
            {all.length
              ? t('wp55.board.showing', { from: at * size + 1, to: at * size + shown.length, n: all.length })
              : t('wp55.board.none')}
          </Text>
          <View style={kit.row}>
            <Button kind="ghost" label={t('wp55.board.prev')} disabled={at === 0} onPress={() => setPage(at - 1)} />
            <Text style={kit.sub}>{t('wp55.board.page', { n: at + 1, of: pages })}</Text>
            <Button kind="ghost" label={t('wp55.board.next')} disabled={at >= pages - 1} onPress={() => setPage(at + 1)} />
          </View>
          <Chips
            label={t('wp55.board.perPage')}
            options={SIZES.map((n) => ({ id: String(n), label: String(n) }))}
            value={String(size)}
            onChange={(v) => (setSize(Number(v)), setPage(0))}
          />
          {all.length ? <Button kind="ghost" label={t('wp55.board.share')} onPress={() => void share()} /> : null}
        </>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  gap: { gap: 10 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { ...surface.card, flexBasis: '47%', flexGrow: 1, padding: 12, gap: 4 },
  figure: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  row: { ...surface.card, padding: 14, gap: 4 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  error: { color: colors.danger },
});
