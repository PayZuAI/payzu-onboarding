# frozen_string_literal: true

module PayZu
  module Onboarding
    # Propostas: criar, acompanhar, emitir links e cancelar.
    class Proposals < Resource
      def initialize(api_client)
        super
        @api = PayZuOnboardingGenerated::ProposalsApi.new(api_client)
      end

      # Idempotente por `clientCode`: o mesmo corpo devolve a existente (sem link); outro corpo é recusado. Com `embed`,
      # a jornada é embutida e o link vem em `embedUrl`; sem ele, em `journeyUrl`.
      def create(request)
        body = model(PayZuOnboardingGenerated::CreateProposalRequest, request)
        call(PayZuOnboardingGenerated::ProposalCreated) { |opts| @api.create_proposal_with_http_info(body, opts) }
      end

      # Todas as propostas, mais novas primeiro; `status` é uma lista com um ou vários.
      def list(status: nil, limit: nil, cursor: nil)
        query = { status: status, limit: limit, cursor: cursor }.compact
        call(PayZuOnboardingGenerated::ProposalPage) { |opts| @api.list_proposals_with_http_info(query.merge(opts)) }
      end

      # Consulte por id ou client_code. Com tax_id, a API devolve a proposta mais recente
      # do CPF ou CNPJ. O documento segue apenas no corpo do POST.
      def get(id: nil, client_code: nil, tax_id: nil)
        lookup = { id: id, client_code: client_code, tax_id: tax_id }.compact
        value = lookup.values.first
        unless lookup.size == 1 && value.is_a?(String) && !value.strip.empty?
          raise Error.new('Informe só um entre id, clientCode e taxId.', kind: :invalid_request)
        end

        if tax_id
          body = model(PayZuOnboardingGenerated::LookupProposalRequest, { taxId: tax_id })
          return call(PayZuOnboardingGenerated::ProposalDetail) { |opts| @api.lookup_proposal_with_http_info(body, opts) }
        end

        call(PayZuOnboardingGenerated::ProposalDetail) { |opts| @api.get_proposal_with_http_info(lookup.merge(opts)) }
      end

      def journey(proposal_id)
        call(PayZuOnboardingGenerated::ProposalJourney) { |opts| @api.get_proposal_journey_with_http_info(proposal_id, opts) }
      end

      def files(proposal_id)
        call(PayZuOnboardingGenerated::ProposalFiles) { |opts| @api.list_proposal_files_with_http_info(proposal_id, opts) }
      end

      # Troca o link da jornada (o anterior para de abrir) sem mensagem ao titular. Na jornada embutida, `embed` muda o
      # destino para outra página ou app cadastrado.
      def issue_link(proposal_id, request = {})
        body = model(PayZuOnboardingGenerated::IssueLinkRequest, request)
        call(PayZuOnboardingGenerated::ProposalLinkIssued) { |opts| @api.issue_proposal_link_with_http_info(proposal_id, body, opts) }
      end

      def cancel(proposal_id, request)
        body = model(PayZuOnboardingGenerated::ProposalActionRequest, request)
        call(PayZuOnboardingGenerated::ProposalSummary) { |opts| @api.cancel_proposal_with_http_info(proposal_id, body, opts) }
      end
    end
  end
end
