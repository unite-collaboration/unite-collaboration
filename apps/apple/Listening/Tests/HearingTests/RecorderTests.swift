import Foundation
import Testing

@testable import Hearing

@MainActor final class FakeCapture: Capture {
  var clock = 100.0
  var tracks: [Track] = [.room]
  var problem: Problem?
  var delay: Duration?
  var starts = 0
  var stops = 0
  var isRunning = false
  var overlaps = 0
  private var sound: (@Sendable (Sound) -> Void)?
  private var event: (@MainActor @Sendable (CaptureEvent) -> Void)?

  func now() -> Double { clock }

  func start(sound: @escaping @Sendable (Sound) -> Void, event: @escaping @MainActor @Sendable (CaptureEvent) -> Void)
    async throws -> [Track]
  {
    if isRunning { overlaps += 1 }
    starts += 1
    if let delay { try? await Task.sleep(for: delay) }
    if let problem { throw problem }
    isRunning = true
    (self.sound, self.event) = (sound, event)
    return tracks
  }

  func stop() async {
    stops += 1
    isRunning = false
  }

  /// Somebody speaks for that long.
  func hear(_ seconds: Double, _ level: Float = 0.2) {
    for _ in 0..<Int((seconds * 10).rounded()) {
      for track in tracks { sound?(Sound(track: track, samples: Array(repeating: level, count: soundRate / 10), at: clock)) }
      clock += 0.1
    }
  }

  func tell(_ value: CaptureEvent) { event?(value) }
}

actor FakeListener: Listener {
  var problems: [any Error] = []
  var delay: Duration?
  private(set) var heard: [[Track: Double]] = []

  func fail(_ problems: [any Error]) { self.problems = problems }
  func wait(_ delay: Duration?) { self.delay = delay }

  func understand(_ sounds: [Track: URL]) async throws -> Understood {
    heard.append(try sounds.mapValues { Double(try SoundFile.read($0).count) / Double(soundRate) })
    if let delay { try? await Task.sleep(for: delay) }
    if !problems.isEmpty { throw problems.removeFirst() }
    let key = VoiceKey(.room, 0)
    return Understood(
      lines: [Line(at: 0, end: 1, voice: key, text: "Hallo.")], voices: [.init(key: key, print: nil, seconds: 1)], isOnline: false)
  }
}

@MainActor private final class Stage {
  let folder = FileManager.default.temporaryDirectory.appending(path: "unite-\(UUID().uuidString)")
  let capture = FakeCapture()
  let listener = FakeListener()
  private(set) var recorder: Recorder

  init() { recorder = Recorder(folder: folder, capture: capture, listener: listener) }
  /// The app is ended and opened again.
  func restart() { recorder = Recorder(folder: folder, capture: capture, listener: listener) }
  @discardableResult func start(_ account: String = "one") async -> Bool {
    await recorder.start(account: account, meeting: "m", title: "Weekly")
  }
  var files: [String] { (try? FileManager.default.subpathsOfDirectory(atPath: folder.path)) ?? [] }
  deinit { try? FileManager.default.removeItem(at: folder) }
}

@Suite("Recorder") @MainActor struct RecorderTests {
  private let stage = Stage()
  private var recorder: Recorder { stage.recorder }

  @Test("Records, understands, and leaves nothing behind")
  func simple() async throws {
    #expect(await stage.start())
    #expect(recorder.phase == .recording)
    stage.capture.hear(3)
    recorder.tick()
    #expect(abs(recorder.seconds - 3) < 0.01)
    #expect(recorder.levels.last! > 0.5)
    await recorder.stop()
    #expect(recorder.phase == .idle)
    #expect(!stage.capture.isRunning)
    await recorder.finishWork()
    let done = recorder.understood(of: "one")
    #expect(done.count == 1)
    #expect(abs(done[0].seconds - 3) < 0.01)
    #expect(recorder.understood(of: "two").isEmpty)
    #expect(recorder.recordings.result(of: done[0].id)?.lines.first?.line.text == "Hallo.")
    // The sound is gone as soon as it is understood.
    #expect(!stage.files.contains { $0.hasSuffix(".wav") })
    recorder.remove(done[0].id)
    #expect(stage.files.isEmpty)
  }

