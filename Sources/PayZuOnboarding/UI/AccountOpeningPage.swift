#if os(iOS)
  import SwiftUI

  /// Uma página da jornada: o modelo vive enquanto a sessão for a mesma (a `AccountOpeningView` troca a identidade
  /// quando a sessão muda), e "Tentar novamente" recria só a WebView.
  struct AccountOpeningPage<Loading: View, Failure: View>: View {
    @StateObject private var model: AccountOpeningWebModel
    private let handlers: AccountOpeningHandlers
    private let loading: () -> Loading
    private let failure: (PageFailure, @escaping () -> Void) -> Failure

    init(
      model: @autoclosure @escaping () -> AccountOpeningWebModel,
      handlers: AccountOpeningHandlers,
      loading: @escaping () -> Loading,
      failure: @escaping (PageFailure, @escaping () -> Void) -> Failure
    ) {
      _model = StateObject(wrappedValue: model())
      self.handlers = handlers
      self.loading = loading
      self.failure = failure
    }

    var body: some View {
      ZStack {
        AccountOpeningWebView(model: model, onEvent: handlers.onEvent, onReturn: handlers.onReturn)
          .id(model.attempt)
          .ignoresSafeArea(.keyboard)
        overlay
      }
    }

    @ViewBuilder private var overlay: some View {
      switch model.pageState {
      case .loading: loading()
      case .failed(let reason): failure(reason) { model.retry() }
      case .ready: EmptyView()
      }
    }
  }
#endif
