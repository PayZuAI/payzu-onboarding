// Where the WebView may go. The journey stays inside its own origin; the captures it draws are frames inside the
// page (never the top frame); anything else the page links to opens in the system browser.
import { URL } from './url';

export interface NavigationRequest {
  url: string;
  // Undefined on platforms that do not tell: treated as the top frame, the safe side.
  isTopFrame?: boolean;
}

export type NavigationVerdict = 'allow' | 'return' | 'external';

export interface ReturnHint {
  proposalId: string | null;
  status: string | null;
}

export interface NavigationPolicy {
  verdict: (request: NavigationRequest) => NavigationVerdict;
  returnHintOf: (url: string) => ReturnHint;
}

export const parseUrl = (url: string): URL | null => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

// The same rule the service applies to `embed.returnUrl`: scheme, host, port and path boundary, so
// `payzuapp://opening` allows `payzuapp://opening/done` and never `payzuapp://opening-fake` or another scheme.
const returnUrlMatches = (configured: URL, candidate: string): boolean => {
  const given = parseUrl(candidate);
  if (!given) return false;
  if (configured.protocol !== given.protocol || configured.host !== given.host) return false;
  if (given.username || given.password) return false;
  const base = configured.pathname.replace(/\/+$/, '');
  const path = given.pathname.replace(/\/+$/, '');
  return path === base || path.startsWith(`${base}/`);
};

// The journey navigates to the proposal's `embed.returnUrl` on "Voltar ao app"; the embed URL carries it (`ret`),
// and the WebView intercepts it so the app shows its own screen, no deep link needed. `returnUrl` overrides it.
export const navigationPolicyOf = (embedUrl: string, returnUrl?: string): NavigationPolicy => {
  const embed = new URL(embedUrl);
  const journeyOrigin = embed.origin;
  const configuredReturn = returnUrl ?? embed.searchParams.get('ret') ?? null;
  const returnPrefix = configuredReturn ? parseUrl(configuredReturn) : null;
  return {
    verdict: (request) => {
      if (request.isTopFrame === false) return 'allow';
      if (returnPrefix && returnUrlMatches(returnPrefix, request.url)) return 'return';
      return parseUrl(request.url)?.origin === journeyOrigin ? 'allow' : 'external';
    },
    returnHintOf: (url) => {
      const parsed = parseUrl(url);
      if (!parsed) return { proposalId: null, status: null };
      const params = parsed.searchParams;
      return { proposalId: params.get('proposalId'), status: params.get('status') };
    },
  };
};
