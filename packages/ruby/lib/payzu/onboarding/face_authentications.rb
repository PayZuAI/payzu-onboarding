# frozen_string_literal: true

require 'time'

module PayZu
  module Onboarding
    # Autenticação facial avulsa: um CPF conferido pela face, sem proposta. Os nomes seguem o snake_case das rotas.
    class FaceAuthentications < Resource
      def initialize(api_client)
        super
        @api = PayZuOnboardingGenerated::FaceAuthenticationsApi.new(api_client)
      end

      # Idempotente por `external_id`: com a tentativa aberta, o mesmo corpo a devolve com `capture_url` nova (a
      # anterior deixa de abrir); outro corpo, ou tentativa encerrada, é recusado. Abra a `capture_url` na sua página
      # ou no seu app.
      def create(request)
        body = model(PayZuOnboardingGenerated::CreateFaceAuthenticationRequest, request)
        call(PayZuOnboardingGenerated::FaceAuthenticationCreated) do |opts|
          @api.create_face_authentication_with_http_info(body, opts)
        end
      end

      # Todas as tentativas, mais novas primeiro. `created_from` e `created_to` são `Time`, `DateTime` ou texto ISO
      # 8601.
      def list(status: nil, tax_id: nil, company_tax_id: nil, created_from: nil, created_to: nil, limit: nil,
               cursor: nil)
        query = { status: status, tax_id: tax_id, company_tax_id: company_tax_id, created_from: instant(created_from),
                  created_to: instant(created_to), limit: limit, cursor: cursor }.compact
        call(PayZuOnboardingGenerated::FaceAuthenticationPage) do |opts|
          @api.list_face_authentications_with_http_info(query.merge(opts))
        end
      end

      def get(authentication_id)
        call(PayZuOnboardingGenerated::FaceAuthentication) do |opts|
          @api.get_face_authentication_with_http_info(authentication_id, opts)
        end
      end

      private

      # The generated client writes a Time with `to_s`, which the API does not read.
      def instant(value)
        value.respond_to?(:iso8601) ? value.iso8601 : value
      end
    end
  end
end
