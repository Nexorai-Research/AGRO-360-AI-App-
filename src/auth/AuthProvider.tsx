import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createClient, type ApiClient } from '../api/client';
import { config } from '../config';
import { getAppVersion, newId } from '../device';
import * as auth from './auth';
import { clearPass, currentPass, loadPass, savePass, type Pass } from './impersonation';
import { ApiError } from '../api/errors';

export interface Me {
  userId: string;
  tenantId?: string;
  roles: string[];
  branchScope?: unknown;
  permissions?: string[];
}

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

export interface AuthState {
  status: AuthStatus;
  me: Me | null;
  signIn: (loginHint?: string) => Promise<void>;
  signInWithPassword: (username: string, password: string) => Promise<auth.PasswordResult | 'denied'>;
  signOut: () => Promise<void>;
  client: ApiClient | null;
  /** "Login As User": opens that user's account (the admin's own sign-in stays). `idempotencyKey` is one per user action. */
  impersonate: (userId: string, idempotencyKey: string) => Promise<void>;
  /** Back to the admin's own account. */
  endImpersonation: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [me, setMe] = useState<Me | null>(null);

  // set below, once loadMe exists: the client is made first
  const passEnded = useRef<(token: string) => void>(() => undefined);

  const client = useMemo(
    () =>
      createClient({
        baseUrl: config.apiBaseUrl,
        appVersion: getAppVersion(),
        getToken: auth.accessToken,
        refreshToken: auth.refresh,
        getPass: currentPass,
        onPassEnded: (token) => passEnded.current(token),
        onSignedOut: () => {
          void clearPass();
          setMe(null);
          setStatus('signedOut');
        },
        uuid: newId,
        // expo/fetch can read an answer piece by piece (the assistant's streamed answer); loaded only when a stream is asked for
        streamFetch: ((...a: Parameters<typeof fetch>) =>
          (require('expo/fetch') as { fetch: typeof fetch }).fetch(...a)) as typeof fetch,
      }),
    [],
  );

  const loadMe = useCallback(async function load(c: ApiClient): Promise<boolean> {
    try {
      setMe(await c.get<Me>('/me'));
      setStatus('signedIn');
      // like the web (main.js): lets the security centre and audit trail show this sign-in; best effort, never blocks
      // not from inside another account: that would mark the user as having signed in
      if (!currentPass()) void c.post('/me/sign-in-seen', { body: {} }).catch(() => undefined);
      return true;
    } catch (e) {
      // the pass was refused: onPassEnded is already bringing the admin back
      if (e instanceof ApiError && e.code === 'IMPERSONATION_ENDED') return false;
      // the user's account cannot be opened for another reason: drop the pass and load the admin's own account
      if (currentPass()) {
        await clearPass();
        return load(c);
      }
      await auth.signOut();
      setMe(null);
      setStatus('signedOut');
      return false;
    }
  }, []);

  useEffect(() => {
    if (!client) return;
    passEnded.current = (token) => {
      if (currentPass()?.token !== token) return;
      setStatus('loading');
      void clearPass().then(() => loadMe(client));
    };
    void auth.restore().then(async (has) => {
      if (has) {
        await loadPass();
        await loadMe(client);
      } else {
        await clearPass();
        setStatus('signedOut');
      }
    });
  }, [client, loadMe]);

  const value = useMemo<AuthState>(
    () => ({
      status,
      me,
      client,
      signIn: async (hint) => {
        if (client && (await auth.signIn(hint))) {
          await clearPass();
          await loadMe(client);
        }
      },
      signInWithPassword: async (u, p) => {
        const r = await auth.signInWithPassword(u, p);
        if (r !== 'ok' || !client) return r;
        await clearPass();
        // signed in at Keycloak but the API refused this user: say so instead of silently returning to the login page
        return (await loadMe(client)) ? 'ok' : 'denied';
      },
      signOut: async () => {
        // record the end of an open session first, while the admin is still signed in
        if (currentPass()) await client.post('/impersonation:end', { body: {} }).catch(() => undefined);
        await clearPass();
        await auth.signOut();
        setMe(null);
        setStatus('signedOut');
      },
      impersonate: async (userId, idempotencyKey) => {
        const pass = await client.post<Pass>(`/users/${encodeURIComponent(userId)}:impersonate`, {
          body: {},
          idempotencyKey,
        });
        await savePass(pass);
        setStatus('loading');
        await loadMe(client);
      },
      endImpersonation: async () => {
        // the server records the end and refuses the pass from then on; it is dropped here either way
        await client.post('/impersonation:end', { body: {} }).catch(() => undefined);
        setStatus('loading');
        await clearPass();
        await loadMe(client);
      },
    }),
    [status, me, client, loadMe],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
