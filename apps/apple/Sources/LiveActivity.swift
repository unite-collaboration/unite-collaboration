#if os(iOS)
  import ActivityKit
  import Hearing
  import Observation
  import SwiftUI

  /// Shows a recording on the lock screen and in the Dynamic Island, as long as it runs.
  @MainActor
  final class LiveActivity {
    private var activity: Activity<RecordingAttributes>?
    private var shown: Shown?
    private var last: Task<Void, Never>?
    private var link: @MainActor (Recording) -> URL? = { _ in nil }

    func begin(_ recorder: Recorder, link: @escaping @MainActor (Recording) -> URL?) {
      self.link = link
      // The app was ended in the middle of a meeting.
      for old in Activity<RecordingAttributes>.activities { Task { await old.end(nil, dismissalPolicy: .immediate) } }
      follow(recorder)
    }

    private struct Shown: Equatable {
      var isPaused: Bool
      var title: String
      var link: URL?
    }

    /// At once: whoever starts it from the lock screen has to see it before the system asks.
    func update(_ recorder: Recorder) {
      guard let recording = recorder.current, recorder.phase == .recording || recorder.phase == .paused else { return }
      let isPaused = recorder.phase == .paused
      let now = Shown(isPaused: isPaused, title: recording.title, link: link(recording))
      guard now != shown else { return }
      shown = now
      show(
        .init(
          isPaused: isPaused, since: .now - recorder.seconds, seconds: recorder.seconds, title: now.title, link: now.link))
    }

    private func follow(_ recorder: Recorder) {
      let phase = withObservationTracking {
        _ = recorder.current
        return recorder.phase
      } onChange: {
        Task { @MainActor [weak self] in self?.follow(recorder) }
      }
      if phase == .idle { end() } else { update(recorder) }
    }

    private func show(_ state: RecordingAttributes.ContentState) {
      let content = ActivityContent(state: state, staleDate: nil)
      if let activity {
        inOrder { await activity.update(content) }
      } else {
        // Without the permission there is none, and the recording goes on.
        activity = try? Activity.request(attributes: RecordingAttributes(), content: content)
      }
    }

    private func end() {
      shown = nil
      guard let activity else { return }
      self.activity = nil
      inOrder { await activity.end(nil, dismissalPolicy: .immediate) }
    }

    private func inOrder(_ work: @escaping @Sendable () async -> Void) {
      let before = last
      last = Task {
        await before?.value
        await work()
      }
    }
  }
#endif
