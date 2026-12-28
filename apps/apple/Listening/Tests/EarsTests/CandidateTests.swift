@preconcurrency import CoreML
import FluidAudio
import Foundation
import Testing

@testable import Ears
@testable import Hearing

/// German meetings with two or three people, in a room, online and both, understood by different models. What comes out is only
/// written down, and judged afterwards.
@Suite("Candidates", .serialized, .enabled(if: ProcessInfo.processInfo.environment["CANDIDATES"] != nil)) struct CandidateTests {
  struct Speech: Decodable {
    var speaker: String
    var text: String
    var file: String
    var seconds: Double

    func samples() throws -> [Float] { try Sounds.read(CandidateTests.folder.appending(path: file)) }
  }

  static let folder = URL(filePath: ProcessInfo.processInfo.environment["CANDIDATES"] ?? "/")
  static let speeches: [String: [Speech]] = {
    let data = try! Data(contentsOf: folder.appending(path: "speeches.json"))
    return Dictionary(grouping: try! JSONDecoder().decode([Speech].self, from: data), by: \.speaker)
  }()
  static let people = speeches.keys.sorted()

  static func write(_ values: [String: Any]) throws {
    let url = URL(filePath: ProcessInfo.processInfo.environment["RESULTS"]!)
    if !FileManager.default.fileExists(atPath: url.path) { try Data().write(to: url) }
    let file = try FileHandle(forWritingTo: url)
    defer { try? file.close() }
    try file.seekToEnd()
    try file.write(contentsOf: try JSONSerialization.data(withJSONObject: values) + Data("\n".utf8))
  }

  // MARK: Meetings

  enum Scene: String, CaseIterable {
    case room2, room3, far2, far3, headphones2, headphones3, loudspeakers2, hybrid3, hybrid3OnPhone

    /// How many are in the room, and how many somewhere else.
    var people: (here: Int, there: Int) {
      switch self {
      case .room2, .far2: (2, 0)
      case .room3, .far3: (3, 0)
      case .headphones2, .loudspeakers2: (1, 1)
      case .headphones3: (1, 2)
      case .hybrid3, .hybrid3OnPhone: (2, 1)
      }
    }
  }

  /// Everybody has another turn, with a pause or a bit too early.
  static func stage(_ scene: Scene, _ number: Int) throws -> (room: Meeting, others: Meeting?) {
    let count = scene.people.here + scene.people.there
    var random = SystemOrder(number * 101 + count)
    let first = (number * 7 + Scene.allCases.firstIndex(of: scene)! * 3) % people.count
    let group = (0..<count).map { people[(first + $0 * 4) % people.count] }
    var (room, others) = (try Meeting([]), try Meeting([]))
    var (last, end) = (-1, 0)
    for turn in 0..<12 {
      var person = turn < count ? turn : random.next(count)
      if person == last { person = (person + 1) % count }
      last = person
      let speech = speeches[group[person]]![(turn + number) % speeches[group[person]]!.count]
      let sound = try speech.samples()
      let start = max(0, end + (turn == 0 ? 0 : (random.next(11) - 3) * soundRate / 10))
      end = start + sound.count
      let isHere = person < scene.people.here
      let one = Meeting.Turn(
        speaker: speech.speaker, words: Meeting.words(speech.text), start: Double(start) / Double(soundRate),
        end: Double(end) / Double(soundRate))
      for index in [true, false] {
        var meeting = index ? room : others
        meeting.samples += [Float](repeating: 0, count: max(0, end - meeting.samples.count))
        if index == isHere {
          for (offset, sample) in sound.enumerated() { meeting.samples[start + offset] += sample }
          meeting.turns.append(one)
        }
        if index { room = meeting } else { others = meeting }
      }
    }
    func mix(_ a: [Float], _ b: [Float]) -> [Float] { zip(a, b).map(+) }
    let length = room.samples.count
    switch scene {
    case .room2, .room3: room.samples = mix(Sounds.inRoom(room.samples, delay: 0, loud: 0.8), Sounds.noise(length, 0.003))
    case .far2, .far3: room.samples = mix(Sounds.inRoom(room.samples, delay: 0.01, loud: 0.25), Sounds.noise(length, 0.01))
    case .headphones2, .headphones3: room.samples = mix(room.samples, Sounds.noise(length, 0.002))
    case .loudspeakers2, .hybrid3, .hybrid3OnPhone:
      let echo = Sounds.inRoom(others.samples, delay: 0.06, loud: 0.5)
      room.samples = mix(mix(Sounds.inRoom(room.samples, delay: 0, loud: 0.7), echo), Sounds.noise(length, 0.004))
    }
    if scene.people.there == 0 { return (room, nil) }
    // A phone hears whoever is online only through the loudspeaker.
    if scene == .hybrid3OnPhone {
      room.turns = (room.turns + others.turns).sorted { $0.start < $1.start }
      return (room, nil)
    }
    return (room, others)
  }

  enum Model: String, CaseIterable { case ultra, ultraApart, nanoPause, nanoPause30 }
  static let chosen = Model.allCases.filter {
    (ProcessInfo.processInfo.environment["MODEL"] ?? "").split(separator: " ").contains(Substring($0.rawValue))
  }

  static let nano = Task {
    let repo = Repo.cohereTranscribe2NanoCoreml
    try await ModelHub.download(repo, to: MLModelConfigurationUtils.defaultModelsDirectory())
    let folder = MLModelConfigurationUtils.defaultModelsDirectory(for: repo)
    return try await CoherePipeline.loadModels(encoderDir: folder, decoderDir: folder, vocabDir: folder, model: .transcribe2Nano)
  }

  /// Fluid Speech Pro by FluidVoice, CC BY 4.0. The same shape as Parakeet v3, only one file has another name.
  static let fluid = Task {
    let configuration = MLModelConfiguration()
    configuration.computeUnits = .cpuAndNeuralEngine
    let models = try AsrModels.loadLocal(
      from: URL(filePath: ProcessInfo.processInfo.environment["FLUID"]!), version: .ultra, configuration: configuration)
    let manager = AsrManager()
    try await manager.loadModels(models)
    return manager
  }

  static func hear(_ samples: [Float], _ model: Model) async throws -> CoherePipeline.TranscriptionResult {
    try await CoherePipeline().transcribeLong(
      audio: samples, models: try await nano.value, language: .german, transcriptMode: .clean,
      chunking: model == .nanoPause ? .pauseAligned() : .pauseAligned(maxSeconds: 32, searchSeconds: 10), skipSilentWindows: true)
  }

  static func ear(_ model: Model) async throws -> Ear {
    if model == .ultra { return Ear(tellsApart: false) }
    if model == .ultraApart { return Ear() }
    return Ear(instead: { url in
      let result = try await hear(try Sounds.read(url), model)
      if result.cappedWindows > 0 || result.alignmentError != nil {
        print("▸   capped \(result.cappedWindows), \(result.alignmentError ?? "")")
      }
      return (result.wordTimings ?? []).map { Word($0.word, $0.startTime, $0.endTime) }
    }, tellsApart: false)
  }

  @Test("Loads them") func loads() async throws {
    try await Models.fetch { _ in }
    ModelHub.offlineMode = false
    let begin = ContinuousClock.now
    _ = try await Self.nano.value
    _ = try await Self.fluid.value
    _ = try await CampPlusEmbedder.load()
    print("▸ loaded in \(ContinuousClock.now - begin)")
    #expect(Self.people.count == 30)
  }

  @Test("Meetings", arguments: CandidateTests.chosen) func meetings(model: Model) async throws {
    let ear = try await Self.ear(model)
    for scene in Scene.allCases {
      for number in model == .ultra ? 8..<12 : 0..<12 {
        let (room, others) = try Self.stage(scene, number)
        let folder = EarTests.folder.appending(path: "\(scene.rawValue)-\(number)")
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        var sounds = [Track.room: try room.write("room", in: folder)]
        if let others { sounds[.others] = try others.write("others", in: folder) }
        let turns = (room.turns + (others?.turns ?? [])).sorted { $0.start < $1.start }
        let begin = ContinuousClock.now
        let result = try await ear.understand(sounds)
        let took = Double((ContinuousClock.now - begin).components.seconds)
        let score = Score(result, turns)
        print("▸ \(model.rawValue) \(scene.rawValue) \(number): \(score) in \(took) s")
        try Self.write([
          "kind": "meeting", "model": model.rawValue, "scene": scene.rawValue, "number": number, "right": score.right,
          "voices": score.voices, "took": took, "seconds": Double(room.samples.count) / Double(soundRate),
          "said": turns.map { ["speaker": $0.speaker, "words": $0.words, "start": $0.start, "end": $0.end] as [String: Any] },
          "heard": result.lines.map(\.line).map {
            ["speaker": score.who[$0.voice] ?? "?", "text": $0.text, "clean": Cleaning.clean($0.text), "start": $0.at, "end": $0.end] as [String: Any]
          },
        ])
      }
    }
  }

  // MARK: As people talk at work

  static let sentences = [
    "Ähm, ich würde sagen, wir launchen das Feature erst nächste Woche.",
    "Kannst du mir bis morgen, äh, das Briefing für den Kickoff schicken?",
    "Der Workshop mit dem Kunden war super, aber das Follow-up fehlt noch.",
    "Wir brauchen, ähm, ein neues Dashboard für die Conversion Rate.",
    "Hast du den Pull Request schon gemerged oder, äh, wartest du noch auf das Review?",
    "Ich habe das Pitch Deck gestern noch einmal überarbeitet und in den Channel gestellt.",
    "Lass uns das im nächsten Weekly besprechen, das, das ist mir jetzt zu kompliziert.",
    "Das Onboarding ist, ähm, eigentlich ganz gut, nur der Login macht Probleme.",
    "Äh, können wir den Call auf Donnerstag verschieben?",
    "Unser Budget reicht nicht für das Rebranding und die Kampagne gleichzeitig.",
    "Die Deadline ist am Freitag, also müssen wir, ähm, heute noch das Angebot fertig machen.",
    "Mach bitte einen Screenshot vom Backend und schick ihn an den Support.",
  ]

  @Test("Fillers and English words") func work() async throws {
    // Only a computer reads these aloud. All voices it has for German.
    let list = Process()
    let pipe = Pipe()
    list.executableURL = URL(filePath: "/usr/bin/say")
    list.arguments = ["-v", "?"]
    list.standardOutput = pipe
    try list.run()
    let lines = String(decoding: pipe.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self).split(separator: "\n")
    let voices = lines.filter { $0.contains("de_DE") }.map { $0.components(separatedBy: "  ")[0].replacing(" de_DE", with: "") }
    print("▸ voices: \(voices)")
    let ultra = Ear()
    for voice in voices.prefix(4) {
      for text in Self.sentences {
        let url = EarTests.folder.appending(path: "\(UUID().uuidString).aiff")
        defer { try? FileManager.default.removeItem(at: url) }
        let say = Process()
        say.executableURL = list.executableURL
        say.arguments = ["-v", voice, "-o", url.path, text]
        try say.run()
        say.waitUntilExit()
        let samples = try Sounds.read(url)
        for model in Model.allCases {
          let heard =
            switch model {
            case .ultra, .ultraApart: try await ultra.text(of: samples)
            default: try await Self.hear(samples, model).text
            }
          try Self.write([
            "kind": "work", "model": model.rawValue, "voice": voice, "said": text, "heard": heard, "clean": Cleaning.clean(heard),
          ])
        }
      }
    }
  }

  // MARK: Voices

  /// Everybody is known from three speeches, and speaks again: near, far away, and for shorter or longer.
  @Test("Whose voice it is") func voices() async throws {
    let wespeaker = try await Models.fingerprints()
    let campplus = try await CampPlusEmbedder.load()
    func prints(_ samples: [Float]) async throws -> [String: [Float]] {
      var meeting = try Meeting([])
      meeting.samples = samples
      let url = try meeting.write("voice", in: EarTests.folder)
      let sound = try AudioSourceFactory().makeDiskBackedSource(from: url, targetSampleRate: soundRate).source
      let old = try await wespeaker.embedSpans(audioSource: sound, spans: [0..<Double(samples.count) / Double(soundRate)])
      return ["wespeaker": old[0], "campplus": try await campplus.embed(audio: samples)]
    }
    for speaker in Self.people {
      let all = Self.speeches[speaker]!
      func samples(_ range: Range<Int>) throws -> [Float] { try all[range].flatMap { try $0.samples() } }
      func far(_ samples: [Float]) -> [Float] {
        zip(Sounds.inRoom(samples, delay: 0.01, loud: 0.25), Sounds.noise(samples.count, 0.01)).map(+)
      }
      let end = all.count
      var pieces: [(String, String, [Float])] = [("known", "near", try samples(0..<3))]
      for start in stride(from: end - 6, to: end, by: 2) {
        let sound = try samples(start..<start + 2)
        pieces += [("test", "near", sound), ("test", "far", far(sound)), ("test", "short", Array(sound.prefix(soundRate * 4)))]
      }
      for (use, how, sound) in pieces {
        for (model, print) in try await prints(sound) {
          try Self.write([
            "kind": "voice", "model": model, "speaker": speaker, "use": use, "how": how, "print": print.map(Double.init),
            "day": use == "known" ? all[0].file.prefix(8).description : "",
          ])
        }
      }
    }
  }
}
