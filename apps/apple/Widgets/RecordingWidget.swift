import ActivityKit
import SwiftUI
import WidgetKit

@main
struct UniteWidgets: WidgetBundle {
  var body: some Widget {
    RecordingWidget()
    RecordWidget()
    if #available(iOS 18.0, *) { RecordControl() }
  }
}

/// A recording on the lock screen and in the Dynamic Island. The app says when something changes, see `LiveActivity.swift`.
struct RecordingWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: RecordingAttributes.self) { context in
      HStack(spacing: 12) {
        Sign(isPaused: context.state.isPaused).font(.title3)
          .frame(width: 44, height: 44)
          .background(.white.opacity(0.12), in: .circle)
        VStack(alignment: .leading, spacing: 2) {
          // Whoever finds the phone need not know what the meeting is about.
          Title(state: context.state).font(.headline).lineLimit(1).privacySensitive()
          HStack(spacing: 4) {
            Text(context.state.isPaused ? "Paused" : "Recording")
            Time(state: context.state, alignment: .leading)
          }
          .font(.subheadline).foregroundStyle(.secondary)
        }
        Spacer(minLength: 0)
        Buttons(isPaused: context.state.isPaused)
      }
      .padding(16)
      .overlay(alignment: .bottom) {
        if !context.state.isPaused {
          ZStack(alignment: .bottom) {
            Rectangle().fill(Tone.logo).frame(height: 10).blur(radius: 8).opacity(0.5)
            Rectangle().fill(Tone.logo).frame(height: 2).opacity(0.75)
          }
          .accessibilityHidden(true)
        }
      }
      .activityBackgroundTint(.black)
      .activitySystemActionForegroundColor(.white)
      .environment(\.colorScheme, .dark)
      .widgetURL(context.state.link)
    } dynamicIsland: { context in
      DynamicIsland {
        // Beside and below the camera, the largest is how long it has been.
        DynamicIslandExpandedRegion(.leading, priority: 1) {
          VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 6) {
              Sign(isPaused: context.state.isPaused)
              Title(state: context.state).lineLimit(1)
            }
            .font(.subheadline.weight(.semibold))
            Time(state: context.state, alignment: .leading)
              .font(.system(size: 34, weight: .semibold))
              .foregroundStyle(context.state.isPaused ? Tone.waiting : .white)
          }
          .dynamicIsland(verticalPlacement: .belowIfTooWide)
          .padding(.leading, 6)
        }
        DynamicIslandExpandedRegion(.trailing) {
          Buttons(isPaused: context.state.isPaused).frame(maxHeight: .infinity).padding(.trailing, 4)
        }
      } compactLeading: {
        Sign(isPaused: context.state.isPaused)
      } compactTrailing: {
        Time(state: context.state).foregroundStyle(context.state.isPaused ? Tone.waiting : .white).frame(maxWidth: 52)
      } minimal: {
        Sign(isPaused: context.state.isPaused)
      }
      .widgetURL(context.state.link)
      .keylineTint(context.state.isPaused ? Tone.waiting : Tone.colours[0])
    }
  }
}

/// One press, and it records. Below the clock of the lock screen, the system decides about its colour. On the home screen it has
/// those of the logo.
struct RecordWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "record", provider: Always()) { _ in
      RecordButton().containerBackground(for: .widget) { Ground() }
    }
    .configurationDisplayName("Record a meeting")
    .description("Records right away. The transcript is in unite.")
    .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular])
  }
}

/// For the control center, the action button, and in place of the torch or the camera on the lock screen.
@available(iOS 18.0, *)
struct RecordControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "record-control") {
      ControlWidgetButton(action: StartRecordingIntent()) { Label("Record a meeting", systemImage: "mic.fill") }
    }
    .displayName("Record a meeting")
    .description("Records right away. The transcript is in unite.")
  }
}

/// It never says anything else.
private struct Always: TimelineProvider {
  struct Entry: TimelineEntry { let date: Date }
  func placeholder(in _: Context) -> Entry { Entry(date: .now) }
  func getSnapshot(in _: Context, completion: @escaping (Entry) -> Void) { completion(Entry(date: .now)) }
  func getTimeline(in _: Context, completion: @escaping (Timeline<Entry>) -> Void) {
    completion(Timeline(entries: [Entry(date: .now)], policy: .never))
  }
}

private struct Ground: View {
  @Environment(\.widgetFamily) private var family
  var body: some View {
    if family == .systemSmall {
      RecordCard.Ground()
    } else {
      Color.clear
    }
  }
}

private struct RecordButton: View {
  @Environment(\.widgetFamily) private var family
  var body: some View {
    Group {
      if #available(iOS 18.0, *) {
        Button(intent: StartRecordingIntent()) { label }
      } else {
        Button(intent: OpenToRecordIntent()) { label }
      }
    }
    .buttonStyle(.plain)
    .accessibilityLabel(Text("Record a meeting"))
  }

  @ViewBuilder private var label: some View {
    if family == .systemSmall {
      RecordCard().contentShape(.rect)
    } else if family == .accessoryCircular {
      ZStack {
        AccessoryWidgetBackground()
        Image(systemName: "mic.fill").font(.title2)
      }
    } else {
      HStack(spacing: 8) {
        Image(systemName: "mic.fill").font(.title3)
        Text("Record a meeting").font(.headline).lineLimit(2)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      .contentShape(.rect)
    }
  }
}

private struct Title: View {
  let state: RecordingAttributes.ContentState
  var body: some View {
    if state.title.isEmpty { Text("Meeting") } else { Text(verbatim: state.title) }
  }
}

private struct Sign: View {
  let isPaused: Bool
  var body: some View {
    Image(systemName: isPaused ? "pause.fill" : "mic.fill")
      .foregroundStyle(Tone.sign(isPaused: isPaused))
      .accessibilityLabel(isPaused ? Text("Paused") : Text("Recording"))
  }
}

private struct Time: View {
  let state: RecordingAttributes.ContentState
  var alignment = TextAlignment.trailing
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
    .multilineTextAlignment(alignment)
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
      Button(intent: StopRecordingIntent()) { icon("stop.fill", isMain: true) }.accessibilityLabel(Text("End the recording"))
    }
    .buttonStyle(.plain)
  }

  private func icon(_ name: String, isMain: Bool = false) -> some View {
    Image(systemName: name)
      .font(.body.weight(.semibold))
      .contentTransition(.symbolEffect(.replace))
      .foregroundStyle(isMain ? .black : .white)
      .frame(width: 48, height: 48)
      .background(.white.opacity(isMain ? 1 : 0.18), in: .circle)
  }
}
