package br.com.payzu.onboarding.face

import android.Manifest
import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.PackageManager
import android.os.Bundle
import android.util.AndroidRuntimeException
import android.util.AttributeSet
import android.view.View
import android.webkit.CookieManager
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import br.com.payzu.onboarding.bridge.AccountOpeningEvent
import br.com.payzu.onboarding.bridge.ClosedReason
import br.com.payzu.onboarding.bridge.InjectedScript
import br.com.payzu.onboarding.navigation.ExternalLinkHandling
import br.com.payzu.onboarding.navigation.ReturnHint
import br.com.payzu.onboarding.navigation.openInSystemBrowser
import br.com.payzu.onboarding.session.AccountOpeningSession
import br.com.payzu.onboarding.view.AccountOpeningOverlays
import br.com.payzu.onboarding.view.DefaultOverlays
import br.com.payzu.onboarding.web.AccountOpeningWebModel
import br.com.payzu.onboarding.web.PageFailure
import br.com.payzu.onboarding.web.PageState
import br.com.payzu.onboarding.web.WebViewFactory
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.lang.ref.WeakReference

/**
 * A verificação facial dentro do app em tela cheia. Encerra imediatamente a tentativa com [ClosedReason.CANCELED]
 * quando a Activity vai para segundo plano (`onStop`), preservando diálogos transitórios do sistema como o pedido de
 * permissão de câmera (`onPause`). Girar a tela não encerra a tentativa: abra a mesma sessão na Activity recriada. Chame
 * [destroy] ao sair. Depois de um [FaceVerificationEvent.Kind.Error], a captura pode já ter sido enviada: sair da tela
 * não cancela a tentativa no servidor.
 *
 * Para isolar tentativas no Android, esta view limpa `WebStorage` e `CookieManager` da WebView (escopo do processo do
 * app) antes de abrir cada sessão e no encerramento.
 */
