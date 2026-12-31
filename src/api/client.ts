import { ApiError, type Problem } from './errors';
import { readSse, type SseEvent } from './sse';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ClientOptions {
  baseUrl: string;
  /** Only for a device REGISTERED on the server (device binding, with its key). The server refuses any other id, so leave it out. */
  deviceId?: string;
  appVersion: string;
  getToken: () => Promise<string | null>;
  /** Called once after a 401. Returns the new token, or null when the session cannot be renewed. */
  refreshToken: () => Promise<string | null>;
  onSignedOut: () => void;
  uuid: () => string;
  fetchImpl?: typeof fetch;
  /** A fetch whose answer can be read piece by piece (expo/fetch on the phone); used only for streamed answers. */
  streamFetch?: typeof fetch;
  /** "Login As User": the pass of the account that is open, sent as X-Impersonation next to the admin's own token. */
  getPass?: () => { token: string; expiresAt: string } | null;
  /** The pass ran out or the server ended it: drop it. The admin stays signed in. */
  onPassEnded?: (token: string) => void;
}

export interface RequestOptions {
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  /** The version read earlier, sent as If-Match on edits. */
  version?: string | number;
  /** One key per user action. Pass the same key again when the user retries the same action. */
  idempotencyKey?: string;
  signal?: AbortSignal;
  /** Read the answer as text (for example the HTML of a printable invoice), or as raw bytes (an Excel file), instead of JSON. */
  as?: 'text' | 'bytes';
}

const isMutation = (m: Method) => m !== 'GET';

