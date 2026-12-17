import { useRef, useState } from 'react';
import type { AccountOpeningEvent } from './bridge.js';
import type { AccountOpeningLoadError } from './load-error.js';
import type { ReturnHint } from './navigation.js';
import { useLatest } from './use-latest.js';
import { assertAppEmbedUrl } from './webview-props.js';

export interface AccountOpeningSession {
  // The `embedUrl` your backend got from the API.
  url: string;
  proposalId?: string;
}

export type AccountOpeningStatus =
  'idle' | 'loading' | 'open' | 'submitted' | 'decided' | 'closed' | 'returned' | 'error';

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

const STATUS_BY_EVENT: Partial<Record<AccountOpeningEvent['type'], AccountOpeningStatus>> = {
  submitted: 'submitted',
  decided: 'decided',
  closed: 'closed',
};

// The state of one journey on screen, the way a payment sheet is driven: `present()` fetches the session and
// opens; events move `status`; `dismiss()` closes. The proposal's outcome still comes to your backend by callback.
export const useAccountOpening = (options: UseAccountOpeningOptions): AccountOpeningController => {
  const [status, setStatus] = useState<AccountOpeningStatus>('idle');
  const [session, setSession] = useState<AccountOpeningSession | null>(null);
  const [lastEvent, setLastEvent] = useState<AccountOpeningEvent | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loadError, setLoadError] = useState<AccountOpeningLoadError | null>(null);
  const onEvent = useLatest(options.onEvent);
  const fetchSession = useLatest(options.fetchSession);
  // A session fetched for a screen the user already closed, or superseded by a newer `present()`, is dropped.
  const generation = useRef(0);

  const present = async (): Promise<void> => {
    const current = (generation.current += 1);
    setStatus('loading');
    setSession(null);
    setLastEvent(null);
    setError(null);
    setLoadError(null);
    try {
      const next = await fetchSession.current();
      assertAppEmbedUrl(next.url);
      if (generation.current !== current) return;
      setSession(next);
      setStatus('open');
    } catch (cause) {
      if (generation.current !== current) return;
      setSession(null);
      setError(cause);
      setStatus('error');
    }
  };

  const dismiss = (): void => {
    generation.current += 1;
    setSession(null);
    setStatus('idle');
  };

  const reset = (): void => {
    dismiss();
    setLastEvent(null);
    setError(null);
    setLoadError(null);
  };

  // Plain functions: the view keeps the latest handlers in refs, so a stable identity buys nothing here.
  const handleEvent = (event: AccountOpeningEvent): void => {
    setLastEvent(event);
    const next = STATUS_BY_EVENT[event.type];
    if (next) setStatus(next);
    onEvent.current?.(event);
  };

  const viewProps = session
    ? { url: session.url, onEvent: handleEvent, onReturn: () => setStatus('returned'), onLoadError: setLoadError }
    : null;

  return { status, session, lastEvent, error, loadError, present, dismiss, retry: present, reset, viewProps };
};
