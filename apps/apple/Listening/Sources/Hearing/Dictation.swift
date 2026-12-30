import Foundation
import Observation

/// A key with others held down, by the codes of the system.
public struct Hotkey: Codable, Equatable, Sendable {
  public var code: UInt32
  public var alt: Bool
  public var ctrl: Bool
  public var meta: Bool
  public var shift: Bool

  public init(code: UInt32, alt: Bool = false, ctrl: Bool = false, meta: Bool = false, shift: Bool = false) {
    self.code = code
    self.alt = alt
    self.ctrl = ctrl
    self.meta = meta
    self.shift = shift
  }

  /// The key with the globe, at the lower left of the keyboard. It writes nothing, so it needs nothing with it.
  public static let globe = Hotkey(code: 63)
  public static let standard = globe
  /// ⌃⌥D, until the globe took its place.
  public static let former = Hotkey(code: 2, alt: true, ctrl: true)
  /// F1 to F20 are no letters, so they need nothing with them.
  private static let functionKeys: Set<UInt32> = [122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111, 105, 107, 113, 106, 64, 79, 80, 90]

  /// Otherwise nobody could write that letter any longer. Shift alone only makes it a capital one.
  public var isPossible: Bool { self == .globe || alt || ctrl || meta || Self.functionKeys.contains(code) }
}

/// Makes text out of a few sentences, at once.
public protocol Writer: Sendable {
  func text(of samples: [Float]) async throws -> String
}

/// Puts text where the cursor is, in whatever app.
@MainActor public protocol Typist: AnyObject {
  /// `false` if it may not type there: then the text is only in the clipboard.
  func type(_ text: String) async -> Bool
}

/// Speaking instead of typing. Nothing of it is ever kept.
@MainActor @Observable public final class Dictation {
  public enum Phase: Equatable, Sendable {
    case idle, listening, writing
    /// The text is in the clipboard.
    case copied
    case failed(Problem)
    /// The models are still on their way.
    case notReady
  }

  /// Whoever holds the keys longer than that wants to stop by letting go.
  static let hold = 0.4
  nonisolated static let longest = 10 * 60.0
  static let shows = Duration.seconds(3)

  public private(set) var phase = Phase.idle
  public private(set) var levels: [Float] = Array(repeating: 0, count: 24)

  private let capture: any Capture
  private let writer: any Writer
  private let typist: any Typist
  private var memory: Memory?
  private var pressedAt: Double?
  private var run = 0
  private var last: Task<Void, Never>?

  public init(capture: any Capture, writer: any Writer, typist: any Typist) {
    self.capture = capture
    self.writer = writer
    self.typist = typist
  }

  public var isActive: Bool { phase == .listening || phase == .writing }

  private final class Memory: @unchecked Sendable {
    private let lock = NSLock()
    private var samples: [Float] = []
    private var loudness: Float = 0
    func add(_ sound: Sound) {
      lock.withLock {
        guard samples.count < Int(Dictation.longest) * soundRate else { return }
        samples += sound.samples
        loudness = max(loudness, Tape.loudness(of: sound.samples))
      }
    }
    func all() -> [Float] { lock.withLock { samples } }
    func level() -> Float {
      lock.withLock {
        defer { loudness = 0 }
        return Tape.level(of: loudness)
      }
    }
    var isFull: Bool { lock.withLock { samples.count >= Int(Dictation.longest) * soundRate } }
  }

  // MARK: Keys

  public func press() {
    switch phase {
    case .listening:
      pressedAt = nil
      Task(operation: finishing())
    case .writing: break
    default:
      pressedAt = capture.now()
      Task(operation: beginning())
    }
  }

  public func release() {
    guard let pressedAt else { return }
    self.pressedAt = nil
    if phase == .listening, capture.now() - pressedAt >= Self.hold { Task(operation: finishing()) }
  }

  // MARK: Steps

  // What is shown changes at once, and the microphone follows: keys come faster than it starts.

  public func begin() async { await beginning()() }
  public func finish() async { await finishing()() }

  private func beginning() -> @MainActor @Sendable () async -> Void {
    guard !isActive else { return {} }
    run += 1
    let mine = run
    phase = .listening
    levels = levels.map { _ in 0 }
    let memory = Memory()
    self.memory = memory
    return { [self] in await open(memory, mine) }
  }

  private func open(_ memory: Memory, _ mine: Int) async {
    do {
      try await inOrder { [self] in
        guard run == mine else { return }
        _ = try await capture.start(
          sound: { memory.add($0) },
          event: { [weak self] event in
            guard let self, self.run == mine, self.phase == .listening else { return }
            // What was said until then is not lost.
            if case .failed = event { Task { await self.finish() } }
            if case .interrupted = event { Task { await self.finish() } }
          })
      }
    } catch {
      if run == mine { show(.failed(Tape.problem(of: error))) }
    }
  }

  private func finishing() -> @MainActor @Sendable () async -> Void {
    guard phase == .listening, let memory else { return {} }
    run += 1
    let mine = run
    phase = .writing
    self.memory = nil
    return { [self] in await write(memory, mine) }
  }

  private func write(_ memory: Memory, _ mine: Int) async {
    try? await inOrder { [capture] in await capture.stop() }
    guard run == mine else { return }
    let samples = memory.all()
    // Somebody only touched the keys.
    guard Double(samples.count) >= 0.3 * Double(soundRate) else {
      phase = .idle
      return
    }
    do {
      let text = Cleaning.clean(try await writer.text(of: samples)).trimmingCharacters(in: .whitespacesAndNewlines)
      guard run == mine else { return }
      if text.isEmpty {
        phase = .idle
      } else if await typist.type(text) {
        if run == mine { phase = .idle }
      } else if run == mine {
        show(.copied)
      }
    } catch is Recorder.NotReady {
      if run == mine { show(.notReady) }
    } catch {
      if run == mine { show(.failed(.notUnderstood)) }
    }
  }

  /// Throws away what was said. Afterwards the microphone is off, also if it was still on its way.
  public func cancel() async {
    guard isActive else {
      phase = .idle
      await last?.value
      return
    }
    run += 1
    phase = .idle
    memory = nil
    pressedAt = nil
    try? await inOrder { [capture] in await capture.stop() }
  }

  public func tick() {
    guard phase == .listening, let memory else { return }
    levels.removeFirst()
    levels.append(memory.level())
    if memory.isFull { Task { await finish() } }
  }

  /// For a moment, then it goes away by itself.
  private func show(_ phase: Phase) {
    self.phase = phase
    pressedAt = nil
    let mine = run
    Task {
      try? await Task.sleep(for: Self.shows)
      if run == mine, self.phase == phase { self.phase = .idle }
    }
  }

  private func inOrder(_ work: @escaping @MainActor () async throws -> Void) async throws {
    let before = last
    let task = Task { @MainActor in
      await before?.value
      try await work()
    }
    last = Task { _ = await task.result }
    try await task.value
  }
}
