import Foundation

/// Uma sessão da jornada: a `embedUrl` que o seu backend recebeu da API.
public struct AccountOpeningSession: Hashable, Sendable {
  public let url: URL
  public let proposalId: String?

  public init(url: URL, proposalId: String? = nil) {
    self.url = url
    self.proposalId = proposalId
  }
}
