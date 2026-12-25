import createClient, { type Client, type Middleware } from 'openapi-fetch';
import { accessTokenProviderOf, ensureSecureUrl, timeoutMsOf, type AuthOptions, type TokenProvider } from './auth.js';
import { AccountOpeningError } from './errors.js';
import type { paths } from './generated/api.js';

export interface AccountOpeningOptions {
  // Base URL of the API (`https://api.abrirconta.payzu.com.br`), without a trailing slash.
  baseUrl: string;
  // The tenant the client acts for: the `audience` of the token exchange.
  audience: string;
  auth: AuthOptions;
  // Scopes to ask for in the exchange; absent, every scope of the grant.
  scopes?: string[];
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export type ApiClient = Client<paths>;

const normalizeBaseUrl = (baseUrl: string): string => baseUrl.replace(/\/+$/, '');

const requireOption = (value: string | undefined, name: string): string => {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new AccountOpeningError(`Informe ${name} ao criar o cliente.`, { kind: 'invalid_request' });
  }
  return value;
};

const combineSignals = (existing: AbortSignal, deadline: AbortSignal): AbortSignal => {
  if (typeof AbortSignal.any === 'function') return AbortSignal.any([existing, deadline]);
  const controller = new AbortController();
  const abort = (source: AbortSignal) => {
    if (!controller.signal.aborted) controller.abort(source.reason);
  };
  if (existing.aborted) {
    abort(existing);
    return controller.signal;
  }
  if (deadline.aborted) {
    abort(deadline);
    return controller.signal;
  }
  const onExisting = () => {
    deadline.removeEventListener('abort', onDeadline);
    abort(existing);
  };
  const onDeadline = () => {
    existing.removeEventListener('abort', onExisting);
    abort(deadline);
  };
  existing.addEventListener('abort', onExisting, { once: true });
  deadline.addEventListener('abort', onDeadline, { once: true });
  return controller.signal;
};

const guardedFetchOf = (baseFetch: typeof fetch, timeoutMs: number): typeof fetch => {
  const guarded: typeof fetch = (input, init) => {
    const deadline = AbortSignal.timeout(timeoutMs);
    const existingSignal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    const signal = existingSignal ? combineSignals(existingSignal, deadline) : deadline;
    return baseFetch(input, { ...init, redirect: 'error', signal });
  };
  return guarded;
};

// The typed HTTP client behind every resource: adds the bearer token to each request and turns every refusal into
// an AccountOpeningError.
export const buildApiClient = (options: AccountOpeningOptions): { client: ApiClient; token: TokenProvider } => {
  const baseUrl = ensureSecureUrl(normalizeBaseUrl(requireOption(options.baseUrl, 'baseUrl')));
  const audience = requireOption(options.audience, 'audience');
  const timeoutMs = timeoutMsOf(options.timeoutMs);
  const fetchApi = options.fetch ?? globalThis.fetch;
  const token = accessTokenProviderOf(options.auth, {
    baseUrl,
    audience,
    timeoutMs,
    ...(options.scopes ? { scopes: options.scopes } : {}),
    fetch: fetchApi,
  });
  const client = createClient<paths>({ baseUrl, fetch: guardedFetchOf(fetchApi, timeoutMs) });
  const authorization: Middleware = {
    // Checked on every request too: `api` lets a call pick another baseUrl.
    async onRequest({ request }) {
      ensureSecureUrl(request.url);
      request.headers.set('authorization', `Bearer ${await token()}`);
      request.headers.set('accept', 'application/json');
      return request;
    },
  };
  client.use(authorization);
  return { client, token };
};

interface CallResult<Data> {
  data?: Data;
  error?: unknown;
  response: Response;
}

// Runs one typed call and unwraps it: the data on success, an AccountOpeningError otherwise (the API's problem body,
// a failed network, or an unexpected answer).
export const unwrap = async <Data>(call: Promise<CallResult<Data>>): Promise<Data> => {
  const result = await call.catch((cause: unknown) => {
    if (cause instanceof AccountOpeningError) throw cause;
    throw new AccountOpeningError('Falha de rede ao chamar a API de abertura de conta.', { kind: 'network', cause });
  });
  if (result.error !== undefined || !result.response.ok) {
    throw AccountOpeningError.fromProblem(result.response.status, result.error);
  }
  return result.data as Data;
};
