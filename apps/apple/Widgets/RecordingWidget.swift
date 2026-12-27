import ActivityKit
import SwiftUI
import WidgetKit

@main
struct UniteWidgets: WidgetBundle {
  var body: some Widget { RecordingWidget() }
}

/// A recording on the lock screen and in the Dynamic Island. The app says when something changes, see `LiveActivity.swift`.
struct RecordingWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: RecordingAttributes.self) { context in
      HStack(spacing: 12) {
        Sign(isPaused: context.state.isPaused).font(.title3)
        VStack(alignment: .leading, spacing: 2) {
          // Whoever finds the phone need not know what the meeting is about.
          Text(context.attributes.title).font(.headline).lineLimit(1).privacySensitive()
          HStack(spacing: 4) {
            Text(context.state.isPaused ? "Paused" : "Recording")
            Time(state: context.state)
          }
          .font(.subheadline).foregroundStyle(.secondary)
        }
        Spacer(minLength: 0)
        Buttons(isPaused: context.state.isPaused)
      }
      .padding(16)
      .activityBackgroundTint(.black)
      .activitySystemActionForegroundColor(.white)
      .environment(\.colorScheme, .dark)
      .widgetURL(context.attributes.link)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Sign(isPaused: context.state.isPaused).font(.title3).padding(.leading, 8).frame(maxHeight: .infinity)
        }
        DynamicIslandExpandedRegion(.trailing) {
          Time(state: context.state).font(.title3).padding(.trailing, 8).frame(maxHeight: .infinity)
        }
        DynamicIslandExpandedRegion(.center) {
          Text(context.attributes.title).font(.headline).lineLimit(1).frame(maxHeight: .infinity)
        }
        DynamicIslandExpandedRegion(.bottom) {
          Buttons(isPaused: context.state.isPaused)
        }
      } compactLeading: {
        Sign(isPaused: context.state.isPaused)
      } compactTrailing: {
        Time(state: context.state).frame(maxWidth: 52)
      } minimal: {
        Sign(isPaused: context.state.isPaused)
      }
      .widgetURL(context.attributes.link)
    }
  }
}

private struct Sign: View {
  let isPaused: Bool
  var body: some View {
    Image(systemName: isPaused ? "pause.fill" : "mic.fill")
      .foregroundStyle(isPaused ? Tone.waiting : Tone.running)
      .accessibilityLabel(isPaused ? Text("Paused") : Text("Recording"))
  }
}

private struct Time: View {
  let state: RecordingAttributes.ContentState
  var body: some View {
    Group {
      if state.isPaused {
        Text(Duration.seconds(state.seconds), format: .time(pattern: state.seconds < 3600 ? .minuteSecond : .hourMinuteSecond))
      } else {
        // No recording is longer than six hours.
        Text(timerInterval: state.since...state.since.addingTimeInterval(6 * 3600), countsDown: false)
      }
    }
    .monospacedDigit()
    .multilineTextAlignment(.trailing)
  }
}

private struct Buttons: View {
  let isPaused: Bool
  var body: some View {
    HStack(spacing: 12) {
      if isPaused {
        Button(intent: ResumeRecordingIntent()) { icon("play.fill") }.accessibilityLabel(Text("Go on recording"))
      } else {
        Button(intent: PauseRecordingIntent()) { icon("pause.fill") }.accessibilityLabel(Text("Pause the recording"))
      }
      Button(intent: StopRecordingIntent()) { icon("stop.fill") }.accessibilityLabel(Text("End the recording"))
    }
    .buttonStyle(.plain)
  }

  private func icon(_ name: String) -> some View {
    Image(systemName: name)
      .font(.body.weight(.semibold))
      .foregroundStyle(.white)
      .frame(width: 44, height: 44)
      .background(.white.opacity(0.18), in: .circle)
  }
}
