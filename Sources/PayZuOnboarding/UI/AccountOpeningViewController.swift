#if os(iOS)
  import SwiftUI
  import UIKit

  /// A jornada num app UIKit: apresente este controlador em tela cheia e ouça o `delegate`.
  @MainActor
  public final class AccountOpeningViewController: UIViewController {
    public weak var delegate: (any AccountOpeningViewControllerDelegate)?

    private let session: AccountOpeningSession
    private let options: AccountOpeningOptions

    public init(session: AccountOpeningSession, options: AccountOpeningOptions = AccountOpeningOptions()) {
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
      let root = AccountOpeningView(
        session: session, options: options,
        onEvent: { [weak self] event in self?.forward(event) },
        onReturn: { [weak self] hint in self?.forward(hint) })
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

    private func forward(_ event: AccountOpeningEvent) {
      delegate?.accountOpening(self, didReceive: event)
    }

    private func forward(_ hint: ReturnHint) {
      delegate?.accountOpening(self, didReturnWith: hint)
    }
  }
#endif
