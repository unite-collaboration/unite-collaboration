import Foundation

/// Whether the models are on this device. They come from the internet when the app is opened for the first time.
public enum ModelState: Codable, Equatable, Sendable {
  /// They come as soon as there is Wi-Fi, or when somebody asks for them.
  case waiting
  /// From 0 to 1.
  case loading(Double)
  case ready
  case failed(Problem)
  /// This device cannot run them.
  case unsupported
}

/// Where the page asks for everything about recordings and voices, and what it gets. Each page only hears about its own account,
/// except that the microphone is in use.
@MainActor public final class Desk {
  public struct Request: Decodable, Sendable {
    var action: String
    var id: UUID?
    var meetingId: String?
    var title: String?
    var people: [Person]?
    var labels: [String: String]?
    var speaker: String?
    var label: String?
    var person: Person?
    var hotkey: Hotkey?
    var isOn: Bool?
    /// How many lines the page has already.
    var after: Int?
    /// What a file is called, when it was made, and a piece of it.
    var name: String?
    var startedAt: Double?
    var data: Data?
    /// What the server has, see `SharedVoices.swift`.
    var shared: SharedVoices?
  }

  public struct State: Encodable, Equatable {
    struct Model: Encodable, Equatable {
      var state: String
      var progress: Double
    }
    struct Running: Encodable, Equatable {
      var id: UUID
      var meetingId: String
      var phase: String
      var seconds: Int
      var isOnline: Bool
      var isDeaf: Bool
      var isInterrupted: Bool
    }
    struct Waiting: Encodable, Equatable {
      var id: UUID
      var meetingId: String
      var isGivenUp: Bool
    }
    struct Done: Encodable, Equatable {
      var id: UUID
      var meetingId: String
    }
    var model: Model
    var recording: Running?
    var isBusy: Bool
    var waiting: [Waiting]
    var done: [Done]
    var problem: String?
    var dictation: DictationState?
    /// What an older app cannot do: `live`, `files` and `share`.
    var skills: [String]
    /// Meetings in which no voices are compared.
    var quiet: [String]
    var isRecognizing: Bool
  }

  public struct DictationState: Encodable, Equatable, Sendable {
    public var isOn: Bool
    public var hotkey: Hotkey
    /// Whether it may type into other apps. Otherwise the text is in the clipboard.
    public var isAllowed: Bool
    /// The system does not ask, and somebody has to add the app to its list.
    public var isByHand: Bool

    public init(isOn: Bool, hotkey: Hotkey, isAllowed: Bool, isByHand: Bool = false) {
      self.isOn = isOn
      self.hotkey = hotkey
      self.isAllowed = isAllowed
      self.isByHand = isByHand
    }
  }

  struct Result: Encodable {
    struct Voice: Encodable {
      var key: String
      var person: Person?
      /// What an earlier part of the same transcript calls this voice.
      var label: String?
      var seconds: Double
    }
    struct Said: Encodable {
      var id: UUID
      var at: Double
      var voice: String
      var text: String
    }
    var id: UUID
    var meetingId: String
    var title: String
    var startedAt: Date
    var seconds: Double
    var isOnline: Bool
    var voices: [Voice]
    var lines: [Said]
  }

  struct Known: Encodable {
    struct Voice: Encodable {
      var person: Person
      var lastHeard: Date
      var seconds: Double
      var meetings: Int
    }
    var isOn: Bool
    var voices: [Voice]
  }

  public let recorder: Recorder
  public let voices: VoiceStore
  public var modelState: () -> ModelState = { .ready }
  public var loadModels: () -> Void = {}
  public var dictation: () -> DictationState? = { nil }
  /// `false` if another app already has this one.
  public var changeDictation: (_ isOn: Bool, _ hotkey: Hotkey) -> Bool = { _, _ in false }
  /// Opens where the system asks for a permission: `microphone`, `system` for what other apps play, or `typing`.
  public var openSettings: (_ about: String) -> Void = { _ in }

  /// Recordings that somebody adds as a file.
  public let incoming: Incoming

  public init(recorder: Recorder, voices: VoiceStore, incoming: Incoming = Incoming()) {
    self.incoming = incoming
    self.recorder = recorder
    self.voices = voices
  }

