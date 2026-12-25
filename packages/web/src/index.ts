// The journey embedded in the host's page: one iframe, the events it sends, and the permissions the capture needs.
// The page only tells what the screen is doing; the state of the proposal comes to the host's backend by callback
// and by reading the API.

export const BRIDGE_SOURCE = 'payzu-onboarding';
export const BRIDGE_VERSION = 1;

// Everything the capture inside the journey may ask of the browser. Keep it whole: a missing feature here is
// a camera that never opens.
export const IFRAME_ALLOW =
  'camera; microphone; geolocation; autoplay; encrypted-media; fullscreen; accelerometer; gyroscope; magnetometer';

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

const parseUrl = (value: string): URL | null => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

const isSafeExternalUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  const parsed = parseUrl(value);
  return parsed !== null && SAFE_EXTERNAL_SCHEMES.has(parsed.protocol);
};

// The envelope of a message from the journey, or null for anything else arriving on the window (other widgets,
// browser extensions, a frame of the page that is not the journey).
export const parseBridgeMessage = (data: unknown): AccountOpeningEvent | null => {
  if (!isRecord(data) || data.source !== BRIDGE_SOURCE || data.version !== BRIDGE_VERSION) return null;
  if (typeof data.type !== 'string') return null;
  const proposalId = typeof data.proposalId === 'string' ? data.proposalId : null;
  switch (data.type) {
    case 'ready':
    case 'session-required':
    case 'submitted':
      return { type: data.type, proposalId };
    case 'step': {
      if (
        typeof data.step !== 'string' ||
        typeof data.stepType !== 'string' ||
        typeof data.position !== 'number' ||
        !Number.isInteger(data.position) ||
        typeof data.total !== 'number' ||
        !Number.isInteger(data.total) ||
        typeof data.viewport !== 'string' ||
        !VIEWPORTS.has(data.viewport)
      ) {
        return null;
      }
      return {
        type: 'step',
        proposalId,
        step: data.step,
        stepType: data.stepType,
        position: data.position,
        total: data.total,
        viewport: data.viewport as 'content' | 'full',
      };
    }
    case 'decided':
      if (typeof data.status !== 'string' || !DECIDED_STATUSES.has(data.status)) return null;
      return { type: 'decided', proposalId, status: data.status as 'APPROVED' | 'REPROVED' };
    case 'closed':
      if (typeof data.reason !== 'string' || !CLOSED_REASONS.has(data.reason)) return null;
      return {
        type: 'closed',
        proposalId,
        reason: data.reason as 'expired' | 'unavailable' | 'canceled' | 'completed',
      };
    case 'external-link':
      if (!isSafeExternalUrl(data.url)) return null;
      return { type: 'external-link', proposalId, url: data.url };
    case 'error':
      if (typeof data.code !== 'string') return null;
      return { type: 'error', proposalId, code: data.code };
    default:
      return null;
  }
};

// What the face verification tells the page about the screen; the result comes to the host's backend.
export type FaceVerificationEvent = { verificationId: string | null } & (
  | { type: 'ready' }
  | { type: 'closed'; reason: 'expired' | 'unavailable' | 'canceled' | 'completed' }
  | { type: 'external-link'; url: string }
  | { type: 'error'; code: string }
);

export type FaceVerificationEventType = FaceVerificationEvent['type'];

