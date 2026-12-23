package br.com.payzu.onboarding.face

import android.app.Activity
import android.webkit.WebSettings
import android.webkit.WebView
import br.com.payzu.onboarding.Support
import br.com.payzu.onboarding.bridge.ClosedReason
import br.com.payzu.onboarding.bridge.InjectedScript
import br.com.payzu.onboarding.web.AccountOpeningWebModel
import br.com.payzu.onboarding.web.PageFailure
import br.com.payzu.onboarding.web.PageState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class FaceVerificationViewTest {
  private fun webViewOf(view: FaceVerificationView): WebView? =
    (0 until view.childCount).map(view::getChildAt).filterIsInstance<WebView>().singleOrNull()

  @Test
  fun onPauseNaoCancelaSessaoEOnStopCancelaNotificandoBackendAntesDeDestruir() {
    val controller =
      Robolectric
        .buildActivity(Activity::class.java)
        .create()
        .start()
        .resume()
    val activity = controller.get()
    val view = FaceVerificationView(activity)
    val steps = mutableListOf<String>()
    val heard = mutableListOf<FaceVerificationEvent>()
    view.cancelNotifier = { url ->
      steps.add("cancel:$url")
      assertNotNull(webViewOf(view))
    }
    view.listener =
      object : FaceVerificationListener {
        override fun onEvent(event: FaceVerificationEvent) {
          steps.add("event:${event.kind}")
          heard.add(event)
        }
      }

    view.load(FaceVerificationSession(Support.EMBED, verificationId = "face_1"))
    val webView = webViewOf(view) ?: error("sem WebView")
    assertEquals(Support.EMBED, shadowOf(webView).lastLoadedUrl)
    assertEquals(WebSettings.LOAD_NO_CACHE, webView.settings.cacheMode)
    assertNotNull(shadowOf(webView).getJavascriptInterface(InjectedScript.OBJECT_NAME))

    controller.pause()

    assertFalse(shadowOf(webView).wasDestroyCalled())
    assertNotNull(webViewOf(view))
    assertNotNull(view.session)
    assertEquals(emptyList<FaceVerificationEvent>(), heard)
    assertEquals(emptyList<String>(), steps)

    controller.stop()

    assertTrue(shadowOf(webView).wasDestroyCalled())
    assertNull(shadowOf(webView).getJavascriptInterface(InjectedScript.OBJECT_NAME))
    assertNull(webViewOf(view))
    assertNull(view.session)
    assertEquals(
      listOf(FaceVerificationEvent("face_1", FaceVerificationEvent.Kind.Closed(ClosedReason.CANCELED))),
      heard,
    )
    assertEquals(
      listOf("cancel:${Support.EMBED}", "event:Closed(reason=ClosedReason(rawValue=canceled))"),
      steps,
    )
  }

  @Test
  fun cancelForBackgroundEIdempotenteEDesmontaWebView() {
    val activity =
      Robolectric
        .buildActivity(Activity::class.java)
        .create()
        .start()
        .resume()
        .get()
    val view = FaceVerificationView(activity)
    val notified = mutableListOf<String>()
    val heard = mutableListOf<FaceVerificationEvent>()
    view.cancelNotifier = notified::add
    view.listener =
      object : FaceVerificationListener {
        override fun onEvent(event: FaceVerificationEvent) {
          heard.add(event)
        }
      }

    view.load(FaceVerificationSession(Support.EMBED, verificationId = "face_2"))
    val webView = webViewOf(view) ?: error("sem WebView")

    view.cancelForBackground()
    view.cancelForBackground()

    assertTrue(shadowOf(webView).wasDestroyCalled())
    assertNull(webViewOf(view))
    assertEquals(listOf(Support.EMBED), notified)
    assertEquals(
      listOf(FaceVerificationEvent("face_2", FaceVerificationEvent.Kind.Closed(ClosedReason.CANCELED))),
      heard,
    )
  }

  @Test
  fun girarATelaDesmontaAWebViewSemCancelarATentativa() {
    val controller =
      Robolectric
        .buildActivity(Activity::class.java)
        .create()
        .start()
        .resume()
    val view = FaceVerificationView(controller.get())
    val notified = mutableListOf<String>()
    val heard = mutableListOf<FaceVerificationEvent>()
    view.cancelNotifier = notified::add
    view.listener =
      object : FaceVerificationListener {
        override fun onEvent(event: FaceVerificationEvent) {
          heard.add(event)
        }
      }
    view.load(FaceVerificationSession(Support.EMBED, verificationId = "face_rotation"))
    val webView = webViewOf(view) ?: error("sem WebView")

    controller.recreate()

    assertTrue(shadowOf(webView).wasDestroyCalled())
    assertNull(view.session)
    assertEquals(emptyList<String>(), notified)
    assertEquals(emptyList<FaceVerificationEvent>(), heard)
  }

  @Test
  fun embedUrlInvalidaNaoCriaWebView() {
    val activity =
      Robolectric
        .buildActivity(Activity::class.java)
        .create()
        .get()
    val view = FaceVerificationView(activity)
    view.load(FaceVerificationSession("https://abertura.example/embed/tok?o=x&s=1"))
    assertNull(webViewOf(view))
    assertEquals(PageState.Failed(PageFailure.InvalidEmbedUrl), view.pageState.value)
  }

  @Test
  fun destroyNotificaCancelamentoUmaUnicaVezParaSessaoAberta() {
    val activity =
      Robolectric
        .buildActivity(Activity::class.java)
        .create()
        .start()
        .resume()
        .get()
    val view = FaceVerificationView(activity)
    val notified = mutableListOf<String>()
    view.cancelNotifier = notified::add

    view.load(FaceVerificationSession(Support.EMBED, verificationId = "face_destroy"))
    view.destroy()
    view.destroy()

    assertNull(webViewOf(view))
    assertNull(view.session)
    assertEquals(listOf(Support.EMBED), notified)
  }

  @Test
  fun depoisDeErroDaPaginaSairNaoCancelaEUmaSessaoNovaVoltaACancelar() {
    val controller =
      Robolectric
        .buildActivity(Activity::class.java)
        .create()
        .start()
        .resume()
    val view = FaceVerificationView(controller.get())
    val notified = mutableListOf<String>()
    view.cancelNotifier = notified::add
    val failPage = {
      val bridge = shadowOf(webViewOf(view)).getJavascriptInterface(InjectedScript.OBJECT_NAME)
      val model =
        bridge.javaClass
          .getDeclaredField("model")
          .apply { isAccessible = true }
          .get(bridge) as AccountOpeningWebModel
      model.receive(Support.message(mapOf("type" to "error", "code" to "unavailable"), nonce = model.nonce))
    }

    view.load(FaceVerificationSession(Support.EMBED, verificationId = "face_error"))
    failPage()
    view.destroy()
    assertEquals(emptyList<String>(), notified)

    view.load(FaceVerificationSession(Support.EMBED, verificationId = "face_error"))
    view.destroy()
    assertEquals(listOf(Support.EMBED), notified)

    view.load(FaceVerificationSession(Support.EMBED, verificationId = "face_error"))
    failPage()
    controller.pause().stop()
    assertNull(view.session)
    assertEquals(listOf(Support.EMBED), notified)
  }

  @Test
  fun mensagemEnfileiradaDeSessaoAnteriorNaoAfetaSessaoNova() {
    val activity =
      Robolectric
        .buildActivity(Activity::class.java)
        .create()
        .start()
        .resume()
        .get()
    val view = FaceVerificationView(activity)
    val notified = mutableListOf<String>()
    val heard = mutableListOf<FaceVerificationEvent>()
    view.cancelNotifier = notified::add
    view.listener =
      object : FaceVerificationListener {
        override fun onEvent(event: FaceVerificationEvent) {
          heard.add(event)
        }
      }

    val firstUrl = Support.EMBED
    val secondUrl = "https://abertura.example/embed/tok_2?h=app&s=assinatura"
    view.load(FaceVerificationSession(firstUrl, verificationId = "face_a"))
    val firstWebView = webViewOf(view) ?: error("sem WebView A")
    val firstBridge = shadowOf(firstWebView).getJavascriptInterface(InjectedScript.OBJECT_NAME)
    val firstModelField = firstBridge.javaClass.getDeclaredField("model").apply { isAccessible = true }
    val firstModel = firstModelField.get(firstBridge) as AccountOpeningWebModel

    view.load(FaceVerificationSession(secondUrl, verificationId = "face_b"))
    val secondWebView = webViewOf(view) ?: error("sem WebView B")
    assertEquals(listOf(firstUrl), notified)

    firstModel.receive(Support.message(mapOf("type" to "closed", "reason" to "completed"), nonce = firstModel.nonce))
    firstModel.receive(Support.message(mapOf("type" to "ready"), nonce = firstModel.nonce))

    assertFalse(shadowOf(secondWebView).wasDestroyCalled())
    assertEquals("face_b", view.session?.verificationId)
    assertEquals(emptyList<FaceVerificationEvent>(), heard)
  }

  @Test
  fun recarregarAMesmaUrlEnquantoAbertaNaoCancelaNemRecriaWebView() {
    val activity =
      Robolectric
        .buildActivity(Activity::class.java)
        .create()
        .start()
        .resume()
        .get()
    val view = FaceVerificationView(activity)
    val notified = mutableListOf<String>()
    view.cancelNotifier = notified::add

    val session = FaceVerificationSession(Support.EMBED, verificationId = "face_same")
    view.load(session)
    val initialWebView = webViewOf(view) ?: error("sem WebView")

    view.load(session)
    view.load(session.copy(verificationId = "face_same_alias"))

    assertFalse(shadowOf(initialWebView).wasDestroyCalled())
    assertEquals(initialWebView, webViewOf(view))
    assertEquals(emptyList<String>(), notified)
  }
}
