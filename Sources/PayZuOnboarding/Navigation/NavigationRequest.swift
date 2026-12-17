import Foundation

/// Uma navegação que a WebView quer fazer. `isTopFrame` nulo é tratado como quadro principal, o lado seguro.
public struct NavigationRequest: Sendable {
  public let url: URL
  public let isTopFrame: Bool?

  public init(url: URL, isTopFrame: Bool? = nil) {
    self.url = url
    self.isTopFrame = isTopFrame
  }
}
