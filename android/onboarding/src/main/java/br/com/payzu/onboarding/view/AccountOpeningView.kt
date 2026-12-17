package br.com.payzu.onboarding.view

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.util.AndroidRuntimeException
import android.util.AttributeSet
import android.view.View
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.core.content.ContextCompat
import br.com.payzu.onboarding.navigation.ExternalLinkHandling
import br.com.payzu.onboarding.navigation.openInSystemBrowser
import br.com.payzu.onboarding.session.AccountOpeningSession
import br.com.payzu.onboarding.web.AccountOpeningOptions
import br.com.payzu.onboarding.web.AccountOpeningWebModel
import br.com.payzu.onboarding.web.PageFailure
import br.com.payzu.onboarding.web.PageState
import br.com.payzu.onboarding.web.WebViewFactory
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * A jornada dentro do app. Dê a tela inteira a ela: a captura abre em tela cheia dentro da página. Enquanto a
 * página carrega, ou quando não carrega, uma camada (a sua ou a padrão) cobre a WebView. Chame [destroy] ao sair.
 */
public class AccountOpeningView(
  context: Context,
  attrs: AttributeSet? = null,
) : FrameLayout(context, attrs) {
  private val mutablePageState = MutableStateFlow<PageState>(PageState.Loading)
  private var model: AccountOpeningWebModel? = null
  private var webView: WebView? = null
  private var overlay: View? = null

  public val pageState: StateFlow<PageState> = mutablePageState.asStateFlow()
  public var session: AccountOpeningSession? = null
    private set
  public var listener: AccountOpeningListener? = null

  /** Quem desenha as camadas de carregando e de falha; nulo deixa só a WebView (o Compose desenha as dele). */
  public var overlays: AccountOpeningOverlays? = DefaultOverlays

  public fun load(
    session: AccountOpeningSession,
    options: AccountOpeningOptions = AccountOpeningOptions(),
  ) {
    destroy()
    this.session = session
    val model =
      AccountOpeningWebModel(
        session = session,
        options = options,
        microphoneDeclared = granted(Manifest.permission.RECORD_AUDIO),
        onEvent = { listener?.onEvent(it) },
        onReturn = { listener?.onReturn(it) },
        onPageState = ::render,
      )
    this.model = model
    render(model.pageState)
    if (model.canLoad) attach(model)
  }

  public fun retry() {
    val model = model ?: return
    if (!model.canLoad) return
    detachWebView()
    model.retry()
    attach(model)
  }

  public fun destroy() {
    detachWebView()
    overlay?.let(::removeView)
    overlay = null
    model = null
    session = null
  }

  private fun attach(model: AccountOpeningWebModel) {
    val webView =
      try {
        WebViewFactory.make(context, model, ::openExternally, ::rendererGone)
      } catch (unavailable: AndroidRuntimeException) {
        model.pageFailed(PageFailure.WebViewUnavailable)
        return
      }
    this.webView = webView
    addView(webView, 0, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    webView.loadUrl(model.session.url)
  }

  private fun detachWebView() {
    val webView = webView ?: return
    this.webView = null
    removeView(webView)
    webView.stopLoading()
    webView.destroy()
  }

  /** O processo da página caiu: a `WebView` morta sai já, sem nenhuma chamada nela; depois recria ou falha. */
  private fun rendererGone() {
    val model = model ?: return
    discardDeadWebView()
    model.processTerminated { attach(model) }
  }

  private fun discardDeadWebView() {
    val dead = webView ?: return
    webView = null
    removeView(dead)
    dead.destroy()
  }

  private fun render(state: PageState) {
    mutablePageState.value = state
    overlay?.let(::removeView)
    overlay = null
    val overlays = overlays ?: return
    val view =
      when (state) {
        PageState.Loading -> overlays.loading(context)
        is PageState.Failed -> overlays.failure(context, state.failure) { retry() }
        PageState.Ready -> null
      } ?: return
    overlay = view
    addView(view, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  private fun openExternally(url: String) {
    when (val handling = model?.options?.externalLinks) {
      is ExternalLinkHandling.Custom -> handling.open(url)
      ExternalLinkHandling.SystemBrowser -> openInSystemBrowser(context, url)
      null -> Unit
    }
  }

  private fun granted(permission: String): Boolean =
    ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED
}
