# frozen_string_literal: true

module PayZu
  module Onboarding
    # O ID token da conta de serviço do processo, pela biblioteca oficial do Google (opcional, carregada só quando
    # usada).
    # @api private
    module GoogleIdTokens
      UNAVAILABLE = 'Não foi possível obter o ID token da conta de serviço: rode com credenciais do Google.'

      def self.of(audience)
        lambda do
          load_library
          token = fetch(audience)
          raise Error.new(UNAVAILABLE, kind: :auth) unless token.is_a?(String) && !token.empty?

          token
        end
      end

      def self.load_library
        require 'googleauth'
      rescue LoadError
        raise Error.new("Adicione a gem googleauth (gem 'googleauth') para usar Auth.google.", kind: :auth)
      end

      def self.fetch(audience)
        credentials = Google::Auth.get_application_default(nil, target_audience: audience)
        answer = credentials.fetch_access_token!
        (answer['id_token'] if answer.is_a?(Hash)) || (credentials.id_token if credentials.respond_to?(:id_token))
      rescue StandardError
        raise Error.new(UNAVAILABLE, kind: :auth)
      end
      private_class_method :load_library, :fetch
    end
  end
end
