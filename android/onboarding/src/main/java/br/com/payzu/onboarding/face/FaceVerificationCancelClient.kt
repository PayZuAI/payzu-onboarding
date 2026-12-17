package br.com.payzu.onboarding.face

import br.com.payzu.onboarding.navigation.EmbedUrl
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.Executor
import java.util.concurrent.Executors

internal object FaceVerificationCancelClient {
  private const val EMBED_PREFIX = "/embed/"
  private const val TIMEOUT_MS = 5_000
  private val executor: Executor =
    Executors.newCachedThreadPool { task ->
      Thread(task, "payzu-face-cancel").apply { isDaemon = true }
    }

  fun cancelUrl(embedUrl: EmbedUrl): String? {
    val path = runCatching { URI(embedUrl.url).rawPath }.getOrNull() ?: return null
    if (!path.startsWith(EMBED_PREFIX)) return null
    val token = path.removePrefix(EMBED_PREFIX)
    if (token.isEmpty() || token.contains('/')) return null
    val encoded = URLEncoder.encode(token, Charsets.UTF_8.name()).replace("+", "%20")
    return "${embedUrl.origin}/api/journey/face-authentications/$encoded/actions/cancel"
  }

  fun sendBestEffort(
    url: String,
    dispatcher: Executor = executor,
    sender: (String) -> Unit = ::post,
  ) {
    val parsed = EmbedUrl.parseOrNull(url) ?: return
    val target = cancelUrl(parsed) ?: return
    runCatching { dispatcher.execute { runCatching { sender(target) } } }
  }

  private fun post(target: String) {
    val connection = (URL(target).openConnection() as? HttpURLConnection) ?: return
    try {
      connection.requestMethod = "POST"
      connection.connectTimeout = TIMEOUT_MS
      connection.readTimeout = TIMEOUT_MS
      connection.instanceFollowRedirects = false
      connection.useCaches = false
      connection.doOutput = false
      connection.responseCode
    } finally {
      connection.disconnect()
    }
  }
}
