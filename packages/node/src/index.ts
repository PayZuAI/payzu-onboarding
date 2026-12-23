import { buildApiClient, type AccountOpeningOptions, type ApiClient } from './client.js';
import { FaceAuthenticationsResource, ProposalsResource, SettingsResource } from './resources.js';

// The client of the account opening API. Create it once per process with the tenant and the credentials; every
// resource shares the same token.
export class AccountOpening {
  readonly proposals: ProposalsResource;
  readonly faceAuthentications: FaceAuthenticationsResource;
  readonly settings: SettingsResource;
  // The typed client underneath, for a route the resources do not wrap.
  readonly api: ApiClient;
  readonly token: () => Promise<string>;

  constructor(options: AccountOpeningOptions) {
    const { client, token } = buildApiClient(options);
    this.api = client;
    this.token = async () => token();
    this.proposals = new ProposalsResource(client);
    this.faceAuthentications = new FaceAuthenticationsResource(client);
    this.settings = new SettingsResource(client);
  }
}

export type { AccountOpeningOptions, ApiClient } from './client.js';
export type { AuthOptions, TokenProvider } from './auth.js';
export { TokenExchange, googleIdTokenProvider } from './auth.js';
export { AccountOpeningError } from './errors.js';
export type { AccountOpeningErrorDetails, AccountOpeningErrorKind, ProblemDetails } from './errors.js';
export {
  CALLBACK_EVENT_HEADER,
  CALLBACK_ID_HEADER,
  CALLBACK_SIGNATURE_HEADER,
  CALLBACK_TIMESTAMP_HEADER,
  isKnownCallback,
  signCallback,
  verifyCallback,
} from './callbacks.js';
export type {
  CallbackEnvelope,
  CallbackEvent,
  UnknownCallbackEnvelope,
  VerifiedCallback,
  VerifyCallbackInput,
} from './callbacks.js';
export type {
  CreateFaceAuthenticationInput,
  CreateProposalInput,
  DomainSettings,
  EmbedSettings,
  FaceAuthentication,
  FaceAuthenticationCreated,
  FaceAuthenticationPage,
  IssueLinkInput,
  ListFaceAuthenticationsQuery,
  ListProposalsQuery,
  ProposalLookup,
  ProposalActionInput,
  ProposalCreated,
  ProposalDetail,
  ProposalLinkIssued,
  ProposalPage,
  ProposalSummary,
} from './resources.js';
export type { components, paths } from './generated/api.js';
