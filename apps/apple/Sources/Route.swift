import Foundation

/// What to do with an address that a page wants to go to.
enum Route: Equatable {
  /// It belongs to the server.
  case stay
  /// The way to a provider starts. The server has to know that an app asks.
  case signIn(URL)
  /// The page of a provider, such as Google, which refuses to be shown inside an app.
  case askProvider(URL)
  /// Somewhere else.
  case leave(URL)
  case refuse

  /// Has to be the same as in `packages/contracts/src/account.ts`.
  static let scheme = "unite"
  /// What the app writes into the log of the system.
  static let logs = "com.unite-collaboration.app"
  /// Has to be the same as `providerKinds` there.
  private static let providers = ["google", "microsoft", "oidc"]
  private static func start(_ provider: String) -> String { "/api/session/\(provider)" }
  private static let mark = URLQueryItem(name: "app", value: "true")

  /// Whether a page of the server leads from here to a provider.
  static func isStart(_ url: URL, on server: ServerAddress) -> Bool {
    server.contains(url) && providers.contains { url.path() == start($0) }
  }

  /// `isAsked` is whether the server itself has just sent the page here, because somebody wants to sign in.
  init(_ url: URL, from server: ServerAddress, isAsked: Bool = false) {
    let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
    if server.contains(url) {
      let isStart = Self.isStart(url, on: server) && !query.contains(Self.mark)
      self = isStart ? .signIn(server.page(url.path(), query + [Self.mark])) : .stay
      return
    }
    switch url.scheme?.lowercased() {
    case "about", "blob": self = .stay
    case "https", "http":
      let values = { (name: String) in query.filter { $0.name == name }.map { $0.value ?? "" } }
      let states = values("state")
      // Only the way that leads back to this server. Providers refuse clients that have not registered its address.
      let provider = Self.providers.first {
        values("redirect_uri") == [server.page("\(Self.start($0))/callback").absoluteString]
      }
      let isOurs = states.count == 1 && states[0].hasPrefix("app.")
      let isRight = provider.map { Self.isPage(url, of: $0, for: server, isAsked: isAsked) } ?? false
      self = isOurs && isRight ? .askProvider(url) : .leave(url)
    case "mailto", "tel": self = .leave(url)
    default: self = .refuse
    }
  }

  /// The window for signing in looks like it can be trusted, so nothing else may appear there. A server in development has a
  /// stand-in for Google next to it.
  private static func isPage(_ url: URL, of provider: String, for server: ServerAddress, isAsked: Bool) -> Bool {
    if server.isOnThisDevice, ServerAddress(url.absoluteString)?.isOnThisDevice == true { return true }
    let isAt = { (host: String) in ServerAddress(url.absoluteString) == ServerAddress(host) }
    let path = url.path(percentEncoded: true)
    switch provider {
    // Google has other pages that lead on to anywhere, and so has Microsoft.
    case "google": return isAt("accounts.google.com") && path == "/o/oauth2/v2/auth"
    case "microsoft":
      return isAt("login.microsoftonline.com") && path.wholeMatch(of: /\/[0-9a-f-]{36}\/oauth2\/v2\.0\/authorize/) != nil
    // Only the server knows where this one is. A link in a page could name any address, so it must not come from there.
    default: return isAsked && url.scheme?.lowercased() == "https"
    }
  }

  /// Where the page goes with what the provider has answered. The cookie that belongs to it is only there.
  static func finish(_ answer: URL, on server: ServerAddress) -> URL? {
    guard answer.scheme?.lowercased() == scheme, let provider = answer.host(), providers.contains(provider),
      let query = URLComponents(url: answer, resolvingAgainstBaseURL: false)?.queryItems
    else { return nil }
    let known = query.filter { ["state", "code", "error", "iss"].contains($0.name) }
    return server.page("\(start(provider))/callback", known + [mark])
  }
}
