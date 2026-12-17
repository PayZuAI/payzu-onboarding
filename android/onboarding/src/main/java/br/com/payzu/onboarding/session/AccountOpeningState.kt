package br.com.payzu.onboarding.session

import br.com.payzu.onboarding.bridge.ClosedReason
import br.com.payzu.onboarding.bridge.DecisionStatus
import br.com.payzu.onboarding.navigation.ReturnHint

/** Em que ponto a abertura de conta está na tela do app. */
public sealed interface AccountOpeningState {
  public data object Idle : AccountOpeningState

  public data object Loading : AccountOpeningState

  public data object Open : AccountOpeningState

  public data class Submitted(
    public val proposalId: String?,
  ) : AccountOpeningState

  public data class Decided(
    public val status: DecisionStatus,
    public val proposalId: String?,
  ) : AccountOpeningState

  public data class Closed(
    public val reason: ClosedReason,
  ) : AccountOpeningState

  public data class Returned(
    public val hint: ReturnHint,
  ) : AccountOpeningState

  public data class Failed(
    public val error: AccountOpeningException,
  ) : AccountOpeningState
}
