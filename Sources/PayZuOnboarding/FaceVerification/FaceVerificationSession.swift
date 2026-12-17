import Foundation

/// Uma sessão de verificação facial: a URL embutida assinada recebida do seu backend.
public struct FaceVerificationSession: Hashable, Sendable {
  public let url: URL
  public let verificationId: String?

  public init(url: URL, verificationId: String? = nil) {
    self.url = url
    self.verificationId = verificationId
  }
}
