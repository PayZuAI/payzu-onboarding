// Messages from the journey to the app. The page only tells what the screen is doing; the state of the proposal
// comes to your backend by callback and by reading the API.

import { URL } from './url.js';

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

const SAFE_EXTERNAL_SCHEMES: ReadonlySet<string> = new Set(['https:', 'http:', 'mailto:', 'tel:', 'sms:']);
const DECIDED_STATUSES: ReadonlySet<string> = new Set(['APPROVED', 'REPROVED']);
const CLOSED_REASONS: ReadonlySet<string> = new Set(['expired', 'unavailable', 'canceled', 'completed']);
const VIEWPORTS: ReadonlySet<string> = new Set(['content', 'full']);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isSafeExternalUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  try {
    return SAFE_EXTERNAL_SCHEMES.has(new URL(value).protocol);
  } catch {
    return false;
  }
};

// A fresh secret for one WebView. The journey page (the top frame) echoes it in every message; a frame of another
// origin inside the page cannot read it, so a message without it is not the journey's.
export const createNonce = (): string => {
  const bytes = new Uint8Array(16);
  const crypto = (globalThis as { crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  if (!crypto || typeof crypto.getRandomValues !== 'function') {
    throw new Error('crypto.getRandomValues é necessário para gerar o nonce seguro da WebView.');
  }
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

// Runs in the top frame before the page loads: the page reads the nonce from here.
export const injectedScriptOf = (nonce: string): string =>
  `window.__payzuAccountOpening=Object.freeze({nonce:${JSON.stringify(nonce)}});true;`;

// The event of one `onMessage` string, or null when it is not the journey's (wrong envelope, wrong nonce).
export const parseBridgeMessage = (raw: string, nonce: string): AccountOpeningEvent | null => {
  if (typeof nonce !== 'string' || nonce.length === 0) return null;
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
  if (typeof parsed.type !== 'string') return null;
  const proposalId = typeof parsed.proposalId === 'string' ? parsed.proposalId : null;
  switch (parsed.type) {
    case 'ready':
    case 'session-required':
    case 'submitted':
      return { type: parsed.type, proposalId };
    case 'step': {
      if (
        typeof parsed.step !== 'string' ||
        typeof parsed.stepType !== 'string' ||
        typeof parsed.position !== 'number' ||
        !Number.isInteger(parsed.position) ||
        typeof parsed.total !== 'number' ||
        !Number.isInteger(parsed.total) ||
        typeof parsed.viewport !== 'string' ||
        !VIEWPORTS.has(parsed.viewport)
      ) {
        return null;
      }
      return {
        type: 'step',
        proposalId,
        step: parsed.step,
        stepType: parsed.stepType,
        position: parsed.position,
        total: parsed.total,
        viewport: parsed.viewport as 'content' | 'full',
      };
    }
    case 'decided':
      if (typeof parsed.status !== 'string' || !DECIDED_STATUSES.has(parsed.status)) return null;
      return { type: 'decided', proposalId, status: parsed.status as 'APPROVED' | 'REPROVED' };
    case 'closed':
      if (typeof parsed.reason !== 'string' || !CLOSED_REASONS.has(parsed.reason)) return null;
      return {
        type: 'closed',
        proposalId,
        reason: parsed.reason as 'expired' | 'unavailable' | 'canceled' | 'completed',
      };
    case 'external-link':
      if (!isSafeExternalUrl(parsed.url)) return null;
      return { type: 'external-link', proposalId, url: parsed.url };
    case 'error':
      if (typeof parsed.code !== 'string') return null;
      return { type: 'error', proposalId, code: parsed.code };
    default:
      return null;
  }
};
