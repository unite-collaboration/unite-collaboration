import SwiftUI

/// The colours of the page for something that runs or waits, on black: `--tone-blue` and `--tone-amber`.
enum Tone {
  static let running = Color(red: 0.41, green: 0.67, blue: 1)
  static let waiting = Color(red: 0.98, green: 0.75, blue: 0.14)
}

// Both the app and `Widgets` have this file.
#if os(iOS)
  import ActivityKit
  import AppIntents

  /// A recording on the lock screen and in the Dynamic Island.
  struct RecordingAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
      var isPaused: Bool
      /// From here on, the system counts by itself.
      var since: Date
      var seconds: Double
    }
    var title: String
    /// Leads back to the meeting.
    var link: URL?
  }

  /// What the buttons there do. The system runs them in the app.
  @MainActor
  enum RecordingRemote {
    enum Action: Sendable { case pause, resume, stop }
    static var act: (Action) async -> Void = { _ in }
  }

  struct PauseRecordingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Pause the recording"
    static let isDiscoverable = false
    func perform() async throws -> some IntentResult {
      await RecordingRemote.act(.pause)
      return .result()
    }
  }

  struct ResumeRecordingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Go on recording"
    static let isDiscoverable = false
    func perform() async throws -> some IntentResult {
      await RecordingRemote.act(.resume)
      return .result()
    }
  }

  struct StopRecordingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "End the recording"
    static let isDiscoverable = false
    func perform() async throws -> some IntentResult {
      await RecordingRemote.act(.stop)
      return .result()
    }
  }
#endif
