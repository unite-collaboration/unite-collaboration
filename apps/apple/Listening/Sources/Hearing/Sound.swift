import Foundation

/// Everything is heard, kept and understood like this: one channel, 16 000 numbers a second.
public let soundRate = 16_000

/// Several channels of one device.
public enum Mixing {
  /// The mean of all in which there is something. Sockets where nothing is plugged in must not make the others quieter.
  public static func one(of channels: [[Float]]) -> [Float] {
    guard channels.count > 1, let count = channels.map(\.count).min() else { return channels.first ?? [] }
    let powers = channels.map { $0.reduce(0) { $0 + $1 * $1 } }
    let loudest = powers.max() ?? 0
    let used = channels.indices.filter { powers[$0] > 0 && powers[$0] >= loudest * 0.01 }
    guard !used.isEmpty else { return [Float](repeating: 0, count: count) }
    return (0..<count).map { index in used.reduce(Float(0)) { $0 + channels[$1][index] } / Float(used.count) }
  }
}

/// Writes sound into a file that can be played at any moment, also if the app is ended in the middle.
public final class SoundFile {
  static let headLength = 44
  private let handle: FileHandle
  public private(set) var count: Int
  private var unsaved = 0

  public init(_ url: URL) throws {
    if !FileManager.default.fileExists(atPath: url.path) {
      try Self.head(samples: 0).write(to: url)
    }
    handle = try FileHandle(forUpdating: url)
    let size = Int(try handle.seekToEnd())
    // Half a sample may be left over from when the app ended.
    count = max(0, (size - Self.headLength) / 2)
    if size < Self.headLength {
      try handle.truncate(atOffset: 0)
      try handle.write(contentsOf: Self.head(samples: 0))
    }
    try handle.seek(toOffset: UInt64(Self.headLength + count * 2))
    try handle.truncate(atOffset: UInt64(Self.headLength + count * 2))
    try save()
  }

  public var seconds: Double { Double(count) / Double(soundRate) }

  public func write(_ samples: [Float]) throws {
    guard !samples.isEmpty else { return }
    var data = Data(capacity: samples.count * 2)
    for sample in samples {
      let value = Int16((sample.isFinite ? max(-1, min(1, sample)) : 0) * 32_767).littleEndian
      withUnsafeBytes(of: value) { data.append(contentsOf: $0) }
    }
    try handle.write(contentsOf: data)
    count += samples.count
    unsaved += samples.count
    // The head says how long the file is. Every ten seconds is enough, because opening it again repairs it.
    if unsaved > soundRate * 10 { try save() }
  }

  /// At once, however long it is: the system fills up a file with zeros by itself.
  public func writeSilence(_ samples: Int) throws {
    guard samples > 0 else { return }
    count += samples
    let end = UInt64(Self.headLength + count * 2)
    try handle.truncate(atOffset: end)
    try handle.seek(toOffset: end)
    unsaved += samples
  }

  public func save() throws {
    let end = try handle.offset()
    try handle.seek(toOffset: 0)
    try handle.write(contentsOf: Self.head(samples: count))
    try handle.seek(toOffset: end)
    unsaved = 0
  }

  public func close() throws {
    try save()
    try handle.close()
  }

  /// Makes a file whole that was left open.
  public static func repair(_ url: URL) throws -> Double {
    let file = try SoundFile(url)
    try file.close()
    return file.seconds
  }

  public static func read(_ url: URL) throws -> [Float] {
    let reader = try SoundReader(url)
    return reader.read(0..<reader.count)
  }

  private static func head(samples: Int) -> Data {
    var data = Data()
    func add<T: FixedWidthInteger>(_ value: T) { withUnsafeBytes(of: value.littleEndian) { data.append(contentsOf: $0) } }
    let size = UInt32(clamping: samples * 2)
    data.append(contentsOf: "RIFF".utf8)
    add(size + 36)
    data.append(contentsOf: "WAVEfmt ".utf8)
    add(UInt32(16))
    add(UInt16(1))
    add(UInt16(1))
    add(UInt32(soundRate))
    add(UInt32(soundRate * 2))
    add(UInt16(2))
    add(UInt16(16))
    data.append(contentsOf: "data".utf8)
    add(size)
    return data
  }
}

/// Reads a `SoundFile` piece by piece: three hours at once are more than a phone gives an app.
public struct SoundReader: Sendable {
  private let data: Data
  public let count: Int

  public init(_ url: URL) throws {
    data = try Data(contentsOf: url, options: .mappedIfSafe)
    count = max(0, (data.count - SoundFile.headLength) / 2)
  }

  public var seconds: Double { Double(count) / Double(soundRate) }

  /// What is beyond the end is silence.
  public func read(_ range: Range<Int>) -> [Float] {
    var samples = [Float](repeating: 0, count: range.count)
    let inside = range.clamped(to: 0..<count)
    data.withUnsafeBytes { bytes in
      for index in inside {
        let value = bytes.loadUnaligned(fromByteOffset: SoundFile.headLength + index * 2, as: Int16.self)
        samples[index - range.lowerBound] = Float(Int16(littleEndian: value)) / 32_768
      }
    }
    return samples
  }

  /// All of it, in pieces of equal length except the last one.
  public func pieces(of size: Int) -> some Sequence<[Float]> {
    stride(from: 0, to: count, by: size).lazy.map { read($0..<min($0 + size, count)) }
  }

  public func loudness() -> [Float] { pieces(of: soundRate * 10).flatMap { Echo.loudness(of: $0) } }
}

/// Keeps two tracks at the same time. A microphone and a loudspeaker have clocks of their own, one of them may start later, and
/// changing the headphones leaves a gap: whatever is missing becomes silence.
public struct TrackClock: Sendable {
  /// Less than that is only a buffer that came a bit late.
  static let tolerance = 0.08
  public private(set) var written = 0

  public init(written: Int = 0) { self.written = written }

  public enum Step: Equatable, Sendable {
    case write(silence: Int, skip: Int)
  }

  /// - Parameter at: when the first of these was heard, in seconds since the recording began, without pauses.
  public mutating func place(_ count: Int, at: Double) -> Step {
    let difference = Int((at * Double(soundRate)).rounded()) - written
    guard Double(abs(difference)) > Self.tolerance * Double(soundRate) else {
      written += count
      return .write(silence: 0, skip: 0)
    }
    if difference > 0 {
      written += difference + count
      return .write(silence: difference, skip: 0)
    }
    let skip = min(count, -difference)
    written += count - skip
    return .write(silence: 0, skip: skip)
  }

  /// At the end, both are equally long.
  public mutating func fill(to seconds: Double) -> Int {
    let missing = max(0, Int((seconds * Double(soundRate)).rounded()) - written)
    written += missing
    return missing
  }
}
