import Foundation

/// Para onde a WebView pode ir: a jornada fica na própria origem; os quadros internos (captura, página do banco)
/// passam; a URL de retorno é interceptada e vira `ReturnHint`; qualquer outro destino abre fora do app.
public struct NavigationPolicy: Sendable {
  public let journeyOrigin: String
  public let returnURL: URL?

  public init(embedURL: EmbedURL, returnURL: URL? = nil) {
    journeyOrigin = embedURL.origin
    self.returnURL = returnURL ?? embedURL.returnURL
  }

  public func verdict(for request: NavigationRequest) -> NavigationVerdict {
    if request.isTopFrame == false { return .allow }
    if let returnURL, Self.matches(configured: returnURL, candidate: request.url) { return .returnToApp }
    return EmbedURL.origin(of: request.url) == journeyOrigin ? .allow : .external
  }

  public func returnHint(of url: URL) -> ReturnHint {
    let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
    return ReturnHint(
      proposalId: query.first(where: { $0.name == "proposalId" })?.value,
      status: query.first(where: { $0.name == "status" })?.value
    )
  }

  static func matches(configured: URL, candidate: URL) -> Bool {
    guard let base = URLComponents(url: configured, resolvingAgainstBaseURL: false),
      let given = URLComponents(url: candidate, resolvingAgainstBaseURL: false)
    else { return false }
    guard EmbedURL.isSafeReturn(base), EmbedURL.isSafeReturn(given),
      base.scheme?.lowercased() == given.scheme?.lowercased(), base.host?.lowercased() == given.host?.lowercased(),
      EmbedURL.origin(of: base) == EmbedURL.origin(of: given)
    else { return false }
    let basePath = Self.trimmed(base.percentEncodedPath)
    let path = Self.trimmed(given.percentEncodedPath)
    return path == basePath || path.hasPrefix(basePath + "/")
  }

  private static func trimmed(_ path: String) -> String {
    var result = Substring(path)
    while result.hasSuffix("/") { result = result.dropLast() }
    return String(result)
  }
}