  @Test("Online: both tracks stay together")
  func online() async throws {
    stage.capture.tracks = [.room, .others]
    await stage.start()
    #expect(recorder.hasOthers)
    stage.capture.hear(2)
    await recorder.stop()
    await recorder.finishWork()
    let heard = await stage.listener.heard[0]
    #expect(Set(heard.keys) == [.room, .others])
    #expect(heard.values.allSatisfy { abs($0 - 2) < 0.01 })
  }

  @Test("A pause takes no time")
  func pauses() async throws {
    await stage.start()
    stage.capture.hear(2)
    await recorder.pause()
    #expect(recorder.phase == .paused)
    #expect(!stage.capture.isRunning)
    stage.capture.clock += 3_600
    #expect(await recorder.resume())
    stage.capture.hear(2)
    await recorder.pause()
    await recorder.stop()
    #expect(abs(recorder.recordings.all()[0].seconds - 4) < 0.05)
  }

  @Test("Going on without a microphone keeps what is there")
  func resumeFails() async {
    await stage.start()
    stage.capture.hear(2)
    await recorder.pause()
    stage.capture.problem = .noMicrophone
    #expect(await !recorder.resume())
    #expect(recorder.phase == .paused)
    #expect(recorder.problem == .noMicrophone)
    stage.capture.problem = nil
    #expect(await recorder.resume())
    #expect(recorder.problem == nil)
    stage.capture.hear(1)
    await recorder.stop()
    #expect(abs(recorder.recordings.all()[0].seconds - 3) < 0.05)
  }

  @Test("Without permission, nothing begins and nothing stays", arguments: [Problem.notAllowed, .noMicrophone, .failed])
  func refused(problem: Problem) async {
    stage.capture.problem = problem
    #expect(await !stage.start())
    #expect(recorder.phase == .idle)
    #expect(recorder.problem == problem)
    #expect(recorder.current == nil)
    #expect(stage.files.isEmpty)
    stage.capture.problem = nil
    #expect(await stage.start())
    #expect(recorder.problem == nil)
  }

  @Test("Only one at a time")
  func busy() async {
    await stage.start()
    #expect(await !stage.start("two"))
    #expect(recorder.problem == .busy)
    #expect(recorder.current?.account == "one")
    #expect(stage.capture.starts == 1)
  }

  @Test("Stopped, thrown away or both before it began")
  func early() async {
    stage.capture.delay = .milliseconds(30)
    for deed in 0..<3 {
      async let started = stage.start()
      try? await Task.sleep(for: .milliseconds(5))
      #expect(recorder.phase == .starting)
      switch deed {
      case 0: await recorder.stop()
      case 1: await recorder.discard()
      default:
        async let one: Void = recorder.stop()
        async let two: Void = recorder.discard()
        _ = await (one, two)
      }
      #expect(await !started)
      #expect(recorder.phase == .idle)
      #expect(!stage.capture.isRunning)
      #expect(stage.files.isEmpty)
    }
  }

  @Test("A call interrupts, and it goes on by itself")
  func call() async {
    await stage.start()
    stage.capture.hear(1)
    stage.capture.tell(.interrupted)
    #expect(recorder.phase == .paused)
    #expect(recorder.isInterrupted)
    stage.capture.clock += 100
    stage.capture.tell(.resumed)
    #expect(recorder.phase == .recording)
    stage.capture.hear(1)
    await recorder.stop()
    #expect(abs(recorder.recordings.all()[0].seconds - 2) < 0.05)
  }

  @Test("Whoever pauses during a call is not recorded after it")
  func pausedCall() async {
    await stage.start()
    stage.capture.hear(1)
    stage.capture.tell(.interrupted)
    await recorder.pause()
    stage.capture.tell(.resumed)
    #expect(recorder.phase == .paused)
    #expect(!stage.capture.isRunning)
    #expect(await recorder.resume())
    #expect(stage.capture.overlaps == 0)
  }

