import { type ApiClient, unwrap } from './client.js';
import { AccountOpeningError, isRecord } from './errors.js';
import type { components, paths } from './generated/api.js';

type Schemas = components['schemas'];
type Json<Path extends keyof paths, Method extends keyof paths[Path]> = paths[Path][Method] extends {
  requestBody?: { content: { 'application/json': infer Body } };
}
  ? NonNullable<Body>
  : never;
type Query<Path extends keyof paths, Method extends keyof paths[Path]> = paths[Path][Method] extends {
  parameters: { query?: infer Q };
}
  ? Q
  : never;

export type CreateProposalInput = Json<'/v1/proposals', 'post'>;
export type ListProposalsQuery = Query<'/v1/proposals', 'get'>;
// One proposal by exactly one of its identifiers: the id, your own `clientCode` or the holder's CPF or CNPJ (the
// newest proposal of the document).
export type ProposalLookup =
  | { id: string; clientCode?: never; taxId?: never }
  | { clientCode: string; id?: never; taxId?: never }
  | { taxId: string; id?: never; clientCode?: never };
export type IssueLinkInput = Json<'/v1/proposals/{id}/actions/issue-link', 'post'>;
export type ProposalActionInput = Json<'/v1/proposals/{id}/actions/cancel', 'post'>;
export type ProposalCreated = Schemas['ProposalCreated'];
export type ProposalSummary = Schemas['ProposalSummary'];
export type ProposalDetail = Schemas['ProposalDetail'];
export type ProposalPage = Schemas['ProposalPage'];
export type ProposalLinkIssued = Schemas['ProposalLinkIssued'];
export type CreateFaceAuthenticationInput = Json<'/v1/face/authentications', 'post'>;
export type ListFaceAuthenticationsQuery = NonNullable<Query<'/v1/face/authentications', 'get'>>;
export type FaceAuthenticationCreated = Schemas['FaceAuthenticationCreated'];
export type FaceAuthentication = Schemas['FaceAuthentication'];
export type FaceAuthenticationPage = Schemas['FaceAuthenticationPage'];
export type EmbedSettings = Schemas['EmbedSettings'];
export type DomainSettings = Schemas['DomainSettings'];

const id = (value: string) => ({ params: { path: { id: value } } });

const resolveProposalLookup = (input: unknown): ProposalLookup => {
  const lookup = typeof input === 'string' ? { id: input } : input;
  const fields = isRecord(lookup) ? Object.entries(lookup) : [];
  const knownKeys = fields.every(([key]) => key === 'id' || key === 'clientCode' || key === 'taxId');
  const entries = fields.filter(([, value]) => value !== undefined);
  const [key, value] = entries[0] ?? [];
  if (knownKeys && entries.length === 1 && typeof value === 'string' && value.trim() !== '') {
    if (key === 'id') return { id: value };
    if (key === 'clientCode') return { clientCode: value };
    if (key === 'taxId') return { taxId: value };
  }
  throw new AccountOpeningError('Informe só um entre id, clientCode e taxId.', { kind: 'invalid_request' });
};

// The proposal: the product. Create it from the backend, hand the page (or the embed URL) to the customer, follow it
// by callback and read it back to reconcile.
export class ProposalsResource {
  constructor(private readonly api: ApiClient) {}

  // Idempotent by `clientCode`: the same body gives the existing proposal back (with no link), a different one is
  // refused. The link only comes with the creation (`journeyUrl`, or `embedUrl` when `embed` is sent).
  create(input: CreateProposalInput): Promise<ProposalCreated> {
    return unwrap(this.api.POST('/v1/proposals', { body: input }));
  }

  // Every proposal, newest first; `status` takes one or many.
  list(query: ListProposalsQuery = {}): Promise<ProposalPage> {
    return unwrap(this.api.GET('/v1/proposals', { params: { query } }));
  }

  async get(input: string | ProposalLookup): Promise<ProposalDetail> {
    const lookup = resolveProposalLookup(input);
    if (lookup.taxId !== undefined) {
      return unwrap(this.api.POST('/v1/proposals/lookup', { body: { taxId: lookup.taxId } }));
    }
    return unwrap(this.api.GET('/v1/proposals/lookup', { params: { query: lookup } }));
  }

  journey(proposalId: string) {
    return unwrap(this.api.GET('/v1/proposals/{id}/journey', id(proposalId)));
  }

  files(proposalId: string) {
    return unwrap(this.api.GET('/v1/proposals/{id}/files', id(proposalId)));
  }

  // A fresh link with no message: the previous token stops opening the page. For an embedded journey, `embed` moves
  // it to another registered page or app. Keep the URL: no read gives it back.
  issueLink(proposalId: string, input: IssueLinkInput = {}): Promise<ProposalLinkIssued> {
    return unwrap(this.api.POST('/v1/proposals/{id}/actions/issue-link', { ...id(proposalId), body: input }));
  }

  cancel(proposalId: string, input: ProposalActionInput): Promise<ProposalSummary> {
    return unwrap(this.api.POST('/v1/proposals/{id}/actions/cancel', { ...id(proposalId), body: input }));
  }
}

// The standalone face authentication: one CPF checked by its face, with no proposal. Create it from the backend, open
// `capture_url` in your page or app and trust the result only here or in the callback. Names keep the routes'
// snake_case.
export class FaceAuthenticationsResource {
  constructor(private readonly api: ApiClient) {}

  // Idempotent by `external_id`: while the attempt is open, the same body gives it back with a new `capture_url` (the
  // previous one stops opening); a different body, or an attempt that ended, is refused.
  create(input: CreateFaceAuthenticationInput): Promise<FaceAuthenticationCreated> {
    return unwrap(this.api.POST('/v1/face/authentications', { body: input }));
  }

  // Every attempt, newest first.
  list(query: ListFaceAuthenticationsQuery = {}): Promise<FaceAuthenticationPage> {
    return unwrap(this.api.GET('/v1/face/authentications', { params: { query } }));
  }

  get(authenticationId: string): Promise<FaceAuthentication> {
    return unwrap(
      this.api.GET('/v1/face/authentications/{authenticationId}', { params: { path: { authenticationId } } }),
    );
  }
}

// The tenant's configuration: the pages and apps where the journey and the face capture may be embedded (the update
// replaces the whole section) and the domain their links open in.
export class SettingsResource {
  constructor(private readonly api: ApiClient) {}

  embed(): Promise<EmbedSettings> {
    return unwrap(this.api.GET('/v1/settings/embed'));
  }

  updateEmbed(input: Json<'/v1/settings/embed', 'put'>): Promise<EmbedSettings> {
    return unwrap(this.api.PUT('/v1/settings/embed', { body: input }));
  }

  // The domain in use (`active`) and the one being activated (`pending`), with the DNS record to create.
  domain(): Promise<DomainSettings> {
    return unwrap(this.api.GET('/v1/settings/domain'));
  }

  // Asks for a domain. The links move to it by themselves once its CNAME is in place; asking again checks it at once.
  updateDomain(input: Json<'/v1/settings/domain', 'put'>): Promise<DomainSettings> {
    return unwrap(this.api.PUT('/v1/settings/domain', { body: input }));
  }

  // The next links go back to the default address. Keep the CNAME while there are links sent in the domain.
  async deleteDomain(): Promise<void> {
    await unwrap(this.api.DELETE('/v1/settings/domain'));
  }
}
