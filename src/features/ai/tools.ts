import type { ApiClient } from '@/api/client';
import { dec, formatINR } from '@/money';
import { pickBranchForModel, type BranchLite, type ProposalAction, type WriteOutcome } from './proposals';
import type { Block } from './api';

// The hands of the AI assistant (same rules as apps/web/src/assistant-tools.js). The model only decides WHICH tool and with what;
// the call is made here with the signed-in person's own token, so the server's permission checks apply as on any screen.
// A customer or a payment is never written from here: it goes through the server's proposal and approval (proposals.ts), and the card
// the person confirms shows the rows the server built.

const MAX_RESULT = 7000;
const MAX_ROWS = 25;
const UUID = /^[0-9a-f-]{36}$/i;
const MODES = ['CASH', 'UPI', 'CARD', 'CHEQUE', 'BANK_TRANSFER'] as const;

/** Reads the model may do: these areas only, never documents, printouts, photos, shares or file contents. */
const READ_OK =
  /^\/(reports|sales|inventory|alerts|customers|products|complaints|crm|receipts|procurement|branches|warehouses|users|credit|collections|catalogue|settings|agri|ai|me)(\/|\?|$)/;
const READ_NO = /(\/print|\/content|\/photos|\/documents|\/access-log|\/share|\.\.|\/\/|:|\\|#)/;

/** Screens the model may open, by the names the server's prompt lists, mapped to app routes. */
export const SCREENS: Record<string, string> = {
  home: '/',
  sales: '/pos',
  products: '/products',
  inventory: '/stock',
  purchase: '/purchase',
  customers: '/customers',
  collections: '/collections',
  complaints: '/complaints',
  'audit-log': '/audit',
  settings: '/settings',
  account: '/account',
  users: '/users',
  roles: '/roles',
  security: '/security',
};

/** Keeps a tool answer small enough for the model: long lists are cut and the cut is said. */
export function shrink(data: unknown): string {
  const cut = (v: unknown) =>
    Array.isArray(v) && v.length > MAX_ROWS
      ? [...v.slice(0, MAX_ROWS), { note: `${v.length - MAX_ROWS} more rows not shown` }]
      : v;
  const d =
    data && typeof data === 'object' && !Array.isArray(data)
      ? Object.fromEntries(Object.entries(data as Record<string, unknown>).map(([k, v]) => [k, cut(v)]))
      : cut(data);
  const s = JSON.stringify(d ?? null);
  return s.length > MAX_RESULT ? `${s.slice(0, MAX_RESULT)} ...(cut: ask a narrower question)` : s;
}

/** A rupee amount from the model as a decimal string, or null when it is not a real amount (more than 0, at most 2 places, under 10 crore). */
export function rupees(x: unknown): string | null {
  if (typeof x !== 'number' && typeof x !== 'string') return null;
  try {
    const d = dec(String(x).trim());
    if (!d.isFinite() || d.lte(0) || d.gt(100_000_000) || d.decimalPlaces() > 2) return null;
    return d.toFixed(2);
  } catch {
    return null;
  }
}

export interface ToolCtx {
  client: ApiClient;
  can: (permission: string) => boolean;
  /** Shows a Yes/No card; resolves true on Yes. Used for sign-out only (not a business write). */
  confirm: (title: string, rows: [string, string][]) => Promise<boolean>;
  /** The only way to write a business record: the server's proposal, the person's confirmation, then the server's execution. */
  propose: (
    action: ProposalAction,
    args: Record<string, string>,
    card: { title: string; label: string },
  ) => Promise<WriteOutcome>;
  /** What the person typed in this request (never the model's text or a tool result). */
  words: () => string;
  go: (route: string) => void;
  openCustomer: (id: string) => void;
  setLang: (code: 'en' | 'hi' | 'mr') => void;
  signOut: () => void;
}

type Tool = (input: Record<string, unknown>) => Promise<string>;

export const WRITES_OFF =
  'Refused: this server does not allow changes through the assistant. Nothing was changed; the person can use the screen instead.';

export const UNKNOWN_MESSAGE: Record<ProposalAction, string> = {
  'customer.create':
    'I could not confirm whether the customer was added. Please check the Customers screen before trying again.',
  'receipt.create':
    'I could not confirm whether the payment was recorded. Please check the Receipts screen before trying again, so that it is not recorded twice.',
};
/** What the model is told when nothing was saved, or when nobody knows (web assistant-tools.js). */
function notDone(action: ProposalAction, out: Exclude<WriteOutcome, { status: 'done' }>): string {
  if (out.status === 'failed') return `Not done: ${out.message} Nothing was changed.`;
  if (out.status === 'unknown') return `Unknown: ${UNKNOWN_MESSAGE[action]} Do not try again.`;
  if (out.status === 'blocked') return WRITES_OFF;
  if (out.status === 'cancelled') return 'The person said no. Nothing was changed.';
  return 'Not done: the request is no longer waiting. Nothing was changed.';
}

// ---- the confirmation control (web assistant-confirm.js, WP-I17) ------------------------------------------------------------------------
/** The only words that cancel a pending change: the WHOLE message must be one of them. Words never confirm. */
export const NEGATIVE_EXACT = new Set([
  'no',
  'nope',
  'nahi',
  'nahin',
  'cancel',
  'stop',
  'ruko',
  'mat',
  'नहीं',
  'रुको',
  'रद्द',
  'नाही',
  'नको',
  'मत',
]);
const REPLY_WORDS = new Set([
  'yes',
  'yeah',
  'yep',
  'confirm',
  'ok',
  'okay',
  'proceed',
  'haan',
  'han',
  'ha',
  'haa',
  'kar',
  'karo',
  'theek',
  'thik',
  'हाँ',
  'हां',
  'ठीक',
  'करो',
  'हो',
  ...NEGATIVE_EXACT,
]);
const norm = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
/** 'negative' (an exact cancel word), 'reply' (looks like an answer: up to four words with a yes or no word; never acts) or 'unrelated'. */
export function classifyReply(text: string): 'negative' | 'reply' | 'unrelated' {
  const t = norm(text);
  if (!t) return 'unrelated';
  if (NEGATIVE_EXACT.has(t)) return 'negative';
  const words = t.split(' ');
  return words.length <= 4 && words.some((w) => REPLY_WORDS.has(w)) ? 'reply' : 'unrelated';
}

export function makeTools(ctx: ToolCtx): Record<string, Tool> {
  const customer = async (id: unknown) => {
    if (typeof id !== 'string' || !UUID.test(id))
      throw new Error('customerId is not a valid id; look the customer up first');
    return ctx.client.get<{ id: string; name: string; mobile?: string }>(`/customers/${id}`);
  };
  return {
    async get({ path }) {
      const p = String(path ?? '');
      if (!p.startsWith('/') || !READ_OK.test(p) || READ_NO.test(p))
        throw new Error('that path cannot be read by the assistant');
      return shrink(await ctx.client.get(p));
    },
    async navigate({ screen }) {
      const r = SCREENS[String(screen)];
      if (!r) return `The app does not have a "${String(screen)}" screen.`;
      ctx.go(r);
      return `Opened ${String(screen)}.`;
    },
    async open_customer({ customerId }) {
      const c = await customer(customerId);
      ctx.openCustomer(c.id);
      return `Opened ${c.name}.`;
    },
    async add_customer({ name, mobile, village, gstin }) {
      if (!ctx.can('customer.create')) return 'Refused: this role cannot add customers.';
      if (typeof name !== 'string' || name.trim().length < 2 || !/^[6-9]\d{9}$/.test(String(mobile ?? '')))
        return 'Not done: a name and a 10-digit mobile starting 6-9 are needed.';
      const args: Record<string, string> = { name: name.trim(), mobile: String(mobile) };
      if (village) args.village = String(village);
      if (gstin) args.gstin = String(gstin);
      const out = await ctx.propose('customer.create', args, {
        title: `Add customer ${name.trim()}?`,
        label: 'Add customer',
      });
      // the id only: no more personal data goes back to the model
      if (out.status === 'done') return `Customer created (id ${out.ref}).`;
      return notDone('customer.create', out);
    },
    async record_payment({ customerId, amount, mode, reference, branch }) {
      if (!ctx.can('receipt.create')) return 'Refused: this role cannot record payments.';
      const amt = rupees(amount);
      if (!amt) return 'Not done: the amount must be more than 0, with at most 2 decimals.';
      if (!MODES.includes(mode as (typeof MODES)[number]))
        return `Not done: the payment mode must be one of ${MODES.join(', ')}.`;
      const c = await customer(customerId);
      const branches = (await ctx.client.get<{ items: BranchLite[] }>('/branches')).items ?? [];
      // resolved BEFORE the card, so the card shows exactly what will be sent
      const picked = pickBranchForModel(branches, branch, ctx.words());
      if (!picked.active.length) throw new Error('there is no active branch to record the payment against');
      if (!picked.branch) {
        const names = picked.active.map((b) => (b.code ? `${b.name} (${b.code})` : b.name)).join(', ');
        return `Not done: which branch? Ask the person to choose one of: ${names}. Never choose for them.`;
      }
      const out = await ctx.propose(
        'receipt.create',
        {
          customerId: c.id,
          branchId: picked.branch.id,
          modeCode: String(mode),
          amount: amt,
          ...(reference ? { reference: String(reference) } : {}),
        },
        {
          title: `Record ${formatINR(amt)} ${String(mode)} from ${c.name}?`,
          label: `Record ${formatINR(amt)}`,
        },
      );
      if (out.status === 'done')
        return `Receipt recorded (id ${out.ref}); it was applied to the oldest dues first.`;
      return notDone('receipt.create', out);
    },
    async set_theme() {
      return 'Not available: the app has one theme.';
    },
    async toggle_header() {
      return 'Not available: the app has no top menu bar to hide.';
    },
    async set_language({ code }) {
      if (code !== 'en' && code !== 'hi' && code !== 'mr')
        return 'The app has English (en), Hindi (hi) and Marathi (mr) only.';
      ctx.setLang(code);
      return `Switching the screens to "${code}".`;
    },
    async sign_out() {
      if (!(await ctx.confirm('Sign out now?', []))) return 'The person said no. Staying signed in.';
      ctx.signOut();
      return 'Signing out.';
    },
  };
}

/**
 * Runs the tool calls of one model answer, and returns the `tool_result` blocks to send back. A tool that throws is reported to the
 * model as an error result so it can explain or retry; an unknown tool name is an error too.
 */
export async function runToolUses(tools: Record<string, Tool>, content: Block[]): Promise<Block[]> {
  const out: Block[] = [];
  for (const u of content.filter((b) => b.type === 'tool_use')) {
    const run = Object.prototype.hasOwnProperty.call(tools, String(u.name))
      ? tools[String(u.name)]
      : undefined;
    try {
      if (!run) throw new Error(`unknown tool ${String(u.name)}`);
      out.push({
        type: 'tool_result',
        tool_use_id: u.id,
        content: String(await run((u.input ?? {}) as Record<string, unknown>)),
      });
    } catch (e) {
      out.push({
        type: 'tool_result',
        tool_use_id: u.id,
        content: `Error: ${e instanceof Error ? e.message : 'failed'}`,
        is_error: true,
      });
    }
  }
  return out;
}
