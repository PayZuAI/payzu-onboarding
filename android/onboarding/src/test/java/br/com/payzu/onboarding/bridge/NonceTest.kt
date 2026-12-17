package br.com.payzu.onboarding.bridge

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NonceTest {
  @Test
  fun gera32HexadecimaisDiferentesACadaVez() {
    val first = Nonce.generate()
    val second = Nonce.generate()
    assertEquals(Nonce.HEX_LENGTH, first.value.length)
    assertTrue(first.value.all { it in '0'..'9' || it in 'a'..'f' })
    assertNotEquals(first.value, second.value)
  }

  @Test
  fun hexInvalidoNaoViraNonce() {
    assertNull(Nonce.fromHex("curto"))
    assertNull(Nonce.fromHex("g".repeat(Nonce.HEX_LENGTH)))
    assertEquals("a".repeat(Nonce.HEX_LENGTH), Nonce.fromHex("A".repeat(Nonce.HEX_LENGTH))?.value)
  }

  @Test
  fun comparaSoComOValorExato() {
    val nonce = Nonce.fromHex("c".repeat(Nonce.HEX_LENGTH)) ?: error("nonce")
    assertTrue(nonce.matches("c".repeat(Nonce.HEX_LENGTH)))
    assertFalse(nonce.matches("C".repeat(Nonce.HEX_LENGTH)))
    assertFalse(nonce.matches("c".repeat(Nonce.HEX_LENGTH - 1)))
  }
}
