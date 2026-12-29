import Foundation

/// Files with sound on their way from a page to the recordings. They come in pieces, because a page cannot hand over a file, and stay
/// in a temporary folder until all of it is there.
@MainActor public final class Incoming {
  /// Turns a file into one that `SoundFile` writes, and says how many seconds it has. Without it, there are only recordings.
  public typealias Read = @Sendable (_ file: URL, _ sound: URL) async throws -> Double

  let read: Read?
  private let folder: URL
  /// Being read at the moment, and whose they are.
  private var reading: [UUID: String] = [:]
  private var files: [UUID: (recording: Recording, url: URL, handle: FileHandle, isFull: Bool)] = [:]

  public init(
    folder: URL = FileManager.default.temporaryDirectory.appending(path: "Incoming", directoryHint: .isDirectory), read: Read? = nil
  ) {
    self.folder = folder
    self.read = read
    // The app was closed in the middle.
    if read != nil { try? FileManager.default.removeItem(at: folder) }
  }

  /// Never a playlist, which has no sound of its own and only says where some is.
  private static let kinds: Set<String> = [
    "aac", "aif", "aiff", "amr", "caf", "flac", "m4a", "m4b", "m4v", "mov", "mp3", "mp4", "mpeg", "mpg", "oga", "ogg", "opus", "wav", "webm", "wma",
  ]

  func begin(_ recording: Recording, name: String) -> UUID? {
    // What the system thinks a file is depends on how its name ends. Nothing else of it goes into the path.
    let ending = (name.split(separator: ".").last ?? "").lowercased()
    let kind = Self.kinds.contains(ending) ? ending : "m4a"
    let place = folder.appending(path: recording.id.uuidString, directoryHint: .isDirectory)
    let url = place.appending(path: "file.\(kind)")
    guard read != nil, (try? FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)) != nil,
      FileManager.default.createFile(atPath: url.path, contents: nil), let handle = try? FileHandle(forWritingTo: url)
    else { return nil }
    files[recording.id] = (recording, url, handle, false)
    return recording.id
  }

  func add(_ data: Data, to id: UUID, of account: String) -> Bool {
    guard let file = files[id], file.recording.account == account else { return false }
    do { try file.handle.write(contentsOf: data) } catch {
      files[id]?.isFull = Tape.problem(of: error) == .full
      return false
    }
    return true
  }

  /// - Parameter keep: takes the recording, and its sound from where it is. At once, so that nobody can sign out in between.
  func finish(_ id: UUID, of account: String, keep: (Recording, URL) throws -> Void) async throws {
    guard let read, let file = files[id], file.recording.account == account else { throw Problem.failed }
    defer { drop(file.url) }
    files[id] = nil
    reading[id] = account
    defer { reading[id] = nil }
    try? file.handle.close()
    if file.isFull { throw Problem.full }
    let sound = folder.appending(path: "\(id.uuidString).wav")
    var recording = file.recording
    do {
      recording.seconds = try await read(file.url, sound)
      // Whoever signed out meanwhile leaves nothing behind.
      guard reading[id] != nil else { throw Problem.failed }
      guard recording.seconds >= 1 else { throw Problem.unreadable }
    } catch {
      try? FileManager.default.removeItem(at: sound)
      if reading[id] == nil { throw Problem.failed }
      throw Tape.problem(of: error) == .full ? Problem.full : Problem.unreadable
    }
    try keep(recording, sound)
  }

  func remove(_ id: UUID, of account: String) {
    if reading[id] == account { reading[id] = nil }
    guard let file = files[id], file.recording.account == account else { return }
    try? file.handle.close()
    drop(file.url)
    files[id] = nil
  }

  func remove(account: String) {
    reading = reading.filter { $0.value != account }
    for (id, file) in files where file.recording.account == account { remove(id, of: account) }
  }

  private func drop(_ url: URL) { try? FileManager.default.removeItem(at: url.deletingLastPathComponent()) }
}
