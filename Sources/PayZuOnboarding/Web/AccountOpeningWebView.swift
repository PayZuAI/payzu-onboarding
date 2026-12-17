#if os(iOS)
  import SwiftUI
  import WebKit

  struct AccountOpeningWebView: UIViewRepresentable {
    let model: AccountOpeningWebModel
    let onEvent: (AccountOpeningEvent) -> Void
    let onReturn: (ReturnHint) -> Void
    var registerTeardown: ((@escaping @MainActor () -> Void) -> Void)?

    func makeCoordinator() -> AccountOpeningWebCoordinator {
      AccountOpeningWebCoordinator(model: model)
    }

    func makeUIView(context: Context) -> WKWebView {
      updateHandlers()
      let webView = WebViewFactory.make(model: model, coordinator: context.coordinator)
      registerTeardown? { [weak webView] in
        guard let webView else { return }
        Self.tearDown(webView)
        webView.loadHTMLString("", baseURL: nil)
      }
      if model.canLoad { webView.load(URLRequest(url: model.session.url)) }
      return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
      updateHandlers()
    }

    private func updateHandlers() {
      model.onEvent = onEvent
      model.onReturn = onReturn
    }

    static func dismantleUIView(_ webView: WKWebView, coordinator: AccountOpeningWebCoordinator) {
      tearDown(webView)
    }

    @MainActor
    private static func tearDown(_ webView: WKWebView) {
      webView.stopLoading()
      webView.navigationDelegate = nil
      webView.uiDelegate = nil
      webView.configuration.userContentController.removeScriptMessageHandler(forName: InjectedScript.handlerName)
    }
  }
#endif
