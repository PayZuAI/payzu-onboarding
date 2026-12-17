// Messages from the journey to the app. The page only tells what the screen is doing; the state of the proposal
// comes to your backend by callback and by reading the API.

export const BRIDGE_SOURCE = 'payzu-onboarding';
export const BRIDGE_VERSION = 1;

export type AccountOpeningEvent = { proposalId: string | null } & (
  | { type: 'ready' }
  | { type: 'step'; step: string; stepType: string; position: number; total: number; viewport: 'content' | 'full' }
  | { type: 'session-required' }
  | { type: 'submitted' }
  | { type: 'decided'; status: 'APPROVED' | 'REPROVED' }
  | { type: 'closed'; reason: 'expired' | 'unavailable' | 'canceled' | 'completed' }
  | { type: 'external-link'; url: string }
  | { type: 'error'; code: string }
);

export type AccountOpeningEventType = AccountOpeningEvent['type'];

const EVENT_TYPES: ReadonlySet<string> = new Set([
  'ready',
  'step',
  'session-required',
  'submitted',
  'decided',
  'closed',
  'external-link',
  'error',
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// A fresh secret for one WebView. The journey page (the top frame) echoes it in every message; a frame of another
// origin inside the page cannot read it, so a message without it is not the journey's.
export const createNonce = (): string => {
  const bytes = new Uint8Array(16);
  const crypto = (globalThis as { crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  if (crypto && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

// Runs in the top frame before the page loads: the page reads the nonce from here.
export const injectedScriptOf = (nonce: string): string =>
  `window.__payzuAccountOpening=Object.freeze({nonce:${JSON.stringify(nonce)}});true;`;

// The event of one `onMessage` string, or null when it is not the journey's (wrong envelope, wrong nonce).
export const parseBridgeMessage = (raw: string, nonce: string): AccountOpeningEvent | null => {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 8192) return null;
  const parsed: unknown = (() => {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  })();
  if (!isRecord(parsed) || parsed.source !== BRIDGE_SOURCE || parsed.version !== BRIDGE_VERSION) return null;
  if (parsed.nonce !== nonce) return null;
  if (typeof parsed.type !== 'string' || !EVENT_TYPES.has(parsed.type)) return null;
  const proposalId = typeof parsed.proposalId === 'string' ? parsed.proposalId : null;
  const { source: _source, version: _version, nonce: _nonce, ...event } = parsed;
  return { ...event, proposalId } as AccountOpeningEvent;
};
