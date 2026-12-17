package br.com.payzu.onboarding.view

import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.ProgressBar
import br.com.payzu.onboarding.Support
import br.com.payzu.onboarding.session.AccountOpeningSession
import br.com.payzu.onboarding.web.PageFailure
import br.com.payzu.onboarding.web.PageState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AccountOpeningViewTest {
  private val view = AccountOpeningView(RuntimeEnvironment.getApplication())

  private fun webView(): WebView? =
    (0 until view.childCount).map(view::getChildAt).filterIsInstance<WebView>().singleOrNull()

  private fun hasChild(predicate: (android.view.View) -> Boolean): Boolean =
    (0 until view.childCount).map(view::getChildAt).any(predicate)

  @Test
  fun carregaAEmbedUrlNumaWebViewFechadaComACamadaDeCarregando() {
    view.load(AccountOpeningSession(Support.EMBED))
    val webView = webView() ?: error("sem WebView")
    assertEquals(Support.EMBED, shadowOf(webView).lastLoadedUrl)
    val settings = webView.settings
    assertTrue(settings.javaScriptEnabled)
    assertTrue(settings.domStorageEnabled)
    assertFalse(settings.mediaPlaybackRequiresUserGesture)
    assertFalse(settings.allowFileAccess)
    assertFalse(settings.allowContentAccess)
    assertEquals(WebSettings.MIXED_CONTENT_NEVER_ALLOW, settings.mixedContentMode)
    assertTrue(settings.userAgentString.contains("PayZuOnboarding/"))
    assertEquals(PageState.Loading, view.pageState.value)
    assertTrue(
      hasChild {
        it is android.view.ViewGroup &&
          (0 until it.childCount).any { i -> it.getChildAt(i) is ProgressBar }
      },
    )
  }

  @Test
  fun embedUrlQueNaoEDeAppNaoCriaWebViewEMostraAFalhaSemRetry() {
    view.load(AccountOpeningSession("https://abertura.example/embed/tok?o=x&s=1"))
    assertNull(webView())
    assertEquals(PageState.Failed(PageFailure.InvalidEmbedUrl), view.pageState.value)
    assertFalse(
      hasChild {
        it is android.view.ViewGroup &&
          (0 until it.childCount).any { i -> it.getChildAt(i) is android.widget.Button }
      },
    )
  }

  @Test
  fun retryTrocaAWebViewEDestroyLimpaTudo() {
    view.load(AccountOpeningSession(Support.EMBED))
    val first = webView() ?: error("sem WebView")
    view.retry()
    val second = webView() ?: error("sem WebView depois do retry")
    assertNotSame(first, second)
    assertTrue(shadowOf(first).wasDestroyCalled())
    assertEquals(Support.EMBED, shadowOf(second).lastLoadedUrl)
    view.destroy()
    assertNull(webView())
    assertNull(view.session)
    assertEquals(0, view.childCount)
  }

  @Test
  fun aPonteExisteNaWebViewPorListenerOuPorObjetoJava() {
    view.load(AccountOpeningSession(Support.EMBED))
    val webView = webView() ?: error("sem WebView")
    assertNotNull(shadowOf(webView).getJavascriptInterface("PayZuOnboarding"))
  }
}
