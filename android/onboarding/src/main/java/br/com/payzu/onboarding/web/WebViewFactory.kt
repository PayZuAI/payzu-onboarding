package br.com.payzu.onboarding.web

import android.annotation.SuppressLint
import android.content.Context
import android.webkit.WebSettings
import android.webkit.WebView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import br.com.payzu.onboarding.PayZuOnboardingVersion
import br.com.payzu.onboarding.bridge.InjectedScript

/**
 * Uma WebView só para a jornada: JavaScript e armazenamento ligados, mídia sem gesto (a captura), sem acesso a
 * arquivos nem a conteúdo local, sem conteúdo misto, sem janelas, com a ponte restrita à origem da jornada.
 */
internal object WebViewFactory {
  private const val TEXT_ZOOM_PERCENT = 100

  @SuppressLint("SetJavaScriptEnabled")
  fun make(
    context: Context,
    model: AccountOpeningWebModel,
    openExternally: (String) -> Unit,
    onRendererGone: () -> Unit,
  ): WebView {
    val webView = WebView(context)
    webView.settings.apply {
      javaScriptEnabled = true
      domStorageEnabled = true
      mediaPlaybackRequiresUserGesture = false
      allowFileAccess = false
      allowContentAccess = false
      setSupportMultipleWindows(false)
      javaScriptCanOpenWindowsAutomatically = false
      mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
      setGeolocationEnabled(false)
      textZoom = TEXT_ZOOM_PERCENT
      userAgentString = "$userAgentString PayZuOnboarding/${PayZuOnboardingVersion.CURRENT}"
    }
    if (model.options.isInspectable) WebView.setWebContentsDebuggingEnabled(true)
    val origin = model.policy?.journeyOrigin
    val script = InjectedScript.source(model.nonce)
    val listening = origin != null && addMessageListener(webView, origin, model)
    if (!listening) webView.addJavascriptInterface(BridgeJavascriptInterface(model), InjectedScript.OBJECT_NAME)
    val injected = origin != null && addStartScript(webView, origin, script)
    webView.webViewClient = JourneyWebViewClient(model, openExternally, onRendererGone, script.takeUnless { injected })
    webView.webChromeClient = JourneyWebChromeClient(context, model)
    return webView
  }

  /**
   * A ponte restrita à origem da jornada. Sem o recurso na WebView instalada (ou sem WebView que responda, o que
   * `isFeatureSupported` acusa lançando), fica o objeto Java, que o nonce protege.
   */
  private fun addMessageListener(
    webView: WebView,
    origin: String,
    model: AccountOpeningWebModel,
  ): Boolean =
    try {
      if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
        val listener = BridgeMessageListener(model)
        WebViewCompat.addWebMessageListener(webView, InjectedScript.OBJECT_NAME, setOf(origin), listener)
        true
      } else {
        false
      }
    } catch (unavailable: RuntimeException) {
      false
    }

  /** O script antes de qualquer script da página, só na origem da jornada; sem o recurso, vai em `onPageStarted`. */
  private fun addStartScript(
    webView: WebView,
    origin: String,
    script: String,
  ): Boolean =
    try {
      if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
        WebViewCompat.addDocumentStartJavaScript(webView, script, setOf(origin))
        true
      } else {
        false
      }
    } catch (unavailable: RuntimeException) {
      false
    }
}
