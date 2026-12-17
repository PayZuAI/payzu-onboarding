import Foundation

@MainActor
final class AccountOpeningWebModel: ObservableObject {
  static let maximumRecoveries = 1
  static let cameraUsageKey = "NSCameraUsageDescription"
  static let microphoneUsageKey = "NSMicrophoneUsageDescription"

  @Published private(set) var pageState: PageState = .loading
  @Published private(set) var attempt = 0

  let session: AccountOpeningSession
  let options: AccountOpeningOptions
  let nonce = Nonce()
  let policy: NavigationPolicy?
  let permissionPolicy: CapturePermissionPolicy
  var onEvent: (AccountOpeningEvent) -> Void = { _ in }
  var onReturn: (ReturnHint) -> Void = { _ in }
  private var recoveries = 0

  /// `declares` diz se o `Info.plist` do app tem a chave; o padrão lê o `Bundle.main`.
  init(
    session: AccountOpeningSession,
    options: AccountOpeningOptions,
    declares: (String) -> Bool = { Bundle.main.object(forInfoDictionaryKey: $0) != nil }
  ) {
    self.session = session
    self.options = options
    permissionPolicy = CapturePermissionPolicy(
      microphone: options.microphone,
      microphoneUsageDeclared: declares(Self.microphoneUsageKey),
      allowsInsecureLocalhost: options.isInspectable
    )
    policy = (try? EmbedURL(session.url)).map { NavigationPolicy(embedURL: $0, returnURL: options.returnURL) }
    if policy == nil {
      pageState = .failed(.invalidEmbedURL)
    } else if !declares(Self.cameraUsageKey) {
      pageState = .failed(.cameraUsageDescriptionMissing)
    }
  }

  var canLoad: Bool {
    switch pageState {
    case .failed(.invalidEmbedURL), .failed(.cameraUsageDescriptionMissing): return false
    case .loading, .ready, .failed: return policy != nil
    }
  }

  func retry() {
    guard canLoad else { return }
    recoveries = 0
    pageState = .loading
    attempt += 1
  }

  func pageFinished() {
    if pageState == .loading { pageState = .ready }
  }

  func pageFailed(_ failure: PageFailure) {
    pageState = .failed(failure)
  }

  func processTerminated(reload: () -> Void) {
    guard recoveries < Self.maximumRecoveries else {
      pageState = .failed(.processTerminated)
      return
    }
    recoveries += 1
    pageState = .loading
    reload()
  }

  func receive(_ raw: String) {
    guard let event = BridgeMessageParser.parse(raw, nonce: nonce) else { return }
    onEvent(event)
  }

  func returned(_ hint: ReturnHint) {
    onReturn(hint)
  }
}
