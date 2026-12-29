import Foundation

/// A line of a meeting that still goes on. It is only a preview: once the meeting is over, all of it is understood anew, with more
/// time and knowing how it went on.
public struct LiveLine: Codable, Equatable, Sendable {
  public var at: Double
  public var track: Track
  /// Who of this track, as soon as that is known. It takes the model about ten seconds.
  public var voice: Int?
  public var text: String
  /// Somebody is still speaking, and the last words can change.
  public var isOpen: Bool
}

/// What a page does not have yet.
public struct LiveText: Codable, Equatable, Sendable {
  public var id: UUID
  /// Those that never change any more, from the one the page asked for.
  public var settled: [LiveLine]
  /// Everything after them. It takes the place of what was here before.
  public var open: [LiveLine]
  /// Somebody opened it in the middle of a meeting, and what was said before is still being understood.
  public var isBehind: Bool
}

/// Understands short pieces while somebody still speaks.
public protocol LiveListener: Sendable {
  /// At most `LiveTrack.longest` seconds. The times count from the first sample.
  func words(of samples: [Float]) async throws -> [Word]
  /// Somebody who follows one track from now on.
  func speakers() async throws -> any LiveSpeakers
}

/// Follows who speaks when.
public protocol LiveSpeakers: Sendable {
  func hear(_ samples: [Float]) async throws
  /// Since the first sample, and up to where it is known.
  func known() async -> (spans: [Span], until: Double)
}

/// Decides which words of a track are certain. The model hears each piece again and again while it grows, because it understands a
/// word better once it knows the next ones. A piece ends where nobody speaks, never in the middle of a word.
struct LiveTrack: Sendable {
  /// The model hears 15 seconds at once.
  static let longest = 14.0
  /// Whoever is silent for that long has finished.
  static let silence = 0.9
  /// From here on, a piece may end at a sentence.
  static let enough = 8.0

  /// Where the piece begins that is still heard again and again.
  private(set) var from = 0.0
  /// Certain, but not yet in a line that never changes.
  var said: [Word] = []
  private(set) var open: [Word] = []

  /// Nothing was to be heard until then.
  mutating func skip(to end: Double) {
    said += open
    open = []
    from = max(from, end - 0.2)
  }

  /// - Parameters:
  ///   - words: everything in the piece from `from` to `end`
  ///   - isFull: there is no room for more, so it has to end somewhere
  mutating func take(_ words: [Word], until end: Double, isFull: Bool) {
    guard let last = words.last else {
      open = []
      // Noise. A word may have just begun.
      if end - from > 3 { from = end - 1 }
      return
    }
    if end - last.end >= Self.silence {
      said += words
      open = []
      from = max(from, last.end + 0.3)
      return
    }
    guard let cut = Self.cut(words, from: from, until: end, isFull: isFull) else {
      open = words
      return
    }
    said += words[...cut]
    open = Array(words[(cut + 1)...])
    let next = open.first?.start ?? end
    from = max(from + 0.1, (words[cut].end + next) / 2, next - 0.3)
  }

  /// After which word the piece can end.
  private static func cut(_ words: [Word], from: Double, until end: Double, isFull: Bool) -> Int? {
    guard isFull || end - from >= enough else { return nil }
    // The last words are the least certain ones.
    let sure = words.indices.dropLast().filter { words[$0].end <= end - 1.5 }
    func pause(_ index: Int) -> Double { words[index + 1].start - words[index].end }
    if let good = sure.last(where: { pause($0) >= (words[$0].endsSentence ? 0.25 : 0.7) }) { return good }
    guard isFull else { return nil }
    if let sentence = sure.last(where: { words[$0].endsSentence }) { return sentence }
    let late = sure.filter { words[$0].end - from > (end - from) / 2 }
    return late.max { pause($0) < pause($1) } ?? sure.last ?? words.indices.last
  }
}

