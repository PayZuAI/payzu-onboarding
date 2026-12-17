# frozen_string_literal: true

require 'date'
require 'json'
require 'openssl'

module PayZu
  module Onboarding
    # Verifica os callbacks que a API manda ao seu backend: assinatura, janela de tempo e formato de cada evento.
    module Callbacks
      SIGNATURE_HEADER = 'X-Callback-Signature'
      TIMESTAMP_HEADER = 'X-Callback-Timestamp'
      EVENT_HEADER = 'X-Callback-Event'
      ID_HEADER = 'X-Callback-Id'
      DEFAULT_TOLERANCE_SECONDS = 300
      SIGNATURE_PREFIX = 'sha256='
      MALFORMED = 'Corpo do callback fora do formato.'

      # Evento que esta versão ainda não conhece (eventos novos podem chegar a qualquer momento): assinatura e envelope
      # conferidos, `event` como chegou e `data` num Hash sem tipo. Ignore-o e responda 2xx.
      UnknownCallback = Struct.new(:id, :event, :occurred_at, :attempt, :proposal, :data, keyword_init: true)

      # `sha256=` + HMAC-SHA256 de `<timestamp>.<corpo>`: o que a API manda em `X-Callback-Signature`.
      def self.sign(secret, timestamp, body)
        SIGNATURE_PREFIX + OpenSSL::HMAC.hexdigest('SHA256', secret, "#{timestamp}.#{body}")
      end

      # Confere a assinatura sobre o corpo cru (antes de qualquer parse), recusa timestamp fora da janela e devolve o
      # evento no tipo dele (`CallbackProposalDecided`, `CallbackProposalClosed`...); o que esta versão não conhece
      # volta como `UnknownCallback`. `headers` pode ser um
      # Hash com qualquer caixa no nome, o env do Rack ou os cabeçalhos do Rails. Qualquer recusa é `Error` com
      # `kind: :invalid_request`.
      def self.verify(headers:, body:, secret:, tolerance_seconds: DEFAULT_TOLERANCE_SECONDS, now: nil)
        raise refusal('Informe o segredo do callback.') if secret.nil? || secret.to_s.empty?

        timestamp = header(headers, TIMESTAMP_HEADER)
        signature = header(headers, SIGNATURE_HEADER)
        raise refusal('Callback sem assinatura ou sem timestamp.') if timestamp.nil? || signature.nil?
        raise refusal('Callback com timestamp fora da janela aceita.') \
          unless within_window?(timestamp, now, tolerance_seconds)
        raise refusal('Assinatura do callback não confere.') \
          unless OpenSSL.secure_compare(sign(secret, timestamp, body), signature)

        event_of(body)
      end

      def self.within_window?(timestamp, now, tolerance_seconds)
        timestamp.match?(/\A\d{1,18}\z/) && ((now || Time.now).to_i - timestamp.to_i).abs <= tolerance_seconds
      end

      def self.event_of(body)
        data = JSON.parse(body.to_s, symbolize_names: true)
        event = if !data.is_a?(Hash) then nil
                elsif !known?(data[:event]) then unknown_of(data)
                elsif keeps_items?(data[:data]) then PayZuOnboardingGenerated::CallbackEnvelope.build(data)
                end
        raise refusal(MALFORMED) if event.nil?

        event
      rescue JSON::ParserError, ArgumentError, NoMethodError, TypeError, EncodingError
        raise refusal(MALFORMED)
      end

      def self.known?(event)
        event.is_a?(String) && PayZuOnboardingGenerated::CallbackEnvelope.openapi_discriminator_mapping.key?(event.to_sym)
      end

      # The lists of a known event, read before the generated models take them (they let a null reason or a number in
      # place of text through): every reason carries its code in text and its description, text or null; every step
      # is text.
      def self.keeps_items?(data)
        data = {} unless data.is_a?(Hash)
        Array(data[:reasons]).all? { |reason| reason?(reason) } && Array(data[:steps]).all?(String)
      end

      def self.reason?(reason)
        reason.is_a?(Hash) && reason[:code].is_a?(String) && reason.key?(:description) &&
          (reason[:description].nil? || reason[:description].is_a?(String))
      end

      # The envelope of an event this version does not know, checked as for any other; nil when it does not keep it.
      def self.unknown_of(envelope)
        id, event, occurred_at, attempt, proposal, data =
          envelope.values_at(:id, :event, :occurredAt, :attempt, :proposal, :data)
        return nil unless [id, event, occurred_at].all?(String) && attempt.is_a?(Integer)
        return nil unless proposal.is_a?(Hash) && proposal[:id].is_a?(String) && data.is_a?(Hash)

        # The generated models parse the date and time of a known event; the unknown one is held to the contract's
        # format too (RFC 3339, anything else raises) and still handed over as it came.
        DateTime.rfc3339(occurred_at)
        UnknownCallback.new(id: id, event: event, occurred_at: occurred_at, attempt: attempt, proposal: proposal,
                            data: data)
      end

      def self.header(headers, name)
        wanted = name.downcase
        headers.each do |key, value|
          next unless key.to_s.downcase.tr('_', '-').delete_prefix('http-') == wanted

          first = value.is_a?(Array) ? value.first : value
          return first.is_a?(String) && !first.empty? ? first : nil
        end
        nil
      end

      def self.refusal(message)
        Error.new(message, kind: :invalid_request)
      end
      private_class_method :within_window?, :event_of, :known?, :keeps_items?, :reason?, :unknown_of, :header, :refusal
    end
  end
end
