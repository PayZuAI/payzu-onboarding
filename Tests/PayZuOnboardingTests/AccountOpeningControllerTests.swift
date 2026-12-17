import XCTest
@testable import PayZuOnboarding

@MainActor
final class AccountOpeningControllerTests: XCTestCase {
  private let session = AccountOpeningSession(url: Support.embed, proposalId: "prop_1")

  func testPresentBuscaASessaoEAbreEOsEventosMovemOEstado() async {
    let controller = AccountOpeningController(fetchSession: { [session] in session })
    XCTAssertEqual(controller.state, .idle)
    await controller.present()
    XCTAssertEqual(controller.state, .open)
    XCTAssertEqual(controller.session, session)
    var heard: [AccountOpeningEvent] = []
    controller.onEvent = { heard.append($0) }
    controller.handle(AccountOpeningEvent(proposalId: "prop_1", kind: .submitted))
    XCTAssertEqual(controller.state, .submitted(proposalId: "prop_1"))
    controller.handle(AccountOpeningEvent(proposalId: "prop_1", kind: .closed(.expired)))
    XCTAssertEqual(controller.state, .closed(.expired))
    XCTAssertEqual(heard.count, 2)
    XCTAssertEqual(controller.lastEvent?.kind, .closed(.expired))
  }

  func testFalhaAoBuscarASessaoViraFailed() async {
    struct Down: Error {}
    let controller = AccountOpeningController(fetchSession: { throw Down() })
    await controller.present()
    guard case .failed(.sessionFailed) = controller.state else {
      return XCTFail("esperava failed, veio \(controller.state)")
    }
  }

  func testEmbedUrlQueNaoEDeAppViraFalhaSemAbrir() async {
    let page = AccountOpeningSession(url: Support.url("https://abertura.example/embed/tok?o=x&s=1"))
    let controller = AccountOpeningController(fetchSession: { page })
    await controller.present()
    guard case .failed(.invalidEmbedURL) = controller.state else {
      return XCTFail("esperava invalidEmbedURL, veio \(controller.state)")
    }
    XCTAssertNil(controller.session)
  }

  func testFalhaNaAberturaSeguinteLimpaASessaoAnterior() async {
    let sessions = [session, AccountOpeningSession(url: Support.url("https://abertura.example/embed/tok?o=x&s=1"))]
    let counter = Counter()
    let controller = AccountOpeningController(fetchSession: { sessions[await counter.next()] })
    await controller.present()
    XCTAssertEqual(controller.session, session)
    await controller.present()
    XCTAssertNil(controller.session)
    guard case .failed(.invalidEmbedURL) = controller.state else {
      return XCTFail("esperava invalidEmbedURL, veio \(controller.state)")
    }
  }

  func testErroAoBuscarASessaoSeguinteLimpaASessaoAnterior() async {
    struct Down: Error {}
    let counter = Counter()
    let controller = AccountOpeningController(fetchSession: { [session] in
      if await counter.next() == 0 { return session }
      throw Down()
    })
    await controller.present()
    XCTAssertEqual(controller.session, session)
    await controller.present()
    XCTAssertNil(controller.session)
    guard case .failed(.sessionFailed) = controller.state else {
      return XCTFail("esperava sessionFailed, veio \(controller.state)")
    }
  }

  func testErroDoProprioSdkChegaComOTipoOriginal() async {
    let controller = AccountOpeningController(fetchSession: { throw AccountOpeningError.cameraUsageDescriptionMissing })
    await controller.present()
    XCTAssertEqual(controller.state, .failed(.cameraUsageDescriptionMissing))
  }

  func testSessaoQueChegaDepoisDoDismissEDescartada() async {
    let gate = AsyncGate()
    let controller = AccountOpeningController(fetchSession: { [session] in
      await gate.wait()
      return session
    })
    let presenting = Task { await controller.present() }
    while controller.state != .loading { await Task.yield() }
    controller.dismiss()
    await gate.open()
    await presenting.value
    XCTAssertEqual(controller.state, .idle)
    XCTAssertNil(controller.session)
  }

  func testEventoDaPaginaAntigaDepoisDoDismissEIgnorado() async {
    let controller = AccountOpeningController(fetchSession: { [session] in session })
    await controller.present()
    controller.dismiss()
    controller.handle(AccountOpeningEvent(proposalId: "prop_1", kind: .submitted))
    controller.handleReturn(ReturnHint(proposalId: "prop_1", status: "IN_ANALYSIS"))
    XCTAssertEqual(controller.state, .idle)
    XCTAssertNil(controller.lastEvent)
  }

  func testVoltarAoAppViraReturned() async {
    let controller = AccountOpeningController(fetchSession: { [session] in session })
    await controller.present()
    controller.handleReturn(ReturnHint(proposalId: "prop_1", status: "IN_ANALYSIS"))
    XCTAssertEqual(controller.state, .returned(ReturnHint(proposalId: "prop_1", status: "IN_ANALYSIS")))
  }
}

actor Counter {
  private var value = -1

  func next() -> Int {
    value += 1
    return value
  }
}

actor AsyncGate {
  private var opened = false
  private var waiters: [CheckedContinuation<Void, Never>] = []

  func wait() async {
    if opened { return }
    await withCheckedContinuation { waiters.append($0) }
  }

  func open() {
    opened = true
    for waiter in waiters { waiter.resume() }
    waiters.removeAll()
  }
}
