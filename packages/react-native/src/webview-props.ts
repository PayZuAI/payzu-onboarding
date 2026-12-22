import type { WebViewMessageEvent, WebViewProps } from 'react-native-webview';
import { createNonce, injectedScriptOf, parseBridgeMessage, type AccountOpeningEvent } from './bridge.js';
import { navigationPolicyOf, parseUrl, type ReturnHint } from './navigation.js';

// The library only exports the props type; the request of `onShouldStartLoadWithRequest` is read from it.
type ShouldStartLoadRequest = Parameters<NonNullable<WebViewProps['onShouldStartLoadWithRequest']>>[0];

export interface WebViewPropsOptions {
  // The `embedUrl` your backend got from the API (signed for `embed.host = "app"`).
  url: string;
  onEvent?: (event: AccountOpeningEvent) => void;
  // Called when the journey navigates to the proposal's `embed.returnUrl` ("Voltar ao app").
  onReturn?: (hint: ReturnHint) => void;
  // Opens a link outside the WebView (the system browser). `Linking.openURL` in the component.
  openExternal: (url: string) => void;
  nonce?: string;
  // Nothing the page stores outlives the WebView, as the face verification asks. On Android the cookies and the cache
  // are the app's: opening clears them.
  isEphemeral?: boolean;
}

// What the journey needs from `react-native-webview`, as plain props: media inline, camera granted to the page's
// host, storage on, no multiple windows (links open outside), every message checked against the nonce.
// The journey carries the link's token: only over TLS, except a local API in development.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const FORBIDDEN_RETURN_SCHEMES = new Set(['javascript:', 'data:', 'vbscript:', 'file:', 'blob:', 'about:']);

const isSafeReturn = (value: string): boolean => {
  const target = parseUrl(value);
  if (!target || target.username || target.password || FORBIDDEN_RETURN_SCHEMES.has(target.protocol)) return false;
  return target.protocol !== 'http:' || LOCAL_HOSTS.has(target.hostname);
};

export const assertAppEmbedUrl = (url: string) => {
  const parsed = parseUrl(url);
  if (
    !parsed ||
    parsed.username ||
    parsed.password ||
    !/^\/embed\/[^/]+$/.test(parsed.pathname) ||
    parsed.searchParams.has('o') ||
    ['h', 'ret', 's'].some((key) => parsed.searchParams.getAll(key).length > 1) ||
    parsed.searchParams.get('h') !== 'app' ||
    !parsed.searchParams.get('s')
  ) {
    throw new Error('Este link não é de app: peça-o à API com embed.host = "app".');
  }
  const isSecure = parsed.protocol === 'https:' || (parsed.protocol === 'http:' && LOCAL_HOSTS.has(parsed.hostname));
  if (!isSecure) {
    throw new Error('O link usa HTTPS (HTTP só em localhost).');
  }
  const returnUrl = parsed.searchParams.get('ret');
  if (returnUrl !== null && !isSafeReturn(returnUrl)) {
    throw new Error('O endereço de retorno do app é inválido. Confira embed.returnUrl.');
  }
  return parsed;
};

export const webViewPropsOf = (options: WebViewPropsOptions): WebViewProps => {
  assertAppEmbedUrl(options.url);
  const nonce = options.nonce ?? createNonce();
  const policy = navigationPolicyOf(options.url);
  const onMessage = (event: WebViewMessageEvent): void => {
    const parsed = parseBridgeMessage(event.nativeEvent.data, nonce);
    if (parsed) options.onEvent?.(parsed);
  };
  const onShouldStartLoadWithRequest = (request: ShouldStartLoadRequest): boolean => {
    // Android does not always say which frame asks; the policy treats the unknown as the top frame.
    const verdict = policy.verdict({
      url: request.url,
      ...(typeof request.isTopFrame === 'boolean' ? { isTopFrame: request.isTopFrame } : {}),
    });
    if (verdict === 'allow') return true;
    if (verdict === 'return') {
      options.onReturn?.(policy.returnHintOf(request.url));
      return false;
    }
    options.openExternal(request.url);
    return false;
  };
  return {
    source: { uri: options.url },
    originWhitelist: ['*'],
    onShouldStartLoadWithRequest,
    onMessage,
    injectedJavaScriptBeforeContentLoaded: injectedScriptOf(nonce),
    injectedJavaScriptBeforeContentLoadedForMainFrameOnly: true,
    javaScriptEnabled: true,
    domStorageEnabled: true,
    allowsInlineMediaPlayback: true,
    mediaPlaybackRequiresUserAction: false,
    mediaCapturePermissionGrantType: 'grantIfSameHostElsePrompt',
    setSupportMultipleWindows: false,
    allowsBackForwardNavigationGestures: false,
    allowFileAccess: false,
    allowFileAccessFromFileURLs: false,
    allowUniversalAccessFromFileURLs: false,
    sharedCookiesEnabled: false,
    textZoom: 100,
    webviewDebuggingEnabled: false,
    ...(options.isEphemeral ? { incognito: true, cacheEnabled: false } : {}),
  };
};
