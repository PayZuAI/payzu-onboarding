# frozen_string_literal: true

require 'json'
require 'faraday'

module PayZu
  module Onboarding
    # O que os recursos têm em comum: toda recusa como `Error` e a resposta montada no tipo do contrato.
    class Resource
      def initialize(api_client)
        @api_client = api_client
      end

      private

      # A operação gerada confere os argumentos e devolve o JSON cru (`debug_return_type: 'Object'`); o modelo é
      # montado aqui, para que argumento e resposta fora do contrato não se confundam. Sem `type`, a resposta não tem
      # corpo (204) e o retorno é nil.
      def call(type = nil)
        data, status, = yield(debug_return_type: 'Object')
        type && build(type, data, status)
      rescue PayZuOnboardingGenerated::ApiError => e
        raise Error.new('A chamada não chegou à API.', kind: :network) if e.code.nil? || e.code.zero?

        raise Error.from_problem(e.code, e.response_body)
      rescue ArgumentError => e
        raise Error.new("Argumento fora do contrato: #{e.message}", kind: :invalid_request)
      rescue JSON::ParserError
        raise Error.new('A resposta da API está fora do contrato.', kind: :api)
      rescue Faraday::Error
        raise Error.new('A chamada não chegou à API.', kind: :network)
      end

      def build(type, data, status)
        model = type.build_from_hash(data)
        return model if model.is_a?(type)

        raise Error.new('A resposta da API está fora do contrato.', kind: :api, status: status)
      rescue ArgumentError, NoMethodError, TypeError
        raise Error.new('A resposta da API está fora do contrato.', kind: :api, status: status)
      end

      def model(type, value)
        Contract.model(type, value)
      end
    end
  end
end
