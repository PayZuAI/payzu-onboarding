# frozen_string_literal: true

module PayZu
  module Onboarding
    # A configuração do tenant: as páginas e os apps em que a jornada pode ser embutida (gravar troca a seção inteira)
    # e o domínio próprio em que os links abrem.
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

      # O domínio em uso (`active`) e o que está em ativação (`pending`), com o registro de DNS a criar.
      def domain
        call(PayZuOnboardingGenerated::DomainSettings) { |opts| @api.get_domain_settings_with_http_info(opts) }
      end

      # Pede um domínio. Com o CNAME criado, os links passam a sair nele sozinhos; repetir o pedido confere o registro
      # na hora.
      def update_domain(request)
        body = model(PayZuOnboardingGenerated::UpdateTenantDomainRequest, request)
        call(PayZuOnboardingGenerated::DomainSettings) { |opts| @api.update_domain_settings_with_http_info(body, opts) }
      end

      # Os próximos links voltam ao endereço padrão. Mantenha o CNAME enquanto houver link enviado no domínio.
      def delete_domain
        call { |opts| @api.delete_domain_settings_with_http_info(opts) }
      end
    end
  end
end
