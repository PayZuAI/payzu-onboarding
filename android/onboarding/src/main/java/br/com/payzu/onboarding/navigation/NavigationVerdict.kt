package br.com.payzu.onboarding.navigation

/** O que fazer com uma navegação: seguir dentro da jornada, devolver o app (URL de retorno) ou abrir fora. */
public enum class NavigationVerdict {
  ALLOW,
  RETURN_TO_APP,
  EXTERNAL,
}
