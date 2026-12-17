package br.com.payzu.onboarding.web

import android.net.Uri
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import br.com.payzu.onboarding.navigation.EmbedUrl

/** A ponte da jornada: só o quadro principal da origem da jornada é ouvido; o resto é descartado. */
internal class BridgeMessageListener(
  private val model: AccountOpeningWebModel,
) : WebViewCompat.WebMessageListener {
  override fun onPostMessage(
    view: WebView,
    message: WebMessageCompat,
    sourceOrigin: Uri,
    isMainFrame: Boolean,
    replyProxy: JavaScriptReplyProxy,
  ) {
    val scheme = sourceOrigin.scheme ?: return
    val host = sourceOrigin.host ?: return
    if (!isMainFrame || EmbedUrl.originOf(scheme, host, sourceOrigin.port) != model.policy?.journeyOrigin) return
    if (message.type != WebMessageCompat.TYPE_STRING) return
    message.data?.let(model::receive)
  }
}
