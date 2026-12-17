package br.com.payzu.onboarding.bridge

/**
 * Como a jornada quer ser desenhada na etapa atual: no conteúdo do app ou em tela cheia (captura, página do banco).
 * Valores novos da página chegam como [rawValue] desconhecido, nunca como erro.
 */
@JvmInline
public value class Viewport(
  public val rawValue: String,
) {
  public companion object {
    public val CONTENT: Viewport = Viewport("content")
    public val FULL: Viewport = Viewport("full")
  }
}
