package br.com.payzu.onboarding.bridge

import java.security.MessageDigest
import java.security.SecureRandom

/**
 * Segredo de uma WebView: a página o recebe antes de qualquer script do quadro principal e o repete em toda
 * mensagem; um quadro de outra origem dentro da página não o lê, então mensagem sem ele não é da jornada.
 */
public class Nonce private constructor(
  public val value: String,
) {
  /** Compara em tempo constante. */
  public fun matches(candidate: String): Boolean =
    MessageDigest.isEqual(value.toByteArray(Charsets.UTF_8), candidate.toByteArray(Charsets.UTF_8))

  override fun equals(other: Any?): Boolean = other is Nonce && other.value == value

  override fun hashCode(): Int = value.hashCode()

  override fun toString(): String = "Nonce(****)"

  public companion object {
    public const val BYTE_COUNT: Int = 16
    public const val HEX_LENGTH: Int = BYTE_COUNT * 2
    private val random = SecureRandom()

    public fun generate(): Nonce {
      val bytes = ByteArray(BYTE_COUNT).also(random::nextBytes)
      return Nonce(bytes.joinToString("") { "%02x".format(it) })
    }

    /** Só 32 dígitos hexadecimais viram nonce; a forma guardada é em minúsculas. */
    public fun fromHex(hex: String): Nonce? {
      if (hex.length != HEX_LENGTH || !hex.all(::isHexDigit)) return null
      return Nonce(hex.lowercase())
    }

    private fun isHexDigit(char: Char): Boolean = char in '0'..'9' || char in 'a'..'f' || char in 'A'..'F'
  }
}
