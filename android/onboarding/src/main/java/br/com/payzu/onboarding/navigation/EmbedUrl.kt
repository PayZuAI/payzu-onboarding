package br.com.payzu.onboarding.navigation

import br.com.payzu.onboarding.session.AccountOpeningException
import java.net.URI
import java.net.URISyntaxException
import java.net.URLDecoder

/**
 * A `embedUrl` que o backend recebeu da API, criada com `embed.host = "app"`: a página da jornada, a origem dela e,
 * quando assinada, a URL de retorno ao app.
 */
public class EmbedUrl private constructor(
  public val url: String,
  public val origin: String,
  public val returnUrl: String?,
) {
  public companion object {
    private const val PATH_PREFIX = "/embed/"

    /** @throws AccountOpeningException.InvalidEmbedUrl quando a URL não é uma `embedUrl` de app. */
    public fun parse(url: String): EmbedUrl {
      val uri = uriOf(url) ?: throw AccountOpeningException.InvalidEmbedUrl("URL inválida")
      val token = uri.path?.takeIf { uri.rawPath.startsWith(PATH_PREFIX) }?.removePrefix(PATH_PREFIX)
      if (token.isNullOrBlank() || token == "." || token == ".." || '/' in token || '\\' in token) {
        throw AccountOpeningException.InvalidEmbedUrl("não é uma embedUrl")
      }
      val query = queryOf(uri, rejectDuplicateParameters = true)
      if ("o" in query || query["h"] != "app" || query["s"].isNullOrBlank()) {
        throw AccountOpeningException.InvalidEmbedUrl("crie a proposta (ou emita o link) com embed.host = \"app\"")
      }
      val origin =
        originOf(uri) ?: throw AccountOpeningException.InvalidEmbedUrl("origem inválida ou URL com credenciais")
      if (!isSecure(uri)) throw AccountOpeningException.InvalidEmbedUrl("a embedUrl usa HTTPS (HTTP só em localhost)")
      val target = query["ret"]
      if (target != null && uriOf(target)?.let(::isSafeReturn) != true) {
        throw AccountOpeningException.InvalidEmbedUrl("confira embed.returnUrl")
      }
      return EmbedUrl(url, origin, target)
    }

    public fun parseOrNull(url: String): EmbedUrl? =
      try {
        parse(url)
      } catch (invalid: AccountOpeningException.InvalidEmbedUrl) {
        null
      }

    internal fun uriOf(url: String): URI? =
      try {
        URI(url)
      } catch (malformed: URISyntaxException) {
        null
      }

    internal fun originOf(url: String): String? = uriOf(url)?.let(::originOf)

    private val DEFAULT_PORTS = mapOf("http" to 80, "https" to 443)
    private val LOCAL_HOSTS = setOf("localhost", "127.0.0.1", "[::1]")
    private val FORBIDDEN_SCHEMES = setOf("javascript", "data", "vbscript", "file", "blob", "about", "intent", "market")
    private val APP_AUTHORITY = Regex("[A-Za-z0-9_.-]+")

    internal fun isSafeReturn(uri: URI): Boolean {
      val scheme = uri.scheme?.lowercase() ?: return false
      if (scheme in FORBIDDEN_SCHEMES || uri.rawUserInfo != null || uri.port > 65535) return false
      // URI treats scheme:path as opaque, so its path is only available in the scheme-specific part.
      val path = uri.path ?: decode(uri.rawSchemeSpecificPart.substringBefore('?'))
      if ('\\' in path || path.split('/').any { it == "." || it == ".." }) return false
      return when (scheme) {
        "https", "http" -> uri.host != null && isSecure(uri)
        // A custom scheme may have an authority such as oauth_callback that is not a DNS hostname.
        else -> uri.rawAuthority == null || uri.host != null || APP_AUTHORITY.matches(uri.rawAuthority)
      }
    }

    /** A jornada carrega o token do link: só por TLS, salvo a API local de desenvolvimento. */
    private fun isSecure(uri: URI): Boolean =
      when (uri.scheme?.lowercase()) {
        "https" -> true
        "http" -> uri.host?.lowercase() in LOCAL_HOSTS
        else -> false
      }

    internal fun originOf(uri: URI): String? {
      val scheme = uri.scheme ?: return null
      val host = uri.host ?: return null
      if (uri.rawUserInfo != null || uri.port > 65535) return null
      return originOf(scheme, host, uri.port)
    }

    /** A origem como o navegador a escreve: esquema e host em minúsculas, porta só quando não é a padrão. */
    internal fun originOf(
      scheme: String,
      host: String,
      port: Int,
    ): String {
      val lowerScheme = scheme.lowercase()
      val explicit = port.takeIf { it != -1 && it != DEFAULT_PORTS[lowerScheme] }
      return "$lowerScheme://${host.lowercase()}${explicit?.let { ":$it" }.orEmpty()}"
    }

    /** A query decodificada; o primeiro valor de cada nome vale. */
    internal fun queryOf(
      uri: URI,
      rejectDuplicateParameters: Boolean = false,
    ): Map<String, String> {
      val raw = if (uri.isOpaque) uri.rawSchemeSpecificPart.substringAfter('?', "") else uri.rawQuery
      if (raw.isNullOrEmpty()) return emptyMap()
      val result = LinkedHashMap<String, String>()
      for (pair in raw.split('&')) {
        if (pair.isEmpty()) continue
        val name = decode(pair.substringBefore('='))
        if (rejectDuplicateParameters && name in result) {
          throw AccountOpeningException.InvalidEmbedUrl("parâmetro repetido na embedUrl")
        }
        if (name !in result) result[name] = decode(pair.substringAfter('=', ""))
      }
      return result
    }

    private fun decode(text: String): String =
      try {
        URLDecoder.decode(text, "UTF-8")
      } catch (malformed: IllegalArgumentException) {
        text
      }
  }
}