  @Test("Going on by hand during a call starts anew")
  func resumedCall() async {
    await stage.start()
    stage.capture.hear(1)
    stage.capture.tell(.interrupted)
    #expect(await recorder.resume())
    #expect(recorder.phase == .recording)
    #expect(stage.capture.overlaps == 0)
    stage.capture.hear(1)
    await recorder.stop()
  }

  @Test("The microphone breaks")
  func breaks() async throws {
    await stage.start()
    stage.capture.hear(1)
    stage.capture.tell(.failed(.noMicrophone))
    #expect(recorder.problem == .noMicrophone)
    for _ in 0..<100 where recorder.phase != .paused { try await Task.sleep(for: .milliseconds(5)) }
    #expect(recorder.phase == .paused)
    await recorder.stop()
    #expect(recorder.recordings.all().count == 1)
  }

  @Test("Says that it hears only itself")
  func deaf() async {
    stage.capture.tracks = [.room, .others]
    await stage.start()
    stage.capture.tell(.deaf(true))
    #expect(recorder.isDeaf)
    stage.capture.tell(.deaf(false))
    #expect(!recorder.isDeaf)
  }

  @Test("The app is ended in the middle")
  func crash() async throws {
    await stage.start()
    stage.capture.hear(4)
    stage.restart()
    #expect(recorder.phase == .idle)
    let found = recorder.waiting(of: "one")
    #expect(found.count == 1)
    #expect(abs(found[0].seconds - 4) < 0.01)
    recorder.work()
    await recorder.finishWork()
    #expect(recorder.understood(of: "one").count == 1)
    // And once more, before the page has taken it.
    stage.restart()
    #expect(recorder.understood(of: "one").count == 1)
    #expect(recorder.waiting().isEmpty)
  }

  @Test("Too short is nothing")
  func short() async {
    await stage.start()
    stage.capture.hear(0.5)
    await recorder.stop()
    #expect(stage.files.isEmpty)
    await stage.start()
    stage.restart()
    #expect(stage.files.isEmpty)
  }

  @Test("Tries three times, then only when asked")
  func attempts() async {
    await stage.listener.fail([Problem.failed, Problem.failed, Problem.failed])
    await stage.start()
    stage.capture.hear(2)
    await recorder.stop()
    await recorder.finishWork()
    #expect(await stage.listener.heard.count == 3)
    #expect(recorder.problem == .notUnderstood)
    let waiting = recorder.waiting()
    #expect(waiting.count == 1 && recorder.isGivenUp(waiting[0]))
    recorder.work()
    await recorder.finishWork()
    #expect(await stage.listener.heard.count == 3)
    recorder.retry(waiting[0].id)
    await recorder.finishWork()
    #expect(recorder.understood(of: "one").count == 1)
    #expect(recorder.problem == nil)
  }

  @Test("Waits for the models")
  func notReady() async {
    await stage.listener.fail([Recorder.NotReady()])
    await stage.start()
    stage.capture.hear(2)
    await recorder.stop()
    await recorder.finishWork()
    #expect(recorder.waiting()[0].attempts == 0)
    #expect(recorder.working == nil)
    recorder.work()
    await recorder.finishWork()
    #expect(recorder.understood(of: "one").count == 1)
  }

  @Test("The models arrive in just the wrong moment")
  func readyMeanwhile() async throws {
    await stage.listener.fail([Recorder.NotReady()])
    await stage.listener.wait(.milliseconds(30))
    await stage.start()
    stage.capture.hear(2)
    await recorder.stop()
    try await Task.sleep(for: .milliseconds(10))
    recorder.work()
    await recorder.finishWork()
    #expect(recorder.understood(of: "one").count == 1)
  }

  @Test("Records the next one while the last is being understood")
  func both() async throws {
    await stage.listener.wait(.milliseconds(40))
    for _ in 0..<3 {
      #expect(await stage.start())
      stage.capture.hear(1.5)
      await recorder.stop()
    }
    #expect(await stage.start())
    await recorder.finishWork()
    #expect(recorder.phase == .recording)
    #expect(recorder.understood(of: "one").count == 3)
    #expect(recorder.recordings.all().count == 4)
  }

