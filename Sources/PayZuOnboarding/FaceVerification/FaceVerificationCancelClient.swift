import Foundation
#if os(iOS)
  import UIKit
#endif

enum FaceVerificationCancelClient {
  static let requestTimeout: TimeInterval = 5
  static let embedPrefix = "/embed/"
  static let backgroundTaskName = "PayZuFaceVerificationCancel"

  static func cancelURL(for embedURL: EmbedURL) -> URL? {
    guard let components = URLComponents(url: embedURL.url, resolvingAgainstBaseURL: false) else { return nil }
    guard components.path.hasPrefix(embedPrefix) else { return nil }
    let token = String(components.path.dropFirst(embedPrefix.count))
    guard !token.isEmpty, !token.contains("/") else { return nil }
    guard let encoded = token.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) else { return nil }
    return URL(string: "\(embedURL.origin)/api/journey/face-authentications/\(encoded)/actions/cancel")
  }

  static func request(for embedURL: EmbedURL) -> URLRequest? {
    guard let url = cancelURL(for: embedURL) else { return nil }
    var request = URLRequest(
      url: url,
      cachePolicy: .reloadIgnoringLocalAndRemoteCacheData,
      timeoutInterval: requestTimeout
    )
    request.httpMethod = "POST"
    return request
  }

  @MainActor
  static func sendBestEffort(for url: URL, session: URLSession = .shared) {
    guard let embedURL = try? EmbedURL(url), let request = request(for: embedURL) else { return }
    #if os(iOS)
      let application = UIApplication.shared
      let taskToken = BackgroundTaskToken()
      taskToken.identifier = application.beginBackgroundTask(withName: backgroundTaskName) {
        Task { @MainActor in taskToken.end(on: application) }
      }
      let task = session.dataTask(with: request) { _, _, _ in
        Task { @MainActor in taskToken.end(on: application) }
      }
      task.resume()
    #else
      let task = session.dataTask(with: request) { _, _, _ in }
      task.resume()
    #endif
  }
}

#if os(iOS)
  @MainActor
  private final class BackgroundTaskToken {
    var identifier: UIBackgroundTaskIdentifier = .invalid

    func end(on application: UIApplication) {
      guard identifier != .invalid else { return }
      let current = identifier
      identifier = .invalid
      application.endBackgroundTask(current)
    }
  }
#endif
