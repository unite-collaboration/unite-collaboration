@preconcurrency import AVFoundation
import Foundation

@testable import Ears
@testable import Hearing

/// Real people who read aloud, from LibriSpeech (CC BY 4.0) and FLEURS (CC BY 4.0), see `scripts/voices.sh`. Meetings are put
/// together from them, because nobody may put a real meeting into a public repository.
struct Reading {
  var speaker: String
  var text: String
  var url: URL

  static let folder = ProcessInfo.processInfo.environment["VOICES"].map { URL(filePath: $0) }

  /// Everything each of them has read, in order. The speakers are always the same ones.
  static let english: [String: [Reading]] = {
    guard let root = folder?.appending(path: "LibriSpeech/dev-clean-2") else { return [:] }
    var readings: [Reading] = []
    for path in (try? FileManager.default.subpathsOfDirectory(atPath: root.path)) ?? [] where path.hasSuffix(".trans.txt") {
      let file = root.appending(path: path)
      for line in (try? String(contentsOf: file, encoding: .utf8))?.split(separator: "\n") ?? [] {
        let parts = line.split(separator: " ", maxSplits: 1).map(String.init)
        readings.append(
          Reading(
            speaker: String(parts[0].split(separator: "-")[0]), text: parts[1],
            url: file.deletingLastPathComponent().appending(path: "\(parts[0]).flac")))
      }
    }
    return Dictionary(grouping: readings.sorted { $0.url.lastPathComponent < $1.url.lastPathComponent }, by: \.speaker)
  }()

  /// Those with enough to read.
  static let speakers = english.filter { $0.value.count >= 12 }.keys.sorted()

  static let german: [Reading] = {
    guard let root = folder?.appending(path: "german") else { return [] }
    let lines = (try? String(contentsOf: root.appending(path: "dev.tsv"), encoding: .utf8))?.split(separator: "\n") ?? []
    return lines.compactMap { line in
      let parts = line.split(separator: "\t", omittingEmptySubsequences: false).map(String.init)
      let url = root.appending(path: "dev/\(parts[1])")
      return FileManager.default.fileExists(atPath: url.path) ? Reading(speaker: "?", text: parts[2], url: url) : nil
    }
  }()

  func samples() throws -> [Float] { try Sounds.read(url) }
}

enum Sounds {
  static func read(_ url: URL) throws -> [Float] {
    let file = try AVAudioFile(forReading: url)
    let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length))!
    try file.read(into: buffer)
    return Resampler(from: file.processingFormat)!.convert(buffer)
  }

  /// A room: it takes the sound a bit longer to arrive, and it comes back from the walls.
  static func inRoom(_ samples: [Float], delay: Double, loud: Float) -> [Float] {
    var result = [Float](repeating: 0, count: samples.count)
    for (time, part) in [(0.0, 1.0), (0.011, 0.45), (0.023, 0.3), (0.041, 0.2), (0.067, 0.12), (0.11, 0.06)] as [(Double, Float)] {
      let shift = Int((delay + time) * Double(soundRate))
      guard shift < samples.count else { continue }
      for index in shift..<samples.count { result[index] += samples[index - shift] * part * loud }
    }
    return result
  }

  static func noise(_ count: Int, _ loud: Float) -> [Float] {
    var state: UInt64 = 42
    var last: Float = 0
    return (0..<count).map { _ in
      state = state &* 6_364_136_223_846_793_005 &+ 1_442_695_040_888_963_407
      last = last * 0.8 + (Float(state >> 40) / Float(1 << 24) - 0.5) * loud
      return last
    }
  }
}

/// A meeting of which everything is known.
struct Meeting {
  struct Turn {
    var speaker: String
    var words: [String]
    var start: Double
    var end: Double
  }

  var samples: [Float] = []
  var turns: [Turn] = []

  /// - Parameter gap: between two people, less than zero if one interrupts the other.
  init(_ readings: [Reading], gap: Double = 0.4) throws {
    for reading in readings {
      let sound = try reading.samples()
      let start = max(0, samples.count + (samples.isEmpty ? 0 : Int(gap * Double(soundRate))))
      if samples.count < start + sound.count { samples += [Float](repeating: 0, count: start + sound.count - samples.count) }
      for (index, sample) in sound.enumerated() { samples[start + index] += sample }
      turns.append(
        Turn(
          speaker: reading.speaker, words: Self.words(reading.text), start: Double(start) / Double(soundRate),
          end: Double(start + sound.count) / Double(soundRate)))
    }
  }

