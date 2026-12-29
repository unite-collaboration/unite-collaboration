import Foundation

/// Somebody who has a voice: a member, a contact, or only a name.
public struct Person: Codable, Hashable, Sendable {
  public enum Kind: String, Codable, Sendable { case member, contact, name }

  public var kind: Kind
  /// Empty if there is only a name.
  public var id: String
  public var name: String

  public init(kind: Kind, id: String = "", name: String) {
    self.kind = kind
    self.id = kind == .name ? "" : id
    self.name = name.trimmingCharacters(in: .whitespacesAndNewlines)
  }

  /// A name can change, whoever has it stays the same.
  public var key: String {
    kind == .name ? "name:\(name.lowercased())" : "\(kind.rawValue):\(id)"
  }

  public static func == (a: Self, b: Self) -> Bool { a.key == b.key }
  public func hash(into hasher: inout Hasher) { hasher.combine(key) }
}

/// What a voice sounds like in numbers. Nobody can make speech out of it, but it recognizes a person: it goes
/// only to the server of the workspace, for the apps of everybody there, see `SharedVoices.swift`.
public struct Voiceprint: Codable, Equatable, Sendable {
  public var values: [Float]
  /// How long this voice was heard, in seconds. A second is not enough to know somebody.
  public var seconds: Double

  public init(_ values: [Float], seconds: Double) {
    let length = values.reduce(0) { $0 + $1 * $1 }.squareRoot()
    self.values = length > 0 && length.isFinite ? values.map { $0 / length } : []
    self.seconds = seconds
  }

  public func likeness(to other: Voiceprint) -> Double {
    guard !values.isEmpty, values.count == other.values.count else { return -1 }
    return Double(zip(values, other.values).reduce(0) { $0 + $1.0 * $1.1 })
  }

  /// From many pieces of the same voice, the longer ones count for more.
  public static func average(_ parts: [Voiceprint]) -> Voiceprint? {
    let parts = parts.filter { !$0.values.isEmpty }
    guard let size = parts.first?.values.count else { return nil }
    var sum = [Float](repeating: 0, count: size)
    for part in parts where part.values.count == size {
      for index in 0..<size { sum[index] += part.values[index] * Float(part.seconds) }
    }
    let result = Voiceprint(sum, seconds: parts.reduce(0) { $0 + $1.seconds })
    return result.values.isEmpty ? nil : result
  }
}

/// All voices one account knows on this device.
public struct VoiceBook: Codable, Equatable, Sendable {
  /// Less than that says too little about a voice.
  public static let enough = 3.0
  /// Whoever is in the meeting anyway may sound a bit different today.
  static let sureOfAttendee = 0.45
  static let sure = 0.6
  /// How much closer somebody has to be than the next one.
  static let margin = 0.08
  static let mostSamples = 10
  /// Long enough to put a name to a voice after the meeting.
  static let keepsUnknown: TimeInterval = 7 * 24 * 3600

  public struct Sample: Codable, Equatable, Sendable {
    /// Which voice of which meeting, so that a correction finds it again.
    var source: String
    var print: Voiceprint
    var date: Date
    /// What everybody knows it by. None before voices were shared.
    var id: UUID?
    /// The server has it. If it is gone there, somebody has deleted it for everybody.
    var isShared: Bool?
  }

  public struct Known: Codable, Equatable, Sendable {
    public var person: Person
    var samples: [Sample]
    public var lastHeard: Date { samples.map(\.date).max() ?? .distantPast }
    /// How much of this voice there is to compare with, in seconds.
    public var seconds: Double { samples.reduce(0) { $0 + $1.print.seconds } }
    public var meetings: Int { Set(samples.map { $0.source.split(separator: "/").first ?? "" }).count }
  }

  /// A voice of a meeting, whether somebody has said whose it is or not.
  struct Heard: Codable, Equatable, Sendable {
    var meeting: String
    /// What the transcript calls it.
    var label: String
    var print: Voiceprint
    var date: Date
    var source: String { "\(meeting)/\(label)" }
  }

  public private(set) var known: [Known] = []
  private(set) var heard: [Heard] = []
  /// Whether this person wants voices to be recognized at all. Nothing is kept otherwise.
  public private(set) var isOn = true

  /// All of these are missing in books from before voices were shared.
  /// Deleted here, and not yet on the server.
  var deleted: [UUID]?
  /// Who does not want to be recognized, by `Person.key`.
  var refused: Set<String>?
  /// Meetings in which nobody is to be recognized.
  private(set) var quiet: Set<String>?

  public init() {}

  public mutating func turn(on isOn: Bool) {
    self.isOn = isOn
    if !isOn { forgetAll() }
  }

