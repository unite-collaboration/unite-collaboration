import Foundation
import Testing

@testable import Hearing

/// Hears words that are written down, as far as they are over in the piece it gets. It finds the place by the loudness: each second of
/// the invented sound has its own.
private struct Script: LiveListener {
  var words: [Track: [Word]]
  var voices: [Span] = []
  var hasSpeakers = true

  /// A tenth of the loudness is the track, the rest is the time.
  static func sound(_ track: Track, _ seconds: Double) -> [Float] {
    (0..<Int(seconds * Double(soundRate))).map { index in
      (track == .room ? 0.1 : 0.5) + Float(index / (soundRate / 10)) * 0.0001
    }
  }

  func words(of samples: [Float]) async throws -> [Word] {
    let first = samples.first ?? 0
    let track: Track = first < 0.45 ? .room : .others
    let from = Double(((first - (track == .room ? 0.1 : 0.5)) / 0.0001).rounded()) / 10
    let to = from + Double(samples.count) / Double(soundRate)
    return (words[track] ?? []).filter { $0.start >= from - 0.1 && $0.end <= to }.map { Word($0.text, $0.start - from, $0.end - from) }
  }

  func speakers() async throws -> any LiveSpeakers {
    guard hasSpeakers else { throw Recorder.NotReady() }
    return Known(voices: voices)
  }

  private actor Known: LiveSpeakers {
    let voices: [Span]
    var seconds = 0.0
    var from: Double?
    init(voices: [Span]) { self.voices = voices }
    func hear(_ samples: [Float]) {
      if from == nil { from = Double((((samples.first ?? 0) - 0.1) / 0.0001).rounded()) / 10 }
      seconds += Double(samples.count) / Double(soundRate)
    }
    func known() -> (spans: [Span], until: Double) {
      let from = from ?? 0
      return (voices.map { Span(voice: $0.voice, start: $0.start - from, end: $0.end - from) }, (seconds / 10).rounded(.down) * 10)
    }
  }
}

/// Sentences of eight words, half a second each, with a pause after each.
private func talk(_ sentences: Int, from: Double = 0.5, pause: Double = 0.6) -> [Word] {
  var time = from
  return (0..<sentences).flatMap { sentence in
    defer { time += pause }
    return (0..<8).map { word in
      defer { time += 0.5 }
      return Word("w\(sentence)x\(word)\(word == 7 ? "." : "")", time, time + 0.4)
    }
  }
}

@Suite("Writing along") struct LiveTests {
  private let folder = FileManager.default.temporaryDirectory.appending(path: "unite-\(UUID().uuidString)")

  private func live(_ script: Script) throws -> Live {
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let folder = folder
    return Live(id: UUID(), listener: script) { folder.appending(path: "\($0.rawValue).wav") }
  }

  private func write(_ samples: [Float], _ track: Track) throws {
    let file = try SoundFile(folder.appending(path: "\(track.rawValue).wav"))
    try file.write(samples)
    try file.close()
  }

  private func said(_ text: LiveText) -> [String] {
    (text.settled + text.open).flatMap { $0.text.split(separator: " ").map { $0.lowercased() } }
  }

  @Test("Every word once, in order, however the pieces fall", arguments: [0.05, 0.3, 0.6, 1.5], [0.5, 0.7, 1.1, 3.0])
  func whole(pause: Double, step: Double) async throws {
    let words = talk(20, pause: pause)
    let live = try live(Script(words: [.room: words], hasSpeakers: false))
    let sound = Script.sound(.room, words.last!.end + 2)
    var before: [LiveLine] = []
    for start in stride(from: 0, to: sound.count, by: Int(step * Double(soundRate))) {
      try write(Array(sound[start..<min(sound.count, start + Int(step * Double(soundRate)))]), .room)
      while try await live.round() {}
      // What is settled never changes.
      let text = await live.text(after: 0)
      #expect(Array(text.settled.prefix(before.count)) == before)
      before = text.settled
    }
    #expect(said(await live.text(after: 0)) == words.map { $0.text.lowercased() })
    #expect(!before.isEmpty)
    #expect(await live.text(after: before.count).settled.isEmpty)
  }

