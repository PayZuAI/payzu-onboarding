#if os(iOS)
  import UIKit
  import WebKit

  @MainActor
  final class AccountOpeningWebCoordinator: NSObject {
    static let httpErrorFloor = 400
    static let cancelledNavigationCode = NSURLErrorCancelled
    static let webKitErrorDomain = "WebKitErrorDomain"
    /// `WebKitErrorFrameLoadInterruptedByPolicyChange`: a navegação que este delegate cancelou de propósito.
    static let frameInterruptedCode = 102
    static let blockedTopSchemes: Set<String> = ["about", "blob", "data", "javascript"]
    static let externalSchemes: Set<String> = ["http", "https", "mailto", "tel", "sms"]

    let model: AccountOpeningWebModel

    init(model: AccountOpeningWebModel) {
      self.model = model
    }

    func openExternally(_ url: URL) {
      switch model.options.externalLinks {
      case .custom(let open): open(url)
      case .systemBrowser:
        guard let scheme = url.scheme?.lowercased(), Self.externalSchemes.contains(scheme) else { return }
        UIApplication.shared.open(url)
      }
    }

    private func verdict(for action: WKNavigationAction) -> WKNavigationActionPolicy {
      guard let url = action.request.url, let policy = model.policy else { return .cancel }
      let isTopFrame = action.targetFrame?.isMainFrame ?? true
      if isTopFrame, let scheme = url.scheme?.lowercased(), Self.blockedTopSchemes.contains(scheme) { return .cancel }
      switch policy.verdict(for: NavigationRequest(url: url, isTopFrame: isTopFrame)) {
      case .allow: return .allow
      case .returnToApp:
        model.returned(policy.returnHint(of: url))
        return .cancel
      case .external:
        openExternally(url)
        return .cancel
      }
    }
  }

  extension AccountOpeningWebCoordinator: WKScriptMessageHandler {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
      let source = message.frameInfo.securityOrigin
      let origin = EmbedURL.origin(
        scheme: source.protocol, host: source.host, port: source.port == 0 ? nil : source.port)
      let fromJourney = BridgeSource.isJourney(
        isMainFrame: message.frameInfo.isMainFrame, origin: origin, journeyOrigin: model.policy?.journeyOrigin)
      guard fromJourney, let raw = message.body as? String else { return }
      model.receive(raw)
    }
  }

  extension AccountOpeningWebCoordinator: WKNavigationDelegate {
    func webView(
      _ webView: WKWebView, decidePolicyFor action: WKNavigationAction
    ) async -> WKNavigationActionPolicy {
      if #available(iOS 14.5, *), action.shouldPerformDownload { return .cancel }
      return verdict(for: action)
    }

    func webView(
      _ webView: WKWebView, decidePolicyFor response: WKNavigationResponse
    ) async -> WKNavigationResponsePolicy {
      guard response.isForMainFrame, let http = response.response as? HTTPURLResponse,
        http.statusCode >= Self.httpErrorFloor
      else { return .allow }
      model.pageFailed(.httpStatus(http.statusCode))
      return .cancel
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation?) {
      model.pageFinished()
    }

    func webView(
      _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation?, withError error: any Error
    ) {
      failed(with: error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation?, withError error: any Error) {
      failed(with: error)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
      model.processTerminated { webView.reload() }
    }

    private func failed(with error: any Error) {
      let failure = error as NSError
      guard !Self.isDeliberate(failure) else { return }
      model.pageFailed(.network(code: failure.code))
    }

    static func isDeliberate(_ error: NSError) -> Bool {
      (error.domain == NSURLErrorDomain && error.code == Self.cancelledNavigationCode)
        || (error.domain == Self.webKitErrorDomain && error.code == Self.frameInterruptedCode)
    }
  }

  extension AccountOpeningWebCoordinator: WKUIDelegate {
    func webView(
      _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
      for action: WKNavigationAction, windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
      if let url = action.request.url { openExternally(url) }
      return nil
    }

    func webView(
      _ webView: WKWebView, decideMediaCapturePermissionsFor origin: WKSecurityOrigin,
      initiatedBy frame: WKFrameInfo, type: WKMediaCaptureType
    ) async -> WKPermissionDecision {
      let media: CapturePermissionPolicy.MediaType
      switch type {
      case .camera: media = .camera
      case .microphone: media = .microphone
      case .cameraAndMicrophone: media = .cameraAndMicrophone
      @unknown default: return .prompt
      }
      switch model.permissionPolicy.decision(scheme: origin.protocol, host: origin.host, type: media) {
      case .grant: return .grant
      case .deny: return .deny
      case .prompt: return .prompt
      }
    }

    func webView(
      _ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo
    ) async {}

    func webView(
      _ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo
    ) async -> Bool {
      false
    }

    func webView(
      _ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
      initiatedByFrame frame: WKFrameInfo
    ) async -> String? {
      defaultText
    }
  }
#endif
