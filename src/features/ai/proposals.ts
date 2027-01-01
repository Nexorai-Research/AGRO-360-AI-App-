import type { ApiClient } from '@/api/client';
import { ApiError } from '@/api/errors';
import { newId } from '@/device';

// Web parity 58: the assistant's business writes (a new customer, a payment received) go through the server's proposal, approval and
// execution. Copied from apps/web/src/assistant-proposals.js and assistant-write-flow.js (backend: ai-assistant-writes.controller.ts).
// The app never writes the record itself: it proposes, shows the rows the SERVER built, approves the hash of what was shown only
// after the confirm button, and says "done" only when the server says so. Nothing here falls back to a direct write.

export type ProposalAction = 'customer.create' | 'receipt.create';
export type Rows = [string, string][];
export interface Proposed {
  proposalId: string;
  display: Rows;
  payloadHash: string;
  expiresAt: string;
}
interface ProposalView {
  id: string;
  state: string;
  domainRef: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HASH = /^[0-9a-f]{64}$/;
const STATES = ['PENDING', 'APPROVED', 'EXECUTED', 'FAILED', 'REJECTED', 'SUPERSEDED', 'EXPIRED'];

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isRows = (v: unknown): v is Rows =>
  Array.isArray(v) &&
  v.every((r) => Array.isArray(r) && r.length === 2 && typeof r[0] === 'string' && typeof r[1] === 'string');
function believe(ok: boolean): asserts ok {
  if (!ok) throw new Error("The server's answer could not be read.");
}

/** HTTP 200 alone is never success: every answer is checked, and one that cannot be read is treated like no answer. */
export const proposals = (c: ApiClient) => ({
  async propose(action: ProposalAction, args: Record<string, string>, idempotencyKey: string) {
    const d = await c.post<Proposed>('/assistant/proposals', {
      body: { action, origin: 'model', arguments: args },
      idempotencyKey,
    });
    believe(
      !!d &&
        UUID.test(d.proposalId) &&
        isRows(d.display) &&
        d.display.length > 0 &&
        HASH.test(d.payloadHash) &&
        !Number.isNaN(Date.parse(d.expiresAt)),
    );
    return d;
  },
  async get(id: string) {
    const d = await c.get<ProposalView>(`/assistant/proposals/${id}`);
    believe(
      !!d && d.id === id && STATES.includes(d.state) && (d.state !== 'EXECUTED' || isText(d.domainRef)),
    );
    return d;
  },
  async approve(id: string, payloadHash: string, idempotencyKey: string) {
    const d = await c.post<{ approvalId: string }>(`/assistant/proposals/${id}/approval`, {
      body: { confirmation: { payloadHash } },
      idempotencyKey,
    });
    believe(!!d && d.approvalId === id);
  },
  async execute(id: string, idempotencyKey: string): Promise<string> {
    const d = await c.post<{
      result?: { ref?: string };
      verification?: { verified?: boolean; record?: { id?: string } };
    }>(`/assistant/proposals/${id}/execute`, { body: {}, idempotencyKey });
    const ref = d?.result?.ref;
    believe(isText(ref) && d.verification?.verified === true && d.verification.record?.id === ref);
    return ref;
  },
  async cancel(id: string) {
    const d = await c.post<{ state?: string }>(`/assistant/proposals/${id}/cancel`, { body: {} });
    believe(d?.state === 'REJECTED');
  },
});

/** The server's yes to chat writes through approval. Asked every time; any doubt, or any failure, is no (web assistant.js). */
export async function approvalAllowed(c: ApiClient): Promise<boolean> {
  try {
    const r = await c.get<{ chatWrites?: boolean; approvalRequired?: boolean }>('/assistant/capabilities');
    return r?.chatWrites === true && r.approvalRequired === true;
  } catch {
    return false;
  }
}

// ---- which branch a payment belongs to (never chosen for the person) ------------------------------------------------------------
export interface BranchLite {
  id: string;
  name?: string;
  code?: string;
  status?: string;
}
/** Lower-case, Devanagari digits to Latin, punctuation to spaces (web assistant-nlu.js). */
const normalize = (text: string) =>
  text
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}.\s@-]/gu, ' ')
    .replace(/(?<![\p{N}])[.-]|[.-](?![\p{N}])/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const branchKey = (v: unknown) =>
  String(v ?? '')
    .toLowerCase()
    .replace(/\b(branch|shakha)\b|शाखा/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Nothing said: only a single active branch is the one. A name or code said must match exactly one active branch. */
export function pickBranch(branches: BranchLite[], said: unknown) {
  const active = branches.filter((b) => b.status === 'ACTIVE');
  if (!String(said ?? '').trim()) return { branch: active.length === 1 ? active[0]! : null, active };
  const key = branchKey(said);
  const hits = key
    ? active.filter((b) => b.id === said || branchKey(b.name) === key || branchKey(b.code) === key)
    : [];
  return { branch: hits.length === 1 ? hits[0]! : null, active };
}

/** With several branches the model's choice counts only if the person's own words name that one branch and no other. */
export function pickBranchForModel(branches: BranchLite[], modelSaid: unknown, personWords: string) {
  const { branch, active } = pickBranch(branches, modelSaid);
  if (!branch || active.length === 1) return { branch, active };
  const said = ` ${normalize(personWords)} `;
  const named = active.filter((b) =>
    [b.name, b.code]
      .map((v) => branchKey(normalize(v ?? '')))
      .some((key) => key && said.includes(` ${key} `)),
  );
  return { branch: named.length === 1 && named[0] === branch ? branch : null, active };
}

// ---- one write, from proposal to the server's answer ---------------------------------------------------------------------------
export type CardEnd = 'cancelled' | 'closed' | 'expired';
/** 'done' is the only success; 'unknown' may have written; every other status means nothing was written. */
export type WriteOutcome =
  | { status: 'done'; ref: string | null }
  | { status: 'failed'; message: string }
  | { status: 'unknown' }
  | { status: 'blocked' | CardEnd };

/** How long each call after Confirm is waited for (the web's provisional value). */
export const WRITE_TIME_LIMIT_MS = 60_000;
/** Waits no longer than the limit. The call is NOT stopped, so running out of time is only a reason to read the state. */
function within<T>(call: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('The server did not answer in time.')), WRITE_TIME_LIMIT_MS);
  });
  return Promise.race([call, late]).finally(() => clearTimeout(timer));
}
const reason = (e: unknown) => {
  if (e instanceof ApiError) {
    if (e.fields.length) return e.fields.map((f) => `${f.field}: ${f.message}`).join('; ');
    if (e.code === 'NETWORK') return 'The server could not be reached.';
    return e.message;
  }
  return e instanceof Error ? e.message : 'The server did not accept it.';
};

