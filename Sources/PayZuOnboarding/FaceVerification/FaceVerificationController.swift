import Foundation

/// O estado de uma verificação facial na tela: `present()` busca a sessão no seu backend e abre; os eventos movem
/// `state`; ir para segundo plano encerra imediatamente com `.closed(.canceled)`; `dismiss()` limpa.
@MainActor
public final class FaceVerificationController: ObservableObject {
  @Published public private(set) var state: FaceVerificationState = .idle
  @Published public private(set) var session: FaceVerificationSession?
  @Published public private(set) var lastEvent: FaceVerificationEvent?
  public var onEvent: ((FaceVerificationEvent) -> Void)?

  private let fetchSession: @Sendable () async throws -> FaceVerificationSession
  private let notifyBackendCancel: @MainActor (URL) -> Void
  private var generation = 0
  private var hasPageError = false
  private var backgroundCanceledGenerations: Set<Int> = []

  public convenience init(fetchSession: @escaping @Sendable () async throws -> FaceVerificationSession) {
    self.init(
      fetchSession: fetchSession,
      notifyBackendCancel: { FaceVerificationCancelClient.sendBestEffort(for: $0) }
    )
  }

  init(
    fetchSession: @escaping @Sendable () async throws -> FaceVerificationSession,
    notifyBackendCancel: @escaping @MainActor (URL) -> Void
  ) {
    self.fetchSession = fetchSession
    self.notifyBackendCancel = notifyBackendCancel
  }

  /// Busca uma sessão e abre. Uma URL que não é de app vira `.failed(.invalidEmbedURL)` antes de abrir; uma sessão
  /// que chega depois de `dismiss()`, `cancelForBackground()` ou de outro `present()` é descartada.
  public func present() async {
    generation += 1
    let current = generation
    hasPageError = false
    session = nil
    state = .loading
    do {
      let next = try await fetchSession()
      if backgroundCanceledGenerations.remove(current) != nil {
        notifyBackendCancel(next.url)
        return
      }
      _ = try EmbedURL(next.url)
      guard generation == current else { return }
      session = next
      state = .open
    } catch let failure as AccountOpeningError {
      backgroundCanceledGenerations.remove(current)
      fail(.failed(failure), generation: current)
    } catch {
      backgroundCanceledGenerations.remove(current)
      fail(.failed(.sessionFailed(message: String(describing: error))), generation: current)
    }
  }

  private func fail(_ failure: FaceVerificationState, generation current: Int) {
    guard generation == current else { return }
    session = nil
    state = failure
  }

  public func dismiss() {
    generation += 1
    session = nil
    state = .idle
  }

  private var isLive: Bool {
    state == .open
  }

  public func handle(_ event: FaceVerificationEvent) {
    guard isLive else { return }
    lastEvent = event
    if case .error = event.kind { hasPageError = true }
    if case .closed(let reason) = event.kind {
      session = nil
      state = .closed(reason)
    }
    onEvent?(event)
  }

  public func handleReturn(_ hint: ReturnHint) {
    guard isLive else { return }
    session = nil
    state = .returned(hint)
  }

  /// Cancela imediatamente a tentativa aberta ou em carregamento quando o app vai para segundo plano.
  public func cancelForBackground() {
    if state == .loading {
      backgroundCanceledGenerations.insert(generation)
      generation += 1
      session = nil
      let event = FaceVerificationEvent(verificationId: nil, kind: .closed(.canceled))
      lastEvent = event
      state = .closed(.canceled)
      onEvent?(event)
      return
    }
    guard isLive else { return }
    if let url = session?.url, !hasPageError { notifyBackendCancel(url) }
    let event = FaceVerificationEvent(verificationId: session?.verificationId, kind: .closed(.canceled))
    handle(event)
  }
}
