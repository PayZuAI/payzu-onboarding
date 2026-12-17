package br.com.payzu.onboarding.web

import br.com.payzu.onboarding.Support
import br.com.payzu.onboarding.bridge.AccountOpeningEvent
import br.com.payzu.onboarding.navigation.ReturnHint
import br.com.payzu.onboarding.session.AccountOpeningSession
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AccountOpeningWebModelTest {
  private val events = mutableListOf<AccountOpeningEvent>()
  private val returns = mutableListOf<ReturnHint>()
  private val states = mutableListOf<PageState>()

  private fun model(url: String = Support.EMBED): AccountOpeningWebModel =
    AccountOpeningWebModel(
      session = AccountOpeningSession(url),
      options = AccountOpeningOptions(),
      microphoneDeclared = false,
      onEvent = events::add,
      onReturn = returns::add,
      onPageState = states::add,
    )

  @Test
  fun embedUrlQueNaoEDeAppFalhaAntesDeCarregarESemRetry() {
    val model = model("https://abertura.example/embed/tok_1?o=x&s=1")
    assertEquals(PageState.Failed(PageFailure.InvalidEmbedUrl), model.pageState)
    assertFalse(model.canLoad)
    model.retry()
    assertEquals(PageState.Failed(PageFailure.InvalidEmbedUrl), model.pageState)
    assertEquals(0, model.attempt)
  }

  @Test
  fun aPaginaVaiDeCarregandoAProntaEORetryRecomeca() {
    val model = model()
    assertEquals(PageState.Loading, model.pageState)
    model.pageFinished()
    assertEquals(PageState.Ready, model.pageState)
    model.pageFailed(PageFailure.Http(503))
    model.retry()
    assertEquals(1, model.attempt)
    assertEquals(listOf(PageState.Ready, PageState.Failed(PageFailure.Http(503)), PageState.Loading), states)
  }

  @Test
  fun processoDaPaginaCaidoRecarregaUmaVezEDepoisFalha() {
    val model = model()
    var reloads = 0
    model.processTerminated { reloads += 1 }
    assertEquals(1, reloads)
    assertEquals(PageState.Loading, model.pageState)
    model.processTerminated { reloads += 1 }
    assertEquals(1, reloads)
    assertEquals(PageState.Failed(PageFailure.RendererGone), model.pageState)
    model.retry()
    model.processTerminated { reloads += 1 }
    assertEquals(2, reloads)
  }

  @Test
  fun soAMensagemComONonceDoModeloViraEvento() {
    val model = model()
    model.receive(Support.message(mapOf("type" to "ready")))
    model.receive(Support.message(mapOf("type" to "ready"), nonce = model.nonce))
    assertEquals(listOf(AccountOpeningEvent("prop_1", AccountOpeningEvent.Kind.Ready)), events)
    model.returned(ReturnHint("p1", null))
    assertEquals(listOf(ReturnHint("p1", null)), returns)
    assertTrue(
      model.permissionPolicy.decision("https", "x", CapturePermissionPolicy.MediaType.CAMERA) ==
        CapturePermissionPolicy.Decision.GRANT,
    )
  }
}
