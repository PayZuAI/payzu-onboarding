import createClient, { type Client, type Middleware } from 'openapi-fetch';
import { accessTokenProviderOf, type AuthOptions, type TokenProvider } from './auth.js';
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
}

export type ApiClient = Client<paths>;

const normalizeBaseUrl = (baseUrl: string): string => baseUrl.replace(/\/+$/, '');

const requireOption = (value: string | undefined, name: string): string => {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new AccountOpeningError(`Informe ${name} ao criar o cliente.`, { kind: 'invalid_request' });
  }
  return value;
};

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

// A destination that may carry the ID token and the API token: https only, and http only on this computer (tests,
// local API).
const isSecureDestination = (url: string): boolean => {
  const parsed = URL.canParse(url) ? new URL(url) : null;
  return (
    parsed !== null && (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && LOOPBACK.has(parsed.hostname)))
  );
};

const ensureSecureUrl = (url: string): string => {
  if (!isSecureDestination(url)) {
    throw new AccountOpeningError('baseUrl precisa ser https (http só em localhost).', { kind: 'invalid_request' });
  }
  return url;
};

// The typed HTTP client behind every resource: adds the bearer token to each request and turns every refusal into
// an AccountOpeningError.
export const buildApiClient = (options: AccountOpeningOptions): { client: ApiClient; token: TokenProvider } => {
  const baseUrl = ensureSecureUrl(normalizeBaseUrl(requireOption(options.baseUrl, 'baseUrl')));
  const audience = requireOption(options.audience, 'audience');
  const fetchApi = options.fetch ?? globalThis.fetch;
  const token = accessTokenProviderOf(options.auth, {
    baseUrl,
    audience,
    ...(options.scopes ? { scopes: options.scopes } : {}),
    fetch: fetchApi,
  });
  const client = createClient<paths>({ baseUrl, fetch: fetchApi });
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
