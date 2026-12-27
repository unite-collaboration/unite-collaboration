@preconcurrency import AVFoundation
import Foundation
import Testing

@testable import Ears
@testable import Hearing

/// With the real models and real voices. Takes a few minutes, so it needs `VOICES`: see `scripts/voices.sh`.
@Suite("Ear", .serialized, .enabled(if: Reading.folder != nil)) struct EarTests {
  static let ear = Ear()
  static let folder: URL = {
    let folder = FileManager.default.temporaryDirectory.appending(path: "unite-ear")
    try! FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return folder
  }()

  /// What speaker number so-and-so reads as the next.
  static func reading(_ speaker: Int, _ number: Int) -> Reading {
    let name = Reading.speakers[speaker]
    return Reading.english[name]![number]
  }

  static func conversation(_ people: [Int], turns: Int, from: Int = 0) -> [Reading] {
    var next: [Int: Int] = [:]
    var random = SystemOrder(people.count * 31 + from)
    var last = -1
    return (0..<turns).map { turn in
      // Everybody once, then as it comes.
      var person = turn < people.count ? turn : random.next(people.count)
      if person == last { person = (person + 1) % people.count }
      last = person
      next[person, default: from] += 1
      return reading(people[person], next[person]! - 1)
    }
  }

  static func understand(_ room: Meeting, _ name: String) async throws -> Understood { try await understand(room, nil, name) }

  static func understand(_ room: Meeting?, _ others: Meeting?, _ name: String) async throws -> Understood {
    var sounds: [Track: URL] = [:]
    let folder = folder.appending(path: name)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    if let room { sounds[.room] = try room.write("room", in: folder) }
    if let others { sounds[.others] = try others.write("others", in: folder) }
    let begin = ContinuousClock.now
    let result = try await ear.understand(sounds)
    let seconds = Double((room ?? others)!.samples.count) / Double(soundRate)
    print("▸ \(name): \(Int(seconds)) s of sound in \(ContinuousClock.now - begin)")
    return result
  }

  @Test("Loads everything") func loads() async throws {
    let begin = ContinuousClock.now
    try await Models.fetch { _ in }
    print("▸ models: \(ContinuousClock.now - begin)")
    #expect(Models.areHere)
    #expect(Reading.speakers.count >= 16)
  }

  @Test("In one room, with one to eight people", arguments: [1, 2, 3, 4, 6, 8])
  func room(count: Int) async throws {
    let meeting = try Meeting(Self.conversation(Array(0..<count), turns: max(6, count * 2 + 2)))
    let result = try await Self.understand(meeting, "room-\(count)")
    let score = Score(result, meeting.turns)
    print("▸ room with \(count): \(score)")
    #expect(score.errors < 0.12)
    #expect(score.right > 0.9)
    #expect(abs(score.voices - count) <= (count > 4 ? 1 : 0))
    #expect(!result.isOnline)
  }

  @Test("Far from the microphone, with an echo and a fan") func far() async throws {
    var meeting = try Meeting(Self.conversation([3, 9, 12, 14], turns: 10))
    let noise = Sounds.noise(meeting.samples.count, 0.01)
    meeting.samples = zip(Sounds.inRoom(meeting.samples, delay: 0.01, loud: 0.3), noise).map(+)
    let result = try await Self.understand(meeting, "far")
    let score = Score(result, meeting.turns)
    print("▸ far away: \(score)")
    #expect(score.errors < 0.2)
    #expect(score.right > 0.85)
  }

  @Test("People who interrupt each other") func interrupting() async throws {
    let meeting = try Meeting(Self.conversation([5, 10, 15], turns: 9), gap: -0.6)
    let result = try await Self.understand(meeting, "interrupting")
    let score = Score(result, meeting.turns)
    print("▸ interrupting: \(score)")
    score.explain(result, meeting.turns)
    #expect(score.errors < 0.25)
    #expect(score.right > 0.8)
  }

  /// Everybody waits for the other side: what one side says is silence on the other one.
  private static func call(me: [Int], others: [Int]) throws -> (room: Meeting, others: Meeting) {
    let mine = conversation(me, turns: 5, from: 4)
    let theirs = conversation(others, turns: 5, from: 4)
    var (room, far) = (try Meeting([]), try Meeting([]))
    for (one, two) in zip(mine, theirs) {
      for isMine in [true, false] {
        let sound = try (isMine ? one : two).samples()
        let start = Double(room.samples.count) / Double(soundRate)
        let turn = Meeting.Turn(
          speaker: (isMine ? one : two).speaker, words: Meeting.words((isMine ? one : two).text), start: start,
          end: start + Double(sound.count) / Double(soundRate))
        let pause = [Float](repeating: 0, count: soundRate / 2)
        let silence = [Float](repeating: 0, count: sound.count)
        room.samples += (isMine ? sound : silence) + pause
        far.samples += (isMine ? silence : sound) + pause
        if isMine { room.turns.append(turn) } else { far.turns.append(turn) }
      }
    }
    return (room, far)
  }

  @Test("Online with headphones") func headphones() async throws {
    let (room, others) = try Self.call(me: [2], others: [7, 11, 13])
    let result = try await Self.understand(room, others, "headphones")
    let score = Score(result, room.turns + others.turns)
    print("▸ headphones: \(score)")
    score.explain(result, room.turns + others.turns)
    #expect(result.isOnline)
    #expect(score.errors < 0.12)
    #expect(score.right > 0.93)
    let inRoom = Set(result.lines.map(\.line.voice)).filter { $0.track == .room }
    #expect(inRoom.count == 1)
  }

  @Test("Online with loudspeakers: nobody is there twice", arguments: [0.1, 0.4, 0.8] as [Float])
  func loudspeakers(loud: Float) async throws {
    var (room, others) = try Self.call(me: [2, 6], others: [7, 11])
    let echo = Sounds.inRoom(others.samples, delay: 0.06, loud: loud)
    room.samples = zip(zip(room.samples, echo).map(+), Sounds.noise(echo.count, 0.004)).map(+)
    let result = try await Self.understand(room, others, "loudspeakers-\(loud)")
    let score = Score(result, room.turns + others.turns)
    print("▸ loudspeakers \(loud): \(score)")
    score.explain(result, room.turns + others.turns)
    #expect(result.isOnline)
    #expect(score.errors < 0.15)
    #expect(score.right > 0.85)
  }

  @Test("Music, noise and silence are nobody") func nothing() async throws {
    var quiet = try Meeting([])
    quiet.samples = [Float](repeating: 0, count: soundRate * 12)
    #expect(try await Self.understand(quiet, quiet, "silence").lines.isEmpty)
    var noise = quiet
    noise.samples = Sounds.noise(soundRate * 30, 0.05)
    let heard = try await Self.understand(noise, "noise")
    print("▸ noise: \(heard.lines.map(\.line.text))")
    #expect(heard.lines.count <= 1)
    var tone = quiet
    tone.samples = (0..<soundRate * 12).map { sin(Float($0) * 0.17) * 0.3 }
    #expect(try await Self.understand(quiet, tone, "tone").lines.count <= 1)
  }

  @Test("Knows people again in the next meeting, and strangers as strangers") func again() async throws {
    var book = VoiceBook()
    let people = Array(0..<8)
    func person(_ speaker: String) -> Person { Person(kind: .contact, id: speaker, name: speaker) }
    for (number, group) in [Array(people[0..<4]), Array(people[4..<8])].enumerated() {
      let meeting = try Meeting(Self.conversation(group, turns: 10))
      let result = try await Self.understand(meeting, "teach-\(number)")
      let score = Score(result, meeting.turns)
      for voice in result.voices {
        guard let print = voice.print, let speaker = score.who[voice.key] else { continue }
        book.keep([("\(voice.key)", print)], of: "\(number)")
        book.learn("\(voice.key)", of: "\(number)", is: person(speaker))
      }
    }
    var (right, wrong, missed, strangers, taken) = (0, 0, 0, 0, 0)
    for (number, group) in [[0, 5, 8, 12], [3, 4, 9, 13], [1, 7, 10, 14], [2, 6, 11, 15]].enumerated() {
      let meeting = try Meeting(Self.conversation(group, turns: 9, from: 6))
      let result = try await Self.understand(meeting, "again-\(number)")
      let score = Score(result, meeting.turns)
      let prints = Dictionary(uniqueKeysWithValues: result.voices.compactMap { voice in voice.print.map { (voice.key, $0) } })
      let found = book.recognize(prints)
      for (voice, speaker) in score.who {
        let isKnown = people.contains { Reading.speakers[$0] == speaker }
        let scores = book.known.map { known in (known.person.name, prints[voice].map { print in book.score(print, known) } ?? -1) }.sorted { $0.1 > $1.1 }
        print("▸   \(speaker) \(isKnown ? "known" : "stranger") \(prints[voice]?.seconds ?? 0) s: \(scores.prefix(2))")
        switch (isKnown, found[voice]?.name) {
        case (true, speaker): right += 1
        case (true, nil): missed += 1
        case (true, _): wrong += 1
        case (false, nil): strangers += 1
        case (false, _): taken += 1
        }
      }
    }
    print("▸ again: \(right) right, \(missed) missed, \(wrong) wrong; strangers: \(strangers) right, \(taken) taken for somebody")
    #expect(right >= 7)
    #expect(wrong == 0)
    #expect(taken == 0)
  }

  @Test("German, in one go") func german() async throws {
    let readings = Array(Reading.german.prefix(12))
    #expect(readings.count == 12)
    var (errors, count) = (0, 0)
    for reading in readings {
      let text = try await Self.ear.text(of: reading.samples())
      errors += Score.distance(Meeting.words(reading.text), Meeting.words(text))
      count += Meeting.words(reading.text).count
    }
    print("▸ german: \(Double(errors) / Double(count) * 100) % errors")
    // Numbers are written as figures by one and as words by the other.
    #expect(Double(errors) / Double(count) < 0.15)
  }

  #if os(macOS)
    /// Nobody reads "ähm" aloud, but a computer does.
    private func spoken(_ text: String, _ voice: String) throws -> [Float] {
      let url = Self.folder.appending(path: "\(UUID().uuidString).aiff")
      defer { try? FileManager.default.removeItem(at: url) }
      let say = Process()
      say.executableURL = URL(filePath: "/usr/bin/say")
      say.arguments = ["-v", voice, "-o", url.path, text]
      try say.run()
      say.waitUntilExit()
      return try Sounds.read(url)
    }

    @Test("Without ähm") func fillers() async throws {
      for (text, voice, words) in [
        ("Ähm, wir sollten, ähm, das Angebot heute noch schicken.", "Anna", ["angebot", "schicken"]),
        ("Wir sollten, äh, das Angebot heute noch schicken.", "Anna", ["angebot", "schicken"]),
        ("Wir sollten, ehm, das Angebot, öh, heute noch schicken.", "Anna", ["angebot", "schicken"]),
        ("Ich glaube, em, wir sollten das Angebot heute noch schicken.", "Anna", ["angebot", "schicken"]),
        ("Um, I think we should, uh, send the offer today.", "Samantha", ["send", "offer"]),
      ] {
        let raw = try await Self.ear.text(of: spoken(text, voice))
        let clean = Cleaning.clean(raw)
        print("▸ \(raw) → \(clean)")
        let heard = Meeting.words(clean)
        #expect(words.allSatisfy(heard.contains))
        #expect(!heard.contains { ["ähm", "äh", "um", "uh", "uhm", "im"].contains($0) })
      }
    }
  #endif

  @Test("A single word") func short() async throws {
    let word = Array(try Self.reading(0, 0).samples().prefix(soundRate / 2))
    _ = try await Self.ear.text(of: word)
    _ = try await Self.ear.text(of: [0, 0, 0])
    var meeting = try Meeting([])
    meeting.samples = word + word
    _ = try await Self.understand(meeting, "short")
  }
}

