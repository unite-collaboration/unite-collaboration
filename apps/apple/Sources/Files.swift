import Foundation
import OSLog
import WebKit

private let log = Logger(subsystem: Route.logs, category: "files")

/// Files somebody has dropped onto the icon of the app, or shared with it. The page of one account fetches them piece by piece and adds
/// them to the workspace, see `onFilesInApp` in `apps/web/src/lib/app.ts`. No other account and no website learns of them.
@MainActor
final class Files: NSObject {
  /// A copy: the system lets the app read the file only for a moment.
  struct Waiting {
    let id = UUID()
    let copy: URL
    let type: String
  }

  nonisolated private static let folder = FileManager.default.temporaryDirectory.appending(path: "given")
  /// Of each piece. As text, it gets larger by a third.
  nonisolated static let pieceSize = 3 * 1024 * 1024

  private var waiting: [Waiting] = []
  private var reading: [UUID: Waiting] = [:]

  /// At the start: whatever is left belongs to nobody.
  static func forgetAll() { try? FileManager.default.removeItem(at: folder) }

  /// Copies a file for the page. Says whether there is one: a folder is none.
  func add(_ url: URL) async -> Bool {
    guard let file = await Self.copy(url) else { return false }
    waiting.append(file)
    return true
  }

  func forget() {
    for file in waiting + reading.values { Self.delete(file) }
    waiting = []
    reading = [:]
  }

  /// What the page may fetch now. Each is named only once, or it would be added twice.
  func take() -> [[String: String]] {
    defer { waiting = [] }
    return waiting.map { file in
      reading[file.id] = file
      return ["id": file.id.uuidString, "name": file.copy.lastPathComponent, "type": file.type]
    }
  }

  /// The next piece, empty at the end. Nothing if there is no such file, or if it cannot be read.
  func read(_ id: UUID, from start: UInt64) async -> Data? {
    guard let copy = reading[id]?.copy else { return nil }
    return await Self.piece(of: copy, from: start)
  }

  func finish(_ id: UUID) { reading.removeValue(forKey: id).map(Self.delete) }

  private static func delete(_ file: Waiting) {
    try? FileManager.default.removeItem(at: file.copy.deletingLastPathComponent())
  }

  @concurrent private static func piece(of file: URL, from start: UInt64) async -> Data? {
    do {
      let handle = try FileHandle(forReadingFrom: file)
      defer { try? handle.close() }
      try handle.seek(toOffset: start)
      return try handle.read(upToCount: pieceSize) ?? Data()
    } catch { return nil }
  }

  /// Not on the main thread: it may be large, and on a disk that is slow.
  @concurrent private static func copy(_ url: URL) async -> Waiting? {
    let isGranted = url.startAccessingSecurityScopedResource()
    defer { if isGranted { url.stopAccessingSecurityScopedResource() } }
    guard let values = try? url.resourceValues(forKeys: [.isRegularFileKey, .contentTypeKey]), values.isRegularFile == true
    else { return nil }
    // One folder for each, so that the file keeps its name.
    let folder = Self.folder.appending(path: UUID().uuidString)
    let copy = folder.appending(path: url.lastPathComponent)
    do {
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      try FileManager.default.copyItem(at: url, to: copy)
    } catch {
      // Never its name: that can say a lot.
      log.error("Could not copy a file: \((error as NSError).code)")
      try? FileManager.default.removeItem(at: folder)
      return nil
    }
    #if os(iOS)
      // What was shared, the system has copied for this app, and never deletes it.
      if url.deletingLastPathComponent().lastPathComponent == "Inbox" { try? FileManager.default.removeItem(at: url) }
    #endif
    return Waiting(copy: copy, type: values.contentType?.preferredMIMEType ?? "")
  }
}

/// What the page asks for. WebKit would keep the session alive.
final class FilesReceiver: NSObject, WKScriptMessageHandlerWithReply {
  weak var files: Files?
  private let account: Account

  init(files: Files, account: Account) {
    self.files = files
    self.account = account
  }

  func userContentController(
    _: WKUserContentController, didReceive message: WKScriptMessage
  ) async -> (Any?, String?) {
    // Only the page of the server itself, not what is embedded in it.
    guard message.frameInfo.isMainFrame, let url = message.webView?.url, account.server.contains(url),
      let files, let body = message.body as? [String: Any]
    else { return (nil, "Not allowed") }
    if body["do"] as? String == "take" { return (files.take(), nil) }
    guard let id = (body["id"] as? String).flatMap(UUID.init) else { return (nil, "Which file?") }
    switch body["do"] as? String {
    case "read":
      guard let start = (body["from"] as? NSNumber)?.int64Value, start >= 0,
        let piece = await files.read(id, from: UInt64(start))
      else { return (nil, "The file cannot be read") }
      return (piece.base64EncodedString(), nil)
    case "finish":
      files.finish(id)
      return (nil, nil)
    default: return (nil, "Unknown")
    }
  }
}
