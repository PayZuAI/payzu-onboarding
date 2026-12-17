package br.com.payzu.onboarding.navigation

/** O que a página diz ao voltar ao app ("Voltar ao app"). É dica: o app relê a proposta pelo próprio backend. */
public data class ReturnHint(
  public val proposalId: String?,
  public val status: String?,
)
