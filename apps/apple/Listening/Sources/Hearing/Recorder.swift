import Foundation
import Observation

/// Records one meeting at a time, and makes transcripts of all that are waiting, one after the other. There is one for the whole
/// app, because there is one microphone. Whatever happens, what was recorded stays until its transcript is saved.
@MainActor @Observable public final class Recorder {
  public enum Phase: String, Sendable { case idle, starting, recording, paused }

  /// Nobody meets for that long. Somebody forgot to stop.
  static let longest = 6 * 3600.0
  /// After that, only a person starts another attempt.
  static let mostAttempts = 3

  public private(set) var phase = Phase.idle
  public private(set) var current: Recording?
  public private(set) var seconds = 0.0
  /// How loud it was lately, the newest last, to draw it.
  public private(set) var levels: [Float] = Array(repeating: 0, count: 24)
  public private(set) var hasOthers = false
  public private(set) var isDeaf = false
  /// Goes on by itself, as soon as the call is over.
  public private(set) var isInterrupted = false
  public private(set) var problem: Problem?
  /// Being understood right now.
  public private(set) var working: UUID?
  /// Changes whenever a recording comes, goes or is understood.
  public private(set) var revision = 0

  public let recordings: Recordings
  private let capture: any Capture
  private let listener: any Listener
  private var tape: Tape?
  private var run = 0
  private var last: Task<Void, Never>?
  private var worker: Task<Void, Never>?
  private var isAskedAgain = false
  private let liveListener: (any LiveListener)?
  private var live: Live?
  private var writing: Task<Void, Never>?
  private var lastLook = ContinuousClock.now

  /// - Parameter live: understands while somebody still speaks. Without it, there is only the transcript at the end.
  public init(folder: URL, capture: any Capture, listener: any Listener, live: (any LiveListener)? = nil) {
    recordings = Recordings(folder: folder)
    self.capture = capture
    self.listener = listener
    liveListener = live
    recordings.recover()
  }

  public var isActive: Bool { phase != .idle }

  // MARK: Recording

  @discardableResult
  public func start(account: String, meeting: String, title: String) async -> Bool {
    guard phase == .idle else {
      problem = .busy
      return false
    }
    problem = nil
    let recording = Recording(account: account, meeting: meeting, title: title)
    let recordings = recordings
    do { try recordings.save(recording) } catch {
      problem = Tape.problem(of: error)
      return false
    }
    current = recording
    seconds = 0
    levels = levels.map { _ in 0 }
    tape = Tape { recordings.sound($0, of: recording.id) }
    phase = .starting
    guard await listen() else {
      if current?.id == recording.id { clear() }
      recordings.remove(recording.id)
      return false
    }
    return true
  }

  /// It was started outside of the page, and only now it is known which meeting this is.
  public func assign(_ meeting: String, title: String) {
    guard var recording = current, recording.meeting.isEmpty else { return }
    (recording.meeting, recording.title) = (meeting, title)
    do { try recordings.save(recording) } catch { return problem = Tape.problem(of: error) }
    current = recording
    revision += 1
  }

  /// `false` if it did not work, or if somebody stopped it meanwhile.
  private func listen() async -> Bool {
    run += 1
    let (mine, tape) = (run, tape)
    guard let tape else { return false }
    tape.run(at: capture.now())
    do {
      let tracks = try await inOrder { [capture] in
        try await capture.start(
          sound: { tape.write($0) },
          event: { [weak self] event in
            guard let self, self.run == mine else { return }
            self.handle(event)
          })
      }
      // Whoever ended it meanwhile also stops the microphone.
      guard run == mine else { return false }
      hasOthers = tracks.contains(.others)
      isDeaf = false
      isInterrupted = false
      phase = .recording
      return true
    } catch {
      guard run == mine else { return false }
      tape.hold(at: capture.now())
      problem = Tape.problem(of: error)
      // What is there already is still worth keeping.
      phase = .paused
      return false
    }
  }

  /// The microphone starts and stops one after the other, however fast somebody presses the buttons.
  private func inOrder<T: Sendable>(_ work: @escaping @MainActor () async throws -> T) async throws -> T {
    let before = last
    let task = Task { @MainActor in
      await before?.value
      return try await work()
    }
    last = Task { _ = await task.result }
    return try await task.value
  }

