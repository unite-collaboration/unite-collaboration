#if os(macOS)
  import AppKit
  import Hearing
  import Observation
  import SwiftUI

  /// Shows around the camera of a Mac that the app listens, in front of every app: the Dynamic Island of an iPhone, for a Mac. On a
  /// screen without a camera it is a capsule in the menu bar, at the same place. Its look is in `IslandView`. What it shows and how large it is, `Island` decides.
  @MainActor
  @Observable
  final class Notch {
    let recorder: Recorder
    let dictation: Dictation
    fileprivate(set) var housing: Island.Housing?
    fileprivate var bar = 24.0
    private var isPointedAt = false
    @ObservationIgnored private var pointing: Task<Void, Never>?
    private(set) var note: Island.Note?
    @ObservationIgnored var onOpen: () -> Void = {}
    @ObservationIgnored private var panel: NSPanel?
    @ObservationIgnored private var leaving: Task<Void, Never>?
    @ObservationIgnored private var wasActive = false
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

    /// Whoever only passes by on the way to a menu opens nothing, and whoever slips off for a moment closes nothing.
    fileprivate func point(_ isThere: Bool) {
      pointing?.cancel()
      pointing = Task {
        try? await Task.sleep(for: .milliseconds(isThere ? 80 : 300))
        guard !Task.isCancelled, isPointedAt != isThere else { return }
        isPointedAt = isThere
        if isThere, recorder.isActive { NSHapticFeedbackManager.defaultPerformer.perform(.alignment, performanceTime: .now) }
      }
    }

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
          try? await Task.sleep(for: .seconds(IslandView.movement))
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
        try? await Task.sleep(for: .seconds(IslandView.movement))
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
      // Room for the shadow, only where there is one: a window takes the clicks for what is behind it.
      let (side, below) = content.isLarge ? (32.0, 44.0) : (0.0, 0.0)
      let top = screen.frame.maxY - (housing == nil ? Island.gap : 0)
      return NSRect(
        x: screen.frame.midX - size.width / 2 - side, y: top - size.height - below, width: size.width + 2 * side,
        height: size.height + below)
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
    @Environment(\.accessibilityReduceTransparency) private var reducesTransparency
    /// It grows out of the camera when it appears.
    @State private var isThere = false

    var body: some View {
      let content = isThere ? notch.content : .nothing
      IslandView(
        look: .init(
          content: content, housing: notch.housing, bar: notch.bar, title: notch.recorder.current?.title ?? "",
          seconds: notch.recorder.seconds, levels: levels(for: content),
          hasLessMotion: reducesMotion && !Notch.isForPictures, isSolid: reducesTransparency)
      ) { deed in
        let recorder = notch.recorder
        switch deed {
        case .open: notch.onOpen()
        case .pause: Task { await recorder.pause() }
        case .resume: Task { await recorder.resume() }
        case .stop: Task { await recorder.stop() }
        }
      }
      .onHover { notch.point($0) }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .onAppear { isThere = true }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Text(verbatim: "unite"))
    }

    private func levels(for content: Island.Content) -> [Float] {
      if case .dictation = content { notch.dictation.levels } else { notch.recorder.levels }
    }
  }
#endif
