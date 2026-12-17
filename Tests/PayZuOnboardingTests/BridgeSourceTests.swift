import XCTest

@testable import PayZuOnboarding

final class BridgeSourceTests: XCTestCase {
  private let journey = "https://abertura.example"

  func testSoOQuadroPrincipalDaOrigemDaJornadaFala() {
    XCTAssertTrue(BridgeSource.isJourney(isMainFrame: true, origin: journey, journeyOrigin: journey))
    XCTAssertFalse(BridgeSource.isJourney(isMainFrame: false, origin: journey, journeyOrigin: journey))
    XCTAssertFalse(BridgeSource.isJourney(isMainFrame: true, origin: "https://captura.example", journeyOrigin: journey))
    XCTAssertFalse(BridgeSource.isJourney(isMainFrame: true, origin: journey, journeyOrigin: nil))
  }

  func testPortaPadraoECaixaNaoMudamAOrigem() {
    XCTAssertEqual(EmbedURL.origin(scheme: "HTTPS", host: "Abertura.Example", port: 443), journey)
    XCTAssertEqual(EmbedURL.origin(scheme: "https", host: "abertura.example", port: nil), journey)
    XCTAssertEqual(EmbedURL.origin(scheme: "https", host: "abertura.example", port: 8443), "\(journey):8443")
    let embed = try? EmbedURL(Support.url("https://abertura.example:443/embed/tok?h=app&s=x"))
    XCTAssertEqual(embed?.origin, journey)
  }
}