  private func stopListening() async {
    try? await inOrder { [capture] in await capture.stop() }
  }

  public func pause() async {
    // During a call it is paused already, but would go on by itself.
    guard phase == .recording || isInterrupted else { return }
    await hold()
  }

  private func hold() async {
    run += 1
    phase = .paused
    isInterrupted = false
    tape?.hold(at: capture.now())
    levels = levels.map { _ in 0 }
    await stopListening()
  }

  @discardableResult
  public func resume() async -> Bool {
    guard phase == .paused else { return false }
    problem = nil
    phase = .starting
    if isInterrupted {
      isInterrupted = false
      run += 1
      let mine = run
      await stopListening()
      // Another recording may have begun meanwhile.
      guard run == mine else { return false }
    }
    return await listen()
  }

  /// Ends it and makes a transcript.
  public func stop() async {
    guard let recording = await end() else { return }
    if recording.seconds < 1 {
      recordings.remove(recording.id)
    } else {
      do { try recordings.save(recording) } catch { problem = Tape.problem(of: error) }
    }
    revision += 1
    work()
  }

  /// Ends it and throws it away.
  public func discard() async {
    guard let recording = await end() else { return }
    recordings.remove(recording.id)
    revision += 1
  }

  private func end() async -> Recording? {
    guard var recording = current, phase != .idle else { return nil }
    run += 1
    tape?.hold(at: capture.now())
    let tape = tape
    writing?.cancel()
    (writing, live) = (nil, nil)
    clear()
    await stopListening()
    let written = tape?.close()
    recording.seconds = written?.seconds ?? 0
    recording.tracks = written?.tracks ?? []
    recording.isFinished = true
    return recording
  }

  private func clear() {
    phase = .idle
    current = nil
    tape = nil
    hasOthers = false
    isDeaf = false
    isInterrupted = false
    seconds = 0
  }

  private func handle(_ event: CaptureEvent) {
    switch event {
    case .interrupted:
      guard phase == .recording else { return }
      // The microphone is gone already, but what tells us that it is back has to stay.
      phase = .paused
      isInterrupted = true
      tape?.hold(at: capture.now())
    case .resumed:
      guard isInterrupted, phase == .paused else { return }
      isInterrupted = false
      tape?.run(at: capture.now())
      phase = .recording
    case .deaf(let isDeaf): self.isDeaf = isDeaf
    case .failed(let problem):
      guard phase == .recording || phase == .paused else { return }
      self.problem = problem
      Task { await hold() }
    }
  }

  /// Called several times a second while something is recorded, by whoever shows it.
  public func tick() {
    guard let tape, phase == .recording else { return }
    seconds = tape.seconds
    levels.removeFirst()
    levels.append(tape.level())
    if let error = tape.error {
      problem = error
      Task { await stop() }
    } else if seconds >= Self.longest {
      Task { await stop() }
    }
  }

  public func dismissProblem() { problem = nil }

  // MARK: Writing along

  public var canWriteAlong: Bool { liveListener != nil }

  /// What was said so far, without the first lines, which whoever asks has already. It goes on for as long as somebody asks: a page
  /// that nobody sees does not, and costs nothing. Whoever comes back gets what they missed.
  public func liveText(after count: Int) async -> LiveText? {
    guard let current, let liveListener else { return nil }
    lastLook = .now
    let recordings = recordings
    let live = live ?? Live(id: current.id, listener: liveListener) { recordings.sound($0, of: current.id) }
    self.live = live
    if writing == nil {
      writing = Task { [weak self] in
        while !Task.isCancelled, let self, .now - self.lastLook < .seconds(8) {
          let begin = ContinuousClock.now
          // The models may still be on their way, or somebody else needs them. The recording does not depend on it.
          let isMore = try? await live.round()
          if Task.isCancelled { return }
          if isMore == true { continue }
          let pace = isMore == nil ? .seconds(3) : Self.pace
          try? await Task.sleep(for: max(.milliseconds(200), pace - (.now - begin)))
        }
        if !Task.isCancelled { self?.writing = nil }
      }
    }
    return await live.text(after: count)
  }

