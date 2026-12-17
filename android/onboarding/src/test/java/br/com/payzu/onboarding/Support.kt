package br.com.payzu.onboarding

import br.com.payzu.onboarding.bridge.Nonce
import org.json.JSONObject

internal object Support {
  val nonce: Nonce = Nonce.fromHex("a".repeat(Nonce.HEX_LENGTH)) ?: Nonce.generate()
  val otherNonce: Nonce = Nonce.fromHex("b".repeat(Nonce.HEX_LENGTH)) ?: Nonce.generate()
  const val EMBED = "https://abertura.example/embed/tok_1?h=app&s=assinatura"

  fun message(
    fields: Map<String, Any?>,
    nonce: Nonce = Support.nonce,
  ): String {
    val envelope = JSONObject()
    envelope.put("source", "payzu-onboarding")
    envelope.put("version", 1)
    envelope.put("proposalId", "prop_1")
    envelope.put("nonce", nonce.value)
    for ((key, value) in fields) envelope.put(key, value ?: JSONObject.NULL)
    return envelope.toString()
  }
}
