package br.com.payzu.onboarding.session

import br.com.payzu.onboarding.Support
import br.com.payzu.onboarding.bridge.AccountOpeningEvent
import br.com.payzu.onboarding.bridge.ClosedReason
import br.com.payzu.onboarding.navigation.ReturnHint
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AccountOpeningControllerTest {
  private val session = AccountOpeningSession(Support.EMBED, proposalId = "prop_1")

  @Test
  fun presentBuscaASessaoEAbreEOsEventosMovemOEstado() =
    runTest {
      val controller = AccountOpeningController { session }
      assertEquals(AccountOpeningState.Idle, controller.state.value)
      controller.present()
      assertEquals(AccountOpeningState.Open, controller.state.value)
      assertEquals(session, controller.session.value)
      val heard = mutableListOf<AccountOpeningEvent>()
      controller.onEvent = heard::add
      controller.handle(AccountOpeningEvent("prop_1", AccountOpeningEvent.Kind.Submitted))
      assertEquals(AccountOpeningState.Submitted("prop_1"), controller.state.value)
      controller.handle(AccountOpeningEvent("prop_1", AccountOpeningEvent.Kind.Closed(ClosedReason.EXPIRED)))
      assertEquals(AccountOpeningState.Closed(ClosedReason.EXPIRED), controller.state.value)
      assertEquals(2, heard.size)
      assertEquals(AccountOpeningEvent.Kind.Closed(ClosedReason.EXPIRED), controller.lastEvent.value?.kind)
    }

  @Test
  fun falhaAoBuscarASessaoViraFailed() =
    runTest {
      val controller = AccountOpeningController { throw IllegalStateException("fora do ar") }
      controller.present()
      val state = controller.state.value
      assertTrue("esperava Failed, veio $state", state is AccountOpeningState.Failed)
      assertTrue((state as AccountOpeningState.Failed).error is AccountOpeningException.SessionFailed)
      assertEquals("fora do ar", state.error.message)
    }

  @Test
  fun embedUrlQueNaoEDeAppViraFalhaSemAbrir() =
    runTest {
      val controller = AccountOpeningController { AccountOpeningSession("https://abertura.example/embed/tok?o=x&s=1") }
      controller.present()
      val state = controller.state.value
      assertTrue(
        "esperava InvalidEmbedUrl, veio $state",
        (state as? AccountOpeningState.Failed)?.error is AccountOpeningException.InvalidEmbedUrl,
      )
      assertNull(controller.session.value)
    }

  @Test
  fun falhaNaAberturaSeguinteLimpaASessaoAnterior() =
    runTest {
      val sessions = ArrayDeque(listOf(session, AccountOpeningSession("https://abertura.example/embed/tok?o=x&s=1")))
      val controller = AccountOpeningController { sessions.removeFirst() }
      controller.present()
      assertEquals(session, controller.session.value)
      controller.present()
      assertNull(controller.session.value)
      assertTrue(controller.state.value is AccountOpeningState.Failed)
    }

  @Test
  fun sessaoQueChegaDepoisDoDismissEDescartada() =
    runTest {
      val gate = CompletableDeferred<AccountOpeningSession>()
      val controller = AccountOpeningController { gate.await() }
      val presenting = launch { controller.present() }
      runCurrent()
      assertEquals(AccountOpeningState.Loading, controller.state.value)
      controller.dismiss()
      gate.complete(session)
      presenting.join()
      assertEquals(AccountOpeningState.Idle, controller.state.value)
      assertNull(controller.session.value)
    }

  @Test
  fun eventoDaPaginaAntigaDepoisDoDismissEIgnorado() =
    runTest {
      val controller = AccountOpeningController { session }
      controller.present()
      controller.dismiss()
      controller.handle(AccountOpeningEvent("prop_1", AccountOpeningEvent.Kind.Submitted))
      controller.handleReturn(ReturnHint("prop_1", "IN_ANALYSIS"))
      assertEquals(AccountOpeningState.Idle, controller.state.value)
      assertNull(controller.lastEvent.value)
    }

  @Test
  fun voltarAoAppViraReturned() =
    runTest {
      val controller = AccountOpeningController { session }
      controller.present()
      controller.handleReturn(ReturnHint("prop_1", "IN_ANALYSIS"))
      assertEquals(AccountOpeningState.Returned(ReturnHint("prop_1", "IN_ANALYSIS")), controller.state.value)
    }
}
