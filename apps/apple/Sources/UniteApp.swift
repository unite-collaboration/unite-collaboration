import SwiftUI

@main
struct UniteApp: App {
  @State private var store = AccountStore()

  init() {
    Session.forgetFiles()
  }

  var body: some Scene {
    #if os(macOS)
      Window("unite", id: "main") { content }
        .defaultSize(width: 1280, height: 820)
        .commands { AccountCommands(store: store) }
    #else
      WindowGroup { content }
        .commands { AccountCommands(store: store) }
    #endif
  }

  private var content: some View {
    MainView(store: store).task { await store.clean() }
  }
}

/// Also on an iPad with a keyboard.
struct AccountCommands: Commands {
  let store: AccountStore

  var body: some Commands {
    CommandGroup(after: .toolbar) {
      Button("Reload") { store.current.map { store.session(of: $0).reload() } }
        .keyboardShortcut("r")
        .disabled(store.current == nil)
    }
    CommandMenu("Accounts") {
      ForEach(Array(store.accounts.prefix(9).enumerated()), id: \.element.id) { index, account in
        Button("\(account.title) (\(account.server.name))") { store.currentId = account.id }
          .keyboardShortcut(KeyEquivalent(Character("\(index + 1)")), modifiers: .control)
      }
      Divider()
      Button("Manage accounts…") { store.isChoosing = true }
        .disabled(store.accounts.isEmpty)
    }
  }
}
