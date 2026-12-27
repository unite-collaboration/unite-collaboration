import Foundation

/// A word, and when it was said, in seconds since the beginning.
public struct Word: Codable, Equatable, Sendable {
  public var text: String
  public var start: Double
  public var end: Double

  public init(_ text: String, _ start: Double, _ end: Double) {
    self.text = text
    self.start = start
    self.end = end
  }

  /// Without what is around it, to compare.
  var core: String { Self.core(of: text) }
  var endsSentence: Bool { Self.endsSentence(text) }

  static func core(of text: String) -> String {
    text.lowercased().trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
  }

  static func endsSentence(_ text: String) -> Bool {
    text.last { !"\"'”“»«)]".contains($0) }.map { ".?!…".contains($0) } ?? false
  }
}

/// When one voice speaks. Several can at once.
public struct Span: Codable, Equatable, Sendable {
  public var voice: Int
  public var start: Double
  public var end: Double

  public init(voice: Int, start: Double, end: Double) {
    self.voice = voice
    self.start = start
    self.end = end
  }

  public var length: Double { end - start }
}

/// Where sound comes from: the microphone, or what the computer plays, such as the others in an online meeting.
public enum Track: String, Codable, CaseIterable, Sendable {
  case room, others
}

/// A voice of one recording. The same number in two tracks is not the same person.
public struct VoiceKey: Codable, Hashable, Sendable {
  public var track: Track
  public var number: Int

  public init(_ track: Track, _ number: Int) {
    self.track = track
    self.number = number
  }
}

/// What one person said in one go.
public struct Line: Codable, Equatable, Sendable {
  public var at: Double
  public var end: Double
  public var voice: VoiceKey
  public var text: String

  public init(at: Double, end: Double, voice: VoiceKey, text: String) {
    self.at = at
    self.end = end
    self.voice = voice
    self.text = text
  }
}
