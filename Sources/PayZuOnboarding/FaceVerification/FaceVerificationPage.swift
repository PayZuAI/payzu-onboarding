#if os(iOS)
  import SwiftUI
  import UIKit

  struct FaceVerificationPage<Loading: View, Failure: View>: View {
    @StateObject private var model: AccountOpeningWebModel
    @StateObject private var lifecycle: FaceVerificationLifecycle
    private let handlers: FaceVerificationHandlers
    private let loading: () -> Loading
    private let failure: (PageFailure, @escaping () -> Void) -> Failure

    init(
      model: @autoclosure @escaping () -> AccountOpeningWebModel,
      lifecycle: @autoclosure @escaping () -> FaceVerificationLifecycle,
      handlers: FaceVerificationHandlers,
      loading: @escaping () -> Loading,
      failure: @escaping (PageFailure, @escaping () -> Void) -> Failure
    ) {
      _model = StateObject(wrappedValue: model())
      _lifecycle = StateObject(wrappedValue: lifecycle())
      self.handlers = handlers
      self.loading = loading
      self.failure = failure
    }

    var body: some View {
      ZStack {
        if !lifecycle.isClosed {
          AccountOpeningWebView(
            model: model,
            onEvent: { lifecycle.receive($0, emit: handlers.onEvent) },
            onReturn: { lifecycle.receiveReturn($0, emit: handlers.onReturn) },
            registerTeardown: { lifecycle.registerTeardown($0) }
          )
          .id(model.attempt)
          .ignoresSafeArea(.keyboard)
          overlay
        }
      }
      .onReceive(NotificationCenter.default.publisher(for: FaceVerificationLifecycle.backgroundNotification)) { note in
        lifecycle.handleNotification(note.name, emit: handlers.onEvent)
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
