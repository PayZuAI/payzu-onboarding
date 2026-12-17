/// Por que o link deixou de abrir ou a sessão foi encerrada: venceu (`expired`), deixou de valer (`unavailable`),
/// foi concluída (`completed`) ou cancelada (`canceled`).
public struct ClosedReason: RawRepresentable, Hashable, Sendable {
  public let rawValue: String

  public init(rawValue: String) {
    self.rawValue = rawValue
  }

  public static let expired = ClosedReason(rawValue: "expired")
  public static let unavailable = ClosedReason(rawValue: "unavailable")
  public static let canceled = ClosedReason(rawValue: "canceled")
  public static let completed = ClosedReason(rawValue: "completed")
}