export function createClient(o: ClientOptions) {
  const doFetch = o.fetchImpl ?? fetch;

  function url(path: string, query?: RequestOptions['query']): string {
    const q = Object.entries(query ?? {}).filter(([, v]) => v !== undefined && v !== '');
    const qs = q.length ? `?${new URLSearchParams(q.map(([k, v]) => [k, String(v)])).toString()}` : '';
    return `${o.baseUrl}${path}${qs}`;
  }

  async function send(
    method: Method,
    path: string,
    opts: RequestOptions,
    token: string,
    key: string,
    corr: string,
    streamed = false,
    pass: string | null = null,
  ) {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      Accept: streamed
        ? 'text/event-stream'
        : opts.as === 'text'
          ? 'text/html'
          : opts.as === 'bytes'
            ? '*/*'
            : 'application/json',
      'X-Correlation-Id': corr,
      'X-App-Version': o.appVersion,
    };
    if (o.deviceId) headers['X-Device-Id'] = o.deviceId;
    if (pass) headers['X-Impersonation'] = pass;
    if (isMutation(method)) headers['Idempotency-Key'] = key;
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.version !== undefined) headers['If-Match'] = `"${opts.version}"`;
    try {
      return await (streamed ? (o.streamFetch ?? doFetch) : doFetch)(url(path, opts.query), {
        method,
        headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        signal: opts.signal,
      });
    } catch {
      throw new ApiError(0, null, corr);
    }
  }

  /**
   * The pass is read once per request, so a retry can never slip from the user's account into the admin's own. A pass that has run
   * out is not dropped silently (the request would then run as the admin from the user's screen): the request is refused.
   */
  function passFor(corr: string): string | null {
    const p = o.getPass?.() ?? null;
    if (!p) return null;
    if (!(Date.parse(p.expiresAt) > Date.now())) passOver(p.token, corr);
    return p.token;
  }

  function passOver(token: string, corr: string): never {
    o.onPassEnded?.(token);
    throw new ApiError(401, { title: 'IMPERSONATION_ENDED' }, corr);
  }

  /** A 401 that is about the pass, not about the admin's sign-in: it must not sign the admin out. */
  async function checkPass(res: Response, pass: string | null, corr: string) {
    if (res.status !== 401 || !pass) return;
    const body = (await res.json().catch(() => null)) as Problem | null;
    if (body?.title === 'IMPERSONATION_ENDED') passOver(pass, corr);
  }

  async function request<T>(method: Method, path: string, opts: RequestOptions = {}): Promise<T> {
    // Created once here and reused for the retry after a refresh, so a retry never creates a second document.
    const key = opts.idempotencyKey ?? o.uuid();
    const corr = o.uuid();
    const pass = passFor(corr);
    let token = await o.getToken();
    if (!token) {
      o.onSignedOut();
      throw new ApiError(401, { title: 'UNAUTHENTICATED' }, corr);
    }
    let res = await send(method, path, opts, token, key, corr, false, pass);
    await checkPass(res, pass, corr);
    if (res.status === 401) {
      token = await o.refreshToken();
      if (!token) {
        o.onSignedOut();
        throw new ApiError(401, { title: 'UNAUTHENTICATED' }, corr);
      }
      res = await send(method, path, opts, token, key, corr, false, pass);
      await checkPass(res, pass, corr);
      if (res.status === 401) {
        o.onSignedOut();
        throw new ApiError(401, { title: 'UNAUTHENTICATED' }, corr);
      }
    }
    if (res.status === 204) return null as T;
    if (opts.as === 'bytes' && res.ok) return new Uint8Array(await res.arrayBuffer()) as T;
    if (opts.as === 'text' || opts.as === 'bytes') {
      const text = await res.text();
      if (!res.ok) {
        let problem: Problem | null = null;
        try {
          problem = JSON.parse(text) as Problem;
        } catch {
          problem = null;
        }
        throw new ApiError(res.status, problem, res.headers.get('X-Correlation-Id') ?? corr);
      }
      return text as T;
    }
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok)
      throw new ApiError(res.status, data as Problem | null, res.headers.get('X-Correlation-Id') ?? corr);
    return data as T;
  }

  /**
   * A POST whose answer is a stream of server-sent events (web parity 23). Signs in and retries after a refresh like `request`.
   * An error before the stream begins is the usual JSON error. A server that answers without streaming is NOT_STREAM (the caller asks
   * again the ordinary way); an `error` event inside the stream is thrown with its code.
   */
  async function stream(
    path: string,
    opts: RequestOptions & { onEvent: (e: SseEvent) => void },
  ): Promise<void> {
    const key = opts.idempotencyKey ?? o.uuid();
    const corr = o.uuid();
    const pass = passFor(corr);
    let token = await o.getToken();
    if (!token) {
      o.onSignedOut();
      throw new ApiError(401, { title: 'UNAUTHENTICATED' }, corr);
    }
    let res = await send('POST', path, opts, token, key, corr, true, pass);
    await checkPass(res, pass, corr);
    if (res.status === 401) {
      token = await o.refreshToken();
      if (!token) {
        o.onSignedOut();
        throw new ApiError(401, { title: 'UNAUTHENTICATED' }, corr);
      }
      res = await send('POST', path, opts, token, key, corr, true, pass);
      await checkPass(res, pass, corr);
    }
    if (!res.ok) {
      let data: unknown = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (res.status === 401) o.onSignedOut();
      throw new ApiError(res.status, data as Problem | null, res.headers.get('X-Correlation-Id') ?? corr);
    }
    if (!(res.headers.get('content-type') ?? '').includes('text/event-stream'))
      throw new ApiError(502, { title: 'NOT_STREAM' }, corr);
    let failed: ApiError | null = null;
    await readSse(res, (e) => {
      if (e.name === 'error') {
        const d = (e.data ?? {}) as { code?: string; message?: string };
        failed = new ApiError(502, { title: d.code ?? 'ASSISTANT_UNAVAILABLE', detail: d.message }, corr);
      } else opts.onEvent(e);
    });
    if (failed) throw failed;
  }

  return {
    request,
    stream,
    get: <T>(p: string, opts?: RequestOptions) => request<T>('GET', p, opts),
    post: <T>(p: string, opts?: RequestOptions) => request<T>('POST', p, opts),
    put: <T>(p: string, opts?: RequestOptions) => request<T>('PUT', p, opts),
    patch: <T>(p: string, opts?: RequestOptions) => request<T>('PATCH', p, opts),
    delete: <T>(p: string, opts?: RequestOptions) => request<T>('DELETE', p, opts),
  };
}

export type ApiClient = ReturnType<typeof createClient>;