  /// A device that is hot or nearly empty has more important things to do.
  private static var pace: Duration {
    #if !os(Linux)
      let state = ProcessInfo.processInfo
      if state.isLowPowerModeEnabled || state.thermalState.rawValue >= ProcessInfo.ThermalState.serious.rawValue {
        return .seconds(4)
      }
    #endif
    return .seconds(1)
  }

  // MARK: Files

  /// A recording from elsewhere. Its sound is at `file`, the way a `SoundFile` has it, and moves away from there.
  public func add(_ recording: Recording, sound file: URL) throws {
    var recording = recording
    recording.isFinished = true
    recording.tracks = [.room]
    do {
      let place = recordings.sound(.room, of: recording.id)
      try FileManager.default.createDirectory(at: place.deletingLastPathComponent(), withIntermediateDirectories: true)
      try FileManager.default.moveItem(at: file, to: place)
      try recordings.save(recording)
    } catch {
      recordings.remove(recording.id)
      throw Tape.problem(of: error)
    }
    revision += 1
    work()
  }

  // MARK: Understanding

  /// Makes transcripts of everything that waits for one. Called at the beginning, and when the models have arrived.
  public func work() {
    isAskedAgain = true
    guard worker == nil else { return }
    worker = Task { [weak self] in
      while let self, self.isAskedAgain, !Task.isCancelled {
        self.isAskedAgain = false
        while let next = self.next(), await self.understand(next) {}
      }
      self?.worker = nil
      // It was wanted again while it was still coming to rest.
      if Task.isCancelled, self?.isAskedAgain == true { self?.work() }
    }
  }

  /// The system is about to put the app to sleep, or somebody quits it. It does not count as an attempt: `work` starts it anew.
  public func rest() async {
    isAskedAgain = false
    worker?.cancel()
    await worker?.value
  }

  /// For the tests, and before the app quits.
  public func finishWork() async { await worker?.value }

  public func waiting(of account: String? = nil) -> [Recording] {
    recordings.all().filter {
      $0.isFinished && (account == nil || $0.account == account) && recordings.result(of: $0.id) == nil
    }
  }

  public func isGivenUp(_ recording: Recording) -> Bool { recording.attempts >= Self.mostAttempts && working != recording.id }

  public func understood(of account: String) -> [Recording] {
    recordings.all().filter { $0.isFinished && $0.account == account && recordings.result(of: $0.id) != nil }
  }

  private func next() -> Recording? { waiting().first { $0.attempts < Self.mostAttempts } }

  /// The models are still on their way. `work` is called again when they are here.
  public struct NotReady: Error { public init() {} }

  /// `false` if it makes no sense to go on with the next one.
  private func understand(_ recording: Recording) async -> Bool {
    var recording = recording
    // Before, not after: if it ends the app, it does not do so forever.
    recording.attempts += 1
    do { try recordings.save(recording) } catch {
      problem = Tape.problem(of: error)
      return false
    }
    working = recording.id
    revision += 1
    defer {
      working = nil
      revision += 1
    }
    let sounds = Dictionary(
      uniqueKeysWithValues: Track.allCases.map { ($0, recordings.sound($0, of: recording.id)) }
        .filter { FileManager.default.fileExists(atPath: $0.1.path) })
    do {
      let result = try await listener.understand(sounds)
      try recordings.save(result, of: recording.id)
      recordings.removeSound(of: recording.id)
    } catch {
      // Somebody may have thrown it away meanwhile.
      guard recordings.recording(recording.id) != nil else { return true }
      if error is NotReady || error is CancellationError || Task.isCancelled {
        recording.attempts -= 1
        try? recordings.save(recording)
        return false
      }
      if recording.attempts >= Self.mostAttempts { problem = .notUnderstood }
    }
    return true
  }

  public func retry(_ id: UUID) {
    guard var recording = recordings.recording(id), recording.isFinished else { return }
    recording.attempts = 0
    try? recordings.save(recording)
    problem = nil
    revision += 1
    work()
  }

  /// The transcript is saved, or nobody wants it any longer.
  public func remove(_ id: UUID) {
    guard current?.id != id else { return }
    recordings.remove(id)
    revision += 1
  }

  /// Somebody signed out.
  public func remove(account: String) async {
    if current?.account == account { await discard() }
    recordings.remove(account: account)
    revision += 1
  }
}
