package br.com.payzu.onboarding;

import static br.com.payzu.onboarding.AccountOpening.call;

import br.com.payzu.onboarding.generated.ApiClient;
import br.com.payzu.onboarding.generated.api.TenantSettingsApi;
import br.com.payzu.onboarding.generated.model.DomainSettings;
import br.com.payzu.onboarding.generated.model.EmbedSettings;
import br.com.payzu.onboarding.generated.model.UpdateEmbedSettingsRequest;
import br.com.payzu.onboarding.generated.model.UpdateTenantDomainRequest;

/**
 * A configuração do tenant: as páginas e os apps em que a jornada pode ser embutida (gravar troca a
 * seção inteira) e o domínio próprio em que os links abrem.
 */
public final class SettingsResource {
  private final TenantSettingsApi settings;

  SettingsResource(ApiClient api) {
    this.settings = new TenantSettingsApi(api);
  }

  public EmbedSettings embed() {
    return call(settings::getEmbedSettings);
  }

  public EmbedSettings updateEmbed(UpdateEmbedSettingsRequest request) {
    return call(() -> settings.updateEmbedSettings(request));
  }

  /** O domínio em uso e o que está em ativação, com o registro de DNS a criar. */
  public DomainSettings domain() {
    return call(settings::getDomainSettings);
  }

  /**
   * Pede um domínio. Com o CNAME criado, os links passam a sair nele sozinhos; repetir o pedido
   * confere o registro na hora.
   */
  public DomainSettings updateDomain(UpdateTenantDomainRequest request) {
    return call(() -> settings.updateDomainSettings(request));
  }

  /**
   * Os próximos links voltam ao endereço padrão. Mantenha o CNAME enquanto houver link enviado no
   * domínio.
   */
  public void deleteDomain() {
    call(
        () -> {
          settings.deleteDomainSettings();
          return null;
        });
  }
}
