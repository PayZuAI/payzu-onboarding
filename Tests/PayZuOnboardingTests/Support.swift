import Foundation
@testable import PayZuOnboarding

enum Support {
  static let nonce = Nonce(hex: String(repeating: "a", count: Nonce.hexLength)) ?? Nonce()
  static let otherNonce = Nonce(hex: String(repeating: "b", count: Nonce.hexLength)) ?? Nonce()
  static let embed = url("https://abertura.example/embed/tok_1?h=app&s=assinatura")

  static func url(_ text: String) -> URL {
    URL(string: text) ?? URL(fileURLWithPath: "/")
  }

  static func message(_ fields: [String: Any], nonce: Nonce = Support.nonce) -> String {
    var envelope: [String: Any] = [
      "source": "payzu-onboarding", "version": 1, "proposalId": "prop_1", "nonce": nonce.value
    ]
    for (key, value) in fields { envelope[key] = value }
    let data = (try? JSONSerialization.data(withJSONObject: envelope)) ?? Data()
    return String(bytes: data, encoding: .utf8) ?? ""
  }
}
