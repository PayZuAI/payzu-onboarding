package br.com.payzu.onboarding.navigation

import br.com.payzu.onboarding.Support
import br.com.payzu.onboarding.session.AccountOpeningException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

class EmbedUrlTest {
  @Test
  fun aceitaSoEmbedUrlDeApp() {
    val embed = EmbedUrl.parse(Support.EMBED)
    assertEquals("https://abertura.example", embed.origin)
    assertNull(embed.returnUrl)
    val rejected =
      listOf(
        "https://abertura.example/tok_1?h=app&s=x",
        "https://abertura.example/embed/tok_1?o=https%3A%2F%2Fpagina.example&s=x",
        "https://abertura.example/embed/tok_1?h=app",
        "http://abertura.example/embed/tok_1?h=app&s=x",
        "ftp://abertura.example/embed/tok_1?h=app&s=x",
        "https://abertura.example/embed/?h=app&s=x",
        "https://abertura.example/embed/tok/extra?h=app&s=x",
        "https://abertura.example/embed/tok%2Fextra?h=app&s=x",
        "https://abertura.example/embed/%2E%2E?h=app&s=x",
        "https://user:pw@abertura.example/embed/t?h=app&s=x",
        "https://abertura.example:99999/embed/t?h=app&s=x",
        "https://abertura.example/embed/t?h=app&s=x&o=",
        "https://abertura.example/embed/t?h=app&s=x&%68=app",
        "https://abertura.example/embed/t?h=app&s=x&s=y",
        "https://abertura.example/embed/t?h=app&s=x&%73=y",
        "https://abertura.example/embed/t?h=app&s=x&foo=1&foo=2",
        "https://abertura.example/embed/t?h=app&s=x&foo=1&%66oo=2",
        "https://abertura.example/embed/t?h=app&s=x&ret=intent%3A%2F%2Fvolta",
        "https://abertura.example/embed/t?h=app&s=x&ret=market%3A%2F%2Fvolta",
        "https://abertura.example/embed/t?h=app&s=x&ret=app%3Avolta%2F..%2Foutro",
        "https://abertura.example/embed/t?h=app&s=x&ret=app%3Avolta%2F%252E%252E%2Foutro",
        "https://abertura.example/embed/t?h=app&s=x&ret=app%3Avolta%2F..%255Coutro",
        "https://abertura.example/embed/t?h=app&s=",
        "https://abertura.example/embed/t?h=app&s=x&ret=app://ok&ret=app://outra",
        "https://abertura.example/embed/t?h=app&s=x&ret=",
        "https://abertura.example/embed/t?h=app&s=x&ret=relativo",
        "https://abertura.example/embed/t?h=app&s=x&ret=http%3A%2F%2Ffora.example",
        "https://abertura.example/embed/t?h=app&s=x&ret=https://user:pw@app.example",
        "https://abertura.example/embed/t?h=app&s=x&ret=javascript%3Aalert(1)",
        "https://abertura.example/embed/t?h=app&s=x&ret=about%3Ablank",
        "não é url",
      )
    for (bad in rejected) {
      assertThrows(bad, AccountOpeningException.InvalidEmbedUrl::class.java) { EmbedUrl.parse(bad) }
      assertNull(bad, EmbedUrl.parseOrNull(bad))
    }
  }

  @Test
  fun leAUrlDeRetornoAssinadaEAOrigemComPorta() {
    val embed = EmbedUrl.parse("https://abertura.example:8443/embed/tok?h=app&ret=payzu%3A%2F%2Fabertura%2Fvolta&s=x")
    assertEquals("https://abertura.example:8443", embed.origin)
    assertEquals("payzu://abertura/volta", embed.returnUrl)
  }

  @Test
  fun httpSoNaApiLocal() {
    assertEquals("http://localhost:3000", EmbedUrl.parse("http://localhost:3000/embed/t?h=app&s=x").origin)
    assertEquals("http://127.0.0.1", EmbedUrl.parse("http://127.0.0.1/embed/t?h=app&s=x").origin)
  }

  @Test
  fun loopbackIpv6ERetornoLocal() {
    val url = EmbedUrl.parse("http://[::1]:3000/embed/t?h=app&s=x&ret=http%3A%2F%2Flocalhost%2Ffim")
    assertEquals("http://[::1]:3000", url.origin)
    assertEquals("http://localhost/fim", url.returnUrl)
  }

  @Test
  fun portaPadraoECaixaNaoMudamAOrigem() {
    assertEquals("https://abertura.example", EmbedUrl.parse("https://Abertura.Example:443/embed/tok?h=app&s=x").origin)
    assertEquals("https://abertura.example", EmbedUrl.originOf("HTTPS", "abertura.example", 443))
    assertEquals("http://localhost:8080", EmbedUrl.originOf("http", "localhost", 8080))
  }
}
