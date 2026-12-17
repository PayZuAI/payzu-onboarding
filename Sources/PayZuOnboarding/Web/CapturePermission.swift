/// Microfone na captura: concedido só quando o app declarou `NSMicrophoneUsageDescription` (`automatic`),
/// sempre (`grant`) ou nunca (`deny`). A câmera é sempre concedida à página.
public enum CapturePermission: Sendable {
  case automatic
  case grant
  case deny
}
