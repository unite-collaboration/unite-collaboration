#if os(macOS)
  import AppKit
  import Hearing
  import Observation
  import SwiftUI

  /// Shows around the camera of a Mac that the app listens, in front of every app: the Dynamic Island of an iPhone, for a Mac. On a
  /// screen without a camera it hangs in the menu bar at the same place. What it shows and how large it is, `Island` decides.
  @MainActor
  @Observable
  final class Notch {
    let recorder: Recorder
    let dictation: Dictation
    fileprivate(set) var housing: Island.Housing?
    fileprivate var bar = 24.0
    fileprivate var isPointedAt = false
    private(set) var note: Island.Note?
    @ObservationIgnored var onOpen: () -> Void = {}
    @ObservationIgnored private var panel: NSPanel?
    @ObservationIgnored private var leaving: Task<Void, Never>?
    @ObservationIgnored private var wasActive = false
    /// How long its movement takes, before the window behind it may shrink.
    fileprivate static let movement = 0.35
    #if DEBUG
      /// With a camera and with movement: the computers at GitHub have neither.
      fileprivate static let isForPictures = CommandLine.arguments.contains("--camera")
    #else
      fileprivate static let isForPictures = false
    #endif

    init(recorder: Recorder, dictation: Dictation) {
      self.recorder = recorder
      self.dictation = dictation
      NotificationCenter.default.addObserver(
        forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main
      ) { [weak self] _ in MainActor.assumeIsolated { self?.place() } }
      follow()
    }

    var content: Island.Content { Island.content(of: recorder, dictation, note: note, isPointedAt: isPointedAt) }

    private func follow() {
      let (content, isActive) = withObservationTracking {
        (self.content, recorder.isActive)
      } onChange: {
        Task { @MainActor [weak self] in self?.follow() }
      }
      if wasActive, !isActive, !recorder.waiting().isEmpty { say(.transcript) }
      wasActive = isActive
      show(content)
    }

    /// For a moment.
    private func say(_ note: Island.Note) {
      self.note = note
      Task {
        try? await Task.sleep(for: .seconds(2.5))
        self.note = nil
      }
    }

    private func show(_ content: Island.Content) {
      leaving?.cancel()
      guard content != .nothing else {
        guard panel != nil else { return }
        leaving = Task {
          try? await Task.sleep(for: .seconds(Self.movement))
          guard !Task.isCancelled else { return }
          panel?.orderOut(nil)
          panel = nil
          isPointedAt = false
        }
        return
      }
      if panel == nil { panel = makePanel() }
      guard let panel else { return }
      let next = frame(for: content)
      // As long as something moves, there is room for both.
      let (width, height) = (max(next.width, panel.frame.width), max(next.height, panel.frame.height))
      panel.setFrame(NSRect(x: next.midX - width / 2, y: next.maxY - height, width: width, height: height), display: true)
      leaving = Task {
        try? await Task.sleep(for: .seconds(Self.movement))
        if !Task.isCancelled { self.panel?.setFrame(next, display: true) }
      }
      panel.orderFrontRegardless()
    }

    /// The screen with the camera, or the one with the menu bar.
    private var screen: NSScreen? { NSScreen.screens.first { $0.safeAreaInsets.top > 0 } ?? NSScreen.screens.first }

    private func place() {
      guard panel != nil else { return }
      panel?.orderOut(nil)
      panel = nil
      show(content)
    }

    private func frame(for content: Island.Content) -> NSRect {
      guard let screen else { return .zero }
      let size = Island.size(of: content, around: housing, bar: bar)
      return NSRect(x: screen.frame.midX - size.width / 2, y: screen.frame.maxY - size.height, width: size.width, height: size.height)
    }

    private func makePanel() -> NSPanel {
      // An app in full screen hides it, and it is as high as ever.
      bar = max(24, NSStatusBar.system.thickness, screen.map { $0.frame.maxY - $0.visibleFrame.maxY } ?? 0)
      housing = screen.flatMap { screen in
        #if DEBUG
          // No computer at GitHub has a camera.
          if Notch.isForPictures { return Island.Housing(width: 185, height: 32) }
        #endif
        guard screen.safeAreaInsets.top > 0, let left = screen.auxiliaryTopLeftArea, let right = screen.auxiliaryTopRightArea
        else { return nil }
        return Island.Housing(width: screen.frame.width - left.width - right.width, height: screen.safeAreaInsets.top)
      }
      let start = housing == nil ? frame(for: .meeting(isPaused: false, isOpen: false)) : frame(for: .nothing)
      let panel = NotchPanel(
        contentRect: start, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
      panel.level = NSWindow.Level(rawValue: NSWindow.Level.mainMenu.rawValue + 3)
      panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary, .ignoresCycle]
      panel.isOpaque = false
      panel.backgroundColor = .clear
      panel.hasShadow = false
      panel.hidesOnDeactivate = false
      panel.isReleasedWhenClosed = false
      panel.animationBehavior = .none
      panel.title = "unite"
      let view = NotchHost(rootView: NotchView(notch: self))
      view.sizingOptions = []
      panel.contentView = view
      return panel
    }
  }

  /// Takes clicks, but never the cursor away from where somebody writes.
  private final class NotchPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
    override func constrainFrameRect(_ frame: NSRect, to _: NSScreen?) -> NSRect { frame }
  }

  /// The first click counts, although another app is in front.
  private final class NotchHost: NSHostingView<NotchView> {
    override func acceptsFirstMouse(for _: NSEvent?) -> Bool { true }
  }

  private struct NotchView: View {
    let notch: Notch
    @Environment(\.accessibilityReduceMotion) private var reducesMotion
    private var hasLessMotion: Bool { reducesMotion && !Notch.isForPictures }
    /// It grows out of the camera when it appears.
    @State private var isThere = false

    private var content: Island.Content { isThere ? notch.content : .nothing }

    var body: some View {
      let size = Island.size(of: content, around: notch.housing, bar: notch.bar)
      let shape = NotchShape(isLarge: size.height > (notch.housing?.height ?? notch.bar) + 20)
      ZStack(alignment: .top) {
        shape.fill(.black)
        inside
          .frame(width: size.width, height: size.height)
          .clipShape(shape)
          .environment(\.colorScheme, .dark)
          .foregroundStyle(.white)
      }
      .frame(width: size.width, height: size.height)
      .opacity(content == .nothing && notch.housing == nil ? 0 : 1)
      .contentShape(shape)
      .onHover { notch.isPointedAt = $0 }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .animation(hasLessMotion ? nil : .spring(duration: Notch.movement, bounce: 0.18), value: content)
      .onAppear { isThere = true }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Text(verbatim: "unite"))
    }

    @ViewBuilder private var inside: some View {
      switch content {
      case .nothing: Color.clear
      case .meeting(let isPaused, let isOpen):
        VStack(spacing: 0) {
          sides {
            Image(systemName: isPaused ? "pause.fill" : "mic.fill")
              .foregroundStyle(isPaused ? Tone.waiting : Tone.running)
              .accessibilityLabel(isPaused ? Text("Paused") : Text("Recording"))
          } right: {
            Text(verbatim: Island.time(notch.recorder.seconds)).monospacedDigit()
          }
          if isOpen { details(isPaused: isPaused) }
        }
        .transition(.opacity)
      case .dictation(let isWriting):
        VStack(spacing: 0) {
          if notch.housing != nil {
            sides {
              Image(systemName: "mic.fill").foregroundStyle(Tone.running).accessibilityLabel(Text("Dictation"))
            } right: {
              Text("esc").foregroundStyle(.white.opacity(0.7)).opacity(isWriting ? 0 : 1)
            }
          }
          Wave(levels: notch.dictation.levels).opacity(isWriting ? 0.4 : 1)
            .frame(width: 150, height: 24)
            .frame(maxHeight: .infinity)
        }
        .transition(.opacity)
      case .note(let note):
        VStack(spacing: 0) {
          if let housing = notch.housing { Color.clear.frame(height: housing.height) }
          Label { Text(words(of: note)) } icon: { Image(systemName: icon(of: note)) }
            .font(.system(size: 12, weight: .medium))
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .padding(.horizontal, 20)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .transition(.opacity)
      }
    }

    /// One thing on each side of the camera.
    private func sides(@ViewBuilder left: () -> some View, @ViewBuilder right: () -> some View) -> some View {
      HStack(spacing: 0) {
        left().frame(maxWidth: .infinity, alignment: .leading)
        if let housing = notch.housing {
          Color.clear.frame(width: housing.width)
        } else if case .meeting(false, false) = content {
          Wave(levels: Array(notch.recorder.levels.suffix(6))).frame(width: 28, height: 14)
        }
        right().frame(maxWidth: .infinity, alignment: .trailing)
      }
      .font(.system(size: 12, weight: .semibold))
      .padding(.horizontal, 14)
      .frame(height: notch.housing?.height ?? notch.bar)
    }

    private func details(isPaused: Bool) -> some View {
      HStack(spacing: 12) {
        Button(action: notch.onOpen) {
          VStack(alignment: .leading, spacing: 4) {
            Text(notch.recorder.current?.title ?? "").font(.system(size: 13, weight: .semibold)).lineLimit(1)
            Wave(levels: notch.recorder.levels).frame(width: 120, height: 14)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityHint(Text("Opens the meeting"))
        button(isPaused ? "play.fill" : "pause.fill", isPaused ? "Go on recording" : "Pause the recording") {
          let recorder = notch.recorder
          Task { if isPaused { await recorder.resume() } else { await recorder.pause() } }
        }
        button("stop.fill", "End the recording") {
          let recorder = notch.recorder
          Task { await recorder.stop() }
        }
      }
      .padding(.horizontal, 18)
      .frame(maxHeight: .infinity)
    }

    private func button(_ icon: String, _ label: LocalizedStringKey, _ action: @escaping () -> Void) -> some View {
      Button(action: action) {
        Image(systemName: icon)
          .font(.system(size: 13, weight: .semibold))
          .frame(width: 34, height: 34)
          .background(.white.opacity(0.16), in: .circle)
          .contentShape(.circle)
      }
      .buttonStyle(.plain)
      .help(label)
      .accessibilityLabel(label)
    }

    private func words(of note: Island.Note) -> LocalizedStringKey {
      switch note {
      case .transcript: "The transcript is being written…"
      case .copied: "Copied. Paste it with ⌘V."
      case .loading: "The speech model is still loading."
      case .problem(.notAllowed): "unite may not use the microphone."
      case .problem(.noMicrophone): "There is no microphone."
      case .problem: "That did not work."
      }
    }

    private func icon(of note: Island.Note) -> String {
      switch note {
      case .transcript: "text.quote"
      case .copied: "doc.on.clipboard"
      case .loading: "arrow.down.circle"
      case .problem: "exclamationmark.triangle"
      }
    }
  }

  /// Follows the voice, and rests when nobody speaks.
  private struct Wave: View {
    let levels: [Float]
    @Environment(\.accessibilityReduceMotion) private var reducesMotion
    private var hasLessMotion: Bool { reducesMotion && !Notch.isForPictures }

    var body: some View {
      GeometryReader { space in
        HStack(spacing: 2) {
          ForEach(levels.indices, id: \.self) { index in
            Capsule().fill(Tone.running)
              .frame(height: max(2, space.size.height * (hasLessMotion ? 0.3 : CGFloat(levels[index]))))
          }
        }
        .frame(maxHeight: .infinity)
        .animation(hasLessMotion ? nil : .linear(duration: 0.1), value: levels)
      }
      .accessibilityHidden(true)
    }
  }

  /// Grows out of the upper edge, with round corners to both sides as the camera housing has them.
  private struct NotchShape: Shape {
    var isLarge: Bool

    func path(in rect: CGRect) -> Path {
      let top = 6.0
      let bottom = min(isLarge ? 20 : 10, rect.height / 2)
      var path = Path()
      path.move(to: CGPoint(x: rect.minX, y: rect.minY))
      path.addQuadCurve(
        to: CGPoint(x: rect.minX + top, y: rect.minY + top), control: CGPoint(x: rect.minX + top, y: rect.minY))
      path.addLine(to: CGPoint(x: rect.minX + top, y: rect.maxY - bottom))
      path.addQuadCurve(
        to: CGPoint(x: rect.minX + top + bottom, y: rect.maxY), control: CGPoint(x: rect.minX + top, y: rect.maxY))
      path.addLine(to: CGPoint(x: rect.maxX - top - bottom, y: rect.maxY))
      path.addQuadCurve(
        to: CGPoint(x: rect.maxX - top, y: rect.maxY - bottom), control: CGPoint(x: rect.maxX - top, y: rect.maxY))
      path.addLine(to: CGPoint(x: rect.maxX - top, y: rect.minY + top))
      path.addQuadCurve(
        to: CGPoint(x: rect.maxX, y: rect.minY), control: CGPoint(x: rect.maxX - top, y: rect.minY))
      path.closeSubpath()
      return path
    }
  }
#endif
