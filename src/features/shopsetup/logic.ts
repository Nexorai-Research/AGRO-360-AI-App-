// The rules of the guided shop setup, copied from the web (apps/web/src/shop-setup-model.js).

export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const SHOP_FIELDS = [
  'legalName',
  'tradeName',
  'address',
  'contactPhone',
  'contactEmail',
  'gstin',
  'stateCode',
] as const;
export type ShopField = (typeof SHOP_FIELDS)[number];
export type ShopForm = Record<ShopField, string>;

/** Company fields a bill needs. */
export const REQUIRED_SHOP_FIELDS = ['legalName', 'address', 'contactPhone', 'stateCode'] as const;

const text = (v: unknown) => String(v ?? '').trim();

export const shopMissing = (company: Partial<Record<ShopField, string | null>> | null | undefined) =>
  REQUIRED_SHOP_FIELDS.filter((k) => !text(company?.[k]));

export const shopForm = (c: Partial<Record<ShopField, string | null>>): ShopForm =>
  Object.fromEntries(SHOP_FIELDS.map((k) => [k, c[k] ?? ''])) as ShopForm;

export type ShopProblem =
  | 'required'
  | 'state'
  | 'digits'
  | 'short'
  | 'phone'
  | 'email'
  | 'gstin'
  | 'gstinState';

/** Field -> problem code for the shop form; an empty object means it can be saved. */
export function shopProblems(values: ShopForm): Partial<Record<ShopField, ShopProblem>> {
  const v = Object.fromEntries(SHOP_FIELDS.map((k) => [k, text(values[k])])) as ShopForm;
  const out: Partial<Record<ShopField, ShopProblem>> = {};
  if (!v.legalName) out.legalName = 'required';
  if (!v.address) out.address = 'required';
  if (!v.stateCode) out.stateCode = 'state';
  // a 10-digit mobile, or an 11-digit landline with its STD code
  if (!v.contactPhone) out.contactPhone = 'required';
  else if (!/^\d+$/.test(v.contactPhone)) out.contactPhone = 'digits';
  else if (v.contactPhone.length < 10) out.contactPhone = 'short';
  else if (v.contactPhone.length > 11 || (v.contactPhone.length === 11 && !v.contactPhone.startsWith('0')))
    out.contactPhone = 'phone';
  if (v.contactEmail && !EMAIL_RE.test(v.contactEmail)) out.contactEmail = 'email';
  if (v.gstin) {
    if (!GSTIN_RE.test(v.gstin)) out.gstin = 'gstin';
    else if (v.stateCode && v.gstin.slice(0, 2) !== v.stateCode) out.gstin = 'gstinState';
  }
  return out;
}

/** The body of PUT /settings/company: every box of this form, an empty optional one as null. */
export const shopBody = (f: ShopForm): Record<string, string | null> =>
  Object.fromEntries(SHOP_FIELDS.map((k) => [k, k === 'legalName' ? text(f[k]) : text(f[k]) || null]));

/** The number the next bill of a series gets, as the server writes it. Empty while the fields are not usable. */
export function nextBillExample(prefix: string, nextNumber: string, padding: string): string {
  const n = Number(nextNumber);
  const width = Number(padding);
  if (!Number.isInteger(n) || n < 1 || !Number.isInteger(width) || width < 0 || width > 20) return '';
  return `${text(prefix)}${String(n).padStart(width, '0')}`;
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/**
 * The server's print preview shows the SAVED company details. This puts what is being typed into its heading, so the preview follows
 * the form before Save. An empty box leaves the server's own text.
 */
export function previewWithShop(html: string, shop: Partial<ShopForm>): string {
  let out = html.replace(
    /<div class="c"><strong>([\s\S]*?)<\/strong><br>([\s\S]*?)<\/div>/,
    (_, name: string, address: string) => {
      const n = text(shop.legalName);
      const a = text(shop.address);
      const phone = text(shop.contactPhone);
      return `<div class="c"><strong>${n ? esc(n) : name}</strong><br>${a ? esc(a) : address}${phone ? `<br>Mob: ${esc(phone)}` : ''}</div>`;
    },
  );
  const gstin = text(shop.gstin);
  if (gstin) out = out.replace(/GSTIN: [^<]*/, () => `GSTIN: ${esc(gstin)}`);
  return out;
}

export type TaskKey = 'details' | 'bank' | 'products' | 'shelf' | 'bill' | 'account';
export type TaskStatus = 'done' | 'now' | 'optional' | 'skipped' | 'todo';
export interface GuideTask {
  key: TaskKey;
  done: boolean;
  skippable?: boolean;
  optional?: boolean;
  status: TaskStatus;
}
export interface GuideStep {
  key: 'shop' | 'stock' | 'selling' | 'safe';
  minutes: number;
  tasks: GuideTask[];
  complete: boolean;
}
/** undefined = could not be read (no permission): the task is left out instead of being shown as not done. */
export interface GuideData {
  company?: Partial<Record<ShopField, string | null>> | null;
  hasBank?: boolean;
  hasProduct?: boolean;
  hasStock?: boolean;
  hasBill?: boolean;
}

export function guideSteps(data: GuideData, skipped: ReadonlySet<string> = new Set()): GuideStep[] {
  type Raw = { key: TaskKey; done: boolean | undefined; skippable?: boolean; optional?: boolean };
  const raw: { key: GuideStep['key']; minutes: number; tasks: Raw[] }[] = [
    {
      key: 'shop',
      minutes: 3,
      tasks: [
        { key: 'details', done: data.company ? shopMissing(data.company).length === 0 : undefined },
        { key: 'bank', done: data.hasBank, skippable: true },
      ],
    },
    {
      key: 'stock',
      minutes: 10,
      tasks: [
        { key: 'products', done: data.hasProduct },
        { key: 'shelf', done: data.hasStock, optional: true },
      ],
    },
    { key: 'selling', minutes: 2, tasks: [{ key: 'bill', done: data.hasBill }] },
    { key: 'safe', minutes: 2, tasks: [{ key: 'account', done: false, optional: true }] },
  ];
  let currentTaken = false;
  return raw.map((s) => {
    const tasks: GuideTask[] = s.tasks
      .filter((x) => x.done !== undefined)
      .map((x) => {
        let status: TaskStatus = 'todo';
        if (x.done) status = 'done';
        else if (x.skippable && skipped.has(x.key)) status = 'skipped';
        else if (x.optional) status = 'optional';
        else if (!currentTaken) {
          status = 'now';
          currentTaken = true;
        }
        return { ...x, done: x.done!, status };
      });
    return {
      key: s.key,
      minutes: s.minutes,
      tasks,
      complete: tasks.every((x) => x.status !== 'now' && x.status !== 'todo'),
    };
  });
}

/** The step the guide opens on: the first unfinished one, else the last. */
export const firstOpenStep = (steps: GuideStep[]) => {
  const i = steps.findIndex((s) => !s.complete);
  return i === -1 ? steps.length - 1 : i;
};
