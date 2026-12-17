package br.com.payzu.onboarding.face

/** Uma sessão de verificação facial: a URL embutida assinada recebida do seu backend. */
public data class FaceVerificationSession(
  public val url: String,
  public val verificationId: String? = null,
)
