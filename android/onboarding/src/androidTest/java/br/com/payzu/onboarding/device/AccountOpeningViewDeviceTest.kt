package br.com.payzu.onboarding.device

import androidx.test.ext.junit.rules.ActivityScenarioRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.webkit.WebViewFeature
import br.com.payzu.onboarding.bridge.AccountOpeningEvent
import br.com.payzu.onboarding.bridge.StepInfo
import br.com.payzu.onboarding.bridge.Viewport
import br.com.payzu.onboarding.navigation.ExternalLinkHandling
import br.com.payzu.onboarding.navigation.ReturnHint
import br.com.payzu.onboarding.session.AccountOpeningSession
import br.com.payzu.onboarding.view.AccountOpeningView
import br.com.payzu.onboarding.web.AccountOpeningOptions
import br.com.payzu.onboarding.web.PageFailure
import br.com.payzu.onboarding.web.PageState
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.net.InetAddress
import java.util.concurrent.atomic.AtomicReference

@RunWith(AndroidJUnit4::class)
class AccountOpeningViewDeviceTest {
  @get:Rule
  val host = ActivityScenarioRule(TestHostActivity::class.java)

  private val server = MockWebServer()
  private val recorder = Recorder()
  private val view = AtomicReference<AccountOpeningView>()

  @Before
  fun start() {
    server.start(InetAddress.getByName(LOOPBACK), 0)
  }

  @After
  fun stop() {
    host.scenario.onActivity { view.get()?.destroy() }
    server.shutdown()
  }

  private fun embedUrl(returnUrl: String? = null): String {
    val ret = returnUrl?.let { "&ret=" + java.net.URLEncoder.encode(it, "UTF-8") }.orEmpty()
    return "http://$LOOPBACK:${server.port}/embed/tok?h=app&s=assinatura$ret"
  }

  private fun html(body: String): MockResponse = MockResponse().setHeader("content-type", "text/html").setBody(body)

  private fun mount(
    url: String,
    options: AccountOpeningOptions = AccountOpeningOptions(),
  ) {
    host.scenario.onActivity { activity ->
      val mounted = AccountOpeningView(activity).apply { listener = recorder }
      activity.setContentView(mounted)
      mounted.load(AccountOpeningSession(url), options)
      view.set(mounted)
    }
  }

  private fun awaitPageState(expected: PageState): PageState {
    val deadline = System.currentTimeMillis() + Recorder.TIMEOUT_SECONDS * MILLIS
    while (System.currentTimeMillis() < deadline) {
      val current = view.get()?.pageState?.value
      if (current == expected) return current
      Thread.sleep(POLL_MILLIS)
    }
    return view.get()?.pageState?.value ?: PageState.Loading
  }

  @Test
  fun aPonteEntregaSoOQuadroPrincipalComONonceDestaWebView() {
    assumeTrue(WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER))
    server.enqueue(html(Pages.bridge))
    mount(embedUrl())
    assertEquals(AccountOpeningEvent("p1", AccountOpeningEvent.Kind.Ready), recorder.nextEvent())
    val step = StepInfo("DOCS", "DOCUMENTS", 3, 6, Viewport.FULL)
    assertEquals(AccountOpeningEvent("p1", AccountOpeningEvent.Kind.Step(step)), recorder.nextEvent())
    assertEquals(PageState.Ready, awaitPageState(PageState.Ready))
    Thread.sleep(QUIET_MILLIS)
    assertNull(recorder.events.poll())
  }

  @Test
  fun respostaDeErroNoQuadroPrincipalViraFalhaEORetryCarregaDeNovo() {
    server.enqueue(MockResponse().setResponseCode(SERVICE_UNAVAILABLE).setBody("fora"))
    mount(embedUrl())
    assertEquals(
      PageState.Failed(PageFailure.Http(SERVICE_UNAVAILABLE)),
      awaitPageState(PageState.Failed(PageFailure.Http(SERVICE_UNAVAILABLE))),
    )
    server.enqueue(html(Pages.bridge))
    host.scenario.onActivity { view.get()?.retry() }
    assertEquals(PageState.Ready, awaitPageState(PageState.Ready))
  }

  @Test
  fun aUrlDeRetornoVoltaAoAppComADicaDaPagina() {
    server.enqueue(html(Pages.navigatesTo("payzu-exemplo://abertura/volta?proposalId=p1&status=IN_ANALYSIS")))
    mount(embedUrl(returnUrl = "payzu-exemplo://abertura"))
    assertEquals(ReturnHint("p1", "IN_ANALYSIS"), recorder.nextReturn())
    assertEquals(PageState.Ready, view.get()?.pageState?.value)
  }

  @Test
  fun linkQueSaiDaJornadaVaiParaOTratamentoDoApp() {
    server.enqueue(html(Pages.navigatesTo("https://ajuda.example/termos")))
    mount(
      embedUrl(),
      AccountOpeningOptions(externalLinks = ExternalLinkHandling.Custom { recorder.externalLinks.add(it) }),
    )
    assertEquals("https://ajuda.example/termos", recorder.nextExternalLink())
    assertEquals(PageState.Ready, view.get()?.pageState?.value)
  }

  private companion object {
    const val LOOPBACK = "127.0.0.1"
    const val SERVICE_UNAVAILABLE = 503
    const val MILLIS = 1000L
    const val POLL_MILLIS = 50L
    const val QUIET_MILLIS = 1500L
  }
}
