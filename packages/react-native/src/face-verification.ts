import type { AccountOpeningEvent } from './bridge.js';
import { assertAppEmbedUrl } from './webview-props.js';

// What the face verification tells the app about the screen. It is a hint for the interface: the official result comes
// to your backend, by callback and by reading the API.
export type FaceVerificationEvent = { verificationId: string | null } & (
  | { type: 'ready' }
  | { type: 'closed'; reason: 'expired' | 'unavailable' | 'canceled' | 'completed' }
  | { type: 'external-link'; url: string }
  | { type: 'error'; code: string }
);

export type FaceVerificationEventType = FaceVerificationEvent['type'];

// The bridge is the journey's; what only an account opening says (its steps, its decision) is not told here.
export const faceEventOf = (
  event: AccountOpeningEvent,
  verificationId: string | null,
): FaceVerificationEvent | null => {
  switch (event.type) {
    case 'ready':
      return { type: event.type, verificationId };
    case 'closed':
      return { type: event.type, reason: event.reason, verificationId };
    case 'external-link':
      return { type: event.type, url: event.url, verificationId };
    case 'error':
      return { type: event.type, code: event.code, verificationId };
    default:
      return null;
  }
};

const EMBED_PREFIX = '/embed/';
const CANCEL_TIMEOUT_MS = 5_000;

// In the link's own origin, whatever domain the API put it in.
export const cancelUrlOf = (url: string): string => {
  const { origin, pathname } = assertAppEmbedUrl(url);
  return `${origin}/api/journey/face-authentications/${pathname.slice(EMBED_PREFIX.length)}/actions/cancel`;
};

// Tells the service the person left. Best effort: an attempt it does not reach expires by itself.
export const cancelFaceVerification = async (url: string): Promise<void> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CANCEL_TIMEOUT_MS);
  try {
    await fetch(cancelUrlOf(url), { method: 'POST', credentials: 'omit', signal: controller.signal });
  } catch {
    return;
  } finally {
    clearTimeout(timer);
  }
};
