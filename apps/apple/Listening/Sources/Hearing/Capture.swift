import Foundation

/// A bit of sound from a microphone or from the computer.
public struct Sound: Sendable {
  public var track: Track
  /// At `soundRate`, one channel.
  public var samples: [Float]
  /// When the first of them was heard, by the clock of the device.
  public var at: Double

  public init(track: Track, samples: [Float], at: Double) {
    self.track = track
    self.samples = samples
    self.at = at
  }
}

public enum CaptureEvent: Equatable, Sendable {
  /// A call came in, or another app needs the microphone for itself.
  case interrupted
  case resumed
  /// The system lets us listen to other apps, but there is only silence: the permission is missing.
  case deaf(Bool)
  /// There is no microphone any longer, and no other one.
  case failed(Problem)
}

/// What people have to know and can do something about.
public enum Problem: String, Codable, Error, Sendable {
  /// The microphone is not allowed.
  case notAllowed
  case noMicrophone
  /// There is no room left on the device.
  case full
  /// The recording is here but could not be understood.
  case notUnderstood
  /// A file without sound, or in a format the system does not know.
  case unreadable
  /// Another recording is running.
  case busy
  case failed
}

/// The microphones and what the computer plays. There is an invented one for the tests.
@MainActor public protocol Capture: AnyObject {
  /// The same clock as in `Sound.at`.
  func now() -> Double
  /// Which tracks there will be. Throws a `Problem`.
  func start(
    sound: @escaping @Sendable (Sound) -> Void, event: @escaping @MainActor @Sendable (CaptureEvent) -> Void
  ) async throws -> [Track]
  func stop() async
}

/// Makes a transcript out of sound. Throws if it cannot, for example because the models are not here yet.
public protocol Listener: Sendable {
  func understand(_ sounds: [Track: URL]) async throws -> Understood
}

/// Puts the sound of both tracks into files, at the right place.
final class Tape: @unchecked Sendable {
  private let lock = NSLock()
  private let place: (Track) -> URL
  private var files: [Track: (file: SoundFile, clock: TrackClock)] = [:]
  /// Where the clock of the device stood when the recording was here.
  private var start: (clock: Double, seconds: Double)?
  private var length = 0.0
  private var loudness: Float = 0
  private var problem: Problem?

  init(place: @escaping (Track) -> URL) { self.place = place }

  func run(at clock: Double) {
    lock.withLock { start = (clock, length) }
  }

  func write(_ sound: Sound) {
    lock.withLock {
      guard let start, problem == nil else { return }
      var samples = sound.samples
      var at = start.seconds + sound.at - start.clock
      if at < start.seconds {
        // Still from before the pause ended.
        let early = min(samples.count, Int((start.seconds - at) * Double(soundRate)))
        samples.removeFirst(early)
        at = start.seconds
      }
      guard !samples.isEmpty else { return }
      do {
        var (file, clock) = try files[sound.track] ?? (SoundFile(place(sound.track)), TrackClock())
        // A clock that has gone mad must not fill the disk with silence.
        guard at - Double(clock.written) / Double(soundRate) < 12 * 3600 else { return }
        if case .write(let silence, let skip) = clock.place(samples.count, at: at) {
          try file.writeSilence(silence)
          try file.write(skip > 0 ? Array(samples.dropFirst(skip)) : samples)
        }
        files[sound.track] = (file, clock)
        length = max(length, file.seconds)
      } catch {
        problem = Self.problem(of: error)
      }
      loudness = max(loudness, Self.loudness(of: samples))
    }
  }

  static func problem(of error: any Error) -> Problem {
    if let problem = error as? Problem { return problem }
    let code = (error as? CocoaError)?.code
    let under = (error as NSError).userInfo[NSUnderlyingErrorKey] as? NSError
    return code == .fileWriteOutOfSpace || under?.code == Int(ENOSPC) || (error as NSError).code == Int(ENOSPC) ? .full : .failed
  }

  /// From here on, nothing is written until it runs again.
  func hold(at clock: Double) {
    lock.withLock {
      guard let start else { return }
      length = max(length, min(start.seconds + max(0, clock - start.clock), length + 1))
      self.start = nil
    }
  }

  var seconds: Double { lock.withLock { length } }
  var error: Problem? { lock.withLock { problem } }

  /// The loudest since somebody asked, from 0 to 1 as people hear it.
  func level() -> Float {
    lock.withLock {
      defer { loudness = 0 }
      return Self.level(of: loudness)
    }
  }

  static func loudness(of samples: [Float]) -> Float {
    samples.isEmpty ? 0 : (samples.reduce(0) { $0 + $1 * $1 } / Float(samples.count)).squareRoot()
  }

  static func level(of loudness: Float) -> Float {
    loudness > 0.0001 ? max(0, min(1, (20 * log10(loudness) + 55) / 45)) : 0
  }

  func close() -> (seconds: Double, tracks: [Track]) {
    lock.withLock {
      start = nil
      for (_, one) in files { try? one.file.close() }
      let tracks = Track.allCases.filter { files[$0] != nil }
      files = [:]
      return (length, tracks)
    }
  }
}
