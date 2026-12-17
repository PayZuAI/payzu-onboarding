package br.com.payzu.onboarding.bridge

import br.com.payzu.onboarding.Support
import org.junit.Assert.assertTrue
import org.junit.Test

class InjectedScriptTest {
  @Test
  fun defineOGlobalCongeladoComNonceEPost() {
    val script = InjectedScript.source(Support.nonce)
    assertTrue(
      script.startsWith("Object.defineProperty(window,\"__payzuAccountOpening\",{value:Object.freeze({nonce:\""),
    )
    assertTrue(script.contains("nonce:\"${Support.nonce.value}\""))
    assertTrue(script.contains("window.PayZuOnboarding.postMessage(String(m))"))
    assertTrue(script.endsWith("writable:false,configurable:false});"))
  }
}
