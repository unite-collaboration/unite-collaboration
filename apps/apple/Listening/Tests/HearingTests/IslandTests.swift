import Foundation
import Testing

@testable import Hearing

@MainActor private final class NoTypist: Typist {
  var isAllowed = true
  func type(_: String) async -> Bool { isAllowed }
}

private struct Says: Writer {
  func text(of _: [Float]) async throws -> String { "Hello." }
}

@Suite("Island") @MainActor struct IslandTests {
  private let folder = FileManager.default.temporaryDirectory.appending(path: "unite-\(UUID().uuidString)")

  @Test("Shows whatever listens right now, a dictation before a meeting")
  func order() async {
    defer { try? FileManager.default.removeItem(at: folder) }
    let recorder = Recorder(folder: folder, capture: FakeCapture(), listener: FakeListener())
    let (capture, typist) = (FakeCapture(), NoTypist())
    let dictation = Dictation(capture: capture, writer: Says(), typist: typist)
    func content(_ note: Island.Note? = nil, _ isPointedAt: Bool = false) -> Island.Content {
      Island.content(of: recorder, dictation, note: note, isPointedAt: isPointedAt)
    }
    #expect(content() == .nothing)
    #expect(content(.transcript) == .note(.transcript))
    await recorder.start(account: "one", meeting: "m", title: "Weekly")
    #expect(content(.transcript) == .meeting(isPaused: false, isOpen: false))
    #expect(content(nil, true) == .meeting(isPaused: false, isOpen: true))
    await dictation.begin()
    #expect(content(nil, true) == .dictation(isWriting: false))
    capture.hear(1)
    typist.isAllowed = false
    await dictation.finish()
    #expect(content() == .note(.copied))
    await dictation.cancel()
    await recorder.pause()
    #expect(content() == .meeting(isPaused: true, isOpen: false))
    await recorder.discard()
    #expect(content() == .nothing)
  }

  @Test("Is never smaller than the camera, and leaves the same room at both sides", arguments: [160.0, 185, 210])
  func sizes(width: Double) {
    let housing = Island.Housing(width: width, height: 32)
    let all: [Island.Content] = [
      .meeting(isPaused: false, isOpen: false), .meeting(isPaused: true, isOpen: true), .dictation(isWriting: false),
      .note(.copied),
    ]
    for content in all {
      let size = Island.size(of: content, around: housing)
      #expect(size.width >= width + 80 && size.height >= 32)
      let free = Island.size(of: content, around: nil)
      #expect(free.width > 0 && free.height > 0)
    }
    // In the menu bar, and not in front of an app.
    #expect(Island.size(of: all[0], around: nil, bar: 31).height + 2 * Island.gap == 31)
    #expect(!all[0].isLarge && all[1...].allSatisfy(\.isLarge))
    #expect(Island.size(of: .nothing, around: housing) == .init(width: width, height: 32))
  }

  @Test("Writes the time as people read it", arguments: [(-1.0, "0:00"), (7.9, "0:07"), (754, "12:34"), (3723, "1:02:03")])
  func time(seconds: Double, text: String) { #expect(Island.time(seconds) == text) }
}

@Suite("Typing") struct TypingTests {
  @Test("Loses nothing and takes no letter apart", arguments: ["", "Hi", "Grüße aus Köln, und zwar von uns allen.", String(repeating: "👩‍💻é", count: 30), "One\nTwo\r\nThree"])
  func pieces(text: String) {
    let pieces = Typing.pieces(of: text)
    #expect(pieces.joined() == text)
    #expect(pieces.map(\.count).reduce(0, +) == text.count)
    #expect(pieces.allSatisfy { !$0.isEmpty && ($0.utf16.count <= Typing.most || $0.count == 1) })
  }
}
