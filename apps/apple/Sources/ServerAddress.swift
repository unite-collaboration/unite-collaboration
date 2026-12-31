import Foundation

/// Where a unite server is: a scheme, a host and maybe a port, and nothing behind it.
struct ServerAddress: Codable, Hashable, Sendable {
  let url: URL

  /// What people call it: `unite.example.org`.
  var name: String {
    let port = url.port.map { ":\($0)" } ?? ""
    return (url.host() ?? url.absoluteString) + port
  }

  /// Only for development.
  var isOnThisDevice: Bool { Self.here.contains(url.host() ?? "") }
  private static let here = ["localhost", "127.0.0.1"]

  /// Takes what somebody types or pastes, also a link to a page. Everything but a server on this device has to be encrypted.
  init?(_ text: String) {
    let text = text.trimmingCharacters(in: .whitespacesAndNewlines)
    let isComplete = text.contains("://")
    guard !text.isEmpty,
      let parts = URLComponents(string: isComplete ? text : "https://\(text)"),
      let host = parts.host?.lowercased(), !host.isEmpty, parts.user == nil
    else { return nil }
    let isHere = Self.here.contains(host)
    // A name such as "example" is still being typed.
    guard isHere || host.contains(".") else { return nil }
    let scheme = isComplete ? parts.scheme?.lowercased() : isHere ? "http" : "https"
    guard scheme == "https" || (scheme == "http" && isHere) else { return nil }
    var clean = URLComponents()
    clean.scheme = scheme
    clean.host = host
    let usual = scheme == "https" ? 443 : 80
    if let port = parts.port, port != usual { clean.port = port }
    guard let url = clean.url else { return nil }
    self.url = url
  }

  func contains(_ other: URL) -> Bool {
    guard let address = ServerAddress(other.absoluteString) else { return false }
    return address == self
  }

  func page(_ path: String, _ query: [URLQueryItem] = []) -> URL {
    var parts = URLComponents(url: url, resolvingAgainstBaseURL: false)!
    parts.path = path
    if !query.isEmpty { parts.queryItems = query }
    return parts.url!
  }
}

/// Why a server cannot be added.
enum ServerProblem: Error, Equatable {
  case unreachable, notUnite, tooOld

  var text: LocalizedStringResource {
    switch self {
    case .unreachable: "This server cannot be reached. Check the address and your connection."
    case .notUnite: "There is no unite at this address."
    case .tooOld: "This server needs an update before it works with this app. Ask whoever runs it."
    }
  }
}

/// What `/api/health` says.
private struct Health: Decodable {
  let status: String
  let name: String?
  /// Which apps the server can sign in, counted up whenever old apps would no longer work.
  let apps: Int?
  /// Where it wants to be opened, which is also where providers lead back to.
  let address: String?
}

extension URLSession {
  /// What the server says, or nothing if it cannot be reached. Use this and never `data(for:)`: once in a while the system says that
  /// a request is done, with neither an answer nor an error, and `data(for:)` ends the whole app then.
  func answer(to request: URLRequest) async -> (Data, HTTPURLResponse)? {
    let (answers, inbox) = AsyncStream.makeStream(of: (Data, HTTPURLResponse).self)
    let task = dataTask(with: request) { data, response, _ in
      if let data, let response = response as? HTTPURLResponse { inbox.yield((data, response)) }
      inbox.finish()
    }
    return await withTaskCancellationHandler {
      task.resume()
      for await answer in answers { return answer }
      return nil
    } onCancel: {
      task.cancel()
    }
  }
}

extension ServerAddress {
  /// Asks the server whether it is one, and returns the address it goes by.
  func check() async throws(ServerProblem) -> ServerAddress {
    var request = URLRequest(url: page("/api/health"), timeoutInterval: 15)
    request.cachePolicy = .reloadIgnoringLocalCacheData
    let session = URLSession(configuration: .ephemeral)
    defer { session.finishTasksAndInvalidate() }
    guard let (data, _) = await session.answer(to: request) else { throw .unreachable }
    return try Self.read(data, askedAt: self)
  }

  static func read(_ data: Data, askedAt asked: ServerAddress) throws(ServerProblem) -> ServerAddress {
    guard let health = try? JSONDecoder().decode(Health.self, from: data), health.status == "ok"
    else { throw .notUnite }
    guard health.name == "unite", health.apps != nil else { throw .tooOld }
    return health.address.flatMap(ServerAddress.init) ?? asked
  }
}
