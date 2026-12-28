import Foundation

/// One meeting being recorded, or waiting to become a transcript. It is only on this device, and gone as soon as the transcript is saved.
public struct Recording: Codable, Equatable, Identifiable, Sendable {
  public var id: UUID
  /// Which account it belongs to.
  public var account: String
  /// Empty if it was started from the lock screen: then the page finds one, or makes a new one.
  public var meeting: String
  public var title: String
  public var startedAt: Date
  /// How long, without pauses.
  public var seconds: Double
  /// The microphone alone, or also what the computer plays.
  public var tracks: [Track]
  /// Nothing more is coming.
  public var isFinished: Bool
  /// How often it was tried to understand it. What fails again and again is not tried forever.
  public var attempts: Int

  public init(
    id: UUID = UUID(), account: String, meeting: String, title: String, startedAt: Date = .now, seconds: Double = 0,
    tracks: [Track] = [.room], isFinished: Bool = false, attempts: Int = 0
  ) {
    self.id = id
    self.account = account
    self.meeting = meeting
    self.title = title
    self.startedAt = startedAt
    self.seconds = seconds
    self.tracks = tracks
    self.isFinished = isFinished
    self.attempts = attempts
  }
}

/// What was understood.
public struct Understood: Codable, Equatable, Sendable {
  public struct Said: Codable, Equatable, Sendable {
    /// Stays the same, so that a transcript never has it twice.
    public var id: UUID
    public var line: Line
  }

  public struct Voice: Codable, Equatable, Sendable {
    public var key: VoiceKey
    public var print: Voiceprint?
    public var seconds: Double

    public init(key: VoiceKey, print: Voiceprint?, seconds: Double) {
      self.key = key
      self.print = print
      self.seconds = seconds
    }
  }

  public var lines: [Said]
  public var voices: [Voice]
  /// Whether somebody could be heard from the computer.
  public var isOnline: Bool

  public init(lines: [Line], voices: [Voice], isOnline: Bool) {
    self.lines = lines.map { Said(id: UUID(), line: $0) }
    self.voices = voices
    self.isOnline = isOnline
  }
}

/// All recordings in a folder of this device.
public struct Recordings: Sendable {
  public let folder: URL

  public init(folder: URL) { self.folder = folder }

  public func folder(of id: UUID) -> URL { folder.appending(path: id.uuidString, directoryHint: .isDirectory) }
  public func sound(_ track: Track, of id: UUID) -> URL { folder(of: id).appending(path: "\(track.rawValue).wav") }

  public func save(_ recording: Recording) throws {
    let place = folder(of: recording.id)
    try FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
    folder.keepOutOfBackups()
    try JSONEncoder().encode(recording).write(to: place.appending(path: "about.json"), options: .atomic)
  }

  public func save(_ result: Understood, of id: UUID) throws {
    try JSONEncoder().encode(result).write(to: folder(of: id).appending(path: "result.json"), options: .atomic)
  }

  public func result(of id: UUID) -> Understood? { read("result.json", of: id) }
  public func recording(_ id: UUID) -> Recording? { read("about.json", of: id) }

  private func read<T: Decodable>(_ name: String, of id: UUID) -> T? {
    guard let data = try? Data(contentsOf: folder(of: id).appending(path: name)) else { return nil }
    return try? JSONDecoder().decode(T.self, from: data)
  }

  /// The oldest first.
  public func all() -> [Recording] {
    let names = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
    return names.compactMap(UUID.init(uuidString:)).compactMap(recording).sorted { $0.startedAt < $1.startedAt }
  }

  public func remove(_ id: UUID) { try? FileManager.default.removeItem(at: folder(of: id)) }

  /// The sound is not needed any longer once it was understood.
  public func removeSound(of id: UUID) {
    for track in Track.allCases { try? FileManager.default.removeItem(at: sound(track, of: id)) }
  }

  public func remove(account: String) {
    for recording in all() where recording.account == account { remove(recording.id) }
  }

  /// After the app has ended in the middle of a meeting: what is there is still a recording.
  public func recover() {
    for var recording in all() where !recording.isFinished {
      let lengths = Track.allCases.compactMap { track -> Double? in
        let url = sound(track, of: recording.id)
        guard FileManager.default.fileExists(atPath: url.path) else { return nil }
        return try? SoundFile.repair(url)
      }
      recording.seconds = lengths.max() ?? 0
      recording.isFinished = true
      if recording.seconds < 1 { remove(recording.id) } else { try? save(recording) }
    }
  }
}

extension URL {
  /// What is in this folder is only on this device: not in a backup either, which may be in iCloud.
  func keepOutOfBackups() {
    #if !os(Linux)
      var folder = self
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try? folder.setResourceValues(values)
    #endif
  }
}
