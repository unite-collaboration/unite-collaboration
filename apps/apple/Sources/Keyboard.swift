#if os(macOS)
  import AppKit
  import Carbon.HIToolbox
  import Hearing

  /// Writes into whatever app is in front, as if somebody typed. The clipboard stays as it is.
  @MainActor
  final class Keyboard: Typist {
    /// Only whoever has the permission may press keys for other apps.
    static var isAllowed: Bool { CGPreflightPostEventAccess() }
    /// Since macOS 27.3, the system asks nobody any more. Somebody has to add the app to a list, where it is not even suggested for long.
    static var isByHand: Bool {
      if #available(macOS 27.3, *) { true } else { false }
    }
    static func ask() { _ = isAllowed || CGRequestPostEventAccess() }

    func type(_ text: String) async -> Bool {
      guard Self.isAllowed else {
        let clipboard = NSPasteboard.general
        clipboard.clearContents()
        clipboard.setString(text, forType: .string)
        Self.ask()
        return false
      }
      // With a key of the shortcut still held, the letters would become shortcuts themselves.
      for _ in 0..<40 where !NSEvent.modifierFlags.isDisjoint(with: [.command, .option, .control, .shift]) {
        try? await Task.sleep(for: .milliseconds(25))
      }
      let source = CGEventSource(stateID: .privateState)
      for piece in Typing.pieces(of: text) {
        let letters = Array(piece.utf16)
        for isDown in [true, false] {
          guard let event = CGEvent(keyboardEventSource: source, virtualKey: 0, keyDown: isDown) else { continue }
          event.flags = []
          event.keyboardSetUnicodeString(stringLength: letters.count, unicodeString: letters)
          event.post(tap: .cghidEventTap)
        }
        // Some apps lose what comes any faster.
        try? await Task.sleep(for: .milliseconds(4))
      }
      return true
    }
  }

  /// The shortcut for dictating works in every app. The system tells only us about it, and nothing else somebody types.
  @MainActor
  final class Hotkeys {
    var onPress: () -> Void = {}
    var onRelease: () -> Void = {}
    var onCancel: () -> Void = {}

    private(set) var isOn: Bool
    private(set) var hotkey: Hotkey
    private let defaults: UserDefaults
    private var main: EventHotKeyRef?
    private var globe: GlobeKey?
    private var cancel: EventHotKeyRef?
    private var handler: EventHandlerRef?

    private static let signature = OSType(0x756E_6974)  // "unit"
    private enum Id: UInt32 { case dictate = 1, cancel }

    init(defaults: UserDefaults = .standard) {
      self.defaults = defaults
      isOn = defaults.object(forKey: "dictation.isOn") as? Bool ?? true
      let kept =
        defaults.data(forKey: "dictation.hotkey").flatMap { try? JSONDecoder().decode(Hotkey.self, from: $0) } ?? .standard
      // Whoever only ever had the former one gets the new one, once. If they choose it again, it stays.
      let isFormer = kept == .former && !defaults.bool(forKey: "dictation.knowsGlobe")
      hotkey = isFormer ? .standard : kept
      defaults.set(true, forKey: "dictation.knowsGlobe")
      if isFormer { defaults.set(try? JSONEncoder().encode(hotkey), forKey: "dictation.hotkey") }
    }

    func begin() {
      var types = [
        EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed)),
        EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyReleased)),
      ]
      InstallEventHandler(
        GetEventDispatcherTarget(),
        { _, event, context in
          guard let event, let context else { return OSStatus(eventNotHandledErr) }
          var id = EventHotKeyID()
          let status = GetEventParameter(
            event, EventParamName(kEventParamDirectObject), EventParamType(typeEventHotKeyID), nil,
            MemoryLayout<EventHotKeyID>.size, nil, &id)
          guard status == noErr else { return status }
          let isPressed = GetEventKind(event) == UInt32(kEventHotKeyPressed)
          let number = id.id
          let keys = Unmanaged<Hotkeys>.fromOpaque(context).takeUnretainedValue()
          MainActor.assumeIsolated { keys.handle(number, isPressed) }
          return noErr
        }, types.count, &types, Unmanaged.passUnretained(self).toOpaque(), &handler)
      if isOn { _ = listen(to: hotkey) }
    }

    private func handle(_ number: UInt32, _ isPressed: Bool) {
      switch Id(rawValue: number) {
      case .dictate: isPressed ? onPress() : onRelease()
      case .cancel where isPressed: onCancel()
      default: break
      }
    }

    /// `false` if another app has this one: then the old one stays.
    func change(isOn: Bool, _ hotkey: Hotkey) -> Bool {
      let before = (self.isOn, self.hotkey)
      unregister(&main)
      globe = nil
      if isOn, !listen(to: hotkey) {
        if before.0 { _ = listen(to: before.1) }
        return false
      }
      (self.isOn, self.hotkey) = (isOn, hotkey)
      defaults.set(isOn, forKey: "dictation.isOn")
      defaults.set(try? JSONEncoder().encode(hotkey), forKey: "dictation.hotkey")
      return true
    }

    private func listen(to hotkey: Hotkey) -> Bool {
      if hotkey == .globe {
        globe = GlobeKey { [weak self] deed in
          switch deed {
          case .press: self?.onPress()
          case .release: self?.onRelease()
          case .cancel: self?.onCancel()
          }
        }
        return true
      }
      main = register(hotkey, .dictate)
      return main != nil
    }

    /// Esc is for other apps again as soon as nobody dictates.
    func listenForCancel(_ isListening: Bool) {
      if isListening, cancel == nil {
        cancel = register(Hotkey(code: UInt32(kVK_Escape)), .cancel)
      } else if !isListening {
        unregister(&cancel)
      }
    }

    private func register(_ hotkey: Hotkey, _ id: Id) -> EventHotKeyRef? {
      var modifiers = 0
      if hotkey.alt { modifiers |= optionKey }
      if hotkey.ctrl { modifiers |= controlKey }
      if hotkey.meta { modifiers |= cmdKey }
      if hotkey.shift { modifiers |= shiftKey }
      var reference: EventHotKeyRef?
      let status = RegisterEventHotKey(
        hotkey.code, UInt32(modifiers), EventHotKeyID(signature: Self.signature, id: id.rawValue),
        GetEventDispatcherTarget(), 0, &reference)
      return status == noErr ? reference : nil
    }

    private func unregister(_ reference: inout EventHotKeyRef?) {
      if let old = reference { UnregisterEventHotKey(old) }
      reference = nil
    }
  }

  /// The system has no shortcuts with the globe alone. So the app looks at whether it is down, which needs no permission. Only as long as it
  /// is, it also looks at whether any other key is, and forgets which one. It is never told of keys (`addGlobalMonitorForEvents`): on
  /// macOS 26, that stops what is typed into unite. How many keys were pressed (`counterForEventType`) is known too late.
  @MainActor
  final class GlobeKey {
    /// A tap takes longer than this.
    private static let pause = 0.04
    /// Another key may be down for a shorter time.
    private static let pauseWhileDown = 0.01
    /// Caps Lock counts as down as long as it is on.
    private static let others = (0..<128).map { CGKeyCode($0) }.filter { $0 != kVK_Function && $0 != kVK_CapsLock }

    private var globe = Globe()
    private var downSince: Date?
    private let timer: DispatchSourceTimer
    private let act: (Globe.Deed) -> Void

    init(act: @escaping (Globe.Deed) -> Void) {
      self.act = act
      timer = DispatchSource.makeTimerSource(queue: .main)
      look(every: Self.pause)
      timer.setEventHandler { [weak self] in MainActor.assumeIsolated { self?.look() } }
      timer.resume()
    }

    deinit { timer.cancel() }

    private func look(every pause: Double) {
      timer.schedule(deadline: .now() + pause, repeating: pause, leeway: .milliseconds(Int(pause * 250)))
    }

    private func look() {
      let isDown = CGEventSource.flagsState(.combinedSessionState).contains(.maskSecondaryFn)
      guard isDown || downSince != nil else { return }
      if isDown, downSince == nil {
        downSince = .now
        globe.down()
        look(every: Self.pauseWhileDown)
      }
      if Self.others.contains(where: { CGEventSource.keyState(.combinedSessionState, key: $0) }) { globe.other().forEach(act) }
      if !isDown {
        downSince = nil
        look(every: Self.pause)
        globe.up().forEach(act)
      } else if let downSince, Date.now.timeIntervalSince(downSince) >= Globe.wait {
        globe.held().forEach(act)
      }
    }
  }
#endif
