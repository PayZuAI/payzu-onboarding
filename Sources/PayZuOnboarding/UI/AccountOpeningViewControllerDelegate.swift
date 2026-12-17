#if os(iOS)
  /// Quem ouve a jornada num app UIKit.
  @MainActor
  public protocol AccountOpeningViewControllerDelegate: AnyObject {
    func accountOpening(_ controller: AccountOpeningViewController, didReceive event: AccountOpeningEvent)
    func accountOpening(_ controller: AccountOpeningViewController, didReturnWith hint: ReturnHint)
  }
#endif
