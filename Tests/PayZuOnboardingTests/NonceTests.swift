import XCTest
@testable import PayZuOnboarding

final class NonceTests: XCTestCase {
  func testGera32HexadecimaisDiferentesACadaVez() {
    let first = Nonce()
    let second = Nonce()
    XCTAssertEqual(first.value.count, Nonce.hexLength)
    XCTAssertTrue(first.value.allSatisfy(\.isHexDigit))
    XCTAssertNotEqual(first.value, second.value)
  }

  func testHexInvalidoNaoViraNonce() {
    XCTAssertNil(Nonce(hex: "curto"))
    XCTAssertNil(Nonce(hex: String(repeating: "g", count: Nonce.hexLength)))
    let upper = Nonce(hex: String(repeating: "A", count: Nonce.hexLength))
    XCTAssertEqual(upper?.value, String(repeating: "a", count: Nonce.hexLength))
  }
}
