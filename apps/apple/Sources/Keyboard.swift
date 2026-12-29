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
    private var cancel: EventHotKeyRef?
    private var handler: EventHandlerRef?

    private static let signature = OSType(0x756E_6974)  // "unit"
    private enum Id: UInt32 { case dictate = 1, cancel }

    init(defaults: UserDefaults = .standard) {
      self.defaults = defaults
      isOn = defaults.object(forKey: "dictation.isOn") as? Bool ?? true
      hotkey =
        defaults.data(forKey: "dictation.hotkey").flatMap { try? JSONDecoder().decode(Hotkey.self, from: $0) } ?? .standard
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
      if isOn { main = register(hotkey, .dictate) }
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
      if isOn {
        guard let new = register(hotkey, .dictate) else {
          if before.0 { main = register(before.1, .dictate) }
          return false
        }
        main = new
      }
      (self.isOn, self.hotkey) = (isOn, hotkey)
      defaults.set(isOn, forKey: "dictation.isOn")
      defaults.set(try? JSONEncoder().encode(hotkey), forKey: "dictation.hotkey")
      return true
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
#endif
