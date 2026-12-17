#if os(iOS)
  import XCTest

  @testable import PayZuOnboarding

  @MainActor
  final class AccountOpeningWebCoordinatorTests: XCTestCase {
    func testErroDeNavegacaoCanceladaDePropositoNaoEFalha() {
      let cancelled = NSError(domain: NSURLErrorDomain, code: NSURLErrorCancelled)
      let interrupted = NSError(
        domain: AccountOpeningWebCoordinator.webKitErrorDomain, code: AccountOpeningWebCoordinator.frameInterruptedCode)
      let offline = NSError(domain: NSURLErrorDomain, code: NSURLErrorNotConnectedToInternet)
      XCTAssertTrue(AccountOpeningWebCoordinator.isDeliberate(cancelled))
      XCTAssertTrue(AccountOpeningWebCoordinator.isDeliberate(interrupted))
      XCTAssertFalse(AccountOpeningWebCoordinator.isDeliberate(offline))
    }
  }
#endif
