package br.com.payzu.onboarding;

import static br.com.payzu.onboarding.AccountOpening.call;

import br.com.payzu.onboarding.generated.ApiClient;
import br.com.payzu.onboarding.generated.api.TenantSettingsApi;
import br.com.payzu.onboarding.generated.model.EmbedSettings;
import br.com.payzu.onboarding.generated.model.UpdateEmbedSettingsRequest;

/**
 * A configuração do tenant: as páginas e os apps em que a jornada pode ser embutida. Gravar troca a
 * seção inteira.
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
}
