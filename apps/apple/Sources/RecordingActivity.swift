import SwiftUI

/// The colours of the page for something that runs or waits, on black: `--tone-blue` and `--tone-amber`.
enum Tone {
  static let running = Color(red: 0.41, green: 0.67, blue: 1)
  static let waiting = Color(red: 0.98, green: 0.75, blue: 0.14)

  /// The colours of the logo, from the left end of the U to the right one. They only shine and never say anything.
  static let violet = Color(red: 0.54, green: 0.35, blue: 1)
  static let green = Color(red: 0.04, green: 0.81, blue: 0.53)
  static let logo = LinearGradient(
    stops: [
      .init(color: violet, location: 0.02), .init(color: Color(red: 0.99, green: 0.23, blue: 0.39), location: 0.33),
      .init(color: Color(red: 1, green: 0.68, blue: 0.04), location: 0.66), .init(color: green, location: 0.98),
    ], startPoint: .leading, endPoint: .trailing)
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
      /// Empty as long as nobody knows which meeting it is, see `StartRecordingIntent`.
      var title: String
      /// Leads back to the meeting.
      var link: URL?
    }
  }

  /// What the buttons there do. The system runs them in the app.
  @MainActor
  enum RecordingRemote {
    enum Action: Sendable { case start, open, pause, resume, stop }
    static var act: (Action) async throws -> Void = { _ in }
  }

  /// Without unlocking and without opening the app: a meeting begins when it begins. Which one it is turns out later. The system
  /// allows it only together with what the lock screen then shows, so nobody is recorded without a sign of it.
  @available(iOS 18.0, *)
  struct StartRecordingIntent: AudioRecordingIntent, LiveActivityIntent {
    static let title: LocalizedStringResource = "Record a meeting"
    // There is another one for shortcuts, which opens the app.
    static let isDiscoverable = false
    static let authenticationPolicy = IntentAuthenticationPolicy.alwaysAllowed
    @MainActor func perform() async throws -> some IntentResult {
      try await RecordingRemote.act(.start)
      return .result()
    }
  }

  /// Before iOS 18, a microphone starts only in an app that is open.
  struct OpenToRecordIntent: AppIntent {
    static let title: LocalizedStringResource = "Record a meeting"
    static let isDiscoverable = false
    static let openAppWhenRun = true
    @MainActor func perform() async throws -> some IntentResult {
      try await RecordingRemote.act(.open)
      return .result()
    }
  }

  struct PauseRecordingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Pause the recording"
    static let isDiscoverable = false
    static let authenticationPolicy = IntentAuthenticationPolicy.alwaysAllowed
    @MainActor func perform() async throws -> some IntentResult {
      try await RecordingRemote.act(.pause)
      return .result()
    }
  }

  struct ResumeRecordingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Go on recording"
    static let isDiscoverable = false
    static let authenticationPolicy = IntentAuthenticationPolicy.alwaysAllowed
    @MainActor func perform() async throws -> some IntentResult {
      try await RecordingRemote.act(.resume)
      return .result()
    }
  }

  /// Or the system leaves the microphone off while the device is locked.
  @available(iOS 18.0, *)
  extension ResumeRecordingIntent: AudioRecordingIntent {}

  struct StopRecordingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "End the recording"
    static let isDiscoverable = false
    static let authenticationPolicy = IntentAuthenticationPolicy.alwaysAllowed
    @MainActor func perform() async throws -> some IntentResult {
      try await RecordingRemote.act(.stop)
      return .result()
    }
  }
#endif