export async function writeByProposal(d: {
  client: ApiClient;
  action: ProposalAction;
  args: Record<string, string>;
  /** Set once the screen was left: nothing more is proposed or shown. */
  ended: () => CardEnd | null;
  /** Shows the card; true ONLY for its confirm button. */
  confirm: (rows: Rows, expiresAt: string) => Promise<true | CardEnd>;
}): Promise<WriteOutcome> {
  const api = proposals(d.client);
  // one key per step of this proposal, reused by any retry of that step
  const keys = { propose: newId(), approve: newId(), execute: newId() };
  let proposal: Proposed;
  try {
    const on = await approvalAllowed(d.client);
    const gone = d.ended();
    if (gone) return { status: gone };
    if (!on) return { status: 'blocked' };
    proposal = await api.propose(d.action, d.args, keys.propose);
  } catch (e) {
    // proposing writes no business record, so whatever happened, nothing was written
    return { status: 'failed', message: reason(e) };
  }
  const id = proposal.proposalId;
  // best effort: if it cannot be sent, the server's own 10-minute lifetime ends the proposal
  const drop = () => void api.cancel(id).catch(() => undefined);
  const gone = d.ended();
  if (gone) {
    drop();
    return { status: gone };
  }
  const said = await d.confirm(proposal.display, proposal.expiresAt);
  if (said !== true) {
    if (said !== 'expired') drop(); // expiry is the server's to decide: the phone's clock only ends the card
    return { status: said };
  }
  try {
    await within(api.approve(id, proposal.payloadHash, keys.approve));
    return { status: 'done', ref: await within(api.execute(id, keys.execute)) };
  } catch (e) {
    return settleByState(api, id, e);
  }
}

/** Approval or execution did not clearly succeed: only the server's state says what happened. Nothing is ever run again. */
async function settleByState(
  api: ReturnType<typeof proposals>,
  id: string,
  error: unknown,
): Promise<WriteOutcome> {
  try {
    let view = await within(api.get(id));
    if (view.state === 'PENDING' || view.state === 'APPROVED') {
      // an execution may still be running: only a cancel the server accepts proves that nothing will be written
      try {
        await within(api.cancel(id));
      } catch {
        view = await within(api.get(id));
        if (view.state === 'PENDING' || view.state === 'APPROVED') return { status: 'unknown' };
      }
    }
    if (view.state === 'EXECUTED') return { status: 'done', ref: view.domainRef };
    return { status: 'failed', message: reason(error) };
  } catch {
    return { status: 'unknown' };
  }
}