  /// - Parameter isMain: one page of each account takes what is done, or a transcript would be written twice.
  public func state(of account: String, isMain: Bool = true) -> State {
    // One page finds a meeting for it. The others hear about it when there is one.
    let isLoose = !isMain && recorder.current?.meeting.isEmpty == true
    let current = isLoose ? nil : recorder.current
    let model: State.Model =
      switch modelState() {
      case .waiting: .init(state: "waiting", progress: 0)
      case .loading(let progress): .init(state: "loading", progress: (progress * 100).rounded() / 100)
      case .ready: .init(state: "ready", progress: 1)
      case .failed: .init(state: "failed", progress: 0)
      case .unsupported: .init(state: "unsupported", progress: 0)
      }
    var problem = recorder.problem?.rawValue
    if problem == nil, case .failed(let why) = modelState() { problem = why.rawValue }
    return State(
      model: model,
      recording: current.flatMap {
        $0.account == account
          ? .init(
            id: $0.id, meetingId: $0.meeting, phase: recorder.phase.rawValue, seconds: Int(recorder.seconds),
            isOnline: recorder.hasOthers, isDeaf: recorder.isDeaf, isInterrupted: recorder.isInterrupted) : nil
      },
      isBusy: isLoose || (current != nil && current?.account != account),
      waiting: recorder.waiting(of: account).map {
        .init(id: $0.id, meetingId: $0.meeting, isGivenUp: recorder.isGivenUp($0))
      },
      done: isMain ? recorder.understood(of: account).map { .init(id: $0.id, meetingId: $0.meeting) } : [],
      problem: problem, dictation: dictation(),
      skills: (recorder.canWriteAlong ? ["live"] : []) + (incoming.read == nil ? [] : ["files"]) + ["share"],
      quiet: voices.book(of: account).quiet?.sorted() ?? [], isRecognizing: voices.book(of: account).isOn)
  }

  /// The only way everything of an account goes: files on their way, recordings and voices.
  public func forget(_ account: String) async {
    incoming.remove(account: account)
    await recorder.remove(account: account)
    voices.remove(account)
  }

  private struct Match: Encodable {
    var speaker: String
    var person: Person
  }

  private static let encoder: JSONEncoder = {
    let encoder = JSONEncoder()
    encoder.dateEncodingStrategy = .custom { date, to in
      var container = to.singleValueContainer()
      try container.encode((date.timeIntervalSince1970 * 1_000).rounded())
    }
    return encoder
  }()

  /// `null` for whatever makes no sense: a page can be older or newer than the app.
  public func answer(_ message: Data, of account: String, isMain: Bool = true) async -> String {
    guard let request = try? JSONDecoder().decode(Request.self, from: message) else { return "null" }
    return await answer(request, of: account, isMain: isMain) ?? "null"
  }

  public func text(of state: State) -> String { Self.json(state) ?? "null" }

  private static func json(_ value: some Encodable) -> String? {
    (try? encoder.encode(value)).map { String(decoding: $0, as: UTF8.self) }
  }

