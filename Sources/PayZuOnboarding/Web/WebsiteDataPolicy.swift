/// Onde a WebView guarda cookies e armazenamento: só em memória, por instância (`ephemeral`), ou no armazenamento
/// padrão do app (`persistent`).
public enum WebsiteDataPolicy: Sendable {
  case ephemeral
  case persistent
}
