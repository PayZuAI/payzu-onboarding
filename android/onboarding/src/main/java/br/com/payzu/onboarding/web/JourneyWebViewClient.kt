package br.com.payzu.onboarding.web

import android.graphics.Bitmap
import android.net.http.SslError
import android.os.Build
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.annotation.RequiresApi
import br.com.payzu.onboarding.navigation.EmbedUrl
import br.com.payzu.onboarding.navigation.NavigationRequest
import br.com.payzu.onboarding.navigation.NavigationVerdict

/**
 * A navegação da jornada: a política decide o quadro principal (quadros internos passam); erro de rede, HTTP a
 * partir de 400 e SSL no topo viram falha com "Tentar novamente"; o processo da página caído é recriado uma vez.
 */
internal class JourneyWebViewClient(
  private val model: AccountOpeningWebModel,
  private val openExternally: (String) -> Unit,
  private val onRendererGone: () -> Unit,
  private val startScript: String?,
) : WebViewClient() {
  override fun shouldOverrideUrlLoading(
    view: WebView,
    request: WebResourceRequest,
  ): Boolean {
    if (!request.isForMainFrame) return false
    val url = request.url.toString()
    if (request.url.scheme?.lowercase() in BLOCKED_TOP_SCHEMES) return true
    val policy = model.policy ?: return true
    return when (policy.verdict(NavigationRequest(url, isTopFrame = true))) {
      NavigationVerdict.ALLOW -> false
      NavigationVerdict.RETURN_TO_APP -> {
        model.returned(policy.returnHint(url))
        true
      }
      NavigationVerdict.EXTERNAL -> {
        openExternally(url)
        true
      }
    }
  }

  override fun onPageStarted(
    view: WebView,
    url: String?,
    favicon: Bitmap?,
  ) {
    startScript?.let { view.evaluateJavascript(it, null) }
  }

  override fun onPageFinished(
    view: WebView,
    url: String?,
  ) {
    model.pageFinished()
  }

  override fun onReceivedError(
    view: WebView,
    request: WebResourceRequest,
    error: WebResourceError,
  ) {
    if (request.isForMainFrame) model.pageFailed(PageFailure.Network(error.errorCode, error.description.toString()))
  }

  override fun onReceivedHttpError(
    view: WebView,
    request: WebResourceRequest,
    errorResponse: WebResourceResponse,
  ) {
    if (request.isForMainFrame && errorResponse.statusCode >= HTTP_ERROR_FLOOR) {
      model.pageFailed(PageFailure.Http(errorResponse.statusCode))
    }
  }

  override fun onReceivedSslError(
    view: WebView,
    handler: SslErrorHandler,
    error: SslError,
  ) {
    handler.cancel()
    if (EmbedUrl.originOf(error.url) == model.policy?.journeyOrigin) model.pageFailed(PageFailure.Ssl)
  }

  @RequiresApi(Build.VERSION_CODES.O)
  override fun onRenderProcessGone(
    view: WebView,
    detail: RenderProcessGoneDetail,
  ): Boolean {
    onRendererGone()
    return true
  }

  private companion object {
    const val HTTP_ERROR_FLOOR = 400
    val BLOCKED_TOP_SCHEMES = setOf("about", "blob", "data", "javascript")
  }
}
