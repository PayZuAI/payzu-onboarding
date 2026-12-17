import Foundation

/// O que a jornada conta ao app sobre a tela. É dica de interface: o estado da proposta chega ao seu backend por
/// callback e pode ser relido na API.
public struct AccountOpeningEvent: Hashable, Sendable {
  public enum Kind: Hashable, Sendable {
    case ready
    case step(StepInfo)
    case sessionRequired
    case submitted
    case decided(DecisionStatus)
    case closed(ClosedReason)
    case externalLink(URL)
    case error(code: String)
  }

  public let proposalId: String?
  public let kind: Kind

  public init(proposalId: String?, kind: Kind) {
    self.proposalId = proposalId
    self.kind = kind
  }
}