  @Test("Thrown away while it is being understood")
  func discarded() async throws {
    await stage.listener.wait(.milliseconds(40))
    await stage.start()
    stage.capture.hear(2)
    await recorder.stop()
    try await Task.sleep(for: .milliseconds(10))
    recorder.remove(recorder.recordings.all()[0].id)
    await recorder.finishWork()
    #expect(stage.files.isEmpty)
    #expect(recorder.problem == nil)
  }

  @Test("Signing out leaves nothing of that account, and everything of the others")
  func signOut() async {
    await stage.start("two")
    stage.capture.hear(2)
    await recorder.stop()
    await stage.start("one")
    stage.capture.hear(2)
    await recorder.remove(account: "one")
    #expect(recorder.phase == .idle)
    #expect(recorder.recordings.all().map(\.account) == ["two"])
  }

  @Test("Nobody meets for six hours")
  func forgotten() async throws {
    await stage.start()
    stage.capture.hear(1)
    stage.capture.clock += Recorder.longest
    stage.capture.hear(1)
    recorder.tick()
    for _ in 0..<200 where recorder.phase != .idle { try await Task.sleep(for: .milliseconds(5)) }
    #expect(recorder.phase == .idle)
    #expect(recorder.recordings.all().count == 1)
  }

  @Test("Whatever people press in whatever order", arguments: 1...150)
  func anything(seed: Int) async throws {
    var random = Seeded(UInt64(seed))
    stage.capture.delay = .milliseconds(1)
    stage.capture.tracks = Bool.random(using: &random) ? [.room] : [.room, .others]
    var tasks: [Task<Void, Never>] = []
    for _ in 0..<40 {
      let deed = Int.random(in: 0..<10, using: &random)
      stage.capture.problem = Int.random(in: 0..<8, using: &random) == 0 ? .noMicrophone : nil
      tasks.append(
        Task { [stage] in
          let recorder = stage.recorder
          switch deed {
          case 0, 1: await stage.start()
          case 2: await recorder.stop()
          case 3: await recorder.pause()
          case 4, 5: await recorder.resume()
          case 6: stage.capture.tell(.interrupted)
          case 7: stage.capture.tell(.resumed)
          case 8: await recorder.discard()
          default: if stage.capture.isRunning { stage.capture.hear(0.6) }
          }
          recorder.tick()
        })
      if Bool.random(using: &random) { try await Task.sleep(for: .milliseconds(2)) }
    }
    for task in tasks { await task.value }
    await recorder.stop()
    await recorder.finishWork()
    #expect(recorder.phase == .idle)
    #expect(!stage.capture.isRunning)
    #expect(stage.capture.overlaps == 0)
    #expect(recorder.waiting().isEmpty)
    #expect(recorder.recordings.all().allSatisfy { $0.isFinished })
  }
}

@Suite("Rest") @MainActor struct RestTests {
  @Test("Comes to rest when the app goes to sleep, and starts anew without counting it", arguments: [true, false])
  func rests(atOnce: Bool) async throws {
    let stage = Stage()
    await stage.start()
    stage.capture.hear(5)
    await stage.listener.wait(.seconds(30))
    await stage.listener.fail([CancellationError()])
    await stage.recorder.stop()
    // Already in the middle of it.
    while stage.recorder.working == nil { await Task.yield() }
    if atOnce {
      let rest = Task { await stage.recorder.rest() }
      await Task.yield()
      await stage.listener.wait(nil)
      stage.recorder.work()
      await rest.value
    } else {
      await stage.recorder.rest()
      #expect(stage.recorder.waiting().map(\.attempts) == [0])
      #expect(stage.recorder.working == nil)
      await stage.listener.wait(nil)
      stage.recorder.work()
    }
    while !stage.recorder.waiting().isEmpty { try await Task.sleep(for: .milliseconds(5)) }
    #expect(stage.recorder.understood(of: "one").map(\.attempts) == [1])
  }

