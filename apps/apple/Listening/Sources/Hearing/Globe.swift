/// The key with the globe, alone. It is also held for other things, such as for the arrows, so something else pressed with it means
/// that nobody wants to dictate.
public struct Globe: Sendable {
  public enum Deed: Equatable, Sendable { case press, release, cancel }

  /// Whoever holds it that long begins to speak. Until then, another key may still follow.
  public static let wait = 0.2

  private var typed: UInt32?
  private var isPressed = false

  public init() {}

  /// `typed` counts the keys pressed on this Mac so far: how many, and never which ones.
  public mutating func down(typed: UInt32) {
    self.typed = typed
    isPressed = false
  }

  /// After `wait`.
  public mutating func held(typed: UInt32) -> [Deed] {
    guard let before = self.typed, !isPressed else { return [] }
    guard before == typed else {
      self.typed = nil
      return []
    }
    isPressed = true
    return [.press]
  }

  public mutating func up(typed: UInt32) -> [Deed] {
    guard let before = self.typed else { return [] }
    defer { (self.typed, isPressed) = (nil, false) }
    if before != typed { return isPressed ? [.cancel] : [] }
    return isPressed ? [.release] : [.press, .release]
  }

  /// Together with ⌃, ⌥, ⇧ or ⌘ it is a shortcut of something else.
  public mutating func other() -> [Deed] {
    defer { (typed, isPressed) = (nil, false) }
    return isPressed ? [.cancel] : []
  }
}
