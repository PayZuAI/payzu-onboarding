import { forwardRef, useEffect, useRef, useState } from 'react';
import {
  AccountOpeningPage,
  type AccountOpeningViewHandle,
  type AccountOpeningViewProps,
} from './AccountOpeningView.js';
import type { AccountOpeningEvent } from './bridge.js';
import { cancelFaceVerification, faceEventOf, type FaceVerificationEvent } from './face-verification.js';
import type { ReturnHint } from './navigation.js';
import { useAppBackground } from './use-app-background.js';

const ERROR_TITLE = 'Não foi possível carregar a verificação facial.';

export type FaceVerificationViewHandle = AccountOpeningViewHandle;

export interface FaceVerificationViewProps extends Omit<AccountOpeningViewProps, 'url' | 'onEvent'> {
  // The `capture_url` your backend got from the API, created with `embed: { host: 'app' }`.
  url: string;
  // The `id` your backend got with the link; every event carries it.
  verificationId?: string | undefined;
  onEvent?: (event: FaceVerificationEvent) => void;
}

// One attempt: over at the first `closed`, at the return to the app, when the app goes to the background or when the
// view goes away. The last two tell the service at once, unless the page had an error: the capture may already have been
// sent. Nothing after the end reaches the app.
const FaceVerificationPage = forwardRef<FaceVerificationViewHandle, FaceVerificationViewProps>((props, ref) => {
  const { url, verificationId = null, onEvent, onReturn, messages, ...page } = props;
  const [isOver, setIsOver] = useState(false);
  const over = useRef(false);
  const hasPageError = useRef(false);
  const mounted = useRef(true);

  const finish = (): void => {
    over.current = true;
    setIsOver(true);
  };
  const handleEvent = (event: AccountOpeningEvent): void => {
    const known = over.current ? null : faceEventOf(event, verificationId);
    if (!known) return;
    if (known.type === 'error') hasPageError.current = true;
    if (known.type === 'closed') finish();
    onEvent?.(known);
  };
  const handleReturn = (hint: ReturnHint): void => {
    if (over.current) return;
    finish();
    onReturn?.(hint);
  };

  useAppBackground(() => {
    if (over.current) return;
    if (!hasPageError.current) void cancelFaceVerification(url);
    finish();
    onEvent?.({ type: 'closed', reason: 'canceled', verificationId });
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // Strict Mode takes the view out and puts it back at once: only the one that stays out was left.
      void Promise.resolve().then(() => {
        if (mounted.current || over.current) return;
        over.current = true;
        if (!hasPageError.current) void cancelFaceVerification(url);
      });
    };
  }, [url]);

  if (isOver) return null;
  return (
    <AccountOpeningPage
      {...page}
      ref={ref}
      url={url}
      isEphemeral
      messages={{ errorTitle: ERROR_TITLE, ...messages }}
      onEvent={handleEvent}
      onReturn={handleReturn}
    />
  );
});

FaceVerificationPage.displayName = 'FaceVerificationPage';

// The face verification inside the app. Give it the whole screen. Its storage never outlives the attempt, and a new
// URL is a new attempt.
export const FaceVerificationView = forwardRef<FaceVerificationViewHandle, FaceVerificationViewProps>((props, ref) => (
  <FaceVerificationPage key={props.url} ref={ref} {...props} />
));

FaceVerificationView.displayName = 'FaceVerificationView';
