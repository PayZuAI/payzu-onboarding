/// Decisão tomada no próprio envio da proposta.
public struct DecisionStatus: RawRepresentable, Hashable, Sendable {
  public let rawValue: String

  public init(rawValue: String) {
    self.rawValue = rawValue
  }

  public static let approved = DecisionStatus(rawValue: "APPROVED")
  public static let reproved = DecisionStatus(rawValue: "REPROVED")
}
