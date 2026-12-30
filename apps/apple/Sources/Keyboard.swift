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

  /// The system has no shortcuts with the globe alone. It tells every app when a key such as ⇧ or this one goes down or up, without a
  /// permission, and nothing about the others: of those, we only learn how many there were.
  @MainActor
  final class GlobeKey {
    private var globe = Globe()
    private var isDown = false
    private var waiting: Task<Void, Never>?
    // Only ever changed here, and read once more when nobody else can.
    nonisolated(unsafe) private var monitors: [Any] = []
    private let act: (Globe.Deed) -> Void

    init(act: @escaping (Globe.Deed) -> Void) {
      self.act = act
      let others = NSEvent.addGlobalMonitorForEvents(matching: .flagsChanged) { [weak self] event in
        let (code, flags) = (event.keyCode, event.modifierFlags)
        MainActor.assumeIsolated { self?.changed(code, flags) }
      }
      let own = NSEvent.addLocalMonitorForEvents(matching: .flagsChanged) { [weak self] event in
        let (code, flags) = (event.keyCode, event.modifierFlags)
        MainActor.assumeIsolated { self?.changed(code, flags) }
        return event
      }
      monitors = [others, own].compactMap { $0 }
    }

    deinit {
      waiting?.cancel()
      for monitor in monitors { NSEvent.removeMonitor(monitor) }
    }

    private var typed: UInt32 { CGEventSource.counterForEventType(.combinedSessionState, eventType: .keyDown) }

    private func changed(_ code: UInt16, _ flags: NSEvent.ModifierFlags) {
      let isAlone = flags.isDisjoint(with: [.command, .option, .control, .shift])
      guard code == UInt16(kVK_Function), isAlone else {
        waiting?.cancel()
        return globe.other().forEach(act)
      }
      let isNowDown = flags.contains(.function)
      guard isNowDown != isDown else { return }
      isDown = isNowDown
      waiting?.cancel()
      guard isDown else { return globe.up(typed: typed).forEach(act) }
      globe.down(typed: typed)
      waiting = Task { [weak self] in
        try? await Task.sleep(for: .seconds(Globe.wait))
        guard !Task.isCancelled, let self else { return }
        self.globe.held(typed: self.typed).forEach(self.act)
      }
    }
  }
#endif
