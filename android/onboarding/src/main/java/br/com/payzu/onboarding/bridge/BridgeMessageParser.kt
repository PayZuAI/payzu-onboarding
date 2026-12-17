package br.com.payzu.onboarding.bridge

import org.json.JSONException
import org.json.JSONObject
import java.net.URI
import java.net.URISyntaxException
import kotlin.math.floor

/**
 * Lê uma mensagem da jornada: envelope certo, versão certa, nonce desta WebView, tipo conhecido e campos tipados.
 * Qualquer outra coisa é descartada em silêncio.
 */
public object BridgeMessageParser {
  public const val SOURCE: String = "payzu-onboarding"
  public const val VERSION: Int = 1
  public const val MAXIMUM_LENGTH: Int = 8192

  public fun parse(
    raw: String,
    nonce: Nonce,
  ): AccountOpeningEvent? {
    if (raw.isEmpty() || raw.toByteArray(Charsets.UTF_8).size > MAXIMUM_LENGTH) return null
    val fields = objectOf(raw) ?: return null
    if (text(fields, "source") != SOURCE || integer(fields, "version") != VERSION) return null
    val given = text(fields, "nonce") ?: return null
    if (!nonce.matches(given)) return null
    val type = text(fields, "type") ?: return null
    val kind = kind(type, fields) ?: return null
    return AccountOpeningEvent(text(fields, "proposalId"), kind)
  }

  private fun objectOf(raw: String): JSONObject? =
    try {
      JSONObject(raw)
    } catch (malformed: JSONException) {
      null
    }

  private fun kind(
    type: String,
    fields: JSONObject,
  ): AccountOpeningEvent.Kind? =
    when (type) {
      "ready" -> AccountOpeningEvent.Kind.Ready
      "session-required" -> AccountOpeningEvent.Kind.SessionRequired
      "submitted" -> AccountOpeningEvent.Kind.Submitted
      "step" -> step(fields)?.let(AccountOpeningEvent.Kind::Step)
      "decided" -> text(fields, "status")?.let { AccountOpeningEvent.Kind.Decided(DecisionStatus(it)) }
      "closed" -> text(fields, "reason")?.let { AccountOpeningEvent.Kind.Closed(ClosedReason(it)) }
      "external-link" -> externalLink(fields)
      "error" -> text(fields, "code")?.let { AccountOpeningEvent.Kind.Error(it) }
      else -> null
    }

  private fun step(fields: JSONObject): StepInfo? {
    val step = text(fields, "step") ?: return null
    val stepType = text(fields, "stepType") ?: return null
    val position = integer(fields, "position") ?: return null
    val total = integer(fields, "total") ?: return null
    val viewport = text(fields, "viewport") ?: return null
    return StepInfo(step, stepType, position, total, Viewport(viewport))
  }

  private fun externalLink(fields: JSONObject): AccountOpeningEvent.Kind? {
    val url = text(fields, "url") ?: return null
    val parsed =
      try {
        URI(url)
      } catch (malformed: URISyntaxException) {
        return null
      }
    return if (parsed.isAbsolute) AccountOpeningEvent.Kind.ExternalLink(url) else null
  }

  private fun text(
    fields: JSONObject,
    key: String,
  ): String? = (fields.opt(key) as? String)?.takeIf { it.isNotEmpty() }

  /** Um número inteiro, venha como inteiro ou como decimal exato; booleano nunca vale como número. */
  private fun integer(
    fields: JSONObject,
    key: String,
  ): Int? =
    when (val value = fields.opt(key)) {
      is Int -> value
      is Long -> value.toInt().takeIf { it.toLong() == value }
      is Number ->
        value.toDouble().let {
          if (it ==
            floor(it)
          ) {
            it.toInt().takeIf { int -> int.toDouble() == it }
          } else {
            null
          }
        }
      else -> null
    }
}
