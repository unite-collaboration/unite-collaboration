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

  // MARK: Two people taken for one

  /// What one voice said in short pieces, each long enough to hear who it is, and none much longer: somebody else may go on
  /// without a pause.
  public static func pieces(_ spans: [Span], voice: Int) -> [Range<Double>] {
    merged(spans.filter { $0.voice == voice }).flatMap { span -> [Range<Double>] in
      let count = max(1, Int(((span.upperBound - span.lowerBound) / 3).rounded(.up)))
      let length = (span.upperBound - span.lowerBound) / Double(count)
      return (0..<count).map { span.lowerBound + Double($0) * length..<span.lowerBound + Double($0 + 1) * length }
    }
  }

  /// Those of them that say most about whether it is one person: nobody else speaks, and they come from the whole meeting.
  public static func telling(_ pieces: [Range<Double>], besides spans: [Span], voice: Int, most: Int = 40) -> [Range<Double>] {
    let others = merged(spans.filter { $0.voice != voice })
    let good = pieces.filter { piece in
      piece.upperBound - piece.lowerBound >= 1.5
        && !others.contains { $0.lowerBound < piece.upperBound && $0.upperBound > piece.lowerBound }
    }
    guard good.count > most else { return good }
    return (0..<most).map { good[$0 * good.count / most] }
  }

  /// Two voices that were both heard for a while are one person only if they are as alike as this. From far away, two people sound
  /// up to 0.6 alike, and one person more than that.
  static let familiar = 0.65
  static let lengthy = 12.0
  /// A short piece says less about a voice: it belongs to somebody already if it is as alike as this.
  static let similar = 0.45

  /// What the people sound like who hide behind one voice, the one heard longest first. A single one if it is only one person.
  public static func people(_ prints: [Voiceprint]) -> [Voiceprint] {
    var groups = prints.filter { !$0.values.isEmpty }
    while groups.count > 1 {
      var best = (likeness: -2.0, a: 0, b: 1)
      for a in groups.indices {
        for b in (a + 1)..<groups.count {
          let likeness = groups[a].likeness(to: groups[b])
          let areLong = min(groups[a].seconds, groups[b].seconds) >= lengthy
          if likeness > best.likeness, likeness >= (areLong ? familiar : similar) { best = (likeness, a, b) }
        }
      }
      guard best.likeness > -2, let both = Voiceprint.average([groups[best.a], groups[best.b]]) else { break }
      groups[best.a] = both
      groups.remove(at: best.b)
    }
    groups.sort { $0.seconds > $1.seconds }
    // A cough or a laugh sounds like nobody.
    return Array(groups.prefix(1)) + groups.dropFirst().filter { $0.seconds >= 4 }
  }

  /// Which voice each of these people gets: the one of somebody who was heard already, their own, or a new one.
  public static func names(
    _ people: [Voiceprint], behind voice: Int, known: [Int: Voiceprint], next: Int
  ) -> [(voice: Int, print: Voiceprint)] {
    var (left, own, next) = (known, Optional(voice), next)
    return people.map { person in
      let match = left.map { ($0.key, $0.value.likeness(to: person)) }.max { ($0.1, -$0.0) < ($1.1, -$1.0) }
      if let match, match.1 >= familiar {
        left[match.0] = nil
        return (match.0, person)
      }
      if let mine = own {
        own = nil
        return (mine, person)
      }
      next += 1
      return (next - 1, person)
    }
  }

  /// Gives each piece of a voice to the person it sounds like. What is too short to tell belongs to whoever spoke next to it.
  public static func apart(
    _ spans: [Span], voice: Int, pieces: [(range: Range<Double>, print: Voiceprint?)], people: [(voice: Int, print: Voiceprint)]
  ) -> [Span] {
    let who = pieces.map { piece in
      piece.print.flatMap { print in people.max { $0.print.likeness(to: print) < $1.print.likeness(to: print) }?.voice }
    }
    var result = spans.filter { $0.voice != voice }
    for (index, piece) in pieces.enumerated() {
      let near = who.indices.filter { who[$0] != nil }.min {
        distance(pieces[$0].range, piece.range) < distance(pieces[$1].range, piece.range)
      }
      let owner = who[index] ?? near.flatMap { who[$0] } ?? voice
      if let last = result.last, last.voice == owner, last.end == piece.range.lowerBound {
        result[result.count - 1].end = piece.range.upperBound
      } else {
        result.append(Span(voice: owner, start: piece.range.lowerBound, end: piece.range.upperBound))
      }
    }
    return result.sorted { ($0.start, $0.voice) < ($1.start, $1.voice) }
  }

  private static func distance(_ a: Range<Double>, _ b: Range<Double>) -> Double {
    max(0, a.lowerBound - b.upperBound, b.lowerBound - a.upperBound)
  }
}
