import { openAuthSessionAsync } from 'expo-web-browser';
import { navigationPolicyOf, parseUrl, type ReturnHint } from './navigation.js';
import { assertAppEmbedUrl } from './webview-props.js';

export interface OpenAccountOpeningOptions {
  // The `embedUrl` your backend got from the API, created with `embed: { host: 'app', returnUrl }`.
  url: string;
  // The same `returnUrl` of the proposal: a Universal Link (iOS) or App Link (Android) of your app.
  returnUrl: string;
}

export type OpenAccountOpeningResult = { type: 'returned'; hint: ReturnHint } | { type: 'dismissed' };

// The journey in the system browser (an authentication session), for an app that prefers not to embed it: it
// comes back when the customer taps "Voltar ao app". The hint is a hint; read the proposal from your backend.
export const openAccountOpening = async (options: OpenAccountOpeningOptions): Promise<OpenAccountOpeningResult> => {
  const embed = assertAppEmbedUrl(options.url);
  if (parseUrl(options.returnUrl)?.protocol !== 'https:' || embed.searchParams.get('ret') !== options.returnUrl) {
    throw new Error('Use a mesma URL HTTPS enviada em embed.returnUrl ao criar a proposta ou emitir o link.');
  }
  const policy = navigationPolicyOf(options.url);
  // `preferUniversalLinks`: on iOS 17.4+ the session closes on the Universal Link itself; on older iOS the system
  // browser cannot come back by https, so prefer <AccountOpeningView /> there.
  const result = await openAuthSessionAsync(options.url, options.returnUrl, {
    preferEphemeralSession: true,
    preferUniversalLinks: true,
  });
  if (result.type !== 'success' || policy.verdict({ url: result.url }) !== 'return') {
    return { type: 'dismissed' };
  }
  return { type: 'returned', hint: policy.returnHintOf(result.url) };
};
