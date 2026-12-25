import { createHmac, timingSafeEqual } from 'node:crypto';
import { AccountOpeningError, isRecord } from './errors.js';
import type { components } from './generated/api.js';

export const CALLBACK_SIGNATURE_HEADER = 'x-callback-signature';
export const CALLBACK_TIMESTAMP_HEADER = 'x-callback-timestamp';
export const CALLBACK_EVENT_HEADER = 'x-callback-event';
export const CALLBACK_ID_HEADER = 'x-callback-id';
const DEFAULT_TOLERANCE_SECONDS = 300;
const TIMESTAMP_DIGITS = /^\d{1,18}$/;

// The body of a delivery, typed from the contract: `event` narrows `data`.
export type CallbackEnvelope = components['schemas']['CallbackEnvelope'];
export type CallbackEvent = CallbackEnvelope['event'];

// An event this version does not know yet: new events may be added to the contract at any time. The envelope is
// verified as for any other; `data` comes as it was sent. `isKnownCallback` sets it apart before a `switch` on
// `event` narrows the known ones.
export interface UnknownCallbackEnvelope extends Omit<CallbackEnvelope, 'event' | 'data'> {
  event: string;
  proposal: components['schemas']['ProposalSummary'];
  data: Record<string, unknown>;
}
export type VerifiedCallback = CallbackEnvelope | UnknownCallbackEnvelope;

// What `data.status` each event may carry; null for the event whose `data` has no status.
const DATA_STATUS: Readonly<Record<CallbackEvent, readonly string[] | null>> = {
  'proposal.submitted': ['IN_ANALYSIS'],
  'proposal.waiting_data': ['WAITING_DATA'],
  'proposal.decided': ['APPROVED', 'REPROVED'],
  'proposal.kyc_revoked': null,
  'proposal.closed': ['CANCELED', 'EXPIRED'],
  'account_opening.delivered': ['DELIVERED'],
  'face_authentication.updated': ['approved', 'rejected', 'expired', 'canceled'],
};

const FACE_STATUSES: readonly string[] = ['pending', 'approved', 'rejected', 'expired', 'canceled'];

const isEvent = (value: unknown): value is CallbackEvent =>
  typeof value === 'string' && Object.hasOwn(DATA_STATUS, value);

export const isKnownCallback = (envelope: VerifiedCallback): envelope is CallbackEnvelope => isEvent(envelope.event);

// The contract's format for `occurredAt`: an RFC 3339 date and time.
const DATE_TIME =
  /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;

// Every reason carries its code; the description is in it too, null when there is none.
const areReasons = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.every(
    (reason) =>
      isRecord(reason) &&
      typeof reason.code === 'string' &&
      (reason.description === null || typeof reason.description === 'string'),
  );

const isNullableText = (value: unknown): boolean => value === null || (typeof value === 'string' && value !== '');

const isNullableDateTime = (value: unknown): boolean =>
  value === null || (typeof value === 'string' && DATE_TIME.test(value));

const isHolder = (value: unknown): boolean =>
  isRecord(value) &&
  isNullableText(value.name) &&
  isNullableText(value.email) &&
  isNullableDateTime(value.emailVerifiedAt);

// The face authentication as its read answers it; `company_tax_id` only comes when the attempt was created with one.
const isFaceAuthentication = (value: unknown): boolean =>
  isRecord(value) &&
  [value.id, value.external_id].every((field) => typeof field === 'string' && field !== '') &&
  typeof value.status === 'string' &&
  FACE_STATUSES.includes(value.status) &&
  [value.tax_id, value.company_tax_id ?? null, value.rejection_reason].every(isNullableText) &&
  isNullableDateTime(value.finished_at);

// The shape each event promises, checked before the body is handed over as that event: a signed body that does not
// keep the promise is refused, never returned half typed. An unknown event only has to keep the envelope's, with
// `occurredAt` in the contract's format, as in the verifiers of the other languages.
const isEnvelope = (value: Record<string, unknown>): value is Record<string, unknown> & VerifiedCallback => {
  const { proposal, data } = value;
  if (
    typeof value.id !== 'string' ||
    typeof value.occurredAt !== 'string' ||
    !DATE_TIME.test(value.occurredAt) ||
    typeof value.attempt !== 'number' ||
    !Number.isInteger(value.attempt) ||
    value.attempt < 1
  ) {
    return false;
  }
  if (typeof value.event !== 'string' || !isRecord(data)) return false;
  const hasSubject =
    value.event === 'face_authentication.updated'
      ? isFaceAuthentication(value.face_authentication)
      : isRecord(proposal) && typeof proposal.id === 'string';
  if (!hasSubject) return false;
  if (!isEvent(value.event)) return true;
  const statuses = DATA_STATUS[value.event];
  if (statuses && (typeof data.status !== 'string' || !statuses.includes(data.status))) return false;
  if (value.event === 'proposal.waiting_data') {
    return (
      areReasons(data.reasons) && Array.isArray(data.steps) && data.steps.every((step) => typeof step === 'string')
    );
  }
  if (value.event === 'proposal.kyc_revoked') return areReasons(data.reasons);
  if (value.event === 'face_authentication.updated') return isNullableText(data.rejection_reason);
  if (value.event === 'account_opening.delivered') {
    const { account, holder } = data;
    if (!isRecord(account) || !isHolder(holder)) return false;
    // The register's key and the account's id are never empty; branch and number go as the bank gave them.
    return (
      [data.bankReference, account.providerAccountId].every((field) => typeof field === 'string' && field !== '') &&
      [account.branch, account.accountNumber].every((field) => typeof field === 'string')
    );
  }
  return true;
};

