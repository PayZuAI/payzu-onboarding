package br.com.payzu.onboarding.navigation

import java.net.URI

/**
 * Para onde a WebView pode ir: a jornada fica na própria origem; os quadros internos (captura, página do banco)
 * passam; a URL de retorno é interceptada e vira [ReturnHint]; qualquer outro destino abre fora do app.
 */
public class NavigationPolicy(
  embedUrl: EmbedUrl,
  returnUrl: String? = null,
) {
  public val journeyOrigin: String = embedUrl.origin
  public val returnUrl: String? = returnUrl ?: embedUrl.returnUrl

  public fun verdict(request: NavigationRequest): NavigationVerdict {
    if (request.isTopFrame == false) return NavigationVerdict.ALLOW
    val configured = returnUrl
    if (configured != null && matches(configured, request.url)) return NavigationVerdict.RETURN_TO_APP
    return if (EmbedUrl.originOf(request.url) == journeyOrigin) NavigationVerdict.ALLOW else NavigationVerdict.EXTERNAL
  }

  public fun returnHint(url: String): ReturnHint {
    val query = EmbedUrl.uriOf(url)?.let(EmbedUrl::queryOf).orEmpty()
    return ReturnHint(query["proposalId"], query["status"])
  }

  internal companion object {
    private fun pathOf(uri: URI): String = (uri.rawPath ?: uri.rawSchemeSpecificPart.substringBefore('?')).trimEnd('/')

    /** Mesmo esquema, host e porta, sem credenciais, e o caminho configurado é o dado ou um prefixo em `/`. */
    fun matches(
      configured: String,
      candidate: String,
    ): Boolean {
      val base = EmbedUrl.uriOf(configured) ?: return false
      val given = EmbedUrl.uriOf(candidate) ?: return false
      if (!EmbedUrl.isSafeReturn(base) || !EmbedUrl.isSafeReturn(given)) return false
      if (base.scheme.lowercase() != given.scheme.lowercase()) return false
      if (base.host?.lowercase() != given.host?.lowercase()) return false
      if (EmbedUrl.originOf(base) != EmbedUrl.originOf(given)) return false
      if (base.host == null && base.rawAuthority != given.rawAuthority) return false
      val basePath = pathOf(base)
      val path = pathOf(given)
      return path == basePath || path.startsWith("$basePath/")
    }
  }
}
