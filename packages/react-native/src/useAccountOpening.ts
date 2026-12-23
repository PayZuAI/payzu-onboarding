import type { AccountOpeningEvent } from './bridge.js';
import type { AccountOpeningLoadError } from './load-error.js';
import type { ReturnHint } from './navigation.js';
import { useEmbeddedSession, type SessionPhase } from './session.js';
import { useLatest } from './use-latest.js';

export interface AccountOpeningSession {
  // The `embedUrl` your backend got from the API.
  url: string;
  proposalId?: string;
}

type JourneyStatus = 'submitted' | 'decided' | 'closed' | 'returned';
export type AccountOpeningStatus = SessionPhase | JourneyStatus;

export interface UseAccountOpeningOptions {
  // Asks your backend for a session: it creates the proposal (or issues a fresh link) and gives the URL back.
  fetchSession: () => Promise<AccountOpeningSession>;
  onEvent?: (event: AccountOpeningEvent) => void;
}

export interface AccountOpeningController {
  status: AccountOpeningStatus;
  session: AccountOpeningSession | null;
  lastEvent: AccountOpeningEvent | null;
  // Why `fetchSession` failed (`status: 'error'`).
  error: unknown;
  // The page could not be loaded in the view; the view itself offers the retry and `status` stays `open`.
  loadError: AccountOpeningLoadError | null;
  // Fetches a session and opens the view.
  present: () => Promise<void>;
  dismiss: () => void;
  // Fetches a fresh session and opens again: after `closed` (your backend decides between a new link and a new
  // proposal), after `error`, or when the page never loaded.
  retry: () => Promise<void>;
  // Back to `idle`, forgetting the session, the last event and the errors.
  reset: () => void;
  // Spread into <AccountOpeningView />.
  viewProps: {
    url: string;
    onEvent: (event: AccountOpeningEvent) => void;
    onReturn: (hint: ReturnHint) => void;
    onLoadError: (error: AccountOpeningLoadError) => void;
  } | null;
}

const STATUS_BY_EVENT: Partial<Record<AccountOpeningEvent['type'], JourneyStatus>> = {
  submitted: 'submitted',
  decided: 'decided',
  closed: 'closed',
};

// The state of one journey on screen, the way a payment sheet is driven: `present()` fetches the session and
// opens; events move `status`; `dismiss()` closes. The proposal's outcome still comes to your backend by callback.
export const useAccountOpening = (options: UseAccountOpeningOptions): AccountOpeningController => {
  const opening = useEmbeddedSession<AccountOpeningSession, AccountOpeningEvent, JourneyStatus>(options.fetchSession);
  const { status, session, lastEvent, error, loadError, present, dismiss, reset } = opening;
  const onEvent = useLatest(options.onEvent);

  // Plain functions: the view keeps the latest handlers in refs, so a stable identity buys nothing here.
  const handleEvent = (event: AccountOpeningEvent): void => {
    opening.setLastEvent(event);
    const next = STATUS_BY_EVENT[event.type];
    if (next) opening.setStatus(next);
    onEvent.current?.(event);
  };

  const viewProps = session
    ? {
        url: session.url,
        onEvent: handleEvent,
        onReturn: () => opening.setStatus('returned'),
        onLoadError: opening.setLoadError,
      }
    : null;

  return { status, session, lastEvent, error, loadError, present, dismiss, retry: present, reset, viewProps };
};
