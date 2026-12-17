#if os(iOS)
  /// Quem ouve a verificação facial num app UIKit.
  @MainActor
  public protocol FaceVerificationViewControllerDelegate: AnyObject {
    func faceVerification(_ controller: FaceVerificationViewController, didReceive event: FaceVerificationEvent)
    func faceVerification(_ controller: FaceVerificationViewController, didReturnWith hint: ReturnHint)
  }

  extension FaceVerificationViewControllerDelegate {
    public func faceVerification(_ controller: FaceVerificationViewController, didReturnWith hint: ReturnHint) {}
  }
#endif
