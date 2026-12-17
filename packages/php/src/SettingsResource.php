<?php

declare(strict_types=1);

namespace PayZu\Onboarding;

use PayZu\Onboarding\Generated\Api\TenantSettingsApi;
use PayZu\Onboarding\Generated\Configuration;
use PayZu\Onboarding\Generated\Model\EmbedSettings;
use PayZu\Onboarding\Generated\Model\UpdateEmbedSettingsRequest;

/** A configuração do tenant: as páginas e os apps em que a jornada pode ser embutida. Gravar troca a seção inteira. */
final class SettingsResource extends Resource
{
    /** @param \Closure(): string $token */
    public function __construct(Configuration $config, \Closure $token, private readonly TenantSettingsApi $api)
    {
        parent::__construct($config, $token);
    }

    public function embed(): EmbedSettings
    {
        return $this->call(EmbedSettings::class, fn(): mixed => $this->api->getEmbedSettingsWithHttpInfo());
    }

    /** @param UpdateEmbedSettingsRequest|array<string, mixed> $request */
    public function updateEmbed(UpdateEmbedSettingsRequest|array $request): EmbedSettings
    {
        $body = Contract::model(UpdateEmbedSettingsRequest::class, $request);

        return $this->call(EmbedSettings::class, fn(): mixed => $this->api->updateEmbedSettingsWithHttpInfo($body));
    }
}
