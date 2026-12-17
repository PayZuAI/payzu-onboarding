/// Em que ponto a verificação facial está na tela do app.
public enum FaceVerificationState: Equatable, Sendable {
  case idle
  case loading
  case open
  case closed(ClosedReason)
  case returned(ReturnHint)
  case failed(AccountOpeningError)
}
