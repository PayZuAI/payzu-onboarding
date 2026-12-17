#if os(iOS)
  import WebKit

  @MainActor
  enum WebViewFactory {
    static func make(model: AccountOpeningWebModel, coordinator: AccountOpeningWebCoordinator) -> WKWebView {
      let configuration = WKWebViewConfiguration()
      configuration.allowsInlineMediaPlayback = true
      configuration.mediaTypesRequiringUserActionForPlayback = []
      configuration.websiteDataStore = model.options.websiteData == .ephemeral ? .nonPersistent() : .default()
      configuration.defaultWebpagePreferences.allowsContentJavaScript = true
      configuration.preferences.javaScriptCanOpenWindowsAutomatically = false
      configuration.applicationNameForUserAgent = "PayZuOnboarding/\(PayZuOnboardingVersion.current)"
      let script = WKUserScript(
        source: InjectedScript.source(nonce: model.nonce), injectionTime: .atDocumentStart, forMainFrameOnly: true)
      configuration.userContentController.addUserScript(script)
      configuration.userContentController.add(
        WeakScriptMessageHandler(target: coordinator), name: InjectedScript.handlerName)
      let webView = WKWebView(frame: .zero, configuration: configuration)
      webView.navigationDelegate = coordinator
      webView.uiDelegate = coordinator
      webView.allowsBackForwardNavigationGestures = false
      webView.allowsLinkPreview = false
      webView.scrollView.contentInsetAdjustmentBehavior = .never
      if #available(iOS 16.4, *) { webView.isInspectable = model.options.isInspectable }
      return webView
    }
  }
#endif
