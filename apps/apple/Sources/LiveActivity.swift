#if os(iOS)
  import ActivityKit
  import Hearing
  import Observation
  import SwiftUI

  /// Shows a recording on the lock screen and in the Dynamic Island, as long as it runs.
  @MainActor
  final class LiveActivity {
    private var activity: Activity<RecordingAttributes>?
    private var shown: RecordingAttributes.ContentState?
    private var last: Task<Void, Never>?
    private var link: @MainActor (Recording) -> URL? = { _ in nil }

    func begin(_ recorder: Recorder, link: @escaping @MainActor (Recording) -> URL?) {
      self.link = link
      // The app was ended in the middle of a meeting.
      for old in Activity<RecordingAttributes>.activities { Task { await old.end(nil, dismissalPolicy: .immediate) } }
      follow(recorder)
    }

    private func follow(_ recorder: Recorder) {
      let (phase, recording) = withObservationTracking {
        (recorder.phase, recorder.current)
      } onChange: {
        Task { @MainActor [weak self] in self?.follow(recorder) }
      }
      guard let recording, phase != .idle else { return end() }
      // One moment later it records.
      if phase == .starting { return }
      let state = RecordingAttributes.ContentState(
        isPaused: phase == .paused, since: .now - recorder.seconds, seconds: recorder.seconds)
      show(state, recording)
    }

    private func show(_ state: RecordingAttributes.ContentState, _ recording: Recording) {
      guard state.isPaused != shown?.isPaused else { return }
      shown = state
      let content = ActivityContent(state: state, staleDate: nil)
      if let activity {
        inOrder { await activity.update(content) }
      } else {
        // Without the permission there is none, and the recording goes on.
        let attributes = RecordingAttributes(title: recording.title, link: link(recording))
        activity = try? Activity.request(attributes: attributes, content: content)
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
