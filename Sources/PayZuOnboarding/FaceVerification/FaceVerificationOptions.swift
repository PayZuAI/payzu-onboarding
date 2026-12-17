import Foundation

/// Ajustes da verificação facial no app. O armazenamento da WebView é sempre efêmero para isolar cada tentativa.
public struct FaceVerificationOptions: Sendable {
  /// Sobrescreve a URL de retorno assinada na URL da sessão (`ret`).
  public var returnURL: URL?
  public var microphone: CapturePermission
  public var externalLinks: ExternalLinkHandling
  /// Deixa o Safari inspecionar a WebView (iOS 16.4+). Só em builds de desenvolvimento.
  public var isInspectable: Bool

  public init(
    returnURL: URL? = nil,
    microphone: CapturePermission = .deny,
    externalLinks: ExternalLinkHandling = .systemBrowser,
    isInspectable: Bool = false
  ) {
    self.returnURL = returnURL
    self.microphone = microphone
    self.externalLinks = externalLinks
    self.isInspectable = isInspectable
  }

  var accountOpeningOptions: AccountOpeningOptions {
    AccountOpeningOptions(
      returnURL: returnURL,
      microphone: microphone,
      websiteData: .ephemeral,
      externalLinks: externalLinks,
      isInspectable: isInspectable
    )
  }
}
