import { AccountOpeningError, isRecord } from './errors.js';

export type TokenProvider = () => string | Promise<string>;

// How the client proves who it is. `google`: the ID token of the Google service account the process runs as
// (Cloud Run, GCE, or local credentials) is exchanged for the API's token; the service account must hold a grant for
// the tenant. `token`: a token of the API obtained elsewhere, as is or by a function called when one is needed.
export type AuthOptions =
  { google: { audience?: string } | true } | { token: string | TokenProvider } | { idToken: string | TokenProvider };

export interface TokenExchangeOptions {
  baseUrl: string;
  audience: string;
  scopes?: string[];
  fetch: typeof fetch;
  timeoutMs?: number;
  // The clock, for tests.
  now?: () => number;
}

const EXCHANGE_PATH = '/oauth/token';
const GRANT_TYPE = 'urn:ietf:params:oauth:grant-type:token-exchange';
const ID_TOKEN_TYPE = 'urn:ietf:params:oauth:token-type:id_token';
const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_TIMEOUT_MS = 2_147_483_647;
const DEFAULT_EXPIRES_IN_SECONDS = 900;
const MAX_EXPIRES_IN_SECONDS = 86_400;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
// Tokens are renewed a minute before they expire so a request never leaves with one about to be refused; a token
// that lives less than two minutes (the API caps it by the ID token's own remaining life) is renewed at half-life,
// so the cache is never useless.
const RENEWAL_MARGIN_MS = 60_000;

export const isSecureDestination = (url: string): boolean => {
  const parsed = URL.canParse(url) ? new URL(url) : null;
  return (
    parsed !== null &&
    (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(parsed.hostname)))
  );
};

export const ensureSecureUrl = (url: string): string => {
  if (!isSecureDestination(url)) {
    throw new AccountOpeningError('baseUrl precisa ser https (http só em localhost).', { kind: 'invalid_request' });
  }
  return url;
};

export const timeoutMsOf = (value: number | undefined): number => {
  if (value === undefined) return DEFAULT_TIMEOUT_MS;
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0 || value > MAX_TIMEOUT_MS) {
    throw new AccountOpeningError(`timeoutMs precisa ser um inteiro positivo até ${MAX_TIMEOUT_MS}.`, {
      kind: 'invalid_request',
    });
  }
  return value;
};

interface CachedToken {
  value: string;
  renewAt: number;
}

// Exchanges a Google ID token for the API's access token (RFC 8693) and keeps it until it is about to expire.
export class TokenExchange {
  private cached: CachedToken | null = null;
  private pending: Promise<string> | null = null;

  private readonly timeoutMs: number;

  constructor(
    private readonly idToken: TokenProvider,
    private readonly options: TokenExchangeOptions,
  ) {
    ensureSecureUrl(options.baseUrl);
    this.timeoutMs = timeoutMsOf(options.timeoutMs);
  }

  async token(): Promise<string> {
    if (this.cached && this.cached.renewAt > this.now()) return this.cached.value;
    this.pending ??= this.exchange().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  private async exchange(): Promise<string> {
    const subjectToken = await this.idToken();
    const signal = AbortSignal.timeout(this.timeoutMs);
    const response = await this.options.fetch(`${this.options.baseUrl}${EXCHANGE_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        grant_type: GRANT_TYPE,
        subject_token_type: ID_TOKEN_TYPE,
        subject_token: subjectToken,
        audience: this.options.audience,
        ...(this.options.scopes ? { scope: this.options.scopes.join(' ') } : {}),
      }),
      redirect: 'error',
      signal,
    });
    const body: unknown = await response.json().catch(() => {
      signal.throwIfAborted();
      return undefined;
    });
    if (!response.ok || !isRecord(body) || typeof body.access_token !== 'string' || body.access_token.length === 0) {
      const error = isRecord(body) ? body : {};
      throw new AccountOpeningError(
        `A troca de token falhou (${response.status}${typeof error.error === 'string' ? `, ${error.error}` : ''}).`,
        {
          kind: 'auth',
          status: response.status,
          code: typeof error.error === 'string' ? error.error : undefined,
          problem: error,
        },
      );
    }
    const rawExpires =
      typeof body.expires_in === 'number' && Number.isFinite(body.expires_in)
        ? body.expires_in
        : DEFAULT_EXPIRES_IN_SECONDS;
    const expiresIn = Math.min(MAX_EXPIRES_IN_SECONDS, Math.max(0, rawExpires));
    const lifetimeMs = expiresIn * 1000;
    const marginMs = Math.min(RENEWAL_MARGIN_MS, Math.floor(lifetimeMs / 2));
    this.cached = { value: body.access_token, renewAt: this.now() + lifetimeMs - marginMs };
    return body.access_token;
  }

  private now(): number {
    return this.options.now?.() ?? Date.now();
  }
}

// The ID token of the service account this process runs as, for the API's audience, through the official Google
// library (metadata server on Cloud Run and GCE, application default credentials elsewhere). Loaded only when used,
// so a client with its own token never needs the library installed.
export const googleIdTokenProvider = (audience: string): TokenProvider => {
  const cache: { client: Promise<{ fetchIdToken: (audience: string) => Promise<string> }> | null } = { client: null };
  return async () => {
    cache.client ??= import('google-auth-library').then(async (library) => {
      const auth = new library.GoogleAuth();
      const idTokenClient = await auth.getIdTokenClient(audience);
      return idTokenClient.idTokenProvider;
    });
    const provider = await cache.client.catch((error: unknown) => {
      cache.client = null;
      throw new AccountOpeningError(
        'Não foi possível obter o ID token da conta de serviço: instale google-auth-library e rode com credenciais do Google.',
        { kind: 'auth', cause: error },
      );
    });
    return provider.fetchIdToken(audience).catch((error: unknown) => {
      throw new AccountOpeningError('Não foi possível obter o ID token da conta de serviço.', {
        kind: 'auth',
        cause: error,
      });
    });
  };
};

const providerOf = (value: string | TokenProvider): TokenProvider =>
  typeof value === 'function' ? value : () => value;

export const accessTokenProviderOf = (auth: AuthOptions, options: TokenExchangeOptions): TokenProvider => {
  if ('token' in auth) return providerOf(auth.token);
  if ('idToken' in auth) {
    const exchange = new TokenExchange(providerOf(auth.idToken), options);
    return () => exchange.token();
  }
  const googleAudience = auth.google === true ? undefined : auth.google.audience;
  const exchange = new TokenExchange(googleIdTokenProvider(googleAudience ?? options.baseUrl), options);
  return () => exchange.token();
};
