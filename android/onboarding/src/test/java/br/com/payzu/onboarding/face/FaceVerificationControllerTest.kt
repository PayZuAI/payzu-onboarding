package br.com.payzu.onboarding.face

import br.com.payzu.onboarding.Support
import br.com.payzu.onboarding.bridge.AccountOpeningEvent
import br.com.payzu.onboarding.bridge.BridgeMessageParser
import br.com.payzu.onboarding.bridge.ClosedReason
import br.com.payzu.onboarding.bridge.DecisionStatus
import br.com.payzu.onboarding.navigation.EmbedUrl
import br.com.payzu.onboarding.navigation.NavigationPolicy
import br.com.payzu.onboarding.navigation.NavigationRequest
import br.com.payzu.onboarding.navigation.NavigationVerdict
import br.com.payzu.onboarding.navigation.ReturnHint
import br.com.payzu.onboarding.session.AccountOpeningException
import br.com.payzu.onboarding.web.CapturePermission
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.Executor

@OptIn(ExperimentalCoroutinesApi::class)
class FaceVerificationControllerTest {
  private val session = FaceVerificationSession(Support.EMBED, verificationId = "face_1")

  @Test
  fun opcoesNegamMicrofonePorPadraoENaoExpoemSeletorDeArquivo() {
    val options = FaceVerificationOptions()
    assertEquals(CapturePermission.DENY, options.microphone)
    val mapped = options.toAccountOpeningOptions()
    assertEquals(CapturePermission.DENY, mapped.microphone)
    assertNull(mapped.fileChooserLauncher)
  }

  @Test
  fun cancelClientDerivaUrlEDisparaBestEffort() {
    val parsed = EmbedUrl.parse(Support.EMBED)
    assertEquals(
      "https://abertura.example/api/journey/face-authentications/tok_1/actions/cancel",
      FaceVerificationCancelClient.cancelUrl(parsed),
    )
    val nested = "https://abertura.example/embed/tok/extra?h=app&s=assinatura"
    val posted = mutableListOf<String>()
    val inline = Executor { task -> task.run() }
    FaceVerificationCancelClient.sendBestEffort(nested, dispatcher = inline, sender = posted::add)
    FaceVerificationCancelClient.sendBestEffort(Support.EMBED, dispatcher = inline, sender = posted::add)
    assertEquals(
      listOf("https://abertura.example/api/journey/face-authentications/tok_1/actions/cancel"),
      posted,
    )
  }

  @Test
  fun aberturaEFacialNoDominioDoClienteSemListaDeHost() {
    for (origin in listOf("https://conta.loja.exemplo", "https://verificacao.cliente.com.br")) {
      val embed = EmbedUrl.parse("$origin/embed/tok_1?h=app&s=assinatura")
      assertEquals(origin, embed.origin)
      assertEquals(
        NavigationVerdict.ALLOW,
        NavigationPolicy(embed, null).verdict(NavigationRequest("$origin/tok_1", isTopFrame = true)),
      )
      assertEquals(
        "$origin/api/journey/face-authentications/tok_1/actions/cancel",
        FaceVerificationCancelClient.cancelUrl(embed),
      )
    }
  }

  @Test
  fun ponteReconheceClosedCanceledECompleted() {
    for (reason in listOf(ClosedReason.CANCELED, ClosedReason.COMPLETED)) {
      val fields = mapOf("type" to "closed", "reason" to reason.rawValue, "proposalId" to null)
      val event = BridgeMessageParser.parse(Support.message(fields), Support.nonce)
      assertEquals(AccountOpeningEvent(null, AccountOpeningEvent.Kind.Closed(reason)), event)
    }
  }

  @Test
  fun conversaoDeEventosFiltraApenasOsDaVerificacaoFacial() {
    assertEquals(
      FaceVerificationEvent("face_1", FaceVerificationEvent.Kind.Ready),
      FaceVerificationEvent.from(AccountOpeningEvent(null, AccountOpeningEvent.Kind.Ready), "face_1"),
    )
    assertEquals(
      FaceVerificationEvent("face_1", FaceVerificationEvent.Kind.Closed(ClosedReason.COMPLETED)),
      FaceVerificationEvent.from(
        AccountOpeningEvent(null, AccountOpeningEvent.Kind.Closed(ClosedReason.COMPLETED)),
        "face_1",
      ),
    )
    assertNull(
      FaceVerificationEvent.from(AccountOpeningEvent("prop_1", AccountOpeningEvent.Kind.Submitted), "face_1"),
    )
    assertNull(
      FaceVerificationEvent.from(
        AccountOpeningEvent("prop_1", AccountOpeningEvent.Kind.Decided(DecisionStatus.APPROVED)),
        "face_1",
      ),
    )
  }

  @Test
  fun presentAbreConcluiEIgnoraEventosAposFechamento() =
    runTest {
      val controller = FaceVerificationController { session }.apply { cancelNotifier = {} }
      assertEquals(FaceVerificationState.Idle, controller.state.value)
      controller.present()
      assertEquals(FaceVerificationState.Open, controller.state.value)
      assertEquals(session, controller.session.value)

      val heard = mutableListOf<FaceVerificationEvent>()
      controller.onEvent = heard::add

      controller.handle(FaceVerificationEvent("face_1", FaceVerificationEvent.Kind.Ready))
      assertEquals(FaceVerificationState.Open, controller.state.value)

      controller.handle(FaceVerificationEvent("face_1", FaceVerificationEvent.Kind.Closed(ClosedReason.COMPLETED)))
      assertEquals(FaceVerificationState.Closed(ClosedReason.COMPLETED), controller.state.value)
      assertNull(controller.session.value)

      controller.cancelForBackground()
      assertEquals(FaceVerificationState.Closed(ClosedReason.COMPLETED), controller.state.value)
      assertEquals(2, heard.size)
    }

