package br.com.payzu.onboarding.web

import br.com.payzu.onboarding.bridge.AccountOpeningEvent
import br.com.payzu.onboarding.bridge.BridgeMessageParser
import br.com.payzu.onboarding.bridge.Nonce
import br.com.payzu.onboarding.navigation.EmbedUrl
import br.com.payzu.onboarding.navigation.NavigationPolicy
import br.com.payzu.onboarding.navigation.ReturnHint
import br.com.payzu.onboarding.session.AccountOpeningSession

/** O estado de uma página da jornada, sem Android: o que a view desenha e o que os clientes da WebView movem. */
internal class AccountOpeningWebModel(
  val session: AccountOpeningSession,
  val options: AccountOpeningOptions,
  microphoneDeclared: Boolean,
  private val onEvent: (AccountOpeningEvent) -> Unit,
  private val onReturn: (ReturnHint) -> Unit,
  private val onPageState: (PageState) -> Unit = {},
) {
  val nonce: Nonce = Nonce.generate()
  val policy: NavigationPolicy? = EmbedUrl.parseOrNull(session.url)?.let { NavigationPolicy(it, options.returnUrl) }
  val permissionPolicy: CapturePermissionPolicy =
    CapturePermissionPolicy(options.microphone, microphoneDeclared, allowsInsecureLocalhost = options.isInspectable)

  var pageState: PageState = if (policy == null) PageState.Failed(PageFailure.InvalidEmbedUrl) else PageState.Loading
    private set(value) {
      field = value
      onPageState(value)
    }

  var attempt: Int = 0
    private set

  private var recoveries = 0

  val canLoad: Boolean
    get() = policy != null

  fun retry() {
    if (!canLoad) return
    recoveries = 0
    attempt += 1
    pageState = PageState.Loading
  }

  fun pageFinished() {
    if (pageState == PageState.Loading) pageState = PageState.Ready
  }

  fun pageFailed(failure: PageFailure) {
    pageState = PageState.Failed(failure)
  }

  /** O processo da página caiu: recarrega uma vez; na segunda, é falha com "Tentar novamente". */
  fun processTerminated(reload: () -> Unit) {
    if (recoveries >= MAXIMUM_RECOVERIES) {
      pageState = PageState.Failed(PageFailure.RendererGone)
      return
    }
    recoveries += 1
    pageState = PageState.Loading
    reload()
  }

  fun receive(raw: String) {
    BridgeMessageParser.parse(raw, nonce)?.let(onEvent)
  }

  fun returned(hint: ReturnHint) {
    onReturn(hint)
  }

  private companion object {
    const val MAXIMUM_RECOVERIES = 1
  }
}
