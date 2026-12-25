// What keeps the journey off the screen: the WebView could not reach the page (network), the page's server refused
// the top frame (HTTP status), the content process died, or nothing arrived in time. The view shows each one with
// "try again" already offered; the proposal's state is untouched by any of them.
export type AccountOpeningLoadError =
  | { kind: 'network'; code: number | null; description: string | null; url: string | null }
  | { kind: 'http'; status: number; url: string | null }
  | { kind: 'crash'; didCrash: boolean | null }
  | { kind: 'timeout' }
  | { kind: 'unsupported'; description: string };

export type AccountOpeningLoadErrorKind = AccountOpeningLoadError['kind'];

export interface NativeLoadError {
  code?: number;
  description?: string;
  url?: string;
}

export interface NativeHttpError {
  statusCode?: number;
  url?: string;
}

const HTTP_ERROR_FLOOR = 400;
// A navigation the WebView itself cancelled (iOS -999, WebKit 102): the policy said no, nothing is wrong.
const CANCELLED_NAVIGATION_CODES: ReadonlySet<number> = new Set([-999, 102]);

export const isCancelledNavigation = (event: NativeLoadError): boolean =>
  typeof event.code === 'number' && CANCELLED_NAVIGATION_CODES.has(event.code);

export const networkErrorOf = (event: NativeLoadError): AccountOpeningLoadError => ({
  kind: 'network',
  code: typeof event.code === 'number' ? event.code : null,
  description: typeof event.description === 'string' && event.description.length > 0 ? event.description : null,
  url: typeof event.url === 'string' ? event.url : null,
});

// Only the top frame's answer reaches `onHttpError`; below 400 the page is there.
export const httpErrorOf = (event: NativeHttpError): AccountOpeningLoadError | null =>
  typeof event.statusCode === 'number' && event.statusCode >= HTTP_ERROR_FLOOR
    ? { kind: 'http', status: event.statusCode, url: typeof event.url === 'string' ? event.url : null }
    : null;

export const crashErrorOf = (didCrash: unknown): AccountOpeningLoadError => ({
  kind: 'crash',
  didCrash: typeof didCrash === 'boolean' ? didCrash : null,
});

export const TIMEOUT_ERROR: AccountOpeningLoadError = { kind: 'timeout' };

export const UNSUPPORTED_CRYPTO_ERROR: AccountOpeningLoadError = {
  kind: 'unsupported',
  description: 'crypto.getRandomValues é necessário para gerar o nonce seguro da WebView.',
};

export interface AccountOpeningMessages {
  loading: string;
  errorTitle: string;
  networkHint: string;
  // `{status}` is replaced by the HTTP status.
  httpHint: string;
  crashHint: string;
  retry: string;
}

export const DEFAULT_MESSAGES: AccountOpeningMessages = {
  loading: 'Carregando…',
  errorTitle: 'Não foi possível carregar a abertura de conta.',
  networkHint: 'Verifique a conexão e tente de novo.',
  httpHint: 'O serviço respondeu com erro {status}. Tente de novo em instantes.',
  crashHint: 'A página parou de responder. Tente de novo.',
  retry: 'Tentar de novo',
};

export const messagesOf = (overrides: Partial<AccountOpeningMessages> | undefined): AccountOpeningMessages => ({
  ...DEFAULT_MESSAGES,
  ...overrides,
});

export const hintOf = (error: AccountOpeningLoadError, messages: AccountOpeningMessages): string => {
  switch (error.kind) {
    case 'http':
      return messages.httpHint.replace('{status}', String(error.status));
    case 'crash':
      return messages.crashHint;
    case 'network':
    case 'timeout':
      return messages.networkHint;
    case 'unsupported':
      return error.description;
    default: {
      const unreachable: never = error;
      return unreachable;
    }
  }
};
