#if os(macOS)
  import Hearing
  import SwiftUI

  /// What the island looks like. It knows only what it is given, so that tests can make pictures of it.
  struct IslandView: View {
    struct Look {
      var content: Island.Content
      var housing: Island.Housing?
      var bar: Double
      var title = ""
      var seconds = 0.0
      /// The latest one is the last.
      var levels: [Float] = []
      var hasLessMotion = false
      /// Without the glass of the system, for pictures and for people who want nothing transparent.
      var isSolid = false
    }

    enum Deed { case open, pause, resume, stop }

    let look: Look
    var act: (Deed) -> Void = { _ in }

    /// How long it moves, before the window behind it may shrink.
    static let movement = 0.6
    private var spring: Animation? { look.hasLessMotion ? nil : .spring(response: 0.42, dampingFraction: 0.76) }
    private var change: AnyTransition { look.hasLessMotion ? .opacity : AnyTransition(.blurReplace) }

    private var size: Island.Size { Island.size(of: look.content, around: look.housing, bar: look.bar) }
    private var isLarge: Bool { look.content.isLarge }
    /// How high the part beside the camera is.
    private var head: Double { look.housing?.height ?? (isLarge ? 32 : size.height) }
    private var voice: Double { look.hasLessMotion ? 0.4 : Double(look.levels.suffix(3).max() ?? 0) }

    private var shape: IslandShape {
      look.housing == nil
        ? IslandShape(flare: 0, corner: min(size.height / 2, 28))
        : IslandShape(flare: isLarge ? 9 : 7, corner: isLarge ? min(30, (size.height - head) * 0.55) : 11)
    }

    var body: some View {
      ZStack(alignment: .top) {
        ground
        inside
          .frame(width: size.width, height: size.height, alignment: .top)
          .clipShape(shape)
          .environment(\.colorScheme, .dark)
          .foregroundStyle(.white)
      }
      .frame(width: size.width, height: size.height)
      .opacity(look.content == .nothing && look.housing == nil ? 0 : 1)
      .contentShape(shape)
      .animation(spring, value: look.content)
    }

    // MARK: Ground

    private var ground: some View {
      ZStack {
        if look.housing != nil {
          // The housing is black, so that nobody sees where it ends.
          shape.fill(.black)
        } else if #available(macOS 26.0, *), !look.isSolid {
          Color.clear.glassEffect(.regular.tint(.black.opacity(0.6)), in: shape)
        } else {
          shape.fill(Color(white: 0.07))
        }
        glow.clipShape(shape)
        // Light falls onto its lower edge. At the camera there is none.
        shape.stroke(
          LinearGradient(
            colors: [.white.opacity(look.housing == nil ? 0.28 : 0), .white.opacity(0.18)],
            startPoint: look.housing == nil ? .top : .center, endPoint: .bottom),
          lineWidth: 1
        )
        .opacity(isLarge || look.housing == nil ? 1 : 0.5)
      }
      .compositingGroup()
      .shadow(color: .black.opacity(isLarge ? 0.4 : 0), radius: 18, y: 8)
    }

    /// Gets brighter with the voice, and only with it.
    @ViewBuilder private var glow: some View {
      if isLarge {
        ZStack {
          if shines {
            logo.transition(.opacity)
          } else {
            RadialGradient(
              colors: [Tone.waiting.opacity(0.18), Tone.waiting.opacity(0)], center: UnitPoint(x: 0.5, y: 1.15), startRadius: 0,
              endRadius: size.width * 0.5
            )
            .transition(.opacity)
          }
        }
        .animation(look.hasLessMotion ? nil : .easeOut(duration: 0.25), value: voice)
        .transition(.opacity)
      }
    }

    /// Open, it has the form of the U in the logo, and its lower edge has the same colours. While it waits or something is wrong,
    /// it is only amber.
    private var logo: some View {
      ZStack {
        shape.stroke(Tone.logo, lineWidth: 16).blur(radius: 9).opacity(0.3 + 0.35 * voice)
        shape.stroke(Tone.logo, lineWidth: 2.4).opacity(0.75)
      }
      .mask(LinearGradient(colors: [.clear, .black], startPoint: UnitPoint(x: 0.5, y: 0.35), endPoint: .bottom))
    }

    private var shines: Bool {
      if case .note(let note) = look.content { !isBad(note) } else { !isPaused }
    }

    private var isPaused: Bool {
      if case .meeting(true, _) = look.content { true } else { false }
    }


    // MARK: Inside

    @ViewBuilder private var inside: some View {
      switch look.content {
      case .nothing: Color.clear
      case .meeting(let isPaused, let isOpen):
        VStack(spacing: 0) {
          sides {
            sign(isPaused: isPaused, isOpen: isOpen)
          } right: {
            Text(verbatim: Island.time(look.seconds))
              .monospacedDigit()
              .contentTransition(look.hasLessMotion ? .identity : .numericText())
              .animation(look.hasLessMotion ? nil : .snappy(duration: 0.3), value: Int(look.seconds))
          }
          if isOpen { details(isPaused: isPaused).transition(change) }
        }
        .transition(change)
      case .dictation(let isWriting):
        VStack(spacing: 0) {
          if look.housing != nil {
            sides {
              Image(systemName: "mic.fill").foregroundStyle(Tone.logo).accessibilityLabel(Text("Dictation"))
            } right: {
              Text("esc").font(.system(size: 11, weight: .medium)).foregroundStyle(.white.opacity(0.6)).opacity(isWriting ? 0 : 1)
            }
          }
          Wave(
            levels: isWriting ? look.levels.map { _ in 0 } : look.levels, bars: 35,
            hasLessMotion: look.hasLessMotion
          )
          .frame(height: look.housing == nil ? 24 : 30)
            .padding(.horizontal, look.housing == nil ? 24 : 34)
            .frame(maxHeight: .infinity)
            .padding(.bottom, look.housing == nil ? 0 : 8)
        }
        .transition(change)
      case .note(let note):
        HStack(spacing: 7) {
          Image(systemName: icon(of: note)).foregroundStyle(Tone.sign(isPaused: isBad(note)))
          Text(words(of: note)).lineLimit(1).minimumScaleFactor(0.8)
        }
        .font(.system(size: 13, weight: .semibold))
        .padding(.horizontal, 24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .padding(.top, look.housing.map { $0.height - 6 } ?? 0)
        .transition(change)
      }
    }

    /// Small, the voice itself is the sign.
    @ViewBuilder private func sign(isPaused: Bool, isOpen: Bool) -> some View {
      ZStack(alignment: .leading) {
        if isPaused || isOpen {
          Image(systemName: isPaused ? "pause.fill" : "mic.fill").foregroundStyle(Tone.sign(isPaused: isPaused)).transition(change)
        } else {
          Wave(levels: look.levels, bars: 5, hasLessMotion: look.hasLessMotion)
            .frame(width: 21, height: 14)
            .transition(change)
        }
      }
      .accessibilityElement()
      .accessibilityLabel(isPaused ? Text("Paused") : Text("Recording"))
    }

    /// One thing on each side of the camera.
    private func sides(@ViewBuilder left: () -> some View, @ViewBuilder right: () -> some View) -> some View {
      HStack(spacing: 0) {
        left().frame(maxWidth: .infinity, alignment: .leading)
        if let housing = look.housing { Color.clear.frame(width: housing.width, height: 1) }
        right().frame(maxWidth: .infinity, alignment: .trailing)
      }
      .font(.system(size: 13, weight: .semibold))
      .padding(.horizontal, isLarge ? 24 : look.housing == nil ? 11 : 18)
      .frame(height: head)
    }

    private func details(isPaused: Bool) -> some View {
      VStack(spacing: 10) {
        HStack(spacing: 10) {
          Button { act(.open) } label: {
            VStack(alignment: .leading, spacing: 2) {
              Text(look.title).font(.system(size: 15, weight: .semibold)).lineLimit(1)
              Text(isPaused ? "Paused" : "Recording").font(.system(size: 12)).foregroundStyle(.white.opacity(0.62))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(.rect)
          }
          .buttonStyle(.plain)
          .accessibilityHint(Text("Opens the meeting"))
          round(isPaused ? "play.fill" : "pause.fill", isPaused ? "Go on recording" : "Pause the recording") {
            act(isPaused ? .resume : .pause)
          }
          round("stop.fill", "End the recording", isMain: true) { act(.stop) }
        }
        Button { act(.open) } label: {
          Wave(levels: look.levels, bars: 47, isPaused: isPaused, hasLessMotion: look.hasLessMotion).frame(height: 30).contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityHidden(true)
      }
      .padding(.top, 6)
      .padding(.horizontal, 24)
    }

    private func round(_ icon: String, _ label: LocalizedStringKey, isMain: Bool = false, _ action: @escaping () -> Void) -> some View {
      Button(action: action) {
        Image(systemName: icon).font(.system(size: 14, weight: .semibold)).contentTransition(.symbolEffect(.replace))
      }
      .buttonStyle(RoundButton(isMain: isMain, hasLessMotion: look.hasLessMotion))
      .help(label)
      .accessibilityLabel(label)
    }

    private func isBad(_ note: Island.Note) -> Bool {
      if case .problem = note { true } else { false }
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
      case .copied: "checkmark.circle.fill"
      case .loading: "arrow.down.circle"
      case .problem: "exclamationmark.triangle.fill"
      }
    }
  }

  private struct RoundButton: ButtonStyle {
    let isMain: Bool
    let hasLessMotion: Bool

    func makeBody(configuration: Configuration) -> some View {
      RoundFace(isMain: isMain, hasLessMotion: hasLessMotion, configuration: configuration)
    }
  }

  private struct RoundFace: View {
    let isMain: Bool
    let hasLessMotion: Bool
    let configuration: ButtonStyleConfiguration
    @State private var isPointedAt = false

    var body: some View {
      configuration.label
        .foregroundStyle(isMain ? .black : .white)
        .frame(width: 40, height: 40)
        .background(isMain ? Color.white.opacity(isPointedAt ? 1 : 0.94) : .white.opacity(isPointedAt ? 0.24 : 0.15), in: .circle)
        .overlay {
          Circle().strokeBorder(
            LinearGradient(colors: [.white.opacity(isMain ? 0 : 0.3), .white.opacity(0.02)], startPoint: .top, endPoint: .bottom),
            lineWidth: 1)
        }
        .contentShape(.circle)
        .scaleEffect(configuration.isPressed && !hasLessMotion ? 0.92 : 1)
        .animation(hasLessMotion ? nil : .spring(duration: 0.25, bounce: 0.3), value: configuration.isPressed)
        .onHover { isPointedAt = $0 }
    }
  }

  /// Runs from the middle to both sides with the voice, and rests when nobody speaks.
  private struct Wave: View {
    /// The latest one is the last. It is in the middle.
    let levels: [Float]
    let bars: Int
    var isPaused = false
    let hasLessMotion: Bool

    var body: some View {
      GeometryReader { space in
        let width = min(3, space.size.width / Double(bars) * 0.55)
        row(width: width, height: space.size.height)
          .background {
            if bars > 5 { row(width: width, height: space.size.height).blur(radius: 8).opacity(0.7) }
          }
      }
      .animation(hasLessMotion ? nil : .linear(duration: 0.1), value: levels)
      .accessibilityHidden(true)
    }

    private func row(width: Double, height: Double) -> some View {
      HStack(spacing: 0) {
        ForEach(0..<bars, id: \.self) { index in
          let place = (Double(index) - Double(bars - 1) / 2) / (Double(bars - 1) / 2)
          let far = abs(place)
          let tone = colour(at: (place + 1) / 2)
          Capsule()
            .fill(LinearGradient(colors: [tone.mix(with: .white, by: 0.25 * (1 - far)), tone], startPoint: .top, endPoint: .bottom))
            .frame(width: width, height: max(width, height * level(at: index)))
            .opacity(1 - (bars > 5 ? 0.55 : 0) * pow(far, 1.6))
          if index < bars - 1 { Spacer(minLength: 0) }
        }
      }
      .frame(height: height)
    }

    /// All bars together have the colours of the logo, from the left to the right.
    private func colour(at place: Double) -> Color {
      if isPaused { return Tone.waiting }
      let step = max(0, min(1, place)) * Double(Tone.colours.count - 1)
      let index = min(Int(step), Tone.colours.count - 2)
      return Tone.colours[index].mix(with: Tone.colours[index + 1], by: step - Double(index))
    }

    private func level(at index: Int) -> Double {
      let away = abs(index - (bars - 1) / 2)
      // With less motion it is a drawing of a wave.
      if hasLessMotion { return 0.3 + 0.35 * abs(sin(Double(away) * 1.9 + 1)) }
      return away < levels.count ? Double(levels[levels.count - 1 - away]) : 0
    }
  }

  /// Hangs on the upper edge as if the camera housing had grown, or floats. All of it moves from one form into the next.
  struct IslandShape: Shape {
    /// How far it swings out to both sides at the top. Without a camera there is nothing to grow out of.
    var flare: Double
    var corner: Double

    var animatableData: AnimatablePair<Double, Double> {
      get { AnimatablePair(flare, corner) }
      set { (flare, corner) = (newValue.first, newValue.second) }
    }

    func path(in rect: CGRect) -> Path {
      guard flare > 0.01 else {
        return Path(roundedRect: rect, cornerRadius: max(0, min(corner, rect.height / 2, rect.width / 2)), style: .continuous)
      }
      let top = min(flare, rect.height / 2, rect.width / 4)
      // Softer than a part of a circle, as all corners of the system.
      let soft = max(0, min(corner * 1.28, rect.height - top, rect.width / 2 - top))
      let (near, bend) = (soft * 0.33, top * 0.45)
      let (left, right) = (rect.minX + top, rect.maxX - top)
      func at(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: x, y: y) }
      var path = Path()
      path.move(to: at(rect.minX, rect.minY))
      path.addCurve(to: at(left, rect.minY + top), control1: at(left - bend, rect.minY), control2: at(left, rect.minY + bend))
      path.addLine(to: at(left, rect.maxY - soft))
      path.addCurve(to: at(left + soft, rect.maxY), control1: at(left, rect.maxY - near), control2: at(left + near, rect.maxY))
      path.addLine(to: at(right - soft, rect.maxY))
      path.addCurve(to: at(right, rect.maxY - soft), control1: at(right - near, rect.maxY), control2: at(right, rect.maxY - near))
      path.addLine(to: at(right, rect.minY + top))
      path.addCurve(to: at(rect.maxX, rect.minY), control1: at(right, rect.minY + bend), control2: at(right + bend, rect.minY))
      path.closeSubpath()
      return path
    }
  }
#endif
