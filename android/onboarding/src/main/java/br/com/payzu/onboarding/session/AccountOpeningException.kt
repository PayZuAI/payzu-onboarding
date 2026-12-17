package br.com.payzu.onboarding.session

/** O que impede a jornada de abrir no app. */
public sealed class AccountOpeningException(
  message: String,
  cause: Throwable? = null,
) : Exception(message, cause) {
  public class InvalidEmbedUrl(
    public val reason: String,
  ) : AccountOpeningException("embedUrl inválida: $reason")

  public class SessionFailed(
    cause: Throwable,
  ) : AccountOpeningException(cause.message ?: cause.toString(), cause)
}
