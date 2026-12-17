package br.com.payzu.onboarding.web

/** A página da jornada dentro da WebView: carregando, pronta ou com falha (com "Tentar novamente"). */
public sealed interface PageState {
  public data object Loading : PageState

  public data object Ready : PageState

  public data class Failed(
    public val failure: PageFailure,
  ) : PageState
}
