/// Quem pede câmera ou microfone dentro desta WebView é a jornada ou um quadro que ela embutiu (a captura):
/// origem `https` ganha a câmera quando o app tem a permissão; o microfone segue `CapturePermission`.
public struct CapturePermissionPolicy: Sendable {
  public enum Decision: Equatable, Sendable {
    case grant
    case deny
    case prompt
  }

  public enum MediaType: Sendable {
    case camera
    case microphone
    case cameraAndMicrophone
  }

  public let microphone: CapturePermission
  public let microphoneUsageDeclared: Bool
  public let allowsInsecureLocalhost: Bool

  public init(microphone: CapturePermission, microphoneUsageDeclared: Bool, allowsInsecureLocalhost: Bool = false) {
    self.microphone = microphone
    self.microphoneUsageDeclared = microphoneUsageDeclared
    self.allowsInsecureLocalhost = allowsInsecureLocalhost
  }

  public func decision(scheme: String?, host: String?, type: MediaType) -> Decision {
    guard isSecure(scheme: scheme, host: host) else { return .deny }
    switch type {
    case .camera: return .grant
    case .microphone, .cameraAndMicrophone: return microphoneAllowed ? .grant : .deny
    }
  }

  private var microphoneAllowed: Bool {
    switch microphone {
    case .grant: return true
    case .deny: return false
    case .automatic: return microphoneUsageDeclared
    }
  }

  private func isSecure(scheme: String?, host: String?) -> Bool {
    if scheme?.lowercased() == "https" { return true }
    guard allowsInsecureLocalhost, scheme?.lowercased() == "http" else { return false }
    return host == "localhost" || host == "127.0.0.1"
  }
}
