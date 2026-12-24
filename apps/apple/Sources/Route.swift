import Foundation

/// What to do with an address that a page wants to go to.
enum Route: Equatable {
  /// It belongs to the server.
  case stay
  /// The way to Google starts. The server has to know that an app asks.
  case signIn(URL)
  /// A page of Google, which refuses to be shown inside an app.
  case askGoogle(URL)
  /// Somewhere else.
  case leave(URL)
  case refuse

  /// Has to be the same as in `packages/contracts/src/account.ts`.
  static let scheme = "unite"
  private static let start = "/api/session/google"
  private static let mark = URLQueryItem(name: "app", value: "true")

  init(_ url: URL, from server: ServerAddress) {
    let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
    if server.contains(url) {
      let isStart = url.path() == Self.start && !query.contains(Self.mark)
      self = isStart ? .signIn(server.page(Self.start, query + [Self.mark])) : .stay
      return
    }
    switch url.scheme?.lowercased() {
    case "about", "blob": self = .stay
    case "https", "http":
      let isFromApp = query.first { $0.name == "state" }?.value?.hasPrefix("app.") ?? false
      self = isFromApp && Self.isGoogle(url, for: server) ? .askGoogle(url) : .leave(url)
    case "mailto", "tel": self = .leave(url)
    default: self = .refuse
    }
  }

  /// The window for signing in looks like it can be trusted, so nothing else may appear there. A server in development has a
  /// stand-in for Google next to it.
  private static func isGoogle(_ url: URL, for server: ServerAddress) -> Bool {
    if server.isOnThisDevice, ServerAddress(url.absoluteString)?.isOnThisDevice == true { return true }
    // Google has other pages that lead on to anywhere. This one only leads back to addresses the client has registered.
    return ServerAddress(url.absoluteString) == ServerAddress("accounts.google.com")
      && url.path(percentEncoded: true) == "/o/oauth2/v2/auth"
  }

  /// Where the page goes with what Google has answered. The cookie that belongs to it is only there.
  static func finish(_ answer: URL, on server: ServerAddress) -> URL? {
    guard answer.scheme?.lowercased() == scheme,
      let query = URLComponents(url: answer, resolvingAgainstBaseURL: false)?.queryItems
    else { return nil }
    let known = query.filter { ["state", "code", "error"].contains($0.name) }
    return server.page("\(start)/callback", known + [mark])
  }
}
