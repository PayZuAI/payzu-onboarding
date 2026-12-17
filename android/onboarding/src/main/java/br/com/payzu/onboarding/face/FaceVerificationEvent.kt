package br.com.payzu.onboarding.face

import br.com.payzu.onboarding.bridge.AccountOpeningEvent
import br.com.payzu.onboarding.bridge.ClosedReason

/**
 * O que a verificação facial conta ao app sobre a tela. É dica de interface: o resultado oficial é consultado pelo
 * seu backend.
 */
public data class FaceVerificationEvent(
  public val verificationId: String?,
  public val kind: Kind,
) {
  public sealed interface Kind {
    public data object Ready : Kind

    public data class Closed(
      public val reason: ClosedReason,
    ) : Kind

    public data class ExternalLink(
      public val url: String,
    ) : Kind

    public data class Error(
      public val code: String,
    ) : Kind
  }

  internal companion object {
    fun from(
      event: AccountOpeningEvent,
      verificationId: String?,
    ): FaceVerificationEvent? {
      val mapped =
        when (val kind = event.kind) {
          AccountOpeningEvent.Kind.Ready -> Kind.Ready
          is AccountOpeningEvent.Kind.Closed -> Kind.Closed(kind.reason)
          is AccountOpeningEvent.Kind.ExternalLink -> Kind.ExternalLink(kind.url)
          is AccountOpeningEvent.Kind.Error -> Kind.Error(kind.code)
          is AccountOpeningEvent.Kind.Step,
          AccountOpeningEvent.Kind.SessionRequired,
          AccountOpeningEvent.Kind.Submitted,
          is AccountOpeningEvent.Kind.Decided,
          -> null
        }
      return mapped?.let { FaceVerificationEvent(verificationId = verificationId, kind = it) }
    }
  }
}
