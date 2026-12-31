import Foundation

/// A link that opens the app: the address of a page with `unite` in place of `https`, such as
/// `unite://unite.example.org/tasks`. Apple could open ordinary links only for servers that were known when the app was built.
struct DeepLink: Equatable {
  let server: ServerAddress
  /// With what is after the question mark.
  let page: String

  /// Also takes the ordinary address of a page.
  init?(_ url: URL) {
    guard var parts = URLComponents(url: url, resolvingAgainstBaseURL: false),
      let scheme = parts.scheme?.lowercased(), [Route.scheme, "https", "http"].contains(scheme)
    else { return nil }
    var address = parts
    if scheme == Route.scheme {
      address.scheme = nil
      address.path = ""
      address.query = nil
      address.fragment = nil
    }
    // What a provider answers has no server in it, so it never gets here.
    guard let text = address.string,
      let server = ServerAddress(scheme == Route.scheme ? String(text.drop { $0 == "/" }) : text)
    else { return nil }
    // Links come from anywhere. They may show a page, but do nothing.
    // Decoded, so this sees what the server will see. WebKit would resolve dots and turn `\` into `/`.
    guard let path = parts.percentEncodedPath.removingPercentEncoding else { return nil }
    let segments = path.lowercased().split(separator: "/", omittingEmptySubsequences: false)
    guard !["api", ".well-known"].contains(segments.dropFirst().first ?? ""),
      !segments.contains("."), !segments.contains(".."),
      !path.contains("//"), !path.contains("\\")
    else { return nil }
    parts.scheme = nil
    parts.host = nil
    parts.port = nil
    parts.user = nil
    parts.password = nil
    parts.fragment = nil
    let page = parts.string ?? ""
    self.server = server
    self.page = page.hasPrefix("/") ? page : "/" + page
  }

  var url: URL { URL(string: page, relativeTo: server.url)?.absoluteURL ?? server.url }
}
