package br.com.payzu.onboarding;

import static br.com.payzu.onboarding.AccountOpening.call;

import br.com.payzu.onboarding.generated.ApiClient;
import br.com.payzu.onboarding.generated.api.ProposalsApi;
import br.com.payzu.onboarding.generated.model.CreateProposalRequest;
import br.com.payzu.onboarding.generated.model.IssueLinkRequest;
import br.com.payzu.onboarding.generated.model.LookupProposalRequest;
import br.com.payzu.onboarding.generated.model.ProposalActionRequest;
import br.com.payzu.onboarding.generated.model.ProposalCreated;
import br.com.payzu.onboarding.generated.model.ProposalDetail;
import br.com.payzu.onboarding.generated.model.ProposalFiles;
import br.com.payzu.onboarding.generated.model.ProposalJourney;
import br.com.payzu.onboarding.generated.model.ProposalLinkIssued;
import br.com.payzu.onboarding.generated.model.ProposalPage;
import br.com.payzu.onboarding.generated.model.ProposalSummary;
import java.util.List;

/** Propostas: criar, acompanhar, emitir links e cancelar. */
public final class ProposalsResource {
  private final ProposalsApi proposals;

  ProposalsResource(ApiClient api) {
    this.proposals = new ProposalsApi(api);
  }

  /**
   * Idempotente por {@code clientCode}: o mesmo corpo devolve a existente (sem link); outro corpo é
   * recusado. Com {@code embed}, a jornada é embutida e o link vem em {@code embedUrl}; sem ele, em
   * {@code journeyUrl}.
   */
  public ProposalCreated create(CreateProposalRequest request) {
    return call(() -> proposals.createProposal(request));
  }

  /** Filtros da listagem; {@code status} aceita vários valores. */
  public static final class ListQuery {
    private List<String> status;
    private Integer limit;
    private String cursor;

    public ListQuery status(List<String> status) {
      this.status = status;
      return this;
    }

    public ListQuery limit(int limit) {
      this.limit = limit;
      return this;
    }

    public ListQuery cursor(String cursor) {
      this.cursor = cursor;
      return this;
    }
  }

  /** Todas as propostas, mais novas primeiro. */
  public ProposalPage list(ListQuery query) {
    ListQuery filters = query == null ? new ListQuery() : query;
    return call(() -> proposals.listProposals(filters.limit, filters.cursor, filters.status));
  }

  /**
   * Busca uma proposta por ID ou {@code clientCode}. Por CPF ou CNPJ, envia o documento no corpo do
   * POST e devolve a proposta mais recente do titular.
   */
  public ProposalDetail get(ProposalLookup lookup) {
    if (lookup == null) throw ProposalLookup.missing();
    if (lookup.taxId() != null) {
      LookupProposalRequest body = new LookupProposalRequest().taxId(lookup.taxId());
      return call(() -> proposals.lookupProposal(body));
    }
    return call(() -> proposals.getProposal(lookup.id(), lookup.clientCode(), null));
  }

  public ProposalJourney journey(String proposalId) {
    return call(() -> proposals.getProposalJourney(proposalId));
  }

  public ProposalFiles files(String proposalId) {
    return call(() -> proposals.listProposalFiles(proposalId));
  }

  /**
   * Um link novo, sem mensagem: o anterior deixa de abrir. Na jornada embutida, {@code embed} muda
   * o destino para outra página ou app cadastrado. Guarde a URL; nenhuma leitura a devolve.
   */
  public ProposalLinkIssued issueLink(String proposalId, IssueLinkRequest request) {
    return call(
        () ->
            proposals.issueProposalLink(
                proposalId, request == null ? new IssueLinkRequest() : request));
  }

  public ProposalSummary cancel(String proposalId, ProposalActionRequest request) {
    return call(() -> proposals.cancelProposal(proposalId, request));
  }
}
