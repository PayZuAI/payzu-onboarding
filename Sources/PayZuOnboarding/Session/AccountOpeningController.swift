import Foundation

/// O estado de uma jornada na tela, como uma folha de pagamento: `present()` busca a sessão no seu backend e
/// abre; os eventos movem `state`; `dismiss()` fecha. O desfecho da proposta chega ao backend por callback.
@MainActor
public final class AccountOpeningController: ObservableObject {
  @Published public private(set) var state: AccountOpeningState = .idle
  @Published public private(set) var session: AccountOpeningSession?
  @Published public private(set) var lastEvent: AccountOpeningEvent?
  public var onEvent: ((AccountOpeningEvent) -> Void)?

  private let fetchSession: @Sendable () async throws -> AccountOpeningSession
  private var generation = 0

  public init(fetchSession: @escaping @Sendable () async throws -> AccountOpeningSession) {
    self.fetchSession = fetchSession
  }

  /// Busca uma sessão e abre. A `embedUrl` que não é de app vira `.failed(.invalidEmbedURL)` antes de abrir; uma sessão
  /// que chega depois de `dismiss()` ou de outro `present()` é descartada.
  public func present() async {
    generation += 1
    let current = generation
    state = .loading
    do {
      let next = try await fetchSession()
      _ = try EmbedURL(next.url)
      guard generation == current else { return }
      session = next
      state = .open
    } catch let failure as AccountOpeningError {
      fail(.failed(failure), generation: current)
    } catch {
      fail(.failed(.sessionFailed(message: String(describing: error))), generation: current)
    }
  }

  /// Uma abertura que falha não deixa a sessão anterior publicada.
  private func fail(_ failure: AccountOpeningState, generation current: Int) {
    guard generation == current else { return }
    session = nil
    state = failure
  }

  public func dismiss() {
    generation += 1
    session = nil
    state = .idle
  }

  /// A página na tela é a desta sessão: depois de `dismiss()` ou durante outro `present()`, o que a antiga diz é
  /// ignorado.
  private var isLive: Bool {
    switch state {
    case .open, .submitted, .decided, .closed: return true
    case .idle, .loading, .failed, .returned: return false
    }
  }

  public func handle(_ event: AccountOpeningEvent) {
    guard isLive else { return }
    lastEvent = event
    switch event.kind {
    case .submitted: state = .submitted(proposalId: event.proposalId)
    case .decided(let status): state = .decided(status, proposalId: event.proposalId)
    case .closed(let reason): state = .closed(reason)
    case .ready, .step, .sessionRequired, .externalLink, .error: break
    }
    onEvent?(event)
  }

  public func handleReturn(_ hint: ReturnHint) {
    guard isLive else { return }
    state = .returned(hint)
  }
}
