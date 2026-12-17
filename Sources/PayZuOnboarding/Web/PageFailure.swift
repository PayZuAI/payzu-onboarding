/// Por que a página da jornada não está na tela.
public enum PageFailure: Equatable, Sendable {
  case network(code: Int)
  case httpStatus(Int)
  case processTerminated
  case cameraUsageDescriptionMissing
  case invalidEmbedURL
}
