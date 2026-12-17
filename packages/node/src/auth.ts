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
  // The clock, for tests.
  now?: () => number;
}

const EXCHANGE_PATH = '/oauth/token';
const GRANT_TYPE = 'urn:ietf:params:oauth:grant-type:token-exchange';
const ID_TOKEN_TYPE = 'urn:ietf:params:oauth:token-type:id_token';
// Tokens are renewed a minute before they expire so a request never leaves with one about to be refused; a token
// that lives less than two minutes (the API caps it by the ID token's own remaining life) is renewed at half-life,
// so the cache is never useless.
const RENEWAL_MARGIN_MS = 60_000;

interface CachedToken {
  value: string;
  renewAt: number;
}

// Exchanges a Google ID token for the API's access token (RFC 8693) and keeps it until it is about to expire.
export class TokenExchange {
  private cached: CachedToken | null = null;
  private pending: Promise<string> | null = null;

  constructor(
    private readonly idToken: TokenProvider,
    private readonly options: TokenExchangeOptions,
  ) {}

  async token(): Promise<string> {
    if (this.cached && this.cached.renewAt > this.now()) return this.cached.value;
    this.pending ??= this.exchange().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  private async exchange(): Promise<string> {
    const subjectToken = await this.idToken();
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
    });
    const body: unknown = await response.json().catch(() => undefined);
    if (!response.ok || !isRecord(body) || typeof body.access_token !== 'string') {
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
    const expiresIn = typeof body.expires_in === 'number' ? body.expires_in : 900;
    const lifetimeMs = Math.max(0, expiresIn) * 1000;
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
    return provider.fetchIdToken(audience);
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
