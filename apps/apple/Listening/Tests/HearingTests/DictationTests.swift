import Foundation
import Testing

@testable import Hearing

private actor FakeWriter: Writer {
  var answer: Result<String, any Error> = .success("Ähm, hallo Welt.")
  var delay: Duration?
  private(set) var lengths: [Int] = []
  func say(_ answer: Result<String, any Error>, after delay: Duration? = nil) { (self.answer, self.delay) = (answer, delay) }
  func text(of samples: [Float]) async throws -> String {
    lengths.append(samples.count)
    let answer = answer
    if let delay { try? await Task.sleep(for: delay) }
    return try answer.get()
  }
}

@MainActor private final class FakeTypist: Typist {
  var typed: [String] = []
  var isAllowed = true
  func type(_ text: String) async -> Bool {
    typed.append(text)
    return isAllowed
  }
}

@Suite("Dictation") @MainActor struct DictationTests {
  private let capture = FakeCapture()
  private let writer = FakeWriter()
  private let typist = FakeTypist()
  private let dictation: Dictation

  init() { dictation = Dictation(capture: capture, writer: writer, typist: typist) }

  private func until(_ condition: () -> Bool) async {
    for _ in 0..<400 where !condition() { try? await Task.sleep(for: .milliseconds(5)) }
    #expect(condition())
  }

  @Test("Pressed once to begin, once to end")
  func toggle() async {
    dictation.press()
    await until { capture.isRunning }
    capture.hear(0.2)
    dictation.release()
    #expect(dictation.phase == .listening)
    capture.hear(2)
    dictation.tick()
    #expect(dictation.levels.last! > 0.5)
    dictation.press()
    dictation.release()
    await until { dictation.phase == .idle }
    #expect(typist.typed == ["Hallo Welt."])
    #expect(!capture.isRunning)
    #expect(await writer.lengths[0] == Int(2.2 * 16_000))
  }

  @Test("Held down while speaking")
  func held() async {
    dictation.press()
    await until { capture.isRunning }
    capture.hear(1.5)
    dictation.release()
    await until { dictation.phase == .idle }
    #expect(typist.typed == ["Hallo Welt."])
  }

  @Test("Only touched, or nothing said")
  func nothing() async {
    await dictation.begin()
    capture.hear(0.1)
    await dictation.finish()
    #expect(dictation.phase == .idle)
    #expect(await writer.lengths.isEmpty)
    await writer.say(.success(" Ähm. "))
    await dictation.begin()
    capture.hear(1)
    await dictation.finish()
    #expect(dictation.phase == .idle)
    #expect(typist.typed.isEmpty)
  }

  @Test("May not type: says that it is in the clipboard")
  func copied() async {
    typist.isAllowed = false
    await dictation.begin()
    capture.hear(1)
    await dictation.finish()
    #expect(dictation.phase == .copied)
    #expect(!dictation.isActive)
    // The next one can begin at once.
    await dictation.begin()
    #expect(dictation.phase == .listening)
    await dictation.cancel()
  }

  @Test("Says what is wrong")
  func wrong() async {
    capture.problem = .notAllowed
    await dictation.begin()
    #expect(dictation.phase == .failed(.notAllowed))
    capture.problem = nil
    for (error, phase): (any Error, Dictation.Phase) in [
      (Recorder.NotReady(), .notReady), (Problem.failed, .failed(.notUnderstood)),
    ] {
      await writer.say(.failure(error))
      await dictation.begin()
      capture.hear(1)
      await dictation.finish()
      #expect(dictation.phase == phase)
    }
    #expect(typist.typed.isEmpty)
  }

  @Test("Thrown away: nothing is typed, also not later")
  func cancelled() async {
    await dictation.begin()
    capture.hear(1)
    await dictation.cancel()
    #expect(dictation.phase == .idle && !capture.isRunning)
    await writer.say(.success("Zu spät"), after: .milliseconds(40))
    await dictation.begin()
    capture.hear(1)
    let finishing = Task { await dictation.finish() }
    await until { dictation.phase == .writing }
    dictation.press()
    #expect(dictation.phase == .writing)
    try? await Task.sleep(for: .milliseconds(10))
    await dictation.cancel()
    await finishing.value
    #expect(typist.typed.isEmpty)
    #expect(dictation.phase == .idle)
  }

  @Test("The microphone goes away: what was said is still written")
  func breaks() async {
    await dictation.begin()
    capture.hear(1)
    capture.tell(.failed(.noMicrophone))
    await until { dictation.phase == .idle }
    #expect(typist.typed == ["Hallo Welt."])
  }

  @Test("Ends by itself after ten minutes")
  func long() async {
    await dictation.begin()
    capture.hear(Dictation.longest + 5)
    dictation.tick()
    await until { dictation.phase == .idle }
    #expect(typist.typed.count == 1)
    #expect(await writer.lengths[0] <= Int(Dictation.longest + 1) * soundRate)
  }

  @Test("Whatever people press", arguments: 1...100)
  func anything(seed: Int) async {
    var random = Seeded(UInt64(seed))
    capture.delay = .milliseconds(1)
    for _ in 0..<40 {
      switch Int.random(in: 0..<6, using: &random) {
      case 0, 1: dictation.press()
      case 2: dictation.release()
      case 3: Task { await dictation.cancel() }
      case 4: if capture.isRunning { capture.hear(0.5) }
      default: try? await Task.sleep(for: .milliseconds(2))
      }
      dictation.tick()
    }
    await until { dictation.phase != .writing }
    await dictation.cancel()
    #expect(dictation.phase == .idle)
    #expect(!capture.isRunning)
    #expect(capture.overlaps == 0)
  }

  @Test("Keys that would take away a letter")
  func keys() throws {
    #expect(Hotkey.standard.isPossible)
    #expect(Hotkey(code: 96).isPossible)
    #expect(!Hotkey(code: 2).isPossible)
    #expect(!Hotkey(code: 2, shift: true).isPossible)
    #expect(try JSONDecoder().decode(Hotkey.self, from: JSONEncoder().encode(Hotkey.standard)) == .standard)
  }
}
