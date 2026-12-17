package br.com.payzu.onboarding.navigation

import br.com.payzu.onboarding.Support
import org.junit.Assert.assertEquals
import org.junit.Test

class NavigationPolicyTest {
  private fun policy(returnUrl: String? = null): NavigationPolicy =
    NavigationPolicy(EmbedUrl.parse(Support.EMBED), returnUrl)

  private fun verdict(
    policy: NavigationPolicy,
    url: String,
    top: Boolean? = null,
  ): NavigationVerdict = policy.verdict(NavigationRequest(url, top))

  @Test
  fun aJornadaSegueNaPropriaOrigemEORestoAbreFora() {
    val policy = policy()
    assertEquals(NavigationVerdict.ALLOW, verdict(policy, "https://abertura.example/embed/tok_1/etapa"))
    assertEquals(NavigationVerdict.ALLOW, verdict(policy, "https://ABERTURA.example/x"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(policy, "https://abertura.example:444/x"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(policy, "https://ajuda.example/termos"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(policy, "payzu://qualquer"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(policy, "intent://scan/#Intent;scheme=zxing;end"))
  }

  @Test
  fun quadroInternoPassaSempre() {
    val policy = policy()
    assertEquals(NavigationVerdict.ALLOW, verdict(policy, "https://captura.example/x", top = false))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(policy, "https://captura.example/x", top = null))
  }

  @Test
  fun aUrlDeRetornoCasaPorEsquemaHostEFronteiraDeCaminho() {
    val policy = policy(returnUrl = "payzu://abertura")
    assertEquals(NavigationVerdict.RETURN_TO_APP, verdict(policy, "payzu://abertura"))
    assertEquals(
      NavigationVerdict.RETURN_TO_APP,
      verdict(policy, "payzu://abertura/volta?proposalId=p1&status=IN_ANALYSIS"),
    )
    assertEquals(NavigationVerdict.EXTERNAL, verdict(policy, "payzu://abertura-falsa"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(policy, "payzux://abertura"))
    assertEquals(NavigationVerdict.ALLOW, verdict(policy, "payzu://abertura/volta", top = false))
  }

  @Test
  fun retornoHttpsComCredenciaisNaoCasa() {
    val policy = policy(returnUrl = "https://app.example/conta/volta")
    assertEquals(NavigationVerdict.RETURN_TO_APP, verdict(policy, "https://app.example/conta/volta/ok"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(policy, "https://user:pw@app.example/conta/volta"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(policy, "https://app.example/conta/voltar"))
  }

  @Test
  fun retornoValidaOrigemPortaESeparadores() {
    val secure = policy(returnUrl = "https://app.example/volta")
    assertEquals(NavigationVerdict.RETURN_TO_APP, verdict(secure, "https://app.example:443/volta/ok"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(secure, "https://app.example:444/volta/ok"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(secure, "https://app.example/volta%2Fok"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(secure, "https://app.example/volta/%2e%2e/outro"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(policy("about:blank"), "about:blank"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(policy("app:volta"), "app:outro"))
    assertEquals(NavigationVerdict.RETURN_TO_APP, verdict(policy("app:volta"), "app:volta?status=x"))
    val custom = policy(returnUrl = "app://oauth_callback/volta")
    assertEquals(NavigationVerdict.RETURN_TO_APP, verdict(custom, "app://oauth_callback/volta"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(custom, "app://other_callback/volta"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(custom, "app://user@oauth_callback/volta"))
    val opaque = policy(returnUrl = "app:volta")
    assertEquals(NavigationVerdict.RETURN_TO_APP, verdict(opaque, "app:volta/ok?info=../abc"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(opaque, "app:volta/../outro"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(opaque, "app:volta/%2e%2E/outro"))
    assertEquals(NavigationVerdict.EXTERNAL, verdict(opaque, "app:volta/./outro"))
    assertEquals(ReturnHint(null, "x"), secure.returnHint("app:volta?status=x"))
  }

  @Test
  fun aDicaDeRetornoVemDaQuery() {
    val policy = policy(returnUrl = "payzu://abertura")
    val hint = policy.returnHint("payzu://abertura/volta?proposalId=p1&status=IN_ANALYSIS")
    assertEquals(ReturnHint("p1", "IN_ANALYSIS"), hint)
    assertEquals(ReturnHint(null, null), policy.returnHint("payzu://abertura"))
  }

  @Test
  fun oRetAssinadoNaEmbedUrlValeComoRetorno() {
    val embed = EmbedUrl.parse("https://abertura.example/embed/tok?h=app&ret=payzu%3A%2F%2Fabertura&s=x")
    assertEquals(NavigationVerdict.RETURN_TO_APP, verdict(NavigationPolicy(embed), "payzu://abertura/volta"))
  }
}
