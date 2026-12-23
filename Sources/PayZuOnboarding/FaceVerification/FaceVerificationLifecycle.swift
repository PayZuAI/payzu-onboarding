import Foundation
#if os(iOS)
  import UIKit
#endif

@MainActor
final class FaceVerificationLifecycle: ObservableObject {
  #if os(iOS)
    static let backgroundNotification = UIApplication.didEnterBackgroundNotification
    static let resignActiveNotification = UIApplication.willResignActiveNotification
  #else
    static let backgroundNotification = Notification.Name("PayZuOnboarding.didEnterBackground")
    static let resignActiveNotification = Notification.Name("PayZuOnboarding.willResignActive")
  #endif

  @Published private(set) var isClosed = false
  private let verificationId: String?
  private let notifyBackendCancel: @MainActor () -> Void
  private var tearDownWebView: (() -> Void)?
  private var hasPageError = false

  init(
    verificationId: String?,
    notifyBackendCancel: @escaping @MainActor () -> Void = {}
  ) {
    self.verificationId = verificationId
    self.notifyBackendCancel = notifyBackendCancel
  }

  func registerTeardown(_ action: @escaping @MainActor () -> Void) {
    tearDownWebView = action
  }

  func receive(_ event: AccountOpeningEvent, emit: (FaceVerificationEvent) -> Void) {
    guard !isClosed, let mapped = FaceVerificationEvent.from(event, verificationId: verificationId) else { return }
    if case .error = mapped.kind { hasPageError = true }
    if case .closed = mapped.kind { closeWebView() }
    emit(mapped)
  }

  func receiveReturn(_ hint: ReturnHint, emit: (ReturnHint) -> Void) {
    guard !isClosed else { return }
    closeWebView()
    emit(hint)
  }

  func handleNotification(_ name: Notification.Name, emit: (FaceVerificationEvent) -> Void) {
    guard name == Self.backgroundNotification else { return }
    cancelForBackground(emit: emit)
  }

  func cancelForBackground(emit: (FaceVerificationEvent) -> Void) {
    guard !isClosed else { return }
    if !hasPageError { notifyBackendCancel() }
    closeWebView()
    emit(FaceVerificationEvent(verificationId: verificationId, kind: .closed(.canceled)))
  }

  private func closeWebView() {
    isClosed = true
    let action = tearDownWebView
    tearDownWebView = nil
    action?()
  }
}
