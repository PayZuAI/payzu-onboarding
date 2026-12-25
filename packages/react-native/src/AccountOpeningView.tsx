import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactElement,
} from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { WebView, type WebViewProps } from 'react-native-webview';
import { createNonce, isSafeExternalUrl, type AccountOpeningEvent } from './bridge.js';
import {
  crashErrorOf,
  hintOf,
  httpErrorOf,
  isCancelledNavigation,
  messagesOf,
  networkErrorOf,
  TIMEOUT_ERROR,
  UNSUPPORTED_CRYPTO_ERROR,
  type AccountOpeningLoadError,
  type AccountOpeningMessages,
} from './load-error.js';
import type { ReturnHint } from './navigation.js';
import { useLatest } from './use-latest.js';
import { assertAppEmbedUrl, webViewPropsOf } from './webview-props.js';

const DEFAULT_LOAD_TIMEOUT_MS = 30_000;
// A content process that dies is brought back once without a word; the second time the person decides.
const MAX_RECOVERIES = 1;
const MIN_TOUCH_SIZE = 44;

export interface AccountOpeningViewHandle {
  // Loads the page again, as the "try again" button does. The nonce of this view stays the same.
  reload: () => void;
}

export interface AccountOpeningViewProps {
  // The `embedUrl` your backend got from the API, created with `embed: { host: 'app' }`.
  url: string;
  onEvent?: (event: AccountOpeningEvent) => void;
  onReturn?: (hint: ReturnHint) => void;
  // The page could not be loaded. The view already shows it and offers the retry; this is for your own logs or UI.
  onLoadError?: (error: AccountOpeningLoadError) => void;
  renderLoading?: () => ReactElement;
  renderError?: (error: AccountOpeningLoadError, retry: () => void) => ReactElement;
  // How long the page may take to load before the view gives up; 0 waits forever. Default 30 s.
  loadTimeoutMs?: number;
  messages?: Partial<AccountOpeningMessages>;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

type NativeHandlers = Pick<
  WebViewProps,
  'onLoadEnd' | 'onError' | 'onHttpError' | 'onRenderProcessGone' | 'onContentProcessDidTerminate'
>;

interface LoadState {
  attempt: number;
  loading: boolean;
  error: AccountOpeningLoadError | null;
}

const INITIAL_LOAD: LoadState = { attempt: 0, loading: true, error: null };

const tryCreateNonce = (): string | null => {
  try {
    return createNonce();
  } catch {
    return null;
  }
};

const useLoadState = (
  loadTimeoutMs: number,
  onLoadError: ((error: AccountOpeningLoadError) => void) | undefined,
  initialError: AccountOpeningLoadError | null,
  onRetryCheck: () => AccountOpeningLoadError | null,
) => {
  const [state, setState] = useState<LoadState>(() =>
    initialError ? { attempt: 0, loading: false, error: initialError } : INITIAL_LOAD,
  );
  const mounted = useRef(true);
  const recoveries = useRef(0);
  const reportedInitial = useRef(-1);
  const report = useLatest(onLoadError);
  const checkBeforeRetry = useLatest(onRetryCheck);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (initialError && state.error === initialError && reportedInitial.current !== state.attempt) {
      reportedInitial.current = state.attempt;
      report.current?.(initialError);
    }
  }, [initialError, state.error, state.attempt, report]);
  const fail = useCallback(
    (error: AccountOpeningLoadError) => {
      if (!mounted.current) return;
      setState((current) => ({ ...current, loading: false, error }));
      report.current?.(error);
    },
    [report],
  );
  const retry = useCallback(() => {
    if (!mounted.current) return;
    const nextError = checkBeforeRetry.current();
    if (nextError) {
      setState((current) => ({ attempt: current.attempt + 1, loading: false, error: nextError }));
      return;
    }
    setState((current) => ({ attempt: current.attempt + 1, loading: true, error: null }));
  }, [checkBeforeRetry]);
  const recover = useCallback(
    (error: AccountOpeningLoadError) => {
      if (!mounted.current) return;
      if (recoveries.current < MAX_RECOVERIES) {
        recoveries.current += 1;
        retry();
        return;
      }
      fail(error);
    },
    [fail, retry],
  );
  const loaded = useCallback(() => {
    if (mounted.current) setState((current) => (current.loading ? { ...current, loading: false } : current));
  }, []);
  useLoadTimeout(state.loading, state.attempt, loadTimeoutMs, fail);
  const handlers = useNativeHandlers(loaded, fail, recover);
  return { ...state, retry, handlers };
};

const useLoadTimeout = (
  loading: boolean,
  attempt: number,
  loadTimeoutMs: number,
  fail: (error: AccountOpeningLoadError) => void,
): void => {
  useEffect(() => {
    if (!loading || loadTimeoutMs <= 0) return undefined;
    const timer = setTimeout(() => fail(TIMEOUT_ERROR), loadTimeoutMs);
    return () => clearTimeout(timer);
  }, [loading, attempt, loadTimeoutMs, fail]);
};

// The WebView's own signals, turned into the load state. `onError` keeps the library out of its error state (the
// overlay here is the one shown); `onHttpError` only counts an answer of 400 or more, which the library already
// limits to the top frame.
const useNativeHandlers = (
  loaded: () => void,
  fail: (error: AccountOpeningLoadError) => void,
  recover: (error: AccountOpeningLoadError) => void,
): NativeHandlers =>
  useMemo<NativeHandlers>(
    () => ({
      onLoadEnd: loaded,
      onError: (event) => {
        event.preventDefault();
        if (!isCancelledNavigation(event.nativeEvent)) fail(networkErrorOf(event.nativeEvent));
      },
      onHttpError: (event) => {
        const error = httpErrorOf(event.nativeEvent);
        if (error) fail(error);
      },
      onRenderProcessGone: (event) => recover(crashErrorOf(event.nativeEvent.didCrash)),
      // iOS also fires this when the view goes away; `mounted` keeps that one out.
      onContentProcessDidTerminate: () => recover(crashErrorOf(null)),
    }),
    [loaded, fail, recover],
  );