export interface VerifyCallbackInput {
  // The headers as received; names are matched without regard to case.
  headers: Record<string, string | string[] | undefined> | Headers;
  // The body exactly as received, before any parsing: the signature covers the raw bytes.
  body: string | Buffer;
  secret: string;
  // How old a timestamp may be, in seconds. Replays older than this are refused.
  toleranceSeconds?: number;
  now?: Date;
}

const headerOf = (headers: VerifyCallbackInput['headers'], name: string): string | undefined => {
  if (headers instanceof Headers) return headers.get(name) ?? undefined;
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name);
  const value = entry?.[1];
  return Array.isArray(value) ? value[0] : value;
};

export const signCallback = (secret: string, timestamp: string, body: string | Buffer): string =>
  `sha256=${createHmac('sha256', secret).update(`${timestamp}.`).update(body).digest('hex')}`;

const SIGNATURE = /^sha256=([0-9a-f]{64})$/;

// Constant-time over the hex digests; anything that is not `sha256=` + 64 hex is refused before comparing.
const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch (cause) {
    throw new AccountOpeningError('Corpo do callback fora do formato.', { kind: 'invalid_request', cause });
  }
};

const sameSignature = (expected: string, given: string): boolean => {
  const ours = SIGNATURE.exec(expected);
  const theirs = SIGNATURE.exec(given);
  if (!ours?.[1] || !theirs?.[1]) return false;
  return timingSafeEqual(Buffer.from(ours[1], 'hex'), Buffer.from(theirs[1], 'hex'));
};

// Checks the signature and the timestamp of a delivery and gives the parsed envelope back. Throw-free when it
// verifies; an AccountOpeningError (`kind: 'invalid_request'`) otherwise. Decide idempotently by `id`: the same
// event may be delivered more than once. An event this version does not know comes back as an
// UnknownCallbackEnvelope: ignore it and answer 2xx.
export const verifyCallback = (input: VerifyCallbackInput): VerifiedCallback => {
  if (typeof input.secret !== 'string' || input.secret.length === 0) {
    throw new AccountOpeningError('Informe o segredo do callback.', { kind: 'invalid_request' });
  }
  const timestamp = headerOf(input.headers, CALLBACK_TIMESTAMP_HEADER);
  const signature = headerOf(input.headers, CALLBACK_SIGNATURE_HEADER);
  if (!timestamp || !signature) {
    throw new AccountOpeningError('Callback sem assinatura ou sem timestamp.', { kind: 'invalid_request' });
  }
  const tolerance = input.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  if (typeof tolerance !== 'number' || !Number.isFinite(tolerance) || tolerance < 0) {
    throw new AccountOpeningError('Tolerância do timestamp do callback inválida.', { kind: 'invalid_request' });
  }
  const nowMs = (input.now ?? new Date()).getTime();
  if (!Number.isFinite(nowMs)) {
    throw new AccountOpeningError('Data de referência do callback inválida.', { kind: 'invalid_request' });
  }
  const issuedAt = TIMESTAMP_DIGITS.test(timestamp) ? Number(timestamp) : Number.NaN;
  const nowSeconds = Math.floor(nowMs / 1000);
  if (!Number.isSafeInteger(issuedAt) || Math.abs(nowSeconds - issuedAt) > tolerance) {
    throw new AccountOpeningError('Callback com timestamp fora da janela aceita.', { kind: 'invalid_request' });
  }
  if (!sameSignature(signCallback(input.secret, timestamp, input.body), signature)) {
    throw new AccountOpeningError('Assinatura do callback não confere.', { kind: 'invalid_request' });
  }
  const parsed = parseJson(typeof input.body === 'string' ? input.body : input.body.toString('utf8'));
  if (!isRecord(parsed) || !isEnvelope(parsed)) {
    throw new AccountOpeningError('Corpo do callback fora do formato.', { kind: 'invalid_request' });
  }
  return parsed;
};
