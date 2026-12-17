package br.com.payzu.onboarding.web

/** Por que a página da jornada não está na tela. */
public sealed interface PageFailure {
  public data class Network(
    public val code: Int,
    public val description: String,
  ) : PageFailure

  public data class Http(
    public val status: Int,
  ) : PageFailure

  public data object Ssl : PageFailure

  public data object RendererGone : PageFailure

  public data object InvalidEmbedUrl : PageFailure

  public data object WebViewUnavailable : PageFailure
}
