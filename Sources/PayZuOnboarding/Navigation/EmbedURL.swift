import Foundation

/// A `embedUrl` que o backend recebeu da API, criada com `embed.host = "app"`: a página da jornada, a origem dela
/// e, quando assinada, a URL de retorno ao app.
public struct EmbedURL: Hashable, Sendable {
  public let url: URL
  public let origin: String
  public let returnURL: URL?

  public init(_ url: URL) throws {
    guard let components = URLComponents(url: url, resolvingAgainstBaseURL: false) else {
      throw AccountOpeningError.invalidEmbedURL(reason: "URL inválida")
    }
    guard Self.isEmbedPath(components) else {
      throw AccountOpeningError.invalidEmbedURL(reason: "não é uma embedUrl")
    }
    let query = Dictionary(grouping: components.queryItems ?? [], by: \.name)
    guard query.values.allSatisfy({ $0.count == 1 }) else {
      throw AccountOpeningError.invalidEmbedURL(reason: "parâmetro repetido na embedUrl")
    }
    guard query["o"] == nil, query["h"]?.first?.value == "app",
      let signature = query["s"]?.first?.value,
      !signature.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    else {
      throw AccountOpeningError.invalidEmbedURL(reason: "crie a proposta (ou emita o link) com embed.host = \"app\"")
    }
    guard let origin = Self.origin(of: components) else {
      throw AccountOpeningError.invalidEmbedURL(reason: "origem inválida ou URL com credenciais")
    }
    guard Self.isSecure(components) else {
      throw AccountOpeningError.invalidEmbedURL(reason: "a embedUrl usa HTTPS (HTTP só em localhost)")
    }
    self.url = url
    self.origin = origin
    if let targets = query["ret"] {
      guard let value = targets.first?.value,
        let components = URLComponents(string: value), Self.isSafeReturn(components), let target = components.url
      else {
        throw AccountOpeningError.invalidEmbedURL(reason: "confira embed.returnUrl")
      }
      returnURL = target
    } else {
      returnURL = nil
    }
  }

  private static func isEmbedPath(_ components: URLComponents) -> Bool {
    let prefix = "/embed/"
    guard components.percentEncodedPath.hasPrefix(prefix) else { return false }
    let token = components.path.dropFirst(prefix.count)
    return !token.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && token != "." && token != ".."
      && !token.contains("/") && !token.contains("\\")
  }

  static let localHosts: Set<String> = ["localhost", "127.0.0.1", "[::1]", "::1"]
  static let forbiddenSchemes: Set<String> = [
    "javascript", "data", "vbscript", "file", "blob", "about", "intent", "market"
  ]
  static let maximumPort = 65535

  static func isSafeReturn(_ components: URLComponents) -> Bool {
    guard let scheme = components.scheme?.lowercased(), !forbiddenSchemes.contains(scheme),
      components.user == nil, components.password == nil, (components.port ?? 0) <= maximumPort
    else { return false }
    if components.port != nil && (components.host ?? "").isEmpty { return false }
    let path = components.path
    guard !path.contains("\\"), !path.split(separator: "/").contains(where: { $0 == "." || $0 == ".." }) else {
      return false
    }
    if scheme == "https" || scheme == "http" {
      return origin(of: components) != nil && isSecure(components)
    }
    return true
  }

  static let httpDefaultPort = 80
  static let httpsDefaultPort = 443
  static let defaultPorts = ["http": httpDefaultPort, "https": httpsDefaultPort]

  /// A jornada carrega o token do link: só por TLS, salvo a API local de desenvolvimento.
  static func isSecure(_ components: URLComponents) -> Bool {
    switch components.scheme?.lowercased() {
    case "https": return true
    case "http": return localHosts.contains(components.host?.lowercased() ?? "")
    default: return false
    }
  }

  static func origin(of components: URLComponents) -> String? {
    guard let scheme = components.scheme, let host = components.host, !host.isEmpty,
      components.user == nil, components.password == nil, (components.port ?? 0) <= maximumPort
    else { return nil }
    return origin(scheme: scheme, host: host, port: components.port)
  }

  /// A origem como o navegador a escreve: esquema e host em minúsculas, porta só quando não é a padrão do esquema.
  static func origin(scheme: String, host: String, port: Int?) -> String {
    let scheme = scheme.lowercased()
    let explicit = port.flatMap { $0 == defaultPorts[scheme] ? nil : $0 }
    return "\(scheme)://\(host.lowercased())\(explicit.map { ":\($0)" } ?? "")"
  }

  static func origin(of url: URL) -> String? {
    URLComponents(url: url, resolvingAgainstBaseURL: false).flatMap(origin(of:))
  }
}
