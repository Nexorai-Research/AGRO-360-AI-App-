import { dec } from '@/money';

// Copied from the web's gst-calc.js (GST calculator) and modules/credit/src/application/interest.ts (interest calculator rules).

export const GST_RATES = ['0', '0.25', '3', '5', '12', '18', '28'];
const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;

/** Exact GST: "add" means the amount is before GST; "remove" means it already includes it. Rounded half up to paise. */
export function calcGst(amountText: string, rateText: string, mode: 'add' | 'remove') {
  const a = amountText.trim();
  const r = rateText.trim();
  if (!AMOUNT.test(a) || !/^\d{1,3}(\.\d{1,2})?$/.test(r) || dec(r).gt(100)) return null;
  const amount = dec(a);
  const rate = dec(r);
  if (mode === 'add') {
    const gst = dec(amount.times(rate).div(100).toFixed(2, 4));
    return { net: amount.toFixed(2), gst: gst.toFixed(2), total: amount.plus(gst).toFixed(2) };
  }
  const net = dec(amount.times(100).div(rate.plus(100)).toFixed(2, 4));
  return { net: net.toFixed(2), gst: amount.minus(net).toFixed(2), total: amount.toFixed(2) };
}

export interface InterestForm {
  from: string;
  to: string;
  rate: string;
  graceDays: string;
}
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
export function interestErrors(f: InterestForm): (keyof InterestForm)[] {
  const bad: (keyof InterestForm)[] = [];
  const from = f.from.trim();
  const to = f.to.trim();
  const rate = f.rate.trim();
  const grace = f.graceDays.trim();
  if (!isDay(from)) bad.push('from');
  if (!isDay(to) || (isDay(from) && to < from)) bad.push('to');
  if (!/^\d{1,3}(\.\d{1,4})?$/.test(rate) || !dec(rate).gt(0)) bad.push('rate');
  if (grace !== '' && !(/^\d{1,3}$/.test(grace) && Number(grace) <= 365)) bad.push('graceDays');
  return bad;
}