  @Test
  fun cancelForBackgroundNotificaBackendEEmiteCanceledUmaUnicaVez() =
    runTest {
      val notified = mutableListOf<String>()
      val controller = FaceVerificationController { session }.apply { cancelNotifier = notified::add }
      val heard = mutableListOf<FaceVerificationEvent>()
      controller.onEvent = heard::add

      controller.present()
      controller.cancelForBackground()
      controller.cancelForBackground()

      assertEquals(FaceVerificationState.Closed(ClosedReason.CANCELED), controller.state.value)
      assertNull(controller.session.value)
      assertEquals(listOf(Support.EMBED), notified)
      assertEquals(
        listOf(FaceVerificationEvent("face_1", FaceVerificationEvent.Kind.Closed(ClosedReason.CANCELED))),
        heard,
      )
    }

  @Test
  fun segundoPlanoDepoisDeErroDaPaginaFechaSemCancelarSoNaquelaSessao() =
    runTest {
      val notified = mutableListOf<String>()
      val controller = FaceVerificationController { session }.apply { cancelNotifier = notified::add }

      controller.present()
      controller.handle(FaceVerificationEvent("face_1", FaceVerificationEvent.Kind.Error("unavailable")))
      controller.cancelForBackground()
      assertEquals(FaceVerificationState.Closed(ClosedReason.CANCELED), controller.state.value)
      assertEquals(emptyList<String>(), notified)

      controller.present()
      controller.cancelForBackground()
      assertEquals(listOf(Support.EMBED), notified)
    }

  @Test
  fun embedUrlInvalidaFalhaSemAbrirEDismissDescartaSessaoPendente() =
    runTest {
      val invalid =
        FaceVerificationController { FaceVerificationSession("https://abertura.example/embed/tok?o=x&s=1") }
      invalid.present()
      val failed = invalid.state.value as? FaceVerificationState.Failed
      assertTrue(failed?.error is AccountOpeningException.InvalidEmbedUrl)
      assertNull(invalid.session.value)

      val gate = CompletableDeferred<FaceVerificationSession>()
      val racing = FaceVerificationController { gate.await() }
      val presenting = launch { racing.present() }
      runCurrent()
      assertEquals(FaceVerificationState.Loading, racing.state.value)
      racing.dismiss()
      gate.complete(session)
      presenting.join()
      assertEquals(FaceVerificationState.Idle, racing.state.value)
      assertNull(racing.session.value)
    }

  @Test
  fun voltarAoAppViraReturnedELimpaSessao() =
    runTest {
      val controller = FaceVerificationController { session }
      controller.present()
      controller.handleReturn(ReturnHint(proposalId = null, status = "COMPLETED"))
      assertEquals(FaceVerificationState.Returned(ReturnHint(null, "COMPLETED")), controller.state.value)
      assertNull(controller.session.value)
    }

  @Test
  fun presentLimpaSessaoAnteriorEnquantoCarrega() =
    runTest {
      val gate = CompletableDeferred<FaceVerificationSession>()
      val second = FaceVerificationSession(Support.EMBED, verificationId = "face_2")
      var calls = 0
      val controller =
        FaceVerificationController {
          calls += 1
          if (calls == 1) session else gate.await()
        }
      controller.cancelNotifier = {}

      controller.present()
      assertEquals(session, controller.session.value)

      val reloading = launch { controller.present() }
      runCurrent()
      assertEquals(FaceVerificationState.Loading, controller.state.value)
      assertNull(controller.session.value)

      gate.complete(second)
      reloading.join()
      assertEquals(FaceVerificationState.Open, controller.state.value)
      assertEquals(second, controller.session.value)
    }

  @Test
  fun cancelForBackgroundDuranteLoadingImpedeAberturaECancelaSessaoTardia() =
    runTest {
      val gate = CompletableDeferred<FaceVerificationSession>()
      val notified = mutableListOf<String>()
      val heard = mutableListOf<FaceVerificationEvent>()
      val controller = FaceVerificationController { gate.await() }.apply { cancelNotifier = notified::add }
      controller.onEvent = heard::add

      val presenting = launch { controller.present() }
      runCurrent()
      assertEquals(FaceVerificationState.Loading, controller.state.value)

      controller.cancelForBackground()
      controller.cancelForBackground()
      assertEquals(FaceVerificationState.Closed(ClosedReason.CANCELED), controller.state.value)
      assertNull(controller.session.value)
      assertEquals(
        listOf(FaceVerificationEvent(null, FaceVerificationEvent.Kind.Closed(ClosedReason.CANCELED))),
        heard,
      )

      gate.complete(session)
      presenting.join()
      assertEquals(FaceVerificationState.Closed(ClosedReason.CANCELED), controller.state.value)
      assertNull(controller.session.value)
      assertEquals(listOf(Support.EMBED), notified)
    }
}
