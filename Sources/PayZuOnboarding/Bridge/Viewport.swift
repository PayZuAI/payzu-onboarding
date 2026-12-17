/// Como a jornada quer ser desenhada na etapa atual: no conteúdo do app ou em tela cheia (captura, página do banco).
/// Valores novos da página chegam como `rawValue` desconhecido, nunca como erro.
public struct Viewport: RawRepresentable, Hashable, Sendable {
  public let rawValue: String

  public init(rawValue: String) {
    self.rawValue = rawValue
  }

  public static let content = Viewport(rawValue: "content")
  public static let full = Viewport(rawValue: "full")
}
