/// Em que ponto a abertura de conta está na tela do app.
public enum AccountOpeningState: Equatable, Sendable {
  case idle
  case loading
  case open
  case submitted(proposalId: String?)
  case decided(DecisionStatus, proposalId: String?)
  case closed(ClosedReason)
  case returned(ReturnHint)
  case failed(AccountOpeningError)
}