// The bridge is the journey's; what only an account opening says (its steps, its decision) is not told here.
const faceEventOf = (event: AccountOpeningEvent, verificationId: string | null): FaceVerificationEvent | null => {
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

export interface EmbedTarget {
  // Origin of the journey page itself (where the iframe loads from).
  pageOrigin: string;
  // The host origin the URL was signed for, or null when it was signed for an app.
  hostOrigin: string | null;
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

// Validate the shape of the target before creating a frame. The journey server verifies the signature.
export const embedTargetOf = (url: string): EmbedTarget => {
  const parsed = parseUrl(url);
  if (!parsed) {
    throw new Error('A URL informada não é um link embutido: use a embedUrl ou a capture_url devolvida pela API.');
  }
  const { searchParams: params } = parsed;
  const origin = params.get('o');
  const page = !!origin && !params.has('h') && !params.has('ret');
  const app = origin === null && params.get('h') === 'app';
  const secure = parsed.protocol === 'https:' || (parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(parsed.hostname));
  if (
    !secure ||
    parsed.username ||
    parsed.password ||
    !/^\/embed\/[^/]+$/.test(parsed.pathname) ||
    !params.get('s') ||
    ['o', 'h', 'ret', 's'].some((key) => params.getAll(key).length > 1) ||
    (!page && !app)
  ) {
    throw new Error('A URL informada não é um link embutido: use a embedUrl ou a capture_url devolvida pela API.');
  }
  return { pageOrigin: parsed.origin, hostOrigin: origin };
};

interface FrameOptions<Event> {
  container: HTMLElement;
  // The link the API gave your backend: `embedUrl` of the proposal, `capture_url` of the face authentication. Never log
  // it, never put it in a page URL.
  url: string;
  onEvent?: (event: Event) => void;
  // Accessible name of the frame.
  title?: string;
  className?: string;
  // Silences the warning about a container without height (development only).
  quiet?: boolean;
}

export type MountOptions = FrameOptions<AccountOpeningEvent>;

export interface FaceVerificationMountOptions extends FrameOptions<FaceVerificationEvent> {
  // The `id` your backend got with the link; every event carries it.
  verificationId?: string;
}

const HEIGHT_WARNING =
  '[@payzu/onboarding-web] O contêiner da jornada tem altura 0: nada aparece. Dê altura a ele (ex.: height: 100dvh no celular, 720px no desktop).';

const isProduction = (): boolean => {
  const env = (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process?.env?.NODE_ENV;
  return env === 'production';
};

// The iframe fills the container: a container with no height of its own shows nothing, which is the mistake every
// first integration makes. Checked once the frame is in the document, and only outside production.
const warnWhenFlat = (container: HTMLElement, quiet: boolean): (() => void) => {
  if (quiet || isProduction() || typeof requestAnimationFrame !== 'function') return () => undefined;
  const handle = requestAnimationFrame(() => {
    if (container.isConnected && container.clientHeight === 0) console.warn(HEIGHT_WARNING);
  });
  return () => {
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(handle);
  };
};

export interface AccountOpeningFrame {
  iframe: HTMLIFrameElement;
  unmount: () => void;
}

// The frame fires `load` for an error page too, so only the page's first event says it opened.
const PAGE_LOAD_TIMEOUT_MS = 30_000;

const mountFrame = (options: MountOptions, defaultTitle: string): AccountOpeningFrame => {
  const target = embedTargetOf(options.url);
  if (target.hostOrigin === null) {
    throw new Error('Este link foi emitido para um app (embed.host = "app"); numa página use embed.origin.');
  }
  if (target.hostOrigin !== window.location.origin) {
    throw new Error(
      `Este link foi assinado para ${target.hostOrigin}, e esta página está em ${window.location.origin}.`,
    );
  }
  const iframe = document.createElement('iframe');
  iframe.src = options.url;
  iframe.setAttribute('allow', IFRAME_ALLOW);
  iframe.setAttribute('allowfullscreen', '');
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  iframe.title = options.title ?? defaultTitle;
  if (options.className) iframe.className = options.className;
  iframe.style.border = '0';
  iframe.style.display = 'block';
  iframe.style.width = '100%';
  iframe.style.height = '100%';
  const loadTimer = window.setTimeout(() => {
    options.onEvent?.({ type: 'error', code: 'page_load_timeout', proposalId: null });
  }, PAGE_LOAD_TIMEOUT_MS);
  const listener = (event: MessageEvent) => {
    if (event.origin !== target.pageOrigin || event.source !== iframe.contentWindow) return;
    const parsed = parseBridgeMessage(event.data);
    if (!parsed) return;
    window.clearTimeout(loadTimer);
    options.onEvent?.(parsed);
  };
  window.addEventListener('message', listener);
  options.container.appendChild(iframe);
  const cancelFlatWarning = warnWhenFlat(options.container, options.quiet ?? false);
  return {
    iframe,
    unmount: () => {
      cancelFlatWarning();
      window.clearTimeout(loadTimer);
      window.removeEventListener('message', listener);
      iframe.remove();
    },
  };
};

// Draws the journey inside `container` and reports its events. The iframe fills the container: size the container
// (full screen on phones, a fixed card on desktops). Call `unmount()` when the screen goes away.
export const mount = (options: MountOptions): AccountOpeningFrame => mountFrame(options, 'Abertura de conta');

// The face verification, drawn the same way. Its page has nothing else to show after `closed`: unmount it then.
export const mountFaceVerification = (options: FaceVerificationMountOptions): AccountOpeningFrame => {
  const { onEvent, verificationId = null, ...frame } = options;
  return mountFrame(
    {
      ...frame,
      onEvent: (event) => {
        const known = faceEventOf(event, verificationId);
        if (known) onEvent?.(known);
      },
    },
    'Verificação facial',
  );
};

export type MotionPermission = 'granted' | 'denied' | 'unavailable';

interface MotionEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

// On iOS the motion sensors the capture uses are only granted to the page that asks, in a user gesture, before the
// iframe opens. Call this from the click that shows the journey; elsewhere it answers `unavailable` and nothing is
// needed.
export const requestMotionPermission = async (): Promise<MotionPermission> => {
  const motion = (globalThis as { DeviceMotionEvent?: MotionEventWithPermission }).DeviceMotionEvent;
  if (!motion || typeof motion.requestPermission !== 'function') return 'unavailable';
  try {
    return (await motion.requestPermission()) === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
};