/// The same order every time.
struct SystemOrder {
  private var state: UInt64
  init(_ seed: Int) { state = UInt64(seed) &* 2_654_435_761 &+ 11 }
  mutating func next(_ below: Int) -> Int {
    state = state &* 6_364_136_223_846_793_005 &+ 1_442_695_040_888_963_407
    return Int((state >> 33) % UInt64(below))
  }
}

@Suite("Resampler") struct ResamplerTests {
  @Test("Whatever a device gives", arguments: [8_000, 16_000, 24_000, 44_100, 48_000, 96_000], [1, 2, 4])
  func formats(rate: Double, channels: UInt32) throws {
    let layout = channels > 2 ? AVAudioChannelLayout(layoutTag: kAudioChannelLayoutTag_DiscreteInOrder | channels) : nil
    let format =
      layout.map { AVAudioFormat(standardFormatWithSampleRate: rate, channelLayout: $0) }
      ?? AVAudioFormat(standardFormatWithSampleRate: rate, channels: channels)!
    let resampler = try #require(Resampler(from: format))
    var result: [Float] = []
    for piece in 0..<20 {
      let count = Int(rate / 10)
      let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(count))!
      buffer.frameLength = AVAudioFrameCount(count)
      for channel in 0..<Int(channels) {
        for index in 0..<count {
          // Nothing is plugged into the last of four.
          buffer.floatChannelData![channel][index] = channel == 3 ? 0 : 0.5 * sin(Float(Double(piece * count + index) / rate * 440 * 2 * .pi))
        }
      }
      result += resampler.convert(buffer)
    }
    #expect(abs(result.count - soundRate * 2) < 400)
    let loud = Echo.loudness(of: Array(result.dropFirst(4_000).dropLast(4_000)))
    #expect(loud.allSatisfy { $0 > 0.15 && $0 < 1.1 }, "\(loud.min() ?? 0) \(loud.max() ?? 0)")
  }
}
