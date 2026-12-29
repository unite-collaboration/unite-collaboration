import FluidAudio
import Foundation
import Hearing
import OSLog
#if os(iOS)
  import os
#endif

/// The package does not say so, but these are used by one meeting at a time, and only here.
private struct Own<Value>: @unchecked Sendable {
  let value: Value
  init(_ value: Value) { self.value = value }
}

/// Understands what was recorded, on this device. Nothing of it is ever sent anywhere.
public actor Ear: Listener, Writer, LiveListener {
  private let isReady: @Sendable () -> Bool
  private let onBroken: @Sendable () -> Void
  private var speech: AsrManager?
  private var listening: Own<Nemotron3Models>?
  private var letGo: Task<Void, Never>?
  private let log = Logger(subsystem: "unite", category: "ear")

  public init(_ models: Models) {
    isReady = { Models.areHere }
    onBroken = { Task { @MainActor in models.broken() } }
  }

  /// For the tests, which load them by themselves.
  init() {
    isReady = { true }
    onBroken = {}
  }

  // MARK: Dictation

  public func prepare() async { _ = try? await loadSpeech() }

  public func text(of samples: [Float]) async throws -> String {
    let speech = try await loadSpeech()
    defer { letGoLater() }
    // The model needs a second at least, and hears the last word better if something comes after it.
    let padded = samples + [Float](repeating: 0, count: max(soundRate - samples.count, soundRate / 3))
    var state = try TdtDecoderState(decoderLayers: await speech.decoderLayerCount)
    return try await speech.transcribe(padded, decoderState: &state).text
  }

  // MARK: While somebody speaks

  public func words(of samples: [Float]) async throws -> [Word] {
    try Self.checkMemory(speech == nil ? 500 : 150)
    let speech = try await loadSpeech()
    defer { letGoLater() }
    let padded = samples + [Float](repeating: 0, count: max(0, soundRate - samples.count))
    var state = try TdtDecoderState(decoderLayers: await speech.decoderLayerCount)
    let result = try await speech.transcribe(padded, decoderState: &state)
    return Turns.trimmed(buildWordTimings(from: result.tokenTimings ?? []).map { Word($0.word, $0.startTime, $0.endTime) })
  }

  public func speakers() async throws -> any LiveSpeakers {
    try Self.checkMemory(listening == nil ? 400 : 150)
    return Follower(try await loadSpeakers())
  }

  /// The system ends an app that takes too much, and the recording with it. Rather nothing is written along.
  private static func checkMemory(_ megabytes: Int) throws {
    #if os(iOS)
      if os_proc_available_memory() < megabytes * 1_000_000 { throw Recorder.NotReady() }
    #endif
  }

  // MARK: Meetings

  public func understand(_ sounds: [Track: URL]) async throws -> Understood {
    guard isReady() else { throw Recorder.NotReady() }
    var sounds = sounds
    var made: [URL] = []
    defer { for url in made { try? FileManager.default.removeItem(at: url) } }

    let others = try sounds[.others].map { try SoundReader($0).loudness() } ?? []
    if !Self.isAnything(others) { sounds[.others] = nil }

    var echo: (heard: [Float], clean: [Float])?
    #if os(macOS)
      // Without headphones, the microphone also hears the others.
      if let room = sounds[.room], let played = sounds[.others],
        Echo.isAudible(room: try SoundReader(room).loudness(), others: others)
      {
        let clean = room.deletingLastPathComponent().appending(path: "clean.wav")
        made.append(clean)
        try? FileManager.default.removeItem(at: clean)
        try await withoutEcho(room, played, to: clean)
        sounds[.room] = clean
        echo = (try SoundReader(room).loudness(), try SoundReader(clean).loudness())
      }
    #endif

    // One model after the other, so that a phone never holds all of them.
    var words: [Track: [Word]] = [:]
    for (track, url) in sounds { words[track] = try await self.words(in: url) }
    if let echo, let said = words[.room] {
      words[.room] = Echo.without(said, heard: echo.heard, clean: echo.clean, others: others)
    }
    #if os(iOS)
      await drop()
    #else
      letGoLater()
    #endif
    words = words.filter { !$0.value.isEmpty }

    var spans: [Track: [Span]] = [:]
    if !words.isEmpty {
      let models = try await loadSpeakers()
      for track in words.keys { spans[track] = try await speakers(in: sounds[track]!, models.value) }
    }

    var lines: [Track: [Line]] = [:]
    var voices: [Understood.Voice] = []
    if !words.isEmpty {
      let fingerprints = try await load { Own(try await Models.fingerprints()) }
      for track in Track.allCases {
        guard let said = words[track], let who = spans[track] else { continue }
        let (merged, prints) = try await self.voices(who, in: sounds[track]!, fingerprints)
        let others = words.filter { $0.key != track }.flatMap(\.value)
        lines[track] = Turns.lines(of: said, spoken: merged, in: track, between: others)
        for (voice, print) in prints {
          voices.append(.init(key: VoiceKey(track, voice), print: print, seconds: print?.seconds ?? 0))
        }
      }
    }
    if let room = lines[.room], let far = lines[.others] { lines[.room] = Echo.without(room, echoOf: far) }

    let all = Turns.merge(Track.allCases.compactMap { lines[$0] })
    // Whoever only coughed is nobody.
    let heard = Set(all.map(\.voice))
    let known = Set(voices.map(\.key))
    voices = voices.filter { heard.contains($0.key) } + heard.subtracting(known).map { .init(key: $0, print: nil, seconds: 0) }
    voices.sort { ($0.key.track.rawValue, $0.key.number) < ($1.key.track.rawValue, $1.key.number) }
    return Understood(lines: all, voices: voices, isOnline: !(lines[.others] ?? []).isEmpty)
  }

  /// A computer that plays nothing gives perfect silence.
  static func isAnything(_ loudness: [Float]) -> Bool { loudness.count { $0 > 0.001 } > 30 }

  private func words(in url: URL) async throws -> [Word] {
    let reader = try SoundReader(url)
    guard Self.isAnything(reader.loudness()) else { return [] }
    let speech = try await loadSpeech()
    var state = try TdtDecoderState(decoderLayers: await speech.decoderLayerCount)
    let result =
      if reader.seconds < 2 {
        try await speech.transcribe(reader.read(0..<soundRate * 2), decoderState: &state)
      } else {
        try await speech.transcribeDiskBacked(url, decoderState: &state)
      }
    return Turns.trimmed(buildWordTimings(from: result.tokenTimings ?? []).map { Word($0.word, $0.startTime, $0.endTime) })
  }

  private func speakers(in url: URL, _ models: Nemotron3Models) async throws -> [Span] {
    let diarizer = Nemotron3Diarizer(config: Models.speakersConfig, models: models)
    var speaking = Speaking(voices: 8, step: Double(Models.speakersConfig.outputFrameSeconds))
    for piece in try SoundReader(url).pieces(of: soundRate * 20) {
      try Task.checkCancellation()
      // Otherwise everything the model gives back stays until the end of the meeting.
      try autoreleasepool {
        diarizer.appendAudio(piece)
        for chunk in try diarizer.processBufferedAudio() { speaking.add(Array(chunk.probabilities.prefix(chunk.frameCount * 8))) }
      }
      await Task.yield()
    }
    for chunk in try diarizer.finishStream() { speaking.add(Array(chunk.probabilities.prefix(chunk.frameCount * 8))) }
    return speaking.spans()
  }

  private func voices(_ spans: [Span], in url: URL, _ fingerprints: Own<OfflineDiarizerManager>) async throws
    -> ([Span], [Int: Voiceprint?])
  {
    let sound = try AudioSourceFactory().makeDiskBackedSource(from: url, targetSampleRate: soundRate).source
    let end = Double(sound.sampleCount) / Double(soundRate)
    func print(_ pieces: [Range<Double>]) async throws -> Voiceprint? {
      let pieces = pieces.map { $0.clamped(to: 0..<end) }.filter { $0.upperBound - $0.lowerBound > 0.5 }
      guard !pieces.isEmpty else { return nil }
      let values = try await fingerprints.value.embedSpans(audioSource: sound, spans: pieces)
      return Voiceprint.average(zip(values, pieces).map { Voiceprint($0, seconds: $1.upperBound - $1.lowerBound) })
    }
    func each(_ pieces: [Range<Double>]) async throws -> [Voiceprint?] {
      let clear = pieces.map { $0.clamped(to: 0..<end) }
      let good = clear.indices.filter { clear[$0].upperBound - clear[$0].lowerBound > 0.8 }
      guard !good.isEmpty else { return pieces.map { _ in nil } }
      let values = try await fingerprints.value.embedSpans(audioSource: sound, spans: good.map { clear[$0] })
      var result = [Voiceprint?](repeating: nil, count: pieces.count)
      for (index, value) in zip(good, values) {
        result[index] = Voiceprint(value, seconds: clear[index].upperBound - clear[index].lowerBound)
      }
      return result
    }

    // At times, two people who take turns are one voice for the model that hears who speaks when.
    var spans = spans
    var next = (spans.map(\.voice).max() ?? 0) + 1
    for voice in Set(spans.map(\.voice)).sorted() {
      try Task.checkCancellation()
      let pieces = Speaking.pieces(spans, voice: voice)
      let telling = Speaking.telling(pieces, besides: spans, voice: voice)
      let people = Speaking.people(try await each(telling).compactMap { $0 })
      guard people.count > 1 else { continue }
      var known: [Int: Voiceprint] = [:]
      for other in Set(spans.map(\.voice)) where other != voice {
        known[other] = try await print(Speaking.alone(spans, voice: other))
      }
      let names = Speaking.names(people, behind: voice, known: known, next: next)
      next = max(next, names.map { $0.voice + 1 }.max() ?? next)
      let all = try await each(pieces)
      spans = Speaking.apart(spans, voice: voice, pieces: Array(zip(pieces, all)), people: names)
    }

    var prints: [Int: Voiceprint] = [:]
    for voice in Set(spans.map(\.voice)) { prints[voice] = try await print(Speaking.alone(spans, voice: voice)) }
    let same = Speaking.same(prints)
    let merged = spans.map { Span(voice: same[$0.voice] ?? $0.voice, start: $0.start, end: $0.end) }
    var result: [Int: Voiceprint?] = [:]
    for voice in Set(merged.map(\.voice)) {
      result[voice] = Voiceprint.average(prints.filter { (same[$0.key] ?? $0.key) == voice }.map(\.value))
    }
    return (merged, result)
  }

  #if os(macOS)
    private func withoutEcho(_ room: URL, _ others: URL, to clean: URL) async throws {
      let stream = try await load { try await Models.echo() }.makeStream()
      let (room, others) = (try SoundReader(room), try SoundReader(others))
      let file = try SoundFile(clean)
      for start in stride(from: 0, to: room.count, by: soundRate * 10) {
        try Task.checkCancellation()
        let range = start..<min(start + soundRate * 10, room.count)
        try file.write(try await stream.enhance(mic: room.read(range), reference: others.read(range)))
      }
      try file.write(try await stream.flush())
      try file.close()
    }
  #endif

  // MARK: Models

  private func loadSpeech() async throws -> AsrManager {
    guard isReady() else { throw Recorder.NotReady() }
    letGo?.cancel()
    if let speech { return speech }
    let loaded = try await load { try await Models.speech() }
    speech = loaded
    return loaded
  }

  private func loadSpeakers() async throws -> Own<Nemotron3Models> {
    if let listening { return listening }
    let loaded = try await load { Own(try await Models.speakers()) }
    listening = loaded
    letGoLater()
    return loaded
  }

  private func load<T: Sendable>(_ load: @Sendable () async throws -> T) async throws -> T {
    do { return try await load() } catch is CancellationError {
      throw CancellationError()
    } catch {
      log.error("\(error.localizedDescription, privacy: .public)")
      onBroken()
      throw Recorder.NotReady()
    }
  }

  /// Whoever dictates does so again soon, and should not wait. After a while, the memory is for others.
  private func letGoLater() {
    letGo?.cancel()
    letGo = Task {
      try? await Task.sleep(for: .seconds(600))
      if !Task.isCancelled { await drop() }
    }
  }

  private func drop() async {
    letGo?.cancel()
    await speech?.cleanup()
    speech = nil
    listening = nil
  }
}

/// Who speaks when, in one track of a meeting that goes on. The model listens in steps of ten seconds.
private actor Follower: LiveSpeakers {
  private let diarizer: Nemotron3Diarizer
  private var speaking = Speaking(voices: 8, step: Double(Models.speakersConfig.outputFrameSeconds))
  private var until = 0.0
  private var spans: [Span] = []

  init(_ models: Own<Nemotron3Models>) { diarizer = Nemotron3Diarizer(config: Models.speakersConfig, models: models.value) }

  func hear(_ samples: [Float]) throws {
    diarizer.appendAudio(samples)
    let before = until
    try autoreleasepool {
      for chunk in try diarizer.processBufferedAudio() {
        speaking.add(Array(chunk.probabilities.prefix(chunk.frameCount * 8)))
        until += Double(chunk.frameCount) * Double(Models.speakersConfig.outputFrameSeconds)
      }
    }
    if until > before { spans = speaking.spans() }
  }

  func known() -> (spans: [Span], until: Double) { (spans, until) }
}
