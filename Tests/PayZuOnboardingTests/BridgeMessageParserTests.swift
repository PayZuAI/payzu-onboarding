import XCTest
@testable import PayZuOnboarding

final class BridgeMessageParserTests: XCTestCase {
  private func parse(_ raw: String) -> AccountOpeningEvent? {
    BridgeMessageParser.parse(raw, nonce: Support.nonce)
  }

  func testAceitaSoAMensagemComONonceDestaWebView() {
    let event = parse(Support.message(["type": "submitted"]))
    XCTAssertEqual(event, AccountOpeningEvent(proposalId: "prop_1", kind: .submitted))
    XCTAssertNil(parse(Support.message(["type": "submitted"], nonce: Support.otherNonce)))
    XCTAssertNil(parse(Support.message(["type": "submitted", "nonce": NSNull()])))
  }

  func testIgnoraEnvelopeVersaoOuTipoQueNaoEDaJornada() {
    for raw in [
      Support.message(["type": "submitted", "source": "outro"]),
      Support.message(["type": "submitted", "version": 2]),
      Support.message(["type": "height", "value": 10]),
      "não é json",
      "",
      String(repeating: "x", count: BridgeMessageParser.maximumLength + 1)
    ] {
      XCTAssertNil(parse(raw), raw.prefix(40).description)
    }
  }

  func testLeOsCamposDeCadaTipoEExigeOsObrigatorios() {
    let stepFields: [String: Any] = [
      "type": "step", "step": "DOCS", "stepType": "DOCUMENTS", "position": 3, "total": 6, "viewport": "full"
    ]
    let expected = StepInfo(step: "DOCS", stepType: "DOCUMENTS", position: 3, total: 6, viewport: .full)
    XCTAssertEqual(parse(Support.message(stepFields))?.kind, .step(expected))
    XCTAssertNil(parse(Support.message(["type": "step", "step": "DOCS"])))
    XCTAssertEqual(parse(Support.message(["type": "decided", "status": "APPROVED"]))?.kind, .decided(.approved))
    XCTAssertEqual(parse(Support.message(["type": "closed", "reason": "expired"]))?.kind, .closed(.expired))
    let link = parse(Support.message(["type": "external-link", "url": "https://ajuda.example/x"]))
    XCTAssertEqual(link?.kind, .externalLink(Support.url("https://ajuda.example/x")))
    let error = parse(Support.message(["type": "error", "code": "journey_token_invalid"]))
    XCTAssertEqual(error?.kind, .error(code: "journey_token_invalid"))
    XCTAssertNil(parse(Support.message(["type": "error"])))
  }

  func testValorNovoDeViewportOuDecisaoChegaComoRawValue() {
    let event = parse(Support.message(["type": "closed", "reason": "novo"]))
    XCTAssertEqual(event?.kind, .closed(ClosedReason(rawValue: "novo")))
  }

  func testBooleanoNaoValeComoNumero() {
    XCTAssertNil(parse(Support.message(["type": "ready", "version": true])))
    let fields: [String: Any] = [
      "type": "step", "step": "A", "stepType": "INFO", "position": true, "total": 2, "viewport": "content"
    ]
    XCTAssertNil(parse(Support.message(fields)))
  }

  func testProposalIdAusenteViraNil() {
    let raw = #"{"source":"payzu-onboarding","version":1,"nonce":"\#(Support.nonce.value)","type":"ready"}"#
    XCTAssertEqual(parse(raw), AccountOpeningEvent(proposalId: nil, kind: .ready))
    XCTAssertEqual(parse(Support.message(["type": "ready", "proposalId": ""]))?.proposalId, nil)
  }
}
