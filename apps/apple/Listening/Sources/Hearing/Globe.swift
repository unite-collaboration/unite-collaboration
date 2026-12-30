/// The key with the globe, alone. It is also held for other things, such as for the arrows, so something else pressed with it means
/// that nobody wants to dictate.
public struct Globe: Sendable {
  public enum Deed: Equatable, Sendable { case press, release, cancel }

  /// Whoever holds it that long begins to speak. Until then, another key may still follow.
  public static let wait = 0.2

  private enum State { case up, down, pressed, forOthers }
  private var state = State.up

  public init() {}

  public mutating func down() { state = .down }

  /// Another key is down as well.
  public mutating func other() -> [Deed] {
    guard state != .up else { return [] }
    defer { state = .forOthers }
    return state == .pressed ? [.cancel] : []
  }

  /// After `wait`.
  public mutating func held() -> [Deed] {
    guard state == .down else { return [] }
    state = .pressed
    return [.press]
  }

  public mutating func up() -> [Deed] {
    defer { state = .up }
    switch state {
    case .down: return [.press, .release]
    case .pressed: return [.release]
    case .up, .forOthers: return []
    }
  }
}
