import type { ApiClient } from '@/api/client';

// Paths, bodies and permissions copied from apps/api/src/credentials.controller.ts and identity.controller.ts (every call needs
// identity.user.manage). Not run against a real server. Passwords are never put into a query key or the query cache: the calls that
// carry one are made directly and the answer lives only in the screen's state.

export type CredentialStatus = 'PENDING_INVITE' | 'ACTIVE' | 'DEACTIVATED';
export interface CredentialUser {
  id: string;
  fullName: string;
  username: string;
  loginId: string;
  mobile: string;
  status: CredentialStatus;
  hasSignIn: boolean;
  method: 'INVITATION' | 'ADMIN_CREDENTIALS';
  lastPasswordResetAt?: string | null;
  lastPasswordResetBy?: string | null;
  passwordViewable: boolean;
  /** false: the account has no password yet. Missing: the server cannot tell. */
  passwordSet?: boolean;
}
export interface CredentialDetail {
  hasSignIn: boolean;
  lastPasswordResetAt: string | null;
  lastPasswordResetBy: string | null;
  passwordSetAt: string | null;
  sessions: { id: string }[];
}
export interface LoginEvent {
  at: string;
  type: string;
  ip: string | null;
}
export interface Activity {
  id: string;
  at: string;
  action: string;
  outcome: string;
  actorName: string | null;
  targetName: string | null;
  detail: Record<string, unknown> | null;
}

const user = (id: string) => `/users/${encodeURIComponent(id)}`;

export const fetchCredentialUsers = (
  c: ApiClient,
  f: { q: string; status: string },
  signal?: AbortSignal,
) =>
  c.get<{ items: CredentialUser[] }>('/credentials/users', {
    query: { q: f.q.trim(), status: f.status },
    signal,
  });
export const fetchCredentialDetail = (c: ApiClient, id: string, signal?: AbortSignal) =>
  c.get<CredentialDetail>(`${user(id)}/credential`, { signal });
export const fetchLoginHistory = (c: ApiClient, id: string, signal?: AbortSignal) =>
  c.get<{ items: LoginEvent[]; available: boolean }>(`${user(id)}/login-history`, { signal });
export const fetchActivity = (c: ApiClient, q: { userId?: string; limit: number }, signal?: AbortSignal) =>
  c.get<{ items: Activity[] }>('/credentials/activity', { query: q, signal });
export const fetchIssuedPassword = (c: ApiClient, id: string) =>
  c.get<{ available: boolean; password: string | null }>(`${user(id)}/issued-password`);
export const resetPassword = (c: ApiClient, id: string, password: string, idempotencyKey: string) =>
  c.post<{ ok: boolean }>(`${user(id)}:reset-password`, {
    body: { password, confirmPassword: password },
    idempotencyKey,
  });
export const changeUsername = (c: ApiClient, id: string, username: string, idempotencyKey: string) =>
  c.put<{ username: string; loginId: string }>(`${user(id)}/username`, {
    body: { username },
    idempotencyKey,
  });
export interface NewLogin {
  fullName: string;
  username: string;
  mobile: string;
  email: string | null;
  roleIds: string[];
  allBranches: boolean;
  branchIds: string[];
  password: string;
}
export const createWithPassword = (c: ApiClient, b: NewLogin, idempotencyKey: string) =>
  c.post<{ loginId: string }>('/users', {
    body: { ...b, email: b.email ?? undefined, credentialMode: 'ADMIN', confirmPassword: b.password },
    idempotencyKey,
  });
