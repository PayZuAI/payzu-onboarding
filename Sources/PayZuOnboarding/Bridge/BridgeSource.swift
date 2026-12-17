/// Quem pode falar com o app pela ponte: só o quadro principal, na origem da jornada. Quadros internos (captura,
/// página do banco) nunca falam, mesmo que tenham lido o nonce.
enum BridgeSource {
  static func isJourney(isMainFrame: Bool, origin: String, journeyOrigin: String?) -> Bool {
    isMainFrame && journeyOrigin != nil && origin == journeyOrigin
  }
}
