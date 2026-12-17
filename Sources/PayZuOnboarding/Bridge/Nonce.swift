import Foundation

/// Segredo de uma WebView: a página o recebe antes de qualquer script do quadro principal e o repete em toda
/// mensagem; um quadro de outra origem dentro da página não o lê, então mensagem sem ele não é da jornada.
public struct Nonce: Hashable, Sendable {
  public static let byteCount = 16
  public static let hexDigitsPerByte = 2
  public static let hexLength = byteCount * hexDigitsPerByte

  public let value: String

  public init() {
    var generator = SystemRandomNumberGenerator()
    value = (0..<Self.byteCount)
      .map { _ in String(format: "%02x", UInt8.random(in: .min ... .max, using: &generator)) }
      .joined()
  }

  public init?(hex: String) {
    guard hex.count == Self.hexLength, hex.allSatisfy(\.isHexDigit) else { return nil }
    value = hex.lowercased()
  }
}
