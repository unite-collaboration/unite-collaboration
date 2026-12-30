import Foundation
import Hearing
import Testing

@testable import Unite

/// What the app adds to the package `Listening`, which has its own tests.
@Suite @MainActor struct StudioTests {
  @Test func answersOnlyInJson() async {
    let desk = Studio.shared.desk
    #expect(await desk.answer(Data("nonsense".utf8), of: "nobody") == "null")
    let state = await desk.answer(Data(#"{"action":"state"}"#.utf8), of: "nobody")
    #expect(state.contains(#""done":[]"#))
    // Tests must never load the models.
    #expect(Studio.shared.models == nil)
  }

  @Test func linksBackToTheMeeting() throws {
    let account = Account(id: UUID(), server: try #require(ServerAddress("unite.example.org")))
    let link = Studio.link(to: "abc", of: account)
    #expect(link?.absoluteString == "unite://unite.example.org/meetings/abc?part=notes")
    #expect(link.flatMap(DeepLink.init)?.page == "/meetings/abc?part=notes")
    // Nobody knows yet which meeting it is.
    #expect(Studio.link(to: "", of: account).flatMap(DeepLink.init)?.page == "/meetings")
  }

  #if os(iOS)
    /// Without it, the lock screen and the Dynamic Island are empty, and nothing else says so.
    @Test func bringsItsWidgets() throws {
      let folder = try #require(Bundle.main.builtInPlugInsURL)
      let widgets = try #require(Bundle(url: folder.appending(path: "UniteWidgets.appex")))
      #expect(widgets.bundleIdentifier == Bundle.main.bundleIdentifier.map { "\($0).widgets" })
    }
  #endif

  #if os(macOS)
    @Test func keepsTheShortcut() throws {
      let name = "tests-\(UUID().uuidString)"
      let defaults = try #require(UserDefaults(suiteName: name))
      defer { defaults.removePersistentDomain(forName: name) }
      let hotkeys = Hotkeys(defaults: defaults)
      #expect(hotkeys.isOn && hotkeys.hotkey == .standard)
      let other = Hotkey(code: 96, ctrl: true)
      #expect(hotkeys.change(isOn: true, other))
      #expect(hotkeys.change(isOn: false, other))
      let again = Hotkeys(defaults: defaults)
      #expect(!again.isOn && again.hotkey == other)
    }

    /// Once, and never against somebody who chooses it again.
    @Test func replacesTheFormerShortcut() throws {
      let name = "tests-\(UUID().uuidString)"
      let defaults = try #require(UserDefaults(suiteName: name))
      defer { defaults.removePersistentDomain(forName: name) }
      defaults.set(try JSONEncoder().encode(Hotkey.former), forKey: "dictation.hotkey")
      let hotkeys = Hotkeys(defaults: defaults)
      #expect(hotkeys.hotkey == .globe)
      #expect(hotkeys.change(isOn: true, .former))
      #expect(Hotkeys(defaults: defaults).hotkey == .former)
      #expect(hotkeys.change(isOn: false, .globe))
    }
  #endif
}
