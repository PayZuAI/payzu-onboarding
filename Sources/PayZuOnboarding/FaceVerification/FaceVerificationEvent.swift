import Foundation

/// O que a verificação facial conta ao app sobre a tela. É dica de interface: o resultado oficial é consultado
/// pelo seu backend.
public struct FaceVerificationEvent: Hashable, Sendable {
  public enum Kind: Hashable, Sendable {
    case ready
    case closed(ClosedReason)
    case externalLink(URL)
    case error(code: String)
  }

  public let verificationId: String?
  public let kind: Kind

  public init(verificationId: String?, kind: Kind) {
    self.verificationId = verificationId
    self.kind = kind
  }

  static func from(_ event: AccountOpeningEvent, verificationId: String?) -> FaceVerificationEvent? {
    let mapped: Kind?
    switch event.kind {
    case .ready: mapped = .ready
    case .closed(let reason): mapped = .closed(reason)
    case .externalLink(let url): mapped = .externalLink(url)
    case .error(let code): mapped = .error(code: code)
    case .step, .sessionRequired, .submitted, .decided: mapped = nil
    }
    return mapped.map { FaceVerificationEvent(verificationId: verificationId, kind: $0) }
  }
}
