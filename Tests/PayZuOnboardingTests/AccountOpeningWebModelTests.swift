import XCTest

@testable import PayZuOnboarding

@MainActor
final class AccountOpeningWebModelTests: XCTestCase {
  private let page = AccountOpeningSession(url: Support.url("https://jornada.test/embed/tok_1?h=app&s=assinatura"))

  private func model(
    _ session: AccountOpeningSession? = nil, declared: Set<String> = [AccountOpeningWebModel.cameraUsageKey]
  ) -> AccountOpeningWebModel {
    AccountOpeningWebModel(session: session ?? page, options: AccountOpeningOptions()) { declared.contains($0) }
  }

  func testEmbedURLQueNaoEDeAppFalhaAntesDeCarregarESemRetry() {
    let invalid = model(AccountOpeningSession(url: Support.url("https://jornada.test/embed/tok_1?o=x&s=1")))
    XCTAssertEqual(invalid.pageState, .failed(.invalidEmbedURL))
    XCTAssertFalse(invalid.canLoad)
    invalid.retry()
    XCTAssertEqual(invalid.pageState, .failed(.invalidEmbedURL))
  }

  func testSemNSCameraUsageDescriptionNaoCarrega() {
    let missing = model(declared: [])
    XCTAssertEqual(missing.pageState, .failed(.cameraUsageDescriptionMissing))
    XCTAssertFalse(missing.canLoad)
    XCTAssertEqual(model().pageState, .loading)
    XCTAssertTrue(model().canLoad)
  }

  func testMicrofoneSoComADeclaracaoDoApp() {
    let camera = CapturePermissionPolicy.MediaType.cameraAndMicrophone
    XCTAssertEqual(model().permissionPolicy.decision(scheme: "https", host: "x", type: camera), .deny)
    let declared = model(declared: [AccountOpeningWebModel.cameraUsageKey, AccountOpeningWebModel.microphoneUsageKey])
    XCTAssertEqual(declared.permissionPolicy.decision(scheme: "https", host: "x", type: camera), .grant)
  }

  func testProcessoDaPaginaCaidoRecarregaUmaVezEDepoisFalha() {
    let current = model()
    var reloads = 0
    current.processTerminated { reloads += 1 }
    XCTAssertEqual(reloads, 1)
    XCTAssertEqual(current.pageState, .loading)
    current.processTerminated { reloads += 1 }
    XCTAssertEqual(reloads, 1)
    XCTAssertEqual(current.pageState, .failed(.processTerminated))
  }

  func testAMensagemVaiParaOHandlerMaisRecente() {
    let current = model()
    var first: [AccountOpeningEvent] = []
    var latest: [AccountOpeningEvent] = []
    current.onEvent = { first.append($0) }
    current.onEvent = { latest.append($0) }
    current.receive(Support.message(["type": "ready"], nonce: current.nonce))
    current.receive(Support.message(["type": "ready"]))
    XCTAssertTrue(first.isEmpty)
    XCTAssertEqual(latest, [AccountOpeningEvent(proposalId: "prop_1", kind: .ready)])
  }
}
