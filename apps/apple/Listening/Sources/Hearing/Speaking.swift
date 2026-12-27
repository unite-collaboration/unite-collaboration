import Foundation

/// Who speaks when, out of how sure the model is about each voice, a hundred times a second.
public struct Speaking: Sendable {
  /// Beginning takes more than going on, so that a voice does not flicker.
  static let begins: Float = 0.5
  static let ends: Float = 0.4
  static let shortest = 0.2
  /// Whoever takes a breath is still speaking.
  static let breath = 0.25

  private let voices: Int
  private let step: Double
  private var since: [Double?]
  private var frame = 0
  private var found: [Span] = []

  public init(voices: Int = 8, step: Double = 0.01) {
    self.voices = voices
    self.step = step
    since = Array(repeating: nil, count: voices)
  }

  /// One number for each voice, moment after moment.
  public mutating func add(_ likely: [Float]) {
    for start in stride(from: 0, to: likely.count - voices + 1, by: voices) {
      let time = Double(frame) * step
      for voice in 0..<voices {
        let value = likely[start + voice]
        if let from = since[voice] {
          if !(value > Self.ends) {
            found.append(Span(voice: voice, start: from, end: time))
            since[voice] = nil
          }
        } else if value > Self.begins {
          since[voice] = time
        }
      }
      frame += 1
    }
  }

  /// All of it, in order.
  public func spans() -> [Span] {
    let end = Double(frame) * step
    let all = found + since.enumerated().compactMap { voice, from in from.map { Span(voice: voice, start: $0, end: end) } }
    var result: [Span] = []
    var last: [Int: Int] = [:]
    for span in all.sorted(by: { ($0.start, $0.voice) < ($1.start, $1.voice) }) {
      if let index = last[span.voice], span.start - result[index].end <= Self.breath {
        result[index].end = max(result[index].end, span.end)
      } else {
        last[span.voice] = result.count
        result.append(span)
      }
    }
    return result.filter { $0.length >= Self.shortest }
  }

  /// Where one voice is alone, the longest pieces first: this is what a voiceprint is made of.
  public static func alone(_ spans: [Span], voice: Int, most: Double = 60, shortest: Double = 1.0) -> [Range<Double>] {
    // At its ends, somebody else may still be heard.
    let edge = 0.1
    let others = merged(spans.filter { $0.voice != voice })
    var pieces: [Range<Double>] = []
    var next = 0
    for own in merged(spans.filter { $0.voice == voice }) {
      var from = own.lowerBound
      while next < others.count, others[next].upperBound <= own.lowerBound { next += 1 }
      for other in others[next...] {
        if other.lowerBound >= own.upperBound { break }
        if other.lowerBound > from { pieces.append(from..<other.lowerBound) }
        from = max(from, other.upperBound)
      }
      if from < own.upperBound { pieces.append(from..<own.upperBound) }
    }
    var total = 0.0
    var result: [Range<Double>] = []
    for piece in pieces.sorted(by: { $0.upperBound - $0.lowerBound > $1.upperBound - $1.lowerBound }) {
      let (start, end) = (piece.lowerBound + edge, min(piece.upperBound - edge, piece.lowerBound + edge + 10))
      guard end - start >= shortest, total < most else { continue }
      result.append(start..<end)
      total += end - start
    }
    return result
  }

  private static func merged(_ spans: [Span]) -> [Range<Double>] {
    var result: [Range<Double>] = []
    for span in spans.sorted(by: { $0.start < $1.start }) where span.end > span.start {
      if let last = result.last, span.start <= last.upperBound {
        result[result.count - 1] = last.lowerBound..<max(last.upperBound, span.end)
      } else {
        result.append(span.start..<span.end)
      }
    }
    return result
  }

  /// If somebody turns away or coughs, the model may take one person for two. Which voices are really the same.
  public static func same(_ prints: [Int: Voiceprint], likeness: Double = 0.8) -> [Int: Int] {
    var result: [Int: Int] = [:]
    let voices = prints.keys.sorted()
    for (index, voice) in voices.enumerated() {
      result[voice] = voice
      guard let print = prints[voice], print.seconds >= VoiceBook.enough else { continue }
      let match = voices[..<index]
        .filter { result[$0] == $0 && prints[$0]!.seconds >= VoiceBook.enough }
        .map { ($0, print.likeness(to: prints[$0]!)) }
        .max { $0.1 < $1.1 }
      if let match, match.1 >= likeness { result[voice] = match.0 }
    }
    return result
  }
}
