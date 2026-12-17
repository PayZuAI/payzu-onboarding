import Foundation

/// Como abrir um link que sai da jornada (ajuda, termos): no navegador do sistema ou do jeito do app.
public enum ExternalLinkHandling: Sendable {
  case systemBrowser
  case custom(@Sendable (URL) -> Void)
}
