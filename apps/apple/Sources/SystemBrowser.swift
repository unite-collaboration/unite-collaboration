import AuthenticationServices
import OSLog

/// The sign-in window of the system. It shares its cookies with Safari, so most people only have to choose their account.
@MainActor
final class SystemBrowser: NSObject, ASWebAuthenticationPresentationContextProviding {
  private nonisolated static let log = Logger(subsystem: Route.logs, category: "sign-in")
  private var session: ASWebAuthenticationSession?

  /// Returns what the page led back with, or nothing if somebody closed it.
  func open(_ url: URL) async -> URL? {
    session?.cancel()
    return await withCheckedContinuation { continuation in
      let session = ASWebAuthenticationSession(
        url: url, callback: .customScheme(Route.scheme)
      ) { @Sendable answer, error in
        if let error { Self.log.notice("Signing in ended: \(error, privacy: .public)") }
        continuation.resume(returning: answer)
      }
      session.presentationContextProvider = self
      self.session = session
      // It then never calls back.
      if session.start() {
        Self.log.notice("The system asks whether to open the page for signing in")
      } else {
        Self.log.notice("The system does not open the page for signing in")
        continuation.resume(returning: nil)
      }
    }
  }

  func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
    #if os(macOS)
      NSApp.keyWindow ?? NSApp.windows.first ?? ASPresentationAnchor()
    #else
      let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
      let scene = scenes.first { $0.activationState == .foregroundActive } ?? scenes[0]
      return scene.keyWindow ?? ASPresentationAnchor(windowScene: scene)
    #endif
  }
}