/// Writes along while a meeting is recorded. It reads what is in the files already, so that it can begin at any moment, pause for as
/// long as nobody looks, and never holds up the recording.
public actor Live {
  /// What is older than this never changes.
  static let settles = 30.0
  /// Shorter pieces of new sound are not worth the effort.
  static let least = 0.4

  private let id: UUID
  private let sound: @Sendable (Track) -> URL
  private let listener: any LiveListener
  private var tracks: [Track: LiveTrack] = [.room: LiveTrack(), .others: LiveTrack()]
  /// How far each track was heard, to notice when there is nothing new.
  private var heard: [Track: Int] = [:]
  private var followers: [Track: Follower] = [:]
  private var settled: [LiveLine] = []
  private var open: [LiveLine] = []
  private var isBehind = false

  private struct Follower {
    /// Nobody, if there is no room for the model. Then nobody has a name.
    var speakers: (any LiveSpeakers)?
    /// Where it began to listen, and how far it is.
    var from: Int
    var to: Int
    var spans: [Span] = []
    var until = 0.0
  }

  public init(id: UUID, listener: any LiveListener, sound: @escaping @Sendable (Track) -> URL) {
    self.id = id
    self.listener = listener
    self.sound = sound
  }

  public func text(after count: Int) -> LiveText {
    LiveText(id: id, settled: Array(settled.dropFirst(max(0, count))), open: open, isBehind: isBehind)
  }

  /// When the last word was said that is there already, to measure how far behind the text is.
  var lastWord: Double { tracks.values.compactMap { ($0.open.last ?? $0.said.last)?.end }.max() ?? 0 }

  /// Understands what is new. `true` if there is more already.
  public func round() async throws -> Bool {
    var isMore = false
    // First what the computer plays, to know what of it the microphone has heard as well.
    for track in [Track.others, .room] {
      guard let reader = try? SoundReader(sound(track)) else { continue }
      if try await listen(to: track, reader) { isMore = true }
      try Task.checkCancellation()
      try await follow(track, reader)
      try Task.checkCancellation()
    }
    isBehind = isMore
    write()
    return isMore
  }

  private func listen(to track: Track, _ reader: SoundReader) async throws -> Bool {
    guard var state = tracks[track] else { return false }
    let rate = Double(soundRate)
    let start = Int(state.from * rate)
    let end = min(reader.count, start + Int(LiveTrack.longest * rate))
    // A full piece always gives something away, however little is new in it.
    let isFull = Double(end - start) >= LiveTrack.longest * rate - 1
    guard isFull || Double(end - max(start, heard[track] ?? 0)) >= Self.least * rate else { return false }
    let samples = reader.read(start..<end)
    let until = Double(end) / rate
    if Echo.loudness(of: samples).allSatisfy({ $0 < 0.001 }) {
      state.skip(to: until)
    } else {
      let words = try await listener.words(of: samples)
        .map { Word($0.text, $0.start + state.from, $0.end + state.from) }
      let own = track == .room ? Echo.without(words, saidBy: tracks[.others].map { $0.said + $0.open } ?? []) : words
      if own.isEmpty, !words.isEmpty {
        // All of it is an echo.
        state.take(words, until: until, isFull: isFull)
        let from = state.from
        state = LiveTrack(from: from, said: tracks[track]?.said ?? [])
      } else {
        state.take(own, until: until, isFull: isFull)
      }
    }
    tracks[track] = state
    heard[track] = end
    return reader.count - end > soundRate * 2
  }

  /// Who speaks when. Without it, there are still the words.
  private func follow(_ track: Track, _ reader: SoundReader) async throws {
    guard let first = tracks[track]?.said.first ?? tracks[track]?.open.first else {
      if followers[track] == nil { return }
      return try await hear(track, reader)
    }
    if followers[track] == nil {
      let from = max(0, Int((first.start - 1) * Double(soundRate)))
      let speakers = try? await listener.speakers()
      try Task.checkCancellation()
      followers[track] = Follower(speakers: speakers, from: from, to: from)
    }
    try await hear(track, reader)
  }

  private func hear(_ track: Track, _ reader: SoundReader) async throws {
    guard var follower = followers[track], let speakers = follower.speakers else { return }
    let end = min(reader.count, follower.to + soundRate * 60)
    guard end > follower.to else { return }
    do {
      try await speakers.hear(reader.read(follower.to..<end))
      follower.to = end
      let known = await speakers.known()
      let shift = Double(follower.from) / Double(soundRate)
      follower.until = known.until + shift
      follower.spans = known.spans.map { Span(voice: $0.voice, start: $0.start + shift, end: $0.end + shift) }
    } catch is CancellationError {
      throw CancellationError()
    } catch {
      follower.speakers = nil
    }
    followers[track] = follower
  }

  /// Until when it is known who speaks. For ever, if nobody finds out.
  private func isKnown(_ track: Track) -> Double {
    guard let follower = followers[track], follower.speakers != nil else { return .infinity }
    return follower.until
  }

  private func write() {
    var all: [(line: Line, isKnown: Bool, isOpen: Bool, next: Double?)] = []
    for track in Track.allCases {
      guard let state = tracks[track] else { continue }
      let words = state.said + state.open
      let answers = tracks.filter { $0.key != track }.values.flatMap { $0.said + $0.open }.sorted { $0.start < $1.start }
      let until = followers[track]?.speakers == nil ? 0 : isKnown(track)
      let first = words.first?.start ?? 0
      let near = (followers[track]?.spans ?? []).filter { $0.end > first - 2 }
      let split = words.firstIndex { $0.end > until } ?? words.count
      let known = Turns.lines(of: Array(words[..<split]), spoken: near, in: track, between: answers)
      let rest = Turns.lines(of: Array(words[split...]), spoken: [], in: track, between: answers)
      let lines = known.map { ($0, true) } + rest.map { ($0, false) }
      for (index, (line, isKnown)) in lines.enumerated() {
        let isOpen = state.open.first.map { line.end >= $0.start } ?? false
        all.append((line, isKnown, isOpen, index + 1 < lines.count ? lines[index + 1].0.at : nil))
      }
    }
    all.sort { ($0.line.at, $0.line.voice.track.rawValue) < ($1.line.at, $1.line.voice.track.rawValue) }

    let old = Track.allCases.compactMap { track -> Double? in
      guard let state = tracks[track], heard[track] != nil else { return nil }
      return min(state.from, state.said.isEmpty ? .infinity : isKnown(track))
    }.min().map { $0 - Self.settles } ?? 0
    // One after the other, so that nothing is ever put in between.
    let done = all.prefix { $0.line.end < old && $0.next != nil }
    settled += done.map { Self.live($0.line, $0.isKnown, false) }
    for one in done {
      let track = one.line.voice.track
      if let next = one.next { tracks[track]?.said.removeAll { $0.start < next } }
    }
    open = all.dropFirst(done.count).map { Self.live($0.line, $0.isKnown, $0.isOpen) }
  }

  private static func live(_ line: Line, _ isKnown: Bool, _ isOpen: Bool) -> LiveLine {
    LiveLine(
      at: (line.at * 100).rounded() / 100, track: line.voice.track, voice: isKnown ? line.voice.number : nil, text: line.text,
      isOpen: isOpen)
  }
}

extension LiveTrack {
  init(from: Double, said: [Word]) {
    self.from = from
    self.said = said
  }
}
