package br.com.payzu.onboarding.bridge

import br.com.payzu.onboarding.Support
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BridgeMessageParserTest {
  private fun parse(raw: String): AccountOpeningEvent? = BridgeMessageParser.parse(raw, Support.nonce)

  @Test
  fun aceitaSoAMensagemComONonceDestaWebView() {
    val event = parse(Support.message(mapOf("type" to "submitted")))
    assertEquals(AccountOpeningEvent("prop_1", AccountOpeningEvent.Kind.Submitted), event)
    assertNull(parse(Support.message(mapOf("type" to "submitted"), Support.otherNonce)))
    assertNull(parse(Support.message(mapOf("type" to "submitted", "nonce" to null))))
  }

  @Test
  fun ignoraEnvelopeVersaoOuTipoQueNaoEDaJornada() {
    val rejected =
      listOf(
        Support.message(mapOf("type" to "submitted", "source" to "outro")),
        Support.message(mapOf("type" to "submitted", "version" to 2)),
        Support.message(mapOf("type" to "height", "value" to 10)),
        "não é json",
        "",
        "x".repeat(BridgeMessageParser.MAXIMUM_LENGTH + 1),
      )
    for (raw in rejected) assertNull(raw.take(40), parse(raw))
  }

  @Test
  fun leOsCamposDeCadaTipoEExigeOsObrigatorios() {
    val stepFields =
      mapOf(
        "type" to "step",
        "step" to "DOCS",
        "stepType" to "DOCUMENTS",
        "position" to 3,
        "total" to 6,
        "viewport" to "full",
      )
    val expected = StepInfo("DOCS", "DOCUMENTS", 3, 6, Viewport.FULL)
    assertEquals(AccountOpeningEvent.Kind.Step(expected), parse(Support.message(stepFields))?.kind)
    assertNull(parse(Support.message(mapOf("type" to "step", "step" to "DOCS"))))
    assertEquals(
      AccountOpeningEvent.Kind.Decided(DecisionStatus.APPROVED),
      parse(Support.message(mapOf("type" to "decided", "status" to "APPROVED")))?.kind,
    )
    assertEquals(
      AccountOpeningEvent.Kind.Closed(ClosedReason.EXPIRED),
      parse(Support.message(mapOf("type" to "closed", "reason" to "expired")))?.kind,
    )
    assertEquals(
      AccountOpeningEvent.Kind.ExternalLink("https://ajuda.example/x"),
      parse(Support.message(mapOf("type" to "external-link", "url" to "https://ajuda.example/x")))?.kind,
    )
    assertNull(parse(Support.message(mapOf("type" to "external-link", "url" to "/relativo"))))
    assertEquals(
      AccountOpeningEvent.Kind.Error("journey_token_invalid"),
      parse(Support.message(mapOf("type" to "error", "code" to "journey_token_invalid")))?.kind,
    )
    assertNull(parse(Support.message(mapOf("type" to "error"))))
  }

  @Test
  fun valorNovoDeViewportOuDecisaoChegaComoRawValue() {
    val event = parse(Support.message(mapOf("type" to "closed", "reason" to "novo")))
    assertEquals(AccountOpeningEvent.Kind.Closed(ClosedReason("novo")), event?.kind)
  }

  @Test
  fun booleanoNaoValeComoNumeroEDecimalExatoVale() {
    assertNull(parse(Support.message(mapOf("type" to "ready", "version" to true))))
    val fields =
      mapOf(
        "type" to "step",
        "step" to "A",
        "stepType" to "INFO",
        "position" to true,
        "total" to 2,
        "viewport" to "content",
      )
    assertNull(parse(Support.message(fields)))
    assertEquals(
      AccountOpeningEvent.Kind.Ready,
      parse(Support.message(mapOf("type" to "ready", "version" to 1.0)))?.kind,
    )
    assertNull(parse(Support.message(mapOf("type" to "ready", "version" to 1.5))))
  }

  @Test
  fun proposalIdAusenteViraNulo() {
    val raw = """{"source":"payzu-onboarding","version":1,"nonce":"${Support.nonce.value}","type":"ready"}"""
    assertEquals(AccountOpeningEvent(null, AccountOpeningEvent.Kind.Ready), parse(raw))
  }
}
