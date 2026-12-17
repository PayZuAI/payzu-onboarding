import Foundation

/// Lê uma mensagem da jornada: envelope certo, versão certa, nonce desta WebView, tipo conhecido e campos tipados.
/// Qualquer outra coisa é descartada em silêncio.
public enum BridgeMessageParser {
  public static let source = "payzu-onboarding"
  public static let version = 1
  public static let maximumLength = 8192

  public static func parse(_ raw: String, nonce: Nonce) -> AccountOpeningEvent? {
    guard !raw.isEmpty, raw.utf8.count <= maximumLength, let data = raw.data(using: .utf8) else { return nil }
    guard let object = try? JSONSerialization.jsonObject(with: data), let fields = object as? [String: Any] else {
      return nil
    }
    guard fields["source"] as? String == source, integer(fields["version"]) == version else { return nil }
    guard fields["nonce"] as? String == nonce.value, let type = fields["type"] as? String else { return nil }
    guard let kind = kind(of: type, in: fields) else { return nil }
    return AccountOpeningEvent(proposalId: text(fields["proposalId"]), kind: kind)
  }

  private static func kind(of type: String, in fields: [String: Any]) -> AccountOpeningEvent.Kind? {
    switch type {
    case "ready": return .ready
    case "session-required": return .sessionRequired
    case "submitted": return .submitted
    case "step": return step(in: fields).map(AccountOpeningEvent.Kind.step)
    case "decided": return text(fields["status"]).map { .decided(DecisionStatus(rawValue: $0)) }
    case "closed": return text(fields["reason"]).map { .closed(ClosedReason(rawValue: $0)) }
    case "external-link": return externalLink(in: fields)
    case "error": return text(fields["code"]).map { .error(code: $0) }
    default: return nil
    }
  }

  private static func step(in fields: [String: Any]) -> StepInfo? {
    guard let step = text(fields["step"]), let stepType = text(fields["stepType"]) else { return nil }
    guard let position = integer(fields["position"]), let total = integer(fields["total"]) else { return nil }
    guard let viewport = text(fields["viewport"]) else { return nil }
    return StepInfo(
      step: step, stepType: stepType, position: position, total: total, viewport: Viewport(rawValue: viewport))
  }

  private static func externalLink(in fields: [String: Any]) -> AccountOpeningEvent.Kind? {
    text(fields["url"]).flatMap(URL.init(string:)).map(AccountOpeningEvent.Kind.externalLink)
  }

  private static func text(_ value: Any?) -> String? {
    guard let string = value as? String, !string.isEmpty else { return nil }
    return string
  }

  private static func integer(_ value: Any?) -> Int? {
    guard let value, !isBoolean(value) else { return nil }
    if let int = value as? Int { return int }
    if let double = value as? Double, double == double.rounded(), let int = Int(exactly: double) { return int }
    return nil
  }

  private static func isBoolean(_ value: Any) -> Bool {
    #if canImport(ObjectiveC)
      if let number = value as? NSNumber { return CFGetTypeID(number) == CFBooleanGetTypeID() }
      return false
    #else
      return value is Bool
    #endif
  }
}
