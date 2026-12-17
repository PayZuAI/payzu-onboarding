import Foundation

/// Ajustes de uma jornada no app.
public struct AccountOpeningOptions: Sendable {
  /// Sobrescreve a URL de retorno assinada na `embedUrl` (`ret`).
  public var returnURL: URL?
  public var microphone: CapturePermission
  public var websiteData: WebsiteDataPolicy
  public var externalLinks: ExternalLinkHandling
  /// Deixa o Safari inspecionar a WebView (iOS 16.4+). Só em builds de desenvolvimento.
  public var isInspectable: Bool

  public init(
    returnURL: URL? = nil,
    microphone: CapturePermission = .automatic,
    websiteData: WebsiteDataPolicy = .ephemeral,
    externalLinks: ExternalLinkHandling = .systemBrowser,
    isInspectable: Bool = false
  ) {
    self.returnURL = returnURL
    self.microphone = microphone
    self.websiteData = websiteData
    self.externalLinks = externalLinks
    self.isInspectable = isInspectable
  }
}
