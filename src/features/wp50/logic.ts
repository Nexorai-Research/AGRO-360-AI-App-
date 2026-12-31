// Web parity phase 50: rules copied from the web's platform-whatsapp.js, daily-transactions.js, crm-admin.js and weather-model.js.
import { sum } from '@/money';

export interface WhatsAppStatus {
  on: boolean;
  dailyLimit: number | null;
  usedToday: number;
}
export interface SentMessage {
  id: string;
  createdAt: string;
  customerName?: string | null;
  recipient?: string | null;
  templateKey?: string | null;
  billNo?: string | null;
  status: string;
  deliveryStatus?: string | null;
  error?: string | null;
  suppressReason?: string | null;
}
export const messageKind = (key: string | null | undefined): 'bill' | 'daySummary' | 'reminder' | 'other' =>
  key === 'sales.invoice'
    ? 'bill'
    : key === 'owner.daily_report'
      ? 'daySummary'
      : key?.startsWith('credit.')
        ? 'reminder'
        : 'other';
/** The handset report (delivered, read) beats our own state; null = a state the web has no word for. */
export function messageState(m: Pick<SentMessage, 'status' | 'deliveryStatus'>) {
  if (m.deliveryStatus === 'READ') return 'read' as const;
  if (m.deliveryStatus === 'DELIVERED') return 'delivered' as const;
  if (m.status === 'SENT') return 'sent' as const;
  if (m.status === 'FAILED') return 'failed' as const;
  if (m.status === 'SUPPRESSED') return 'notSent' as const;
  if (m.status === 'QUEUED' || m.status === 'PROCESSING') return 'waiting' as const;
  return null;
}
/** A server time shown as India time, "YYYY-MM-DD HH:mm". */
export function istTime(iso: string): string {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? '-' : new Date(t + 5.5 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
}
/** Empty = no limit (null), else a whole number from 1 to 100000; undefined = not acceptable. */
export function parseLimit(v: string): number | null | undefined {
  const s = v.trim();
  if (s === '') return null;
  if (!/^\d{1,6}$/.test(s)) return undefined;
  const n = Number(s);
  return n >= 1 && n <= 100000 ? n : undefined;
}
/** The server's rules for the MSG91 number and authkey; an empty key keeps the saved one. */
export const validNumber = (v: string) => /^\d{10,15}$/.test(v.trim());
export const validSecret = (v: string) => v.trim() === '' || (v.trim().length >= 8 && v.trim().length <= 200);

export interface TxDoc {
  id?: string;
  number?: string | null;
  supplierInvoiceNo?: string | null;
  customerName?: string | null;
  supplierName?: string | null;
  invoiceDate?: string;
  receiptDate?: string;
  paymentDate?: string;
  status?: string;
  total?: string;
  amount?: string;
}
export type TxKind = 'sale' | 'purchase' | 'receipt' | 'payment';
/** The documents of one day: cancelled (and reversed receipts) left out, as on the web. */
export function ofDay(kind: TxKind, rows: TxDoc[], day: string): TxDoc[] {
  if (kind === 'sale' || kind === 'purchase')
    return rows.filter((x) => x.status !== 'CANCELLED' && (x.invoiceDate ?? day) === day);
  if (kind === 'receipt')
    return rows.filter((x) => x.receiptDate === day && x.status !== 'CANCELLED' && x.status !== 'REVERSED');
  return rows.filter((x) => x.paymentDate === day);
}
export const txAmount = (kind: TxKind, x: TxDoc): string =>
  (kind === 'sale' || kind === 'purchase' ? x.total : x.amount) ?? '0';
export const txTotal = (kind: TxKind, rows: TxDoc[]): string => sum(rows.map((x) => txAmount(kind, x)));

export interface LiveWeather {
  source: string;
  localNow: string;
  current: {
    tempC: number;
    feelsC: number | null;
    humidity: number | null;
    windKmh: number | null;
    rainMmHour: number | null;
    condition: string;
  };
  hourly: { time: string; tempC: number; popPct: number | null; condition: string }[];
  daily: { date: string; minC: number; maxC: number; popPct: number | null; rainMm: number | null; condition: string }[];
}
export interface Tip {
  level: 'good' | 'warn' | 'bad';
  key: string;
  params?: Record<string, number>;
}
/** Farm tips from the forecast, the same thresholds as the web's advisories(). */
export function advisories(w: LiveWeather): Tip[] {
  const out: Tip[] = [];
  const cur = w.current;
  const rain48 = w.daily.slice(0, 2).reduce((s, d) => s + (d.rainMm ?? 0), 0);
  const today = w.daily[0];
  const popSoon = Math.max(0, ...w.hourly.slice(0, 2).map((x) => x.popPct ?? 0));
  const raining = ['rain', 'drizzle', 'storm'].includes(cur.condition) || (cur.rainMmHour ?? 0) > 0;
  if (cur.condition === 'storm' || today?.condition === 'storm' || w.hourly.some((x) => x.condition === 'storm'))
    out.push({ level: 'bad', key: 'storm' });
  const wind = cur.windKmh;
  if (wind !== null && wind > 15) out.push({ level: 'warn', key: 'windy', params: { wind: Math.round(wind) } });
  else if (raining) out.push({ level: 'warn', key: 'rainNow' });
  else if (popSoon > 30) out.push({ level: 'warn', key: 'rainSoon', params: { pop: popSoon } });
  else if (wind !== null) out.push({ level: 'good', key: 'spray', params: { wind: Math.round(wind) } });
  if (rain48 >= 10) out.push({ level: 'good', key: 'skipIrrigation', params: { mm: Math.round(rain48) } });
  else if (today && today.maxC >= 34 && rain48 < 2) out.push({ level: 'warn', key: 'hotDry' });
  if (today && today.maxC >= 40) out.push({ level: 'bad', key: 'heatStress', params: { max: Math.round(today.maxC) } });
  else if (today && today.maxC >= 36) out.push({ level: 'warn', key: 'veryHot', params: { max: Math.round(today.maxC) } });
  if (today && today.minC <= 8) out.push({ level: 'warn', key: 'cold', params: { min: Math.round(today.minC) } });
  const humid = cur.humidity;
  if (
    humid !== null &&
    humid >= 85 &&
    cur.tempC >= 18 &&
    cur.tempC <= 32 &&
    (raining || cur.condition === 'cloudy' || cur.condition === 'fog')
  )
    out.push({ level: 'warn', key: 'fungal', params: { humidity: Math.round(humid) } });
  if (!out.length) out.push({ level: 'good', key: 'noRisk' });
  return out;
}