public class FaceVerificationView(
  context: Context,
  attrs: AttributeSet? = null,
) : FrameLayout(context, attrs) {
  private val mutablePageState = MutableStateFlow<PageState>(PageState.Loading)
  private var model: AccountOpeningWebModel? = null
  private var webView: WebView? = null
  private var overlay: View? = null
  private var closed = false
  private var hasPageError = false
  private var sessionToken = 0
  private var loadGeneration = 0
  private var registeredApplication: Application? = null
  private var activityCallbacks: Application.ActivityLifecycleCallbacks? = null

  public val pageState: StateFlow<PageState> = mutablePageState.asStateFlow()
  public var session: FaceVerificationSession? = null
    private set
  public var listener: FaceVerificationListener? = null
  internal var cancelNotifier: (String) -> Unit = { FaceVerificationCancelClient.sendBestEffort(it) }

  /** Quem desenha as camadas de carregando e de falha; nulo deixa só a WebView (o Compose desenha as dele). */
  public var overlays: AccountOpeningOverlays? = DefaultOverlays

  /**
   * Abre uma sessão de verificação facial. Chamar [load] novamente com a mesma `url` enquanto a tentativa ainda está
   * aberta não cancela nem recarrega a sessão ativa.
   */
  public fun load(
    session: FaceVerificationSession,
    options: FaceVerificationOptions = FaceVerificationOptions(),
  ) {
    val active = this.session
    if (active != null && !closed && active.url == session.url) return
    destroy()
    this.session = session
    closed = false
    hasPageError = false
    sessionToken += 1
    val currentToken = sessionToken
    loadGeneration += 1
    val model =
      AccountOpeningWebModel(
        session = AccountOpeningSession(url = session.url, proposalId = session.verificationId),
        options = options.toAccountOpeningOptions(),
        microphoneDeclared = granted(Manifest.permission.RECORD_AUDIO),
        onEvent = { event -> handleBridgeEvent(currentToken, event) },
        onReturn = { hint -> handleReturn(currentToken, hint) },
        onPageState = { state -> if (sessionToken == currentToken) render(state) },
      )
    this.model = model
    render(model.pageState)
    if (model.canLoad) {
      registerActivityObserver()
      attach(model)
    }
  }

  public fun retry() {
    val model = model ?: return
    if (!model.canLoad || closed) return
    detachWebView()
    loadGeneration += 1
    model.retry()
    attach(model)
  }

  /**
   * Notifica o cancelamento no backend (best-effort), desmonta a WebView e avisa [ClosedReason.CANCELED] uma única vez.
   * Enquanto a Activity é recriada por mudança de configuração, só desmonta a WebView.
   */
  public fun cancelForBackground() {
    val active = session ?: return
    if (closed) return
    if (isHostBeingRecreated()) {
      destroy()
      return
    }
    closed = true
    if (!hasPageError) cancelNotifier(active.url)
    destroy()
    listener?.onEvent(
      FaceVerificationEvent(
        verificationId = active.verificationId,
        kind = FaceVerificationEvent.Kind.Closed(ClosedReason.CANCELED),
      ),
    )
  }

  public fun destroy() {
    val active = session
    if (active != null && !closed && model?.canLoad == true) {
      closed = true
      if (!hasPageError && !isHostBeingRecreated()) cancelNotifier(active.url)
    }
    sessionToken += 1
    loadGeneration += 1
    unregisterActivityObserver()
    detachWebView()
    clearSessionStorage()
    overlay?.let(::removeView)
    overlay = null
    model = null
    session = null
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (session != null && !closed && model?.canLoad == true) {
      registerActivityObserver()
    }
  }

  override fun onDetachedFromWindow() {
    unregisterActivityObserver()
    super.onDetachedFromWindow()
  }

  private fun handleBridgeEvent(
    token: Int,
    event: AccountOpeningEvent,
  ) {
    if (token != sessionToken) return
    val active = session ?: return
    if (closed) return
    val mapped = FaceVerificationEvent.from(event, verificationId = active.verificationId) ?: return
    if (mapped.kind is FaceVerificationEvent.Kind.Error) hasPageError = true
    if (mapped.kind is FaceVerificationEvent.Kind.Closed) {
      closed = true
      destroy()
    }
    listener?.onEvent(mapped)
  }

  private fun handleReturn(
    token: Int,
    hint: ReturnHint,
  ) {
    if (token != sessionToken) return
    if (session == null || closed) return
    closed = true
    destroy()
    listener?.onReturn(hint)
  }

  private fun attach(model: AccountOpeningWebModel) {
    val webView =
      try {
        WebViewFactory.make(context, model, ::openExternally, ::rendererGone)
      } catch (unavailable: AndroidRuntimeException) {
        model.pageFailed(PageFailure.WebViewUnavailable)
        return
      }
    webView.settings.cacheMode = WebSettings.LOAD_NO_CACHE
    webView.clearCache(true)
    webView.clearHistory()
    webView.clearFormData()
    this.webView = webView
    addView(webView, 0, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    val generation = loadGeneration
    clearSessionStorage {
      if (loadGeneration != generation || closed || this.webView !== webView) return@clearSessionStorage
      webView.loadUrl(model.session.url)
    }
  }

  private fun detachWebView() {
    val webView = webView ?: return
    this.webView = null
    removeView(webView)
    webView.stopLoading()
    runCatching { webView.removeJavascriptInterface(InjectedScript.OBJECT_NAME) }
    runCatching {
      if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
        WebViewCompat.removeWebMessageListener(webView, InjectedScript.OBJECT_NAME)
      }
    }
    webView.webChromeClient = null
    webView.webViewClient = WebViewClient()
    webView.loadUrl("about:blank")
    webView.clearCache(true)
    webView.clearHistory()
    webView.clearFormData()
    webView.destroy()
  }

  private fun clearSessionStorage(onComplete: (() -> Unit)? = null) {
    runCatching { WebStorage.getInstance().deleteAllData() }
    val cookies = runCatching { CookieManager.getInstance() }.getOrNull()
    if (cookies == null) {
      onComplete?.invoke()
      return
    }
    var callbackRan = false
    val result =
      runCatching {
        cookies.removeAllCookies {
          callbackRan = true
          runCatching { cookies.flush() }
          onComplete?.invoke()
        }
      }
    if (result.isFailure && !callbackRan) {
      onComplete?.invoke()
    }
  }

  private fun rendererGone() {
    val model = model ?: return
    discardDeadWebView()
    if (closed) return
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

  private fun registerActivityObserver() {
    if (activityCallbacks != null) return
    val host = findActivity(context) ?: return
    val application = host.application ?: return
    val hostRef = WeakReference(host)
    val callbacks =
      object : Application.ActivityLifecycleCallbacks {
        override fun onActivityCreated(
          activity: Activity,
          savedInstanceState: Bundle?,
        ) = Unit

        override fun onActivityStarted(activity: Activity) = Unit

        override fun onActivityResumed(activity: Activity) = Unit

        override fun onActivityPaused(activity: Activity) = Unit

        override fun onActivityStopped(activity: Activity) {
          if (activity === hostRef.get()) cancelForBackground()
        }

        override fun onActivitySaveInstanceState(
          activity: Activity,
          outState: Bundle,
        ) = Unit

        override fun onActivityDestroyed(activity: Activity) {
          if (activity === hostRef.get()) unregisterActivityObserver()
        }
      }
    application.registerActivityLifecycleCallbacks(callbacks)
    registeredApplication = application
    activityCallbacks = callbacks
  }

  private fun unregisterActivityObserver() {
    val application = registeredApplication
    val callbacks = activityCallbacks
    registeredApplication = null
    activityCallbacks = null
    if (application != null && callbacks != null) {
      application.unregisterActivityLifecycleCallbacks(callbacks)
    }
  }

  private fun isHostBeingRecreated(): Boolean = findActivity(context)?.isChangingConfigurations == true

  private fun findActivity(start: Context): Activity? {
    var current: Context? = start
    while (current is ContextWrapper) {
      if (current is Activity) return current
      current = current.baseContext
    }
    return null
  }

  private fun granted(permission: String): Boolean =
    ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED
}
