import Foundation

/// What is around the camera of a Mac while the app listens, and how large that is. `Notch.swift` in the app draws it.
public struct Island: Equatable, Sendable {
  public enum Note: Equatable, Sendable {
    /// The meeting is over, and its transcript is being written.
    case transcript
    case copied
    /// The models are still on their way.
    case loading
    case problem(Problem)
  }

  public enum Content: Equatable, Sendable {
    case nothing
    /// - Parameter isOpen: with the title and buttons, because somebody points at it.
    case meeting(isPaused: Bool, isOpen: Bool)
    case dictation(isWriting: Bool)
    case note(Note)
  }

  /// The camera housing of the screen. `nil` on a screen without one: there, it hangs in the menu bar.
  public struct Housing: Equatable, Sendable {
    public var width: Double
    public var height: Double
    public init(width: Double, height: Double) {
      self.width = width
      self.height = height
    }
  }

  public struct Size: Equatable, Sendable {
    public var width: Double
    public var height: Double
  }

  /// Whoever speaks right now comes first: a dictation lasts a few seconds, a meeting an hour.
  @MainActor public static func content(of recorder: Recorder, _ dictation: Dictation?, note: Note?, isPointedAt: Bool) -> Content {
    switch dictation?.phase ?? .idle {
    case .listening: return .dictation(isWriting: false)
    case .writing: return .dictation(isWriting: true)
    case .copied: return .note(.copied)
    case .notReady: return .note(.loading)
    case .failed(let problem): return .note(.problem(problem))
    case .idle: break
    }
    switch recorder.phase {
    case .starting, .recording: return .meeting(isPaused: false, isOpen: isPointedAt)
    case .paused: return .meeting(isPaused: true, isOpen: isPointedAt)
    case .idle: return note.map(Content.note) ?? .nothing
    }
  }

  /// Nothing is ever behind the camera: at its sides there is room for one thing each, below it for the rest.
  /// - Parameter bar: how high the menu bar is. Without a camera, it covers nothing below it unless somebody asks for more.
  public static func size(of content: Content, around housing: Housing?, bar: Double = 24) -> Size {
    guard let housing else {
      switch content {
      case .nothing: return Size(width: 0, height: 0)
      case .meeting(_, let isOpen): return isOpen ? Size(width: 340, height: bar + 60) : Size(width: 150, height: bar)
      case .dictation: return Size(width: 200, height: bar + 16)
      case .note: return Size(width: 340, height: bar + 16)
      }
    }
    let side = 58.0
    switch content {
    case .nothing: return Size(width: housing.width, height: housing.height)
    case .meeting(_, let isOpen):
      return isOpen
        ? Size(width: max(360, housing.width + 2 * side), height: housing.height + 60)
        : Size(width: housing.width + 2 * side, height: housing.height)
    case .dictation: return Size(width: housing.width + 2 * side, height: housing.height + 36)
    case .note: return Size(width: max(360, housing.width + 2 * side), height: housing.height + 36)
    }
  }

  /// 0:07, 12:34 or 1:02:03
  public static func time(_ seconds: Double) -> String {
    let all = Int(max(0, seconds))
    let (hours, minutes, rest) = (all / 3600, all / 60 % 60, all % 60)
    return hours > 0 ? String(format: "%d:%02d:%02d", hours, minutes, rest) : String(format: "%d:%02d", minutes, rest)
  }
}

/// The system takes only a few letters with each press of a key that nobody makes.
public enum Typing {
  static let most = 20

  /// Never in the middle of a letter: some consist of several parts, such as 👩‍💻.
  public static func pieces(of text: String) -> [String] {
    var pieces: [String] = []
    var piece = ""
    var length = 0
    for letter in text {
      let size = String(letter).utf16.count
      if length > 0, length + size > most {
        pieces.append(piece)
        (piece, length) = ("", 0)
      }
      piece.append(letter)
      length += size
    }
    if !piece.isEmpty { pieces.append(piece) }
    return pieces
  }
}
