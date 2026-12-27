import Foundation

/// The page of a server in one file, kept for when the server cannot be reached. WebKit gives apps no service worker, which
/// does this in a browser. It has nothing of the workspace in it: that is in the data of the page.
///
/// It is always the page the server delivered last, never one that came with the app, so that both fit together.
struct OfflinePage: Codable, Equatable {
  /// What the server calls this version.
  var version: String?
  var html: String

  /// `apps/web/vite.offline.config.ts` writes it into the page.
  private static let mark = #"<meta name="unite-offline""#
  private static let folder = URL.applicationSupportDirectory.appending(path: "Offline")

  private static func file(of account: UUID) -> URL { folder.appending(path: "\(account).plist") }

  static func read(for account: UUID) -> OfflinePage? {
    guard let data = try? Data(contentsOf: file(of: account)) else { return nil }
    return try? PropertyListDecoder().decode(Self.self, from: data)
  }

  static func isKept(for account: UUID) -> Bool {
    FileManager.default.fileExists(atPath: file(of: account).path(percentEncoded: false))
  }

  func keep(for account: UUID) throws {
    let encoder = PropertyListEncoder()
    encoder.outputFormat = .binary
    var folder = Self.folder
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    // The server has it as well.
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try folder.setResourceValues(values)
    try encoder.encode(self).write(to: Self.file(of: account), options: .atomic)
  }

  static func forget(_ account: UUID) {
    try? FileManager.default.removeItem(at: file(of: account))
  }

  /// Asks for the page, unless it is the one that is known. Nothing if there is no newer one, or if the server is too old
  /// to have any.
  static func load(from server: ServerAddress, knowing version: String?) async -> OfflinePage? {
    var request = URLRequest(url: server.page("/offline.html"), timeoutInterval: 60)
    request.cachePolicy = .reloadIgnoringLocalCacheData
    if let version { request.setValue(version, forHTTPHeaderField: "if-none-match") }
    let session = URLSession(configuration: .ephemeral, delegate: NoRedirects(), delegateQueue: nil)
    defer { session.finishTasksAndInvalidate() }
    guard let (data, answer) = try? await session.data(for: request),
      let answer = answer as? HTTPURLResponse, answer.statusCode == 200
    else { return nil }
    return OfflinePage(data, version: answer.value(forHTTPHeaderField: "etag"))
  }

  /// Nothing if it is anything else, such as the page of a network in between.
  init?(_ data: Data, version: String?) {
    guard let html = String(data: data, encoding: .utf8), html.prefix(1_000).contains(Self.mark) else { return nil }
    self.html = html
    self.version = version
  }
}

final class NoRedirects: NSObject, URLSessionTaskDelegate {
  func urlSession(
    _: URLSession, task _: URLSessionTask, willPerformHTTPRedirection _: HTTPURLResponse, newRequest _: URLRequest
  ) async -> URLRequest? { nil }
}