  /// Somebody in this meeting does not want voices to be compared.
  public mutating func turn(on isOn: Bool, in meeting: String) {
    var meetings = quiet ?? []
    if isOn {
      meetings.remove(meeting)
    } else {
      meetings.insert(meeting)
      heard.removeAll { $0.meeting == meeting }
    }
    quiet = meetings.isEmpty ? nil : meetings
  }

  public func isQuiet(in meeting: String) -> Bool { quiet?.contains(meeting) ?? false }

  // MARK: Recognizing

  /// Whose voices these are. Rather nobody than the wrong person: a wrong name in a transcript is worse than "Person 1".
  public func recognize(_ voices: [VoiceKey: Voiceprint], attendees: [Person] = []) -> [VoiceKey: Person] {
    let expected = Set(attendees.map(\.key))
    let found = voices.compactMap { voice, print in
      closest(to: print, expected: expected).map { (voice: voice, person: $0.person, score: $0.score) }
    }
    // Nobody speaks with two voices in one track, except if one voice was taken for two: then both are very close.
    var result: [VoiceKey: Person] = [:]
    for match in found.sorted(by: { $0.score > $1.score }) {
      let isTaken = result.contains { $0.value == match.person && $0.key.track == match.voice.track }
      if !isTaken || match.score >= Self.sure + 0.1 { result[match.voice] = match.person }
    }
    return result
  }

  private func closest(to print: Voiceprint, expected: Set<String>) -> (person: Person, score: Double)? {
    guard print.seconds >= Self.enough else { return nil }
    let scores = known.map { ($0.person, score(print, $0)) }.sorted { $0.1 > $1.1 }
    guard let best = scores.first else { return nil }
    let isExpected = expected.contains(best.0.key)
    guard best.1 >= (isExpected ? Self.sureOfAttendee : Self.sure) else { return nil }
    // Between somebody who is there and somebody who is not, whoever is there is more likely.
    let next = scores.dropFirst().first { !isExpected || expected.contains($0.0.key) || $0.1 > best.1 - 0.03 }
    return best.1 - (next?.1 ?? -1) >= Self.margin ? best : nil
  }

  /// Voices of a meeting that sound like somebody who is known, for example since a moment ago. The recording took them for
  /// different people, so they have to be as close as in `recognize`.
  public func matches(in meeting: String, attendees: [Person] = []) -> [(label: String, person: Person)] {
    guard isOn, !isQuiet(in: meeting) else { return [] }
    let expected = Set(attendees.map(\.key))
    return heard.filter { $0.meeting == meeting }.compactMap { voice in
      guard let best = closest(to: voice.print, expected: expected), best.score >= Self.sure + 0.1 else { return nil }
      return (voice.label, best.person)
    }
  }

  /// The same meeting went on, perhaps hours later: what its transcript calls these voices already.
  public func again(_ voices: [VoiceKey: Voiceprint], of meeting: String) -> [VoiceKey: String] {
    let before = heard.filter { $0.meeting == meeting }
    var found: [(voice: VoiceKey, label: String, score: Double)] = []
    for (voice, print) in voices where print.seconds >= Self.enough {
      let scores = before.map { ($0.label, print.likeness(to: $0.print)) }.sorted { $0.1 > $1.1 }
      guard let best = scores.first, best.1 >= Self.sureOfAttendee else { continue }
      if best.1 - (scores.dropFirst().first?.1 ?? -1) >= Self.margin { found.append((voice, best.0, best.1)) }
    }
    var result: [VoiceKey: String] = [:]
    for match in found.sorted(by: { $0.score > $1.score }) {
      let isTaken = result.contains { $0.value == match.label && $0.key.track == match.voice.track }
      if !isTaken || match.score >= Self.sure + 0.1 { result[match.voice] = match.label }
    }
    return result
  }

  func score(_ print: Voiceprint, _ known: Known) -> Double {
    // The best two of all: people sound different on the phone and in a room.
    let best = known.samples.map { print.likeness(to: $0.print) }.sorted(by: >).prefix(2)
    guard let first = best.first else { return -1 }
    return best.count > 1 ? first * 0.7 + best[1] * 0.3 : first
  }

  // MARK: Learning

  /// Keeps the voices of a transcript under the names they have there, until somebody says who it is.
  public mutating func keep(_ voices: [(label: String, print: Voiceprint)], of meeting: String, now: Date = .now) {
    guard isOn else { return }
    forgetOld(now: now)
    guard !isQuiet(in: meeting) else { return }
    for label in Set(voices.map(\.label)) {
      let parts = voices.filter { $0.label == label }.map(\.print)
      let print = parts.count == 1 ? parts[0] : Voiceprint.average(parts)
      guard var print, print.seconds >= Self.enough else { continue }
      // From an earlier part of the same meeting.
      if let before = heard.first(where: { $0.meeting == meeting && $0.label == label }) {
        print = Voiceprint.average([before.print, print]) ?? print
      }
      heard.removeAll { $0.meeting == meeting && $0.label == label }
      heard.append(Heard(meeting: meeting, label: label, print: print, date: now))
    }
  }

