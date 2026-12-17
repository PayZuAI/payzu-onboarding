# frozen_string_literal: true

require 'json'
require 'faraday'

module PayZu
  module Onboarding
    # Troca o ID token pelo token da API e o guarda até perto de vencer; chamadas juntas fazem uma troca só.
    # @api private
    class TokenExchange
      # Relativo, para que um prefixo na URL base (um gateway, por exemplo) valha também para a troca.
      PATH = 'oauth/token'
      GRANT_TYPE = 'urn:ietf:params:oauth:grant-type:token-exchange'
      ID_TOKEN_TYPE = 'urn:ietf:params:oauth:token-type:id_token'
      DEFAULT_EXPIRES_IN = 900.0
      # Renova um minuto antes de vencer; um token que vive menos de dois minutos, na metade da vida.
      RENEWAL_MARGIN = 60.0
      MONOTONIC = -> { Process.clock_gettime(Process::CLOCK_MONOTONIC) }

      def initialize(http:, audience:, id_token:, scopes:, clock: MONOTONIC)
        @http = http
        @audience = audience
        @id_token = id_token
        @scopes = scopes
        @clock = clock
        @mutex = Mutex.new
        @value = nil
        @renew_at = 0.0
      end

      def token
        @mutex.synchronize do
          return @value if @value && @clock.call < @renew_at

          value, lifetime = exchange
          @value = value
          @renew_at = @clock.call + lifetime - [RENEWAL_MARGIN, lifetime / 2].min
          value
        end
      end

      private

      def exchange
        response = post(payload)
        body = Error.object_of(response.body)
        token = body&.fetch('access_token', nil)
        refuse(response.status, body) if response.status >= 300 || !token.is_a?(String) || token.empty?

        expires_in = body['expires_in']
        lifetime = expires_in.is_a?(Numeric) ? expires_in.to_f : DEFAULT_EXPIRES_IN
        [token, [lifetime, 0.0].max]
      end

      def payload
        body = {
          grant_type: GRANT_TYPE,
          subject_token_type: ID_TOKEN_TYPE,
          subject_token: @id_token.call,
          audience: @audience
        }
        body[:scope] = @scopes.join(' ') unless @scopes.empty?
        body
      end

      def post(body)
        @http.post(PATH) do |request|
          request.headers['content-type'] = 'application/json'
          request.headers['accept'] = 'application/json'
          request.body = JSON.generate(body)
        end
      rescue Faraday::Error
        raise Error.new('A troca de token não chegou à API.', kind: :network)
      end

      def refuse(status, body)
        code = body&.fetch('error', nil)
        code = nil unless code.is_a?(String)
        raise Error.new("A troca de token falhou (#{status}#{", #{code}" if code}).",
                        kind: :auth, status: status, code: code, problem: body)
      end
    end
  end
end
