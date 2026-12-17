#if os(iOS)
  import SwiftUI

  /// A jornada dentro do app. Dê a tela inteira a ela: a captura abre em tela cheia dentro da página. Enquanto a
  /// página carrega, ou quando não carrega, uma camada (a sua ou a padrão) cobre a WebView. Outra `session` abre uma
  /// página nova; `onEvent` e `onReturn` valem sempre na versão mais recente.
  public struct AccountOpeningView<Loading: View, Failure: View>: View {
    private let session: AccountOpeningSession
    private let options: AccountOpeningOptions
    private let handlers: AccountOpeningHandlers
    private let loading: () -> Loading
    private let failure: (PageFailure, @escaping () -> Void) -> Failure

    public init(
      session: AccountOpeningSession,
      options: AccountOpeningOptions = AccountOpeningOptions(),
      onEvent: @escaping (AccountOpeningEvent) -> Void,
      onReturn: @escaping (ReturnHint) -> Void,
      @ViewBuilder loading: @escaping () -> Loading,
      @ViewBuilder failure: @escaping (PageFailure, @escaping () -> Void) -> Failure
    ) {
      self.session = session
      self.options = options
      handlers = AccountOpeningHandlers(onEvent: onEvent, onReturn: onReturn)
      self.loading = loading
      self.failure = failure
    }

    public var body: some View {
      AccountOpeningPage(
        model: AccountOpeningWebModel(session: session, options: options), handlers: handlers,
        loading: loading, failure: failure
      )
      .id(session)
    }
  }

  extension AccountOpeningView where Loading == AccountOpeningLoadingView, Failure == AccountOpeningFailureView {
    public init(
      session: AccountOpeningSession,
      options: AccountOpeningOptions = AccountOpeningOptions(),
      onEvent: @escaping (AccountOpeningEvent) -> Void,
      onReturn: @escaping (ReturnHint) -> Void
    ) {
      self.init(
        session: session, options: options, onEvent: onEvent, onReturn: onReturn,
        loading: { AccountOpeningLoadingView() },
        failure: { reason, retry in AccountOpeningFailureView(failure: reason, retry: retry) })
    }
  }
#endif
