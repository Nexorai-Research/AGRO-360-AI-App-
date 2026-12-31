import { useSyncExternalStore } from 'react';
import * as SecureStore from 'expo-secure-store';

// "Login As User" (web parity 47), the phone's copy of the "pass" part of apps/web/src/credentials-model.js. The server gives a pass
// that travels in the X-Impersonation header next to the admin's OWN token: the admin's sign-in is never replaced. The pass is kept
// in memory and in secure storage only (never a file, never the query cache, never a log).

export interface Pass {
  token: string;
  expiresAt: string;
  mode: 'VIEW' | 'OPERATE';
  user: { id: string; fullName: string; username: string };
}

const KEY = 'agro360.impersonation';
let current: Pass | null = null;
const listeners = new Set<() => void>();
const set = (p: Pass | null) => {
  current = p;
  listeners.forEach((f) => f());
};

export const currentPass = (): Pass | null => current;
const passExpired = (p: Pass) => !(Date.parse(p.expiresAt) > Date.now());

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
export const useImpersonation = (): Pass | null => useSyncExternalStore(subscribe, currentPass, currentPass);

export async function clearPass(): Promise<void> {
  set(null);
  try {
    await SecureStore.deleteItemAsync(KEY);
  } catch {
    /* nothing stored */
  }
}

/** Brings back a session left open when the app was closed. One that has run out is dropped. */
export async function loadPass(): Promise<Pass | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    const p = raw ? (JSON.parse(raw) as Pass) : null;
    if (p && typeof p.token === 'string' && typeof p.expiresAt === 'string' && p.user && !passExpired(p)) {
      set(p);
      return p;
    }
    if (p) await clearPass();
  } catch {
    /* nothing usable stored: the admin is in their own account */
  }
  return null;
}

/** Throws when secure storage refuses; the pass is then not used at all. */
export async function savePass(p: Pass): Promise<void> {
  const { token, expiresAt, mode, user } = p;
  const kept: Pass = {
    token,
    expiresAt,
    mode,
    user: { id: user.id, fullName: user.fullName, username: user.username },
  };
  set(kept);
  try {
    await SecureStore.setItemAsync(KEY, JSON.stringify(kept));
  } catch (e) {
    set(null);
    throw e;
  }
}