  @Test("Starts without a meeting from the lock screen, and gets one later")
  func loose() async throws {
    let stage = Stage()
    await stage.recorder.start(account: "one", meeting: "", title: "")
    stage.capture.hear(5)
    stage.recorder.assign("m1", title: "Weekly")
    stage.recorder.assign("m2", title: "Another")
    #expect(stage.recorder.current?.meeting == "m1")
    // Also after the app has ended.
    stage.restart()
    #expect(stage.recorder.waiting().map(\.meeting) == ["m1"])
  }

  @Test("A meeting goes on while its first part is still being understood")
  func goesOn() async throws {
    let stage = Stage()
    await stage.listener.wait(.milliseconds(80))
    for part in 1...3 {
      #expect(await stage.start())
      stage.capture.hear(Double(part))
      await stage.recorder.stop()
    }
    while !stage.recorder.waiting().isEmpty { try await Task.sleep(for: .milliseconds(5)) }
    // In the order in which they were said.
    #expect(stage.recorder.understood(of: "one").map { Int($0.seconds.rounded()) } == [1, 2, 3])
  }

  @Test("Rests without anything to do")
  func nothing() async {
    let stage = Stage()
    await stage.recorder.rest()
    #expect(!stage.recorder.isActive)
  }
}

@Suite("Sound") struct SoundTests {
  private func place() -> URL { FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString).wav") }

  @Test("What is written can be read, also after a crash")
  func file() throws {
    let url = place()
    defer { try? FileManager.default.removeItem(at: url) }
    let samples = (0..<20_000).map { sin(Float($0) / 20) * 0.8 }
    let file = try SoundFile(url)
    try file.write(samples)
    try file.write([.nan, .infinity, 2, -2])
    try file.close()
    let back = try SoundFile.read(url)
    #expect(back.count == 20_004)
    #expect(zip(samples, back).allSatisfy { abs($0 - $1) < 0.001 })
    #expect(back.suffix(4).map { ($0 * 10).rounded() / 10 } == [0, 0, 1, -1])

    // Half a sample more, and a head that knows nothing of it.
    var data = try Data(contentsOf: url)
    data.append(contentsOf: [1, 2, 3])
    try data.write(to: url)
    #expect(try SoundFile.repair(url) == Double(20_005) / 16_000)
    data = try Data(contentsOf: url)
    #expect(data.count == 44 + 20_005 * 2)
    var length = 0
    for byte in data[40..<44].reversed() { length = length << 8 + Int(byte) }
    #expect(length == 40_010)

    // Not even a head.
    try Data([1, 2]).write(to: url)
    #expect(try SoundFile.repair(url) == 0)
    #expect(try Data(contentsOf: url).count == 44)
  }

  @Test("Two clocks, gaps and late beginnings")
  func clock() {
    var clock = TrackClock()
    do { let got = clock.place(1_600, at: 0); #expect(got == .write(silence: 0, skip: 0)) }
    // A bit late is normal.
    do { let got = clock.place(1_600, at: 0.13); #expect(got == .write(silence: 0, skip: 0)) }
    // Other headphones.
    do { let got = clock.place(1_600, at: 1); #expect(got == .write(silence: 12_800, skip: 0)) }
    #expect(clock.written == 17_600)
    // The same again.
    do { let got = clock.place(1_600, at: 0.95); #expect(got == .write(silence: 0, skip: 1_600)) }
    do { let got = clock.place(3_200, at: 1); #expect(got == .write(silence: 0, skip: 1_600)) }
    do { let got = clock.fill(to: 2); #expect(got == 32_000 - 19_200) }
    do { let got = clock.fill(to: 1); #expect(got == 0) }
  }

  @Test("A clock that runs a bit faster never drifts away")
  func drift() {
    var clock = TrackClock()
    for index in 0..<36_000 {
      _ = clock.place(1_600, at: Double(index) * 0.10002)
      #expect(abs(Double(clock.written) / 16_000 - Double(index + 1) * 0.10002) < 0.2)
    }
  }
}
