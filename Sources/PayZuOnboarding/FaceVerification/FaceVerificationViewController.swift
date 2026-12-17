#if os(iOS)
  import SwiftUI
  import UIKit

  /// A verificação facial num app UIKit: apresente este controlador em tela cheia e ouça o `delegate`.
  @MainActor
  public final class FaceVerificationViewController: UIViewController {
    public weak var delegate: (any FaceVerificationViewControllerDelegate)?

    private let session: FaceVerificationSession
    private let options: FaceVerificationOptions

    public init(session: FaceVerificationSession, options: FaceVerificationOptions = FaceVerificationOptions()) {
      self.session = session
      self.options = options
      super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
      nil
    }

    override public func viewDidLoad() {
      super.viewDidLoad()
      let root = FaceVerificationView(
        session: session,
        options: options,
        onEvent: { [weak self] event in self?.forward(event) },
        onReturn: { [weak self] hint in self?.forward(hint) }
      )
      let host = UIHostingController(rootView: root)
      addChild(host)
      host.view.translatesAutoresizingMaskIntoConstraints = false
      view.addSubview(host.view)
      NSLayoutConstraint.activate([
        host.view.topAnchor.constraint(equalTo: view.topAnchor),
        host.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        host.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
        host.view.trailingAnchor.constraint(equalTo: view.trailingAnchor)
      ])
      host.didMove(toParent: self)
    }

    private func forward(_ event: FaceVerificationEvent) {
      delegate?.faceVerification(self, didReceive: event)
    }

    private func forward(_ hint: ReturnHint) {
      delegate?.faceVerification(self, didReturnWith: hint)
    }
  }
#endif
