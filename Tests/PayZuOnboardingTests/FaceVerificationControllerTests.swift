import XCTest
@testable import PayZuOnboarding

@MainActor
final class FaceVerificationControllerTests: XCTestCase {
  private let session = FaceVerificationSession(url: Support.embed, verificationId: "face_1")

  func testControllerAbreConcluiEIgnoraEventosDepoisDoFechamento() async {
    let controller = FaceVerificationController(fetchSession: { [session] in session }, notifyBackendCancel: { _ in })
    XCTAssertEqual(controller.state, .idle)
    await controller.present()
    XCTAssertEqual(controller.state, .open)
    XCTAssertEqual(controller.session, session)

    var heard: [FaceVerificationEvent] = []
    controller.onEvent = { heard.append($0) }

    controller.handle(FaceVerificationEvent(verificationId: "face_1", kind: .ready))
    XCTAssertEqual(controller.state, .open)

    controller.handle(FaceVerificationEvent(verificationId: "face_1", kind: .closed(.completed)))
    XCTAssertEqual(controller.state, .closed(.completed))
    XCTAssertNil(controller.session)

    controller.cancelForBackground()
    XCTAssertEqual(controller.state, .closed(.completed))
    XCTAssertEqual(heard.count, 2)
  }

  func testControllerCancelaEmSegundoPlanoNotificandoBackendUmaUnicaVez() async {
    var notifiedURLs: [URL] = []
    let controller = FaceVerificationController(
      fetchSession: { [session] in session },
      notifyBackendCancel: { notifiedURLs.append($0) }
    )
    var heard: [FaceVerificationEvent] = []
    controller.onEvent = { heard.append($0) }

    await controller.present()
    controller.cancelForBackground()
    controller.cancelForBackground()

    XCTAssertEqual(controller.state, .closed(.canceled))
    XCTAssertNil(controller.session)
    XCTAssertEqual(notifiedURLs, [session.url])
    XCTAssertEqual(heard, [FaceVerificationEvent(verificationId: "face_1", kind: .closed(.canceled))])
  }

  func testControllerValidaEmbedUrlEDescartaSessaoAposDismiss() async {
    let invalid = FaceVerificationSession(url: Support.url("https://abertura.example/embed/tok?o=x&s=1"))
    let rejecting = FaceVerificationController(fetchSession: { invalid }, notifyBackendCancel: { _ in })
    await rejecting.present()
    guard case .failed(.invalidEmbedURL) = rejecting.state else {
      return XCTFail("esperava invalidEmbedURL, veio \(rejecting.state)")
    }
    XCTAssertNil(rejecting.session)

    let gate = AsyncGate()
    let racing = FaceVerificationController(
      fetchSession: { [session] in
        await gate.wait()
        return session
      },
      notifyBackendCancel: { _ in }
    )
    let presenting = Task { await racing.present() }
    while racing.state != .loading { await Task.yield() }
    racing.dismiss()
    await gate.open()
    await presenting.value
    XCTAssertEqual(racing.state, .idle)
    XCTAssertNil(racing.session)
  }

  func testPresentLimpaSessaoAnteriorEnquantoCarrega() async {
    let gate = AsyncGate()
    let second = FaceVerificationSession(url: Support.embed, verificationId: "face_2")
    let counter = Counter()
    let controller = FaceVerificationController(
      fetchSession: { [session, second] in
        if await counter.next() == 0 { return session }
        await gate.wait()
        return second
      },
      notifyBackendCancel: { _ in }
    )

    await controller.present()
    XCTAssertEqual(controller.session, session)

    let reloading = Task { await controller.present() }
    while controller.state != .loading { await Task.yield() }
    XCTAssertNil(controller.session)

    await gate.open()
    await reloading.value
    XCTAssertEqual(controller.state, .open)
    XCTAssertEqual(controller.session, second)
  }

  func testSegundoPlanoDepoisDeErroDaPaginaFechaSemCancelarSoNaquelaSessao() async {
    var notifiedURLs: [URL] = []
    let controller = FaceVerificationController(
      fetchSession: { [session] in session },
      notifyBackendCancel: { notifiedURLs.append($0) }
    )

    await controller.present()
    controller.handle(FaceVerificationEvent(verificationId: "face_1", kind: .error(code: "unavailable")))
    controller.cancelForBackground()
    XCTAssertEqual(controller.state, .closed(.canceled))
    XCTAssertEqual(notifiedURLs, [])

    await controller.present()
    controller.cancelForBackground()
    XCTAssertEqual(notifiedURLs, [session.url])
  }

  func testCancelForBackgroundDuranteLoadingImpedeAberturaECancelaSessaoTardia() async {
    let gate = AsyncGate()
    var notifiedURLs: [URL] = []
    var heard: [FaceVerificationEvent] = []
    let controller = FaceVerificationController(
      fetchSession: { [session] in
        await gate.wait()
        return session
      },
      notifyBackendCancel: { notifiedURLs.append($0) }
    )
    controller.onEvent = { heard.append($0) }

    let presenting = Task { await controller.present() }
    while controller.state != .loading { await Task.yield() }

    controller.cancelForBackground()
    controller.cancelForBackground()
    XCTAssertEqual(controller.state, .closed(.canceled))
    XCTAssertNil(controller.session)
    XCTAssertEqual(heard, [FaceVerificationEvent(verificationId: nil, kind: .closed(.canceled))])

    await gate.open()
    await presenting.value

    XCTAssertEqual(controller.state, .closed(.canceled))
    XCTAssertNil(controller.session)
    XCTAssertEqual(notifiedURLs, [session.url])
  }
}