  private func answer(_ request: Request, of account: String, isMain: Bool) async -> String? {
    let mine = recorder.current?.account == account
    switch request.action {
    case "state": return text(of: state(of: account, isMain: isMain))
    case "start":
      guard let meeting = request.meetingId, !meeting.isEmpty else { return nil }
      return await recorder.start(account: account, meeting: meeting, title: request.title ?? "") ? "true" : "false"
    case "assign" where mine && isMain:
      guard let meeting = request.meetingId, !meeting.isEmpty, request.id == recorder.current?.id else { return nil }
      recorder.assign(meeting, title: request.title ?? "")
    case "pause" where mine: await recorder.pause()
    case "resume" where mine: await recorder.resume()
    case "stop" where mine: await recorder.stop()
    case "discard" where mine: await recorder.discard()
    case "dismiss": recorder.dismissProblem()
    case "live" where mine: return await recorder.liveText(after: request.after ?? 0).flatMap(Self.json)
    case "bring":
      guard let meeting = request.meetingId, !meeting.isEmpty else { return nil }
      let startedAt = request.startedAt.map { Date(timeIntervalSince1970: $0 / 1_000) } ?? .now
      let recording = Recording(account: account, meeting: meeting, title: request.title ?? "", startedAt: startedAt)
      return Self.json(incoming.begin(recording, name: request.name ?? ""))
    case "part":
      guard let id = request.id, let data = request.data else { return nil }
      return incoming.add(data, to: id, of: account) ? "true" : "false"
    case "brought":
      guard let id = request.id else { return nil }
      do {
        try await incoming.finish(id, of: account) { try recorder.add($0, sound: $1) }
        return Self.json("")
      } catch { return Self.json((error as? Problem ?? .failed).rawValue) }
    case "leave": if let id = request.id { incoming.remove(id, of: account) }
    case "retry": if let id = owned(request.id, account) { recorder.retry(id) }
    case "remove": if let id = owned(request.id, account) { recorder.remove(id) }
    case "load": loadModels()
    case "result": return isMain ? result(request, account) : nil
    case "keep":
      guard isMain, let id = owned(request.id, account), let labels = request.labels else { return nil }
      return keep(id, labels, in: request.meetingId, account) ? "true" : "false"
    case "learn":
      guard let meeting = request.meetingId, let speaker = request.speaker else { return nil }
      let isKnown = try? voices.change(account) { book in
        var isKnown = false
        if let person = request.person {
          isKnown = book.learn(speaker, of: meeting, is: person)
        } else {
          book.unlearn(speaker, of: meeting)
        }
        if let label = request.label { book.rename(speaker, to: label, of: meeting) }
        return isKnown
      }
      return isKnown == true ? "true" : "false"
    case "matches":
      guard let meeting = request.meetingId else { return nil }
      return Self.json(
        voices.book(of: account).matches(in: meeting, attendees: request.people ?? []).map { Match(speaker: $0.label, person: $0.person) })
    case "forgetMeeting":
      guard let meeting = request.meetingId else { return nil }
      _ = try? voices.change(account) { $0.forget(meeting: meeting) }
    case "quiet":
      guard let meeting = request.meetingId, !meeting.isEmpty, let isOn = request.isOn else { return nil }
      _ = try? voices.change(account) { $0.turn(on: !isOn, in: meeting) }
    case "exchange":
      guard let shared = request.shared else { return nil }
      return (try? voices.change(account) { book in
        book.forgetOld()
        return book.exchange(shared)
      }).flatMap(Self.json)
    case "voices":
      _ = try? voices.change(account) { $0.forgetOld() }
      let book = voices.book(of: account)
      return Self.json(
        Known(
          isOn: book.isOn,
          voices: book.known.map { .init(person: $0.person, lastHeard: $0.lastHeard, seconds: $0.seconds, meetings: $0.meetings) }
            .sorted { $0.person.name.localizedStandardCompare($1.person.name) == .orderedAscending }))
    case "recognize":
      guard let isOn = request.isOn else { return nil }
      _ = try? voices.change(account) { $0.turn(on: isOn) }
    case "forgetVoice":
      guard let person = request.person else { return nil }
      _ = try? voices.change(account) { $0.forget(person) }
    case "forgetVoices": _ = try? voices.change(account) { $0.forgetAll() }
    case "forget":
      await forget(account)
    case "dictation":
      guard let now = dictation() else { return nil }
      let hotkey = request.hotkey ?? now.hotkey
      guard hotkey.isPossible else { return "false" }
      return changeDictation(request.isOn ?? now.isOn, hotkey) ? "true" : "false"
    case "settings": openSettings(request.label ?? "microphone")
    default: return nil
    }
    return "true"
  }

  private func owned(_ id: UUID?, _ account: String) -> UUID? {
    guard let id, recorder.recordings.recording(id)?.account == account else { return nil }
    return id
  }

  private static func name(_ key: VoiceKey) -> String { "\(key.track.rawValue)-\(key.number)" }

  private func result(_ request: Request, _ account: String) -> String? {
    guard let id = owned(request.id, account), let recording = recorder.recordings.recording(id),
      let result = recorder.recordings.result(of: id)
    else { return nil }
    let prints = Dictionary(
      result.voices.compactMap { voice in voice.print.map { (voice.key, $0) } }, uniquingKeysWith: { first, _ in first })
    let book = voices.book(of: account)
    let isQuiet = !book.isOn || book.isQuiet(in: recording.meeting)
    let people = isQuiet ? [:] : book.recognize(prints, attendees: request.people ?? [])
    let labels = isQuiet ? [:] : book.again(prints, of: recording.meeting)
    return Self.json(
      Result(
        id: id, meetingId: recording.meeting, title: recording.title, startedAt: recording.startedAt, seconds: recording.seconds,
        isOnline: result.isOnline,
        voices: result.voices.map {
          .init(key: Self.name($0.key), person: people[$0.key], label: labels[$0.key], seconds: $0.seconds)
        },
        lines: result.lines.map { .init(id: $0.id, at: $0.line.at, voice: Self.name($0.line.voice), text: $0.line.text) }))
  }

  /// The transcript is saved. The voices stay under the names they have there, everything else goes.
  private func keep(_ id: UUID, _ labels: [String: String], in meeting: String?, _ account: String) -> Bool {
    guard let recording = recorder.recordings.recording(id), let result = recorder.recordings.result(of: id) else { return false }
    let named = result.voices.compactMap { voice -> (label: String, print: Voiceprint)? in
      guard let label = labels[Self.name(voice.key)], let print = voice.print else { return nil }
      return (label, print)
    }
    // The page has written it into another meeting if this one is gone.
    _ = try? voices.change(account) { book in
      if !book.isQuiet(in: recording.meeting) { book.keep(named, of: meeting ?? recording.meeting) }
    }
    recorder.remove(id)
    return true
  }
}