  static func words(_ text: String) -> [String] {
    text.lowercased().replacing("-", with: " ").split(whereSeparator: \.isWhitespace)
      .map { $0.filter { $0.isLetter || $0.isNumber } }.filter { !$0.isEmpty }
  }

  func write(_ name: String, in folder: URL) throws -> URL {
    let url = folder.appending(path: "\(name).wav")
    try? FileManager.default.removeItem(at: url)
    let file = try SoundFile(url)
    try file.write(samples)
    try file.close()
    return url
  }
}

/// How well it was understood.
struct Score: CustomStringConvertible {
  /// Words that are wrong, missing or too many, of all that were said.
  var errors: Double
  /// Seconds given to the right person, of all in which somebody spoke. Whoever is who is decided in the best way.
  var right: Double
  var voices: Int
  /// Which voice is which speaker.
  var who: [VoiceKey: String]

  init(_ result: Understood, _ turns: [Meeting.Turn]) {
    let said = turns.sorted { $0.start < $1.start }.flatMap(\.words)
    let heard = result.lines.flatMap { Meeting.words($0.line.text) }
    errors = Double(Self.distance(said, heard)) / Double(max(1, said.count))

    var together: [VoiceKey: [String: Double]] = [:]
    for line in result.lines.map(\.line) {
      for turn in turns {
        let shared = min(line.end, turn.end) - max(line.at, turn.start)
        if shared > 0 { together[line.voice, default: [:]][turn.speaker, default: 0] += shared }
      }
    }
    // The clearest first, and nobody twice.
    var who: [VoiceKey: String] = [:]
    let pairs = together.flatMap { voice, people in people.map { (voice, $0.key, $0.value) } }.sorted { $0.2 > $1.2 }
    var correct = 0.0
    for (voice, speaker, seconds) in pairs where who[voice] == nil && !who.values.contains(speaker) {
      who[voice] = speaker
      correct += seconds
    }
    self.who = who
    right = correct / max(0.001, together.values.flatMap(\.values).reduce(0, +))
    voices = Set(result.lines.map(\.line.voice)).count
  }

  static func distance(_ a: [String], _ b: [String]) -> Int {
    var row = Array(0...b.count)
    for (i, x) in a.enumerated() {
      var corner = row[0]
      row[0] = i + 1
      for (j, y) in b.enumerated() {
        let next = min(row[j + 1] + 1, row[j] + 1, corner + (x == y ? 0 : 1))
        corner = row[j + 1]
        row[j + 1] = next
      }
    }
    return row[b.count]
  }

  /// What went wrong and where, as far as something did. These are sentences out of old books.
  func explain(_ result: Understood, _ turns: [Meeting.Turn]) {
    guard errors > 0.03 || right < 0.95 else { return }
    func short(_ words: [String]) -> String {
      words.count > 8 ? (words.prefix(4) + ["…"] + words.suffix(3)).joined(separator: " ") : words.joined(separator: " ")
    }
    func at(_ start: Double, _ end: Double) -> String { String(format: "%6.1f–%5.1f", start, end) }
    for turn in turns.sorted(by: { $0.start < $1.start }) {
      print("▸   said  \(at(turn.start, turn.end)) \(turn.speaker): \(short(turn.words)) (\(turn.words.count))")
    }
    for line in result.lines.map(\.line) {
      let words = Meeting.words(line.text)
      print("▸   heard \(at(line.at, line.end)) \(line.voice) \(who[line.voice] ?? "?"): \(short(words)) (\(words.count))")
    }
    let prints = result.voices.compactMap { voice in voice.print.map { (voice.key, $0) } }
    for (index, one) in prints.enumerated() {
      for other in prints.dropFirst(index + 1) { print("▸   \(one.0) and \(other.0): \(one.1.likeness(to: other.1))") }
    }
  }

  var description: String {
    "errors \((errors * 1_000).rounded() / 10) %, right person \((right * 1_000).rounded() / 10) %, voices \(voices)"
  }
}
