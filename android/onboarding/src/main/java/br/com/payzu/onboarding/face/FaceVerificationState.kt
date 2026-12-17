package br.com.payzu.onboarding.face

import br.com.payzu.onboarding.bridge.ClosedReason
import br.com.payzu.onboarding.navigation.ReturnHint
import br.com.payzu.onboarding.session.AccountOpeningException

/** Em que ponto a verificação facial está na tela do app. */
public sealed interface FaceVerificationState {
  public data object Idle : FaceVerificationState

  public data object Loading : FaceVerificationState

  public data object Open : FaceVerificationState

  public data class Closed(
    public val reason: ClosedReason,
  ) : FaceVerificationState

  public data class Returned(
    public val hint: ReturnHint,
  ) : FaceVerificationState

  public data class Failed(
    public val error: AccountOpeningException,
  ) : FaceVerificationState
}
