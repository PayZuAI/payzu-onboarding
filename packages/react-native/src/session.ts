import { useEffect, useRef, useState } from 'react';
import type { AccountOpeningLoadError } from './load-error.js';
import { useLatest } from './use-latest.js';
import { assertAppEmbedUrl } from './webview-props.js';

export type SessionPhase = 'idle' | 'loading' | 'open' | 'error';

export interface EmbeddedSession<Session, Event, Status> {
  status: Status | SessionPhase;
  session: Session | null;
  lastEvent: Event | null;
  error: unknown;
  loadError: AccountOpeningLoadError | null;
  setStatus: (status: Status | SessionPhase) => void;
  setSession: (session: Session | null) => void;
  setLastEvent: (event: Event | null) => void;
  setLoadError: (error: AccountOpeningLoadError | null) => void;
  // Gives up on the opening under way; the session that still arrives goes to `onLate` instead of the screen.
  abandon: (onLate?: (session: Session) => void) => void;
  present: () => Promise<void>;
  dismiss: () => void;
  reset: () => void;
}

// What the hooks share: a session asked of the app's backend, opened when it arrives with an app's embed URL, and
// dropped when the user already closed the screen or a newer `present()` superseded it.
export const useEmbeddedSession = <Session extends { url: string }, Event, Status extends string>(
  source: () => Promise<Session>,
): EmbeddedSession<Session, Event, Status> => {
  const [status, setStatus] = useState<Status | SessionPhase>('idle');
  const [session, setSession] = useState<Session | null>(null);
  const [lastEvent, setLastEvent] = useState<Event | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loadError, setLoadError] = useState<AccountOpeningLoadError | null>(null);
  const fetchSession = useLatest(source);
  const mounted = useRef(true);
  const activeGeneration = useRef<number | null>(null);
  // Counts the openings: a fetch whose number is no longer the current one is late.
  const generation = useRef(0);
  const lateHandlers = useRef(new Map<number, (session: Session) => void>());

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current += 1;
    };
  }, []);

  const present = async (): Promise<void> => {
    const current = (generation.current += 1);
    activeGeneration.current = current;
    setStatus('loading');
    setSession(null);
    setLastEvent(null);
    setError(null);
    setLoadError(null);
    try {
      const next = await fetchSession.current();
      if (generation.current !== current || !mounted.current) {
        lateHandlers.current.get(current)?.(next);
        return;
      }
      assertAppEmbedUrl(next.url);
      setSession(next);
      setStatus('open');
    } catch (cause) {
      if (generation.current !== current || !mounted.current) return;
      setSession(null);
      setError(cause);
      setStatus('error');
    } finally {
      if (activeGeneration.current === current) activeGeneration.current = null;
      lateHandlers.current.delete(current);
    }
  };

  const abandon = (onLate?: (session: Session) => void): void => {
    if (onLate && activeGeneration.current !== null) {
      lateHandlers.current.set(activeGeneration.current, onLate);
    }
    activeGeneration.current = null;
    generation.current += 1;
    if (mounted.current) setSession(null);
  };

  const dismiss = (): void => {
    abandon();
    setStatus('idle');
  };

  const reset = (): void => {
    dismiss();
    setLastEvent(null);
    setError(null);
    setLoadError(null);
  };

  return {
    status,
    session,
    lastEvent,
    error,
    loadError,
    setStatus,
    setSession,
    setLastEvent,
    setLoadError,
    abandon,
    present,
    dismiss,
    reset,
  };
};
