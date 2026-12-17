# frozen_string_literal: true

require 'json'

module PayZu
  module Onboarding
    # O erro único do SDK: toda recusa da API, da troca de token, da rede ou de um pedido fora do contrato. Decida
    # por `code` (estável, em snake_case), nunca pela mensagem; `problem` é o corpo como a API mandou.
    class Error < StandardError
      KINDS = %i[api auth network invalid_request].freeze

      attr_reader :kind, :status, :code, :request_id, :problem

      def initialize(message, kind:, status: nil, code: nil, request_id: nil, problem: nil)
        super(message)
        raise ArgumentError, "kind desconhecido: #{kind}" unless KINDS.include?(kind)

        @kind = kind
        @status = status
        @code = code
        @request_id = request_id
        @problem = problem
      end

      def self.from_problem(status, body)
        problem = object_of(body)
        code = string_of(problem, 'code')
        detail = string_of(problem, 'detail')
        message = detail || "A API respondeu #{status}#{" (#{code})" if code}."
        new(message, kind: :api, status: status, code: code, request_id: string_of(problem, 'requestId'),
                     problem: problem)
      end

      # O corpo como objeto JSON (chaves em texto), ou `nil` quando não é um.
      def self.object_of(body)
        return body.transform_keys(&:to_s) if body.is_a?(Hash)
        return nil if body.nil? || body.to_s.empty?

        parsed = JSON.parse(body.to_s)
        parsed.is_a?(Hash) ? parsed : nil
      rescue JSON::ParserError
        nil
      end

      def self.string_of(object, key)
        value = object&.fetch(key, nil)
        value.is_a?(String) ? value : nil
      end
      private_class_method :string_of
    end
  end
end
