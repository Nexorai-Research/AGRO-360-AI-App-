import type { ApiClient } from '@/api/client';
import { formatINR } from '@/money';
import { humanCode } from '@/format';
import type { CardModel, Row, Target, Tile } from './types';

/** A part of a dashboard: read, failed, or `null` (the person may not read it, so it is not asked for). */
export type Part<T> = { data?: T; error?: unknown } | null;

export function makeCtx(args: {
  client: ApiClient;
  can: (p: string) => boolean;
  /** `wp55.<key>` */
  t: (key: string, params?: Record<string, unknown>) => string;
  today: string;
  now: number;
  signal?: AbortSignal;
}) {
  const { client, signal, t } = args;
  const get = <T>(path: string, query?: Record<string, string | number | undefined>) =>
    client.get<T>(path, query ? { query, signal } : { signal });
  const attempt = <T>(allowed: boolean, load: () => Promise<T>): Promise<Part<T>> =>
    allowed
      ? load().then(
          (data) => ({ data }),
          (error) => ({ error }),
        )
      : Promise.resolve(null);
  /** An attempt at one GET. */
  const read = <T>(path: string, query?: Record<string, string | number | undefined>, allowed = true) =>
    attempt<T>(allowed, () => get<T>(path, query));

  const money = (v: string | number) => formatINR(v);
  /** A server code as words. */
  const code = (v: string) => humanCode(v);

  /** A card made from one part: nothing for `null`, the error for a failed read. */
  function card<T>(
    title: string,
    part: Part<T>,
    rows: (d: T) => Row[],
    o: { sub?: string; empty?: string; to?: Target } = {},
  ): CardModel | null {
    if (!part) return null;
    const base = { title: t(title), sub: o.sub, to: o.to, empty: o.empty ? t(o.empty) : undefined };
    return part.data === undefined ? { ...base, rows: [], error: part.error } : { ...base, rows: rows(part.data) };
  }
  /** A to-do list: a count of 0 is fine, a count that could not be read shows "?". */
  function todo(
    title: string,
    items: ({ label: string; count: number | undefined | null; to: Target; tone?: 'warn' | 'bad' } | null | false)[],
  ): CardModel | null {
    const rows: Row[] = items.flatMap((i) =>
      i
        ? [
            {
              name: t(i.label),
              shown: i.count === undefined || i.count === null ? '?' : String(i.count),
              tone: i.count === 0 ? ('ok' as const) : i.count ? (i.tone ?? 'warn') : undefined,
              to: i.to,
            },
          ]
        : [],
    );
    return rows.length ? { title: t(title), rows } : null;
  }
  /** Bars of whole numbers. */
  const counts = (list: { name: string; total: number }[], to?: Target, name: (n: string) => string = (n) => n): Row[] =>
    list.map((r) => ({ name: name(r.name), shown: String(r.total), weight: r.total, to }));
  /** Bars of money. */
  const amounts = (list: { name: string; total: string }[], to?: Target): Row[] =>
    list.map((r) => ({ name: r.name, shown: money(r.total), weight: r.total, to }));

  const tile = (
    label: string,
    value: string | number | null | undefined,
    o: { note?: string; tone?: Tile['tone']; to?: Target } = {},
  ): Tile => ({
    label: t(label),
    value: value === null || value === undefined || value === '' ? '—' : String(value),
    ...o,
  });

  return { ...args, get, attempt, read, money, code, card, todo, counts, amounts, tile };
}
export type Ctx = ReturnType<typeof makeCtx>;

export const cards = (...list: (CardModel | null | false | undefined)[]): CardModel[] =>
  list.filter((c): c is CardModel => Boolean(c));
export const tiles = (...list: (Tile | null | false | undefined)[]): Tile[] =>
  list.filter((x): x is Tile => Boolean(x));

export type Items<T> = { items: T[]; total?: number; next_cursor?: string | null };

/** Every item of a list that comes in cursor pages; `capped` when there were more pages than were read. */
export async function allPages<T>(ctx: Ctx, path: string, query: Record<string, string>, pages: number) {
  const items: T[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < pages; i++) {
    const r = await ctx.get<Items<T>>(path, { ...query, limit: 200, cursor });
    items.push(...r.items);
    cursor = r.next_cursor ?? undefined;
    if (!cursor) break;
  }
  return { items, capped: Boolean(cursor) };
}
