import { useEffect } from 'react';
import { cancelFaceVerification, type FaceVerificationEvent } from './face-verification.js';
import type { AccountOpeningLoadError } from './load-error.js';
import type { ReturnHint } from './navigation.js';
import { useEmbeddedSession, type SessionPhase } from './session.js';
import { useAppBackground } from './use-app-background.js';
import { useLatest } from './use-latest.js';

export interface FaceVerificationSession {
  // The `capture_url` your backend got from the API.
  url: string;
  verificationId?: string;
}

type AttemptStatus = 'closed' | 'returned';
export type FaceVerificationStatus = SessionPhase | AttemptStatus;

export interface UseFaceVerificationOptions {
  // Asks your backend for a session: it creates the face authentication and gives the URL back.
  fetchSession: () => Promise<FaceVerificationSession>;
  onEvent?: (event: FaceVerificationEvent) => void;
  // The page came back to `embed.return_url`.
  onReturn?: (hint: ReturnHint) => void;
}

export interface FaceVerificationController {
  status: FaceVerificationStatus;
  session: FaceVerificationSession | null;
  lastEvent: FaceVerificationEvent | null;
  // Why `fetchSession` failed (`status: 'error'`).
  error: unknown;
  // The page could not be loaded in the view; the view itself offers the retry and `status` stays `open`.
  loadError: AccountOpeningLoadError | null;
  // Fetches a session and opens the view.
  present: () => Promise<void>;
  // Leaves the screen, which ends an open attempt.
  dismiss: () => void;
  // Fetches another session and opens again.
  retry: () => Promise<void>;
  // Back to `idle`, forgetting the session, the last event and the errors.
  reset: () => void;
  // Spread into <FaceVerificationView />.
  viewProps: {
    url: string;
    verificationId: string | undefined;
    onEvent: (event: FaceVerificationEvent) => void;
    onReturn: (hint: ReturnHint) => void;
    onLoadError: (error: AccountOpeningLoadError) => void;
  } | null;
}

// The state of one face verification on screen: `present()` fetches the session and opens; the end of the attempt
// takes the view out. The result still comes to your backend, by callback and by reading the API.
export const useFaceVerification = (options: UseFaceVerificationOptions): FaceVerificationController => {
  const verification = useEmbeddedSession<FaceVerificationSession, FaceVerificationEvent, AttemptStatus>(
    options.fetchSession,
  );
  const { status, session, lastEvent, error, loadError, present, dismiss, reset } = verification;
  const onEvent = useLatest(options.onEvent);
  const onReturn = useLatest(options.onReturn);

  const finish = (next: AttemptStatus): void => {
    verification.setSession(null);
    verification.setStatus(next);
  };
  const handleEvent = (event: FaceVerificationEvent): void => {
    verification.setLastEvent(event);
    if (event.type === 'closed') finish('closed');
    onEvent.current?.(event);
  };
  const handleReturn = (hint: ReturnHint): void => {
    finish('returned');
    onReturn.current?.(hint);
  };

  const abandon = useLatest(verification.abandon);
  useEffect(
    () => () => {
      abandon.current((late) => void cancelFaceVerification(late.url));
    },
    [abandon],
  );

  // With the attempt open, the view is the one that ends it. Before that, the backend may already have created it: the
  // session that still arrives is canceled.
  useAppBackground(() => {
    if (status !== 'loading') return;
    verification.abandon((late) => void cancelFaceVerification(late.url));
    handleEvent({ type: 'closed', reason: 'canceled', verificationId: null });
  });

  const viewProps = session
    ? {
        url: session.url,
        verificationId: session.verificationId,
        onEvent: handleEvent,
        onReturn: handleReturn,
        onLoadError: verification.setLoadError,
      }
    : null;

  return { status, session, lastEvent, error, loadError, present, dismiss, retry: present, reset, viewProps };
};
