/// O que impede a jornada de abrir no app.
public enum AccountOpeningError: Error, Equatable, Sendable {
  case invalidEmbedURL(reason: String)
  case sessionFailed(message: String)
  case cameraUsageDescriptionMissing
}
