export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  requestId?: string;
  errors?: { path?: (string | number)[]; code?: string; message?: string }[];
  [extra: string]: unknown;
}

export type AccountOpeningErrorKind = 'api' | 'auth' | 'network' | 'invalid_request';

export interface AccountOpeningErrorDetails {
  readonly kind: AccountOpeningErrorKind;
  readonly status?: number | undefined;
  readonly code?: string | undefined;
  readonly requestId?: string | undefined;
  readonly problem?: ProblemDetails | undefined;
  readonly cause?: unknown;
}

// Every refusal of the API, as one error: decide by `code` (stable, snake_case), never by the message. `problem` is
// the body as the API sent it, with whatever extra fields the refusal carries (`errors`, `currentVersion`...).
export class AccountOpeningError extends Error {
  override readonly name = 'AccountOpeningError';
  readonly kind: AccountOpeningErrorKind;
  readonly status: number | undefined;
  readonly code: string | undefined;
  readonly requestId: string | undefined;
  readonly problem: ProblemDetails | undefined;
  override readonly cause: unknown;

  constructor(message: string, details: AccountOpeningErrorDetails) {
    super(message);
    this.kind = details.kind;
    this.status = details.status;
    this.code = details.code;
    this.requestId = details.requestId;
    this.problem = details.problem;
    this.cause = details.cause;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  static fromProblem(status: number, body: unknown): AccountOpeningError {
    const problem = isRecord(body) ? (body as ProblemDetails) : undefined;
    const code = typeof problem?.code === 'string' ? problem.code : undefined;
    const detail = typeof problem?.detail === 'string' ? problem.detail : undefined;
    return new AccountOpeningError(detail ?? `A API respondeu ${status}${code ? ` (${code})` : ''}.`, {
      kind: 'api',
      status,
      code,
      requestId: typeof problem?.requestId === 'string' ? problem.requestId : undefined,
      problem,
    });
  }
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
