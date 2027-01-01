// The farmer's own portal (web: apps/web/src/portal.js, server: apps/api/src/portal.controller.ts, read only).
// It is separate from the staff sign-in: its own token, kept only in secure storage, never mixed with the staff one.
import * as SecureStore from 'expo-secure-store';
import { ApiError, type Problem } from '@/api/errors';
import { config } from '@/config';

const KEY = 'agro360.portal';

export const loadSession = async (): Promise<string | null> => {
  try {
    return await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
};
export const saveSession = (token: string) => SecureStore.setItemAsync(KEY, token);
export const clearSession = async () => {
  try {
    await SecureStore.deleteItemAsync(KEY);
  } catch {
    /* nothing stored */
  }
};

export async function portalCall<T>(
  method: 'GET' | 'POST',
  path: string,
  o: { body?: unknown; token?: string | null; idempotencyKey?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (o.token) headers.Authorization = `Bearer ${o.token}`;
  if (o.body !== undefined) headers['Content-Type'] = 'application/json';
  if (o.idempotencyKey) headers['Idempotency-Key'] = o.idempotencyKey;
  let res: Response;
  try {
    res = await fetch(`${config.apiBaseUrl}${path}`, {
      method,
      headers,
      body: o.body === undefined ? undefined : JSON.stringify(o.body),
    });
  } catch {
    throw new ApiError(0, null);
  }
  if (res.status === 204) return undefined as T;
  const json = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) throw new ApiError(res.status, json as Problem | null);
  return json as T;
}

export interface PortalHome {
  me: { name: string; code: string; shop: string | null };
  due: { outstanding: string };
  invoices: { items: { number: string; d: string; sku_name: string; line_total: string }[] };
  loyalty: { points: number | string; tier: { name: string } | null; why?: string };
  crops: { items: { cropName: string; stage: string | null; expectedHarvestDate: string | null }[] };
}

export async function fetchHome(token: string): Promise<PortalHome> {
  const get = <T>(path: string) => portalCall<T>('GET', path, { token });
  const [me, due, invoices, loyalty, crops] = await Promise.all([
    get<PortalHome['me']>('/portal/me'),
    get<PortalHome['due']>('/portal/me/outstanding'),
    get<PortalHome['invoices']>('/portal/me/invoices?limit=20'),
    get<PortalHome['loyalty']>('/portal/me/loyalty'),
    get<PortalHome['crops']>('/portal/me/crops'),
  ]);
  return { me, due, invoices, loyalty, crops };
}
