package br.com.payzu.onboarding.web

import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface

/** A ponte quando a WebView instalada não tem `WebMessageListener`: todo quadro a vê, por isso o nonce. */
internal class BridgeJavascriptInterface(
  private val model: AccountOpeningWebModel,
) {
  private val main = Handler(Looper.getMainLooper())

  @JavascriptInterface
  fun postMessage(raw: String) {
    main.post { model.receive(raw) }
  }
}