  @Test("Shows a word within a second or two") func soon() async throws {
    let words = talk(1)
    let live = try live(Script(words: [.room: words]))
    let sound = Script.sound(.room, 3)
    try write(sound, .room)
    _ = try await live.round()
    let text = await live.text(after: 0)
    #expect(said(text).count == words.count { $0.end <= 3 })
    #expect(text.open.last?.isOpen == true)
  }

  @Test("Whoever comes later gets what was said before") func late() async throws {
    let words = talk(60)
    let live = try live(Script(words: [.room: words], hasSpeakers: false))
    try write(Script.sound(.room, words.last!.end + 2), .room)
    #expect(try await live.round())
    #expect(await live.text(after: 0).isBehind)
    while try await live.round() {}
    #expect(said(await live.text(after: 0)) == words.map { $0.text.lowercased() })
    #expect(await !live.text(after: 0).isBehind)
  }

  @Test("Says who speaks as soon as it is known") func voices() async throws {
    let words = talk(6)
    let middle = words[24].start - 0.3
    let end = words.last!.end + 2
    let script = Script(
      words: [.room: words], voices: [Span(voice: 0, start: 0, end: middle), Span(voice: 1, start: middle, end: end)])
    let live = try live(script)
    let sound = Script.sound(.room, end)
    try write(Array(sound.prefix(soundRate * 5)), .room)
    _ = try await live.round()
    #expect(await live.text(after: 0).open.allSatisfy { $0.voice == nil })
    try write(Array(sound.dropFirst(soundRate * 5)), .room)
    while try await live.round() {}
    let text = await live.text(after: 0)
    let lines = text.settled + text.open
    #expect(Set(lines.compactMap(\.voice)) == [0, 1])
    #expect(said(text) == words.map { $0.text.lowercased() })
  }

  @Test("Without headphones, nobody is there twice") func echo() async throws {
    let others = talk(4, from: 0.5, pause: 3)
    // The echo comes later and is understood worse. In the pauses, somebody answers.
    let answers = [5.2, 12.2].flatMap { [Word("Yes,", $0, $0 + 0.3), Word("exactly.", $0 + 0.4, $0 + 0.8)] }
    let echo = others.enumerated().map { Word($0 % 3 == 0 ? "hm" : $1.text, $1.start + 0.1, $1.end + 0.1) }
    let live = try live(
      Script(words: [.others: others, .room: (echo + answers).sorted { $0.start < $1.start }], hasSpeakers: false))
    for track in Track.allCases { try write(Script.sound(track, others.last!.end + 2), track) }
    while try await live.round() {}
    let text = await live.text(after: 0)
    let room = (text.settled + text.open).filter { $0.track == .room }.map(\.text)
    #expect(room == ["Yes, exactly.", "Yes, exactly."])
  }

  @Test("Silence costs nothing and says nothing") func silence() async throws {
    let live = try live(Script(words: [.room: talk(9)]))
    try write([Float](repeating: 0, count: soundRate * 40), .room)
    while try await live.round() {}
    let text = await live.text(after: 0)
    #expect(text.settled.isEmpty && text.open.isEmpty)
  }

  @Test("The recorder writes along only while somebody looks") @MainActor func recorder() async throws {
    let capture = FakeCapture()
    let script = Script(words: [:])
    let recorder = Recorder(folder: folder, capture: capture, listener: FakeListener(), live: script)
    #expect(await recorder.liveText(after: 0) == nil)
    await recorder.start(account: "one", meeting: "m", title: "")
    let text = try #require(await recorder.liveText(after: 0))
    #expect(text.id == recorder.current?.id)
    capture.hear(2)
    await recorder.stop()
    #expect(await recorder.liveText(after: 0) == nil)
    await recorder.finishWork()
    #expect(recorder.understood(of: "one").count == 1)
  }
}
