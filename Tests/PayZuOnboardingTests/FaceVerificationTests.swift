import XCTest
@testable import PayZuOnboarding

@MainActor
final class FaceVerificationTests: XCTestCase {
  func testOpcoesSempreImpemArmazenamentoEfemero() {
    let options = FaceVerificationOptions(
      returnURL: Support.url("myapp://retorno"),
      microphone: .automatic,
      isInspectable: true
    )
    let mapped = options.accountOpeningOptions
    XCTAssertEqual(mapped.websiteData, .ephemeral)
    XCTAssertEqual(mapped.returnURL, Support.url("myapp://retorno"))
    XCTAssertEqual(mapped.microphone, .automatic)
    XCTAssertTrue(mapped.isInspectable)
  }

  func testCancelClientDerivaEndpointDeCancelamentoDaEmbedURL() throws {
    let embedURL = try EmbedURL(Support.embed)
    let request = FaceVerificationCancelClient.request(for: embedURL)
    XCTAssertEqual(request?.httpMethod, "POST")
    XCTAssertEqual(
      request?.url?.absoluteString,
      "https://abertura.example/api/journey/face-authentications/tok_1/actions/cancel"
    )
    XCTAssertEqual(request?.cachePolicy, .reloadIgnoringLocalAndRemoteCacheData)

    let nested = Support.url("https://abertura.example/embed/tok/extra?h=app&s=assinatura")
    XCTAssertThrowsError(try EmbedURL(nested))
  }

  func testPonteReconheceClosedCanceledECompleted() {
    let canceled = BridgeMessageParser.parse(
      Support.message(["type": "closed", "proposalId": NSNull(), "reason": "canceled"]),
      nonce: Support.nonce
    )
    XCTAssertNil(canceled?.proposalId)
    XCTAssertEqual(canceled?.kind, .closed(.canceled))
    let completed = BridgeMessageParser.parse(
      Support.message(["type": "closed", "proposalId": NSNull(), "reason": "completed"]),
      nonce: Support.nonce
    )
    XCTAssertNil(completed?.proposalId)
    XCTAssertEqual(completed?.kind, .closed(.completed))
  }

  func testConversaoDeEventosFiltraApenasOsDaVerificacaoFacial() {
    let ready = FaceVerificationEvent.from(
      AccountOpeningEvent(proposalId: nil, kind: .ready),
      verificationId: "face_1"
    )
    XCTAssertEqual(ready, FaceVerificationEvent(verificationId: "face_1", kind: .ready))

    let closed = FaceVerificationEvent.from(
      AccountOpeningEvent(proposalId: nil, kind: .closed(.completed)),
      verificationId: "face_1"
    )
    XCTAssertEqual(closed, FaceVerificationEvent(verificationId: "face_1", kind: .closed(.completed)))

    let link = FaceVerificationEvent.from(
      AccountOpeningEvent(proposalId: nil, kind: .externalLink(Support.url("https://ajuda.example"))),
      verificationId: "face_1"
    )
    XCTAssertEqual(
      link,
      FaceVerificationEvent(verificationId: "face_1", kind: .externalLink(Support.url("https://ajuda.example")))
    )

    let failure = FaceVerificationEvent.from(
      AccountOpeningEvent(proposalId: nil, kind: .error(code: "face_authentication_expired")),
      verificationId: "face_1"
    )
    XCTAssertEqual(
      failure,
      FaceVerificationEvent(verificationId: "face_1", kind: .error(code: "face_authentication_expired"))
    )

    XCTAssertNil(
      FaceVerificationEvent.from(AccountOpeningEvent(proposalId: "p", kind: .submitted), verificationId: "face_1")
    )
    XCTAssertNil(
      FaceVerificationEvent.from(
        AccountOpeningEvent(proposalId: "p", kind: .decided(.approved)),
        verificationId: "face_1"
      )
    )
  }

  func testWillResignActiveNaoCancelaEDidEnterBackgroundCancelaAntesDeDesmontar() {
    var steps: [String] = []
    var heard: [FaceVerificationEvent] = []
    let lifecycle = FaceVerificationLifecycle(
      verificationId: "face_1",
      notifyBackendCancel: { steps.append("cancel") }
    )
    lifecycle.registerTeardown { steps.append("teardown") }

    lifecycle.receive(AccountOpeningEvent(proposalId: nil, kind: .ready)) { heard.append($0) }
    lifecycle.handleNotification(FaceVerificationLifecycle.resignActiveNotification) { heard.append($0) }

    XCTAssertFalse(lifecycle.isClosed)
    XCTAssertEqual(steps, [])
    XCTAssertEqual(heard, [FaceVerificationEvent(verificationId: "face_1", kind: .ready)])

    lifecycle.handleNotification(FaceVerificationLifecycle.backgroundNotification) {
      steps.append("event")
      heard.append($0)
    }
    lifecycle.handleNotification(FaceVerificationLifecycle.backgroundNotification) {
      steps.append("event_dup")
      heard.append($0)
    }
    lifecycle.receive(AccountOpeningEvent(proposalId: nil, kind: .closed(.completed))) { heard.append($0) }

    XCTAssertTrue(lifecycle.isClosed)
    XCTAssertEqual(steps, ["cancel", "teardown", "event"])
    XCTAssertEqual(
      heard,
      [
        FaceVerificationEvent(verificationId: "face_1", kind: .ready),
        FaceVerificationEvent(verificationId: "face_1", kind: .closed(.canceled))
      ]
    )
  }

  func testSegundoPlanoDepoisDeErroDaPaginaFechaSemCancelar() {
    var steps: [String] = []
    let lifecycle = FaceVerificationLifecycle(
      verificationId: "face_1",
      notifyBackendCancel: { steps.append("cancel") }
    )
    lifecycle.registerTeardown { steps.append("teardown") }

    lifecycle.receive(AccountOpeningEvent(proposalId: nil, kind: .error(code: "unavailable"))) { _ in }
    lifecycle.handleNotification(FaceVerificationLifecycle.backgroundNotification) { _ in steps.append("event") }

    XCTAssertTrue(lifecycle.isClosed)
    XCTAssertEqual(steps, ["teardown", "event"])
  }

  func testLifecycleDesmontaWebViewNoClosedCompletedEIgnoraBackgroundDepois() {
    var cancelCalls = 0
    var tornDown = 0
    var heard: [FaceVerificationEvent] = []
    let lifecycle = FaceVerificationLifecycle(
      verificationId: "face_1",
      notifyBackendCancel: { cancelCalls += 1 }
    )
    lifecycle.registerTeardown { tornDown += 1 }

    lifecycle.receive(AccountOpeningEvent(proposalId: nil, kind: .closed(.completed))) { heard.append($0) }
    lifecycle.handleNotification(FaceVerificationLifecycle.backgroundNotification) { heard.append($0) }

    XCTAssertTrue(lifecycle.isClosed)
    XCTAssertEqual(cancelCalls, 0)
    XCTAssertEqual(tornDown, 1)
    XCTAssertEqual(heard, [FaceVerificationEvent(verificationId: "face_1", kind: .closed(.completed))])
  }
}
