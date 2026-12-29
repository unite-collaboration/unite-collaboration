#if DEBUG
  import Foundation
  import Hearing

  /// For tests of the whole app: `--invented-voices`. A simulator hears nothing, and must not fetch the models each time.
  @MainActor
  final class InventedCapture: Capture {
    private var speaking: Task<Void, Never>?
    func now() -> Double { ProcessInfo.processInfo.systemUptime }

    func start(
      sound: @escaping @Sendable (Sound) -> Void, event _: @escaping @MainActor @Sendable (CaptureEvent) -> Void
    ) async throws -> [Track] {
      speaking = Task {
        var step = 0.0
        while !Task.isCancelled {
          let now = ProcessInfo.processInfo.systemUptime
          let loudness = Float(0.02 + 0.2 * abs(sin(step) * sin(step * 0.37)))
          let samples = (0..<soundRate / 10).map { loudness * Float(sin(Double($0) * 0.2)) }
          sound(Sound(track: .room, samples: samples, at: now - 0.1))
          step += 0.6
          try? await Task.sleep(for: .milliseconds(100))
        }
      }
      return [.room]
    }

    func stop() async {
      speaking?.cancel()
      speaking = nil
    }
  }

  struct InventedListener: Listener, Writer, LiveListener {
    /// One word after the other, as somebody would say them.
    func words(of samples: [Float]) async throws -> [Word] {
      let said = ["Let", "us", "look", "at", "the", "plan", "for", "the", "week."]
      return said.enumerated().map { Word($1, Double($0) * 0.4, Double($0) * 0.4 + 0.3) }
        .filter { $0.end < Double(samples.count) / Double(soundRate) }
    }
    func speakers() async throws -> any LiveSpeakers { throw Recorder.NotReady() }

    func text(of _: [Float]) async throws -> String { "This was dictated." }

    func understand(_: [Track: URL]) async throws -> Understood {
      try await Task.sleep(for: .seconds(1))
      let (first, second) = (VoiceKey(.room, 0), VoiceKey(.room, 1))
      func print(_ axis: Int) -> Voiceprint { Voiceprint((0..<256).map { $0 == axis ? 1 : 0 }, seconds: 30) }
      return Understood(
        lines: [
          Line(at: 0, end: 3, voice: first, text: "Let us look at the plan for the week."),
          Line(at: 4, end: 7, voice: second, text: "The brochure goes to the printer on Thursday."),
          Line(at: 8, end: 9, voice: first, text: "Good, then I will order the paper."),
        ],
        voices: [.init(key: first, print: print(0), seconds: 30), .init(key: second, print: print(1), seconds: 30)],
        isOnline: false)
    }
  }
#endif
