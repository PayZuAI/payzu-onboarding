package br.com.payzu.onboarding.session

/** Uma sessão da jornada: a `embedUrl` que o seu backend recebeu da API. */
public data class AccountOpeningSession(
  public val url: String,
  public val proposalId: String? = null,
)
