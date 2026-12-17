# frozen_string_literal: true

module PayZu
  module Onboarding
    # Como o cliente prova quem é: o ID token Google da conta de serviço trocado pelo token da API (RFC 8693).
    class Auth
      # O ID token da conta de serviço em que o processo roda (precisa da gem `googleauth`); a audiência padrão é a
      # URL base.
      def self.google(audience: nil)
        new(:google, nil, audience)
      end

      # Um ID token Google, ou um bloco/proc que devolve um a cada troca.
      def self.id_token(token = nil, &block)
        new(:id_token, source_of(token, block), nil)
      end

      # Um token da própria API, obtido por fora, usado como está.
      def self.static_token(token = nil, &block)
        new(:static_token, source_of(token, block), nil)
      end

      def self.source_of(token, block)
        source = block || token
        raise ArgumentError, 'informe o token ou um bloco que o devolva' if source.nil?

        source.respond_to?(:call) ? source : -> { source }
      end
      private_class_method :new, :source_of

      def initialize(type, source, google_audience)
        @type = type
        @source = source
        @google_audience = google_audience
      end

      # O que cada chamada usa para obter o token da API, conforme a forma de autenticação escolhida.
      # @api private
      def access_tokens(http:, base_url:, audience:, scopes:)
        return @source if @type == :static_token

        id_token = @source || GoogleIdTokens.of(@google_audience || base_url)
        exchange = TokenExchange.new(http: http, audience: audience, id_token: id_token, scopes: scopes)
        -> { exchange.token }
      end
    end
  end
end
