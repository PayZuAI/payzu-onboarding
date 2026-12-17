# frozen_string_literal: true

module PayZu
  module Onboarding
    # A configuração do tenant: as páginas e os apps em que a jornada pode ser embutida. Gravar troca a seção inteira.
    class Settings < Resource
      def initialize(api_client)
        super
        @api = PayZuOnboardingGenerated::TenantSettingsApi.new(api_client)
      end

      def embed
        call(PayZuOnboardingGenerated::EmbedSettings) { |opts| @api.get_embed_settings_with_http_info(opts) }
      end

      def update_embed(request)
        body = model(PayZuOnboardingGenerated::UpdateEmbedSettingsRequest, request)
        call(PayZuOnboardingGenerated::EmbedSettings) { |opts| @api.update_embed_settings_with_http_info(body, opts) }
      end
    end
  end
end