  /// Somebody has said who this is. Whoever it was taken for before loses this sample again.
  /// `false` if the voice is not known here, for example because somebody else recorded the meeting.
  @discardableResult
  public mutating func learn(_ label: String, of meeting: String, is person: Person, now: Date = .now) -> Bool {
    let source = "\(meeting)/\(label)"
    // A name can be corrected long after, and by somebody else than whoever recorded the meeting.
    let print =
      heard.first { $0.source == source }?.print ?? known.lazy.flatMap(\.samples).first { $0.source == source }?.print
    guard isOn, let print else { return false }
    if known.contains(where: { $0.person == person && $0.samples.contains { $0.source == source } }) { return true }
    unlearn(source: source)
    guard refused?.contains(person.key) != true else { return false }
    var one = known.first { $0.person == person } ?? Known(person: person, samples: [])
    one.person = person
    one.samples.append(Sample(source: source, print: print, date: now, id: UUID()))
    while one.samples.count > Self.mostSamples {
      // What is shortest helps least.
      let least = one.samples.dropLast().indices.min { one.samples[$0].print.seconds < one.samples[$1].print.seconds }
      guard let least else { break }
      noteDeleted([one.samples.remove(at: least)])
    }
    known.removeAll { $0.person == person }
    known.append(one)
    return true
  }

  /// The transcript calls somebody something else now.
  public mutating func rename(_ label: String, to other: String, of meeting: String) {
    guard label != other, let index = heard.firstIndex(where: { $0.meeting == meeting && $0.label == label }) else { return }
    let old = heard[index].source
    if let same = heard.firstIndex(where: { $0.meeting == meeting && $0.label == other }) {
      // Two voices turned out to be one person. Each stays a sample of its own.
      if heard[same].print.seconds >= heard[index].print.seconds {
        heard.remove(at: index)
        return
      }
      heard.remove(at: same)
      rename(label, to: other, of: meeting)
      return
    }
    heard[index].label = other
    let new = heard[index].source
    for person in known.indices {
      for sample in known[person].samples.indices where known[person].samples[sample].source == old {
        noteDeleted([known[person].samples[sample]])
        known[person].samples[sample] = Sample(
          source: new, print: known[person].samples[sample].print, date: known[person].samples[sample].date, id: UUID())
      }
    }
  }

  private mutating func unlearn(source: String) {
    remove { _, sample in sample.source == source }
  }

  /// - Parameter isNews: whether the others have to hear of it.
  mutating func remove(isNews: Bool = true, where isGone: (Person, Sample) -> Bool) {
    for index in known.indices {
      let person = known[index].person
      if isNews { noteDeleted(known[index].samples.filter { isGone(person, $0) }) }
      known[index].samples.removeAll { isGone(person, $0) }
    }
    known.removeAll(where: \.samples.isEmpty)
  }

  private mutating func noteDeleted(_ samples: [Sample]) {
    let ids = samples.filter { $0.isShared == true }.compactMap(\.id)
    if !ids.isEmpty { deleted = (deleted ?? []) + ids }
  }

  /// Named by somebody else.
  mutating func put(_ sample: Sample, of person: Person) {
    if let index = known.firstIndex(where: { $0.person == person }) {
      known[index].samples.append(sample)
    } else {
      known.append(Known(person: person, samples: [sample]))
    }
  }

  mutating func changeSamples(_ change: (Person, inout Sample) -> Void) {
    for person in known.indices {
      for sample in known[person].samples.indices { change(known[person].person, &known[person].samples[sample]) }
    }
  }

  /// This was not that person after all.
  public mutating func unlearn(_ label: String, of meeting: String) { unlearn(source: "\(meeting)/\(label)") }

  // MARK: Forgetting

  /// For everybody in the workspace.
  public mutating func forget(_ person: Person) { remove { one, _ in one == person } }

  /// Voices nobody has put a name to.
  public mutating func forgetOld(now: Date = .now) {
    heard.removeAll { now.timeIntervalSince($0.date) > Self.keepsUnknown }
  }

  /// The transcript is gone, and with it the voices nobody has a name for. What people have confirmed stays, and so does
  /// that somebody there did not want it: the meeting may be recorded again.
  public mutating func forget(meeting: String) { heard.removeAll { $0.meeting == meeting } }

  /// Only on this device. The others keep theirs.
  public mutating func forgetAll() { (known, heard, deleted) = ([], [], nil) }
}