const DefaultLoading = ({ message }: { message: string }) => (
  <>
    <ActivityIndicator size="large" color={styles.title.color} accessibilityLabel={message} />
    <Text style={styles.text}>{message}</Text>
  </>
);

const DefaultError = ({
  error,
  messages,
  onRetry,
}: {
  error: AccountOpeningLoadError;
  messages: AccountOpeningMessages;
  onRetry: () => void;
}) => (
  <>
    <Text style={styles.title}>{messages.errorTitle}</Text>
    <Text style={styles.text}>{hintOf(error, messages)}</Text>
    <Pressable accessibilityRole="button" onPress={onRetry} style={styles.button} hitSlop={8}>
      <Text style={styles.buttonText}>{messages.retry}</Text>
    </Pressable>
  </>
);

interface OverlayProps {
  loading: boolean;
  error: AccountOpeningLoadError | null;
  retry: () => void;
  messages: AccountOpeningMessages;
  renderLoading: (() => ReactElement) | undefined;
  renderError: ((error: AccountOpeningLoadError, retry: () => void) => ReactElement) | undefined;
}

// What covers the WebView: the error with its retry, the loading, or nothing once the page is up.
const Overlay = ({ loading, error, retry, messages, renderLoading, renderError }: OverlayProps) => {
  if (error) {
    return (
      <View style={styles.overlay} accessibilityRole="alert" testID="account-opening-error">
        {renderError ? renderError(error, retry) : <DefaultError error={error} messages={messages} onRetry={retry} />}
      </View>
    );
  }
  if (!loading) return null;
  return (
    <View style={styles.overlay} accessibilityLiveRegion="polite" testID="account-opening-loading">
      {renderLoading ? renderLoading() : <DefaultLoading message={messages.loading} />}
    </View>
  );
};

interface AccountOpeningPageProps extends AccountOpeningViewProps {
  isEphemeral?: boolean;
}

// One page of the journey: its nonce, its attempts and its timeout live as long as this instance does.
export const AccountOpeningPage = forwardRef<AccountOpeningViewHandle, AccountOpeningPageProps>((props, ref) => {
  assertAppEmbedUrl(props.url);
  const [nonce, setNonce] = useState<string | null>(tryCreateNonce);
  const onEvent = useLatest(props.onEvent);
  const onReturn = useLatest(props.onReturn);
  const initialError = nonce === null ? UNSUPPORTED_CRYPTO_ERROR : null;
  const load = useLoadState(props.loadTimeoutMs ?? DEFAULT_LOAD_TIMEOUT_MS, props.onLoadError, initialError, () => {
    if (nonce !== null) return null;
    const next = tryCreateNonce();
    if (next !== null) setNonce(next);
    return next === null ? UNSUPPORTED_CRYPTO_ERROR : null;
  });
  useImperativeHandle(ref, () => ({ reload: load.retry }), [load.retry]);
  const messages = useMemo(() => messagesOf(props.messages), [props.messages]);
  const webViewProps = useMemo(
    () =>
      nonce === null
        ? null
        : webViewPropsOf({
            url: props.url,
            nonce,
            isEphemeral: props.isEphemeral ?? false,
            onEvent: (event) => onEvent.current?.(event),
            onReturn: (hint) => onReturn.current?.(hint),
            openExternal: (url) => {
              if (isSafeExternalUrl(url)) Linking.openURL(url).catch(() => undefined);
            },
          }),
    [props.url, props.isEphemeral, nonce, onEvent, onReturn],
  );
  return (
    <View style={[styles.root, props.style]} testID={props.testID}>
      {webViewProps ? (
        <WebView<object> key={load.attempt} {...webViewProps} {...load.handlers} style={styles.page} />
      ) : null}
      <Overlay
        loading={load.loading}
        error={load.error}
        retry={load.retry}
        messages={messages}
        renderLoading={props.renderLoading}
        renderError={props.renderError}
      />
    </View>
  );
});

AccountOpeningPage.displayName = 'AccountOpeningPage';

// The journey inside the app. Give it the whole screen: the capture opens in full view inside the page. While the
// page loads, or when it cannot be loaded, an overlay (yours or the default one) covers the WebView. A new URL is a
// new page: the view starts over by key (new nonce, new attempts, new timeout).
export const AccountOpeningView = forwardRef<AccountOpeningViewHandle, AccountOpeningViewProps>((props, ref) => (
  <AccountOpeningPage key={props.url} ref={ref} {...props} />
));

AccountOpeningView.displayName = 'AccountOpeningView';

const styles = StyleSheet.create({
  root: { flex: 1 },
  page: { flex: 1 },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
    backgroundColor: '#ffffff',
  },
  title: { color: '#1f2937', fontSize: 17, fontWeight: '600', textAlign: 'center' },
  text: { color: '#4b5563', fontSize: 15, textAlign: 'center' },
  button: {
    minHeight: MIN_TOUCH_SIZE,
    minWidth: MIN_TOUCH_SIZE,
    marginTop: 8,
    paddingHorizontal: 20,
    borderRadius: 22,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: '#ffffff', fontSize: 15, fontWeight: '600' },
});
