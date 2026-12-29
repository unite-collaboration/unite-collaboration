import Foundation

/// Files with sound on their way from a page to the recordings. They come in pieces, because a page cannot hand over a file, and stay
/// in a temporary folder until all of it is there.
@MainActor public final class Incoming {
  /// Turns a file into one that `SoundFile` writes, and says how many seconds it has. Without it, there are only recordings.
  public typealias Read = @Sendable (_ file: URL, _ sound: URL) async throws -> Double

  let read: Read?
  private let folder: URL
  private var files: [UUID: (recording: Recording, url: URL, handle: FileHandle, isFull: Bool)] = [:]

  public init(
    folder: URL = FileManager.default.temporaryDirectory.appending(path: "Incoming", directoryHint: .isDirectory), read: Read? = nil
  ) {
    self.folder = folder
    self.read = read
    // The app was closed in the middle.
    if read != nil { try? FileManager.default.removeItem(at: folder) }
  }

  func begin(_ recording: Recording, name: String) -> UUID? {
    // What the system thinks a file is depends on how its name ends. Nothing else of it goes into the path.
    let kind = String((name.split(separator: ".").last ?? "").filter { $0.isASCII && ($0.isLetter || $0.isNumber) }.prefix(8))
    let place = folder.appending(path: recording.id.uuidString, directoryHint: .isDirectory)
    let url = place.appending(path: "file.\(kind.isEmpty ? "m4a" : kind.lowercased())")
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

  /// The recording, and where its sound is.
  func finish(_ id: UUID, of account: String) async throws -> (Recording, URL) {
    guard let read, let file = files[id], file.recording.account == account else { throw Problem.failed }
    defer { drop(file.url) }
    files[id] = nil
    try? file.handle.close()
    if file.isFull { throw Problem.full }
    let sound = folder.appending(path: "\(id.uuidString).wav")
    do {
      var recording = file.recording
      recording.seconds = try await read(file.url, sound)
      guard recording.seconds >= 1 else { throw Problem.unreadable }
      return (recording, sound)
    } catch {
      try? FileManager.default.removeItem(at: sound)
      throw Tape.problem(of: error) == .full ? Problem.full : Problem.unreadable
    }
  }

  func remove(_ id: UUID, of account: String) {
    guard let file = files[id], file.recording.account == account else { return }
    try? file.handle.close()
    drop(file.url)
    files[id] = nil
  }

  func remove(account: String) {
    for (id, file) in files where file.recording.account == account { remove(id, of: account) }
  }

  private func drop(_ url: URL) { try? FileManager.default.removeItem(at: url.deletingLastPathComponent()) }
}
