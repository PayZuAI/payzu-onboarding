# frozen_string_literal: true

require 'uri'
require 'faraday'

module PayZu
  module Onboarding
    # O cliente da API de abertura de conta: crie um por processo; os recursos dividem o mesmo token.
    class AccountOpening
      DEFAULT_TIMEOUT_SECONDS = 30
      LOOPBACK = %w[localhost 127.0.0.1 ::1].freeze

      attr_reader :proposals, :face_authentications, :settings

      # `scopes` limita os escopos pedidos na troca (vazio pede todos os do grant).
      def initialize(base_url:, audience:, auth:, scopes: [], timeout: DEFAULT_TIMEOUT_SECONDS)
        host = ensure_secure_url(required(base_url, 'base_url').chomp('/'))
        http = Faraday.new(url: host, request: { timeout: timeout })
        @token = auth.access_tokens(http: http, base_url: host, audience: required(audience, 'audience'),
                                    scopes: scopes)
        api_client = PayZuOnboardingGenerated::ApiClient.new(configuration(host, timeout))
        @proposals = Proposals.new(api_client)
        @face_authentications = FaceAuthentications.new(api_client)
        @settings = Settings.new(api_client)
      end

      # O token da API em uso (renovado quando vence), para uma rota que os recursos não embrulham.
      def token
        @token.call
      end

      private

      def configuration(host, timeout)
        uri = URI.parse(host)
        PayZuOnboardingGenerated::Configuration.new.tap do |config|
          config.scheme = uri.scheme
          config.host = uri.port == uri.default_port ? uri.host : "#{uri.host}:#{uri.port}"
          config.base_path = uri.path
          config.timeout = timeout
          config.access_token_getter = @token
          # A API lê lista na query como a chave repetida (`status=A&status=B`), não no formato do Rack (`status[]`).
          config.configure_faraday_connection { |connection| connection.options.params_encoder = Faraday::FlatParamsEncoder }
        end
      end

      def ensure_secure_url(base_url)
        return base_url if secure_destination?(base_url)

        raise Error.new('base_url precisa ser https (http só em localhost).', kind: :invalid_request)
      end

      # A URL base leva o ID token e o token da API: só https, e http apenas no próprio computador (testes, API local).
      def secure_destination?(url)
        uri = URI.parse(url)
        local = uri.scheme == 'http' && LOOPBACK.include?(uri.hostname)
        !uri.host.to_s.empty? && (uri.scheme == 'https' || local)
      rescue URI::InvalidURIError
        false
      end

      def required(value, name)
        raise Error.new("Informe #{name} ao criar o cliente.", kind: :invalid_request) \
          unless value.is_a?(String) && !value.strip.empty?

        value
      end
    end
  end
end
