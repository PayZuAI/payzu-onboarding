#if os(iOS)
  import SwiftUI

  /// A verificação facial dentro do app em tela cheia. O armazenamento da WebView é sempre efêmero e a ida do app para
  /// segundo plano encerra a captura imediatamente com `.closed(.canceled)` sem interromper alertas transitórios do
  /// sistema como a permissão de câmera.
  public struct FaceVerificationView<Loading: View, Failure: View>: View {
    private let session: FaceVerificationSession
    private let options: FaceVerificationOptions
    private let handlers: FaceVerificationHandlers
    private let loading: () -> Loading
    private let failure: (PageFailure, @escaping () -> Void) -> Failure

    public init(
      session: FaceVerificationSession,
      options: FaceVerificationOptions = FaceVerificationOptions(),
      onEvent: @escaping (FaceVerificationEvent) -> Void,
      onReturn: @escaping (ReturnHint) -> Void = { _ in },
      @ViewBuilder loading: @escaping () -> Loading,
      @ViewBuilder failure: @escaping (PageFailure, @escaping () -> Void) -> Failure
    ) {
      self.session = session
      self.options = options
      handlers = FaceVerificationHandlers(onEvent: onEvent, onReturn: onReturn)
      self.loading = loading
      self.failure = failure
    }

    public var body: some View {
      FaceVerificationPage(
        model: AccountOpeningWebModel(
          session: AccountOpeningSession(url: session.url, proposalId: session.verificationId),
          options: options.accountOpeningOptions
        ),
        lifecycle: FaceVerificationLifecycle(
          verificationId: session.verificationId,
          notifyBackendCancel: { FaceVerificationCancelClient.sendBestEffort(for: session.url) }
        ),
        handlers: handlers,
        loading: loading,
        failure: failure
      )
      .id(session)
    }
  }

  extension FaceVerificationView where Loading == AccountOpeningLoadingView, Failure == AccountOpeningFailureView {
    public init(
      session: FaceVerificationSession,
      options: FaceVerificationOptions = FaceVerificationOptions(),
      onEvent: @escaping (FaceVerificationEvent) -> Void,
      onReturn: @escaping (ReturnHint) -> Void = { _ in }
    ) {
      self.init(
        session: session,
        options: options,
        onEvent: onEvent,
        onReturn: onReturn,
        loading: { AccountOpeningLoadingView() },
        failure: { reason, retry in AccountOpeningFailureView(failure: reason, retry: retry) }
      )
    }
  }
#endif
