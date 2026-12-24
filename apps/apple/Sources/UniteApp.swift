import SwiftUI

@main
struct UniteApp: App {
  #if os(macOS)
    @NSApplicationDelegateAdaptor private var delegate: AppDelegate
  #else
    @UIApplicationDelegateAdaptor private var delegate: AppDelegate
  #endif
  @State private var store: AccountStore

  init() {
    Session.forgetFiles()
    #if DEBUG
      if CommandLine.arguments.contains("--without-accounts") { AccountStore.reset() }
    #endif
    let store = AccountStore()
    _store = State(initialValue: store)
    Notifications.shared.listen { store.open($1, in: $0) }
    #if os(macOS)
      store.connectAll()
    #endif
  }

  var body: some Scene {
    #if os(macOS)
      // Starts with the account that was open last. Only without one, the overview comes first.
      Window("unite", id: WindowName.main) { MainView(store: store) }
        // The page itself goes up to the top.
        .windowStyle(.hiddenTitleBar)
        // On a small screen, a window that is wider would start beyond its edge.
        .defaultWindowPlacement { _, context in
          let room = context.defaultDisplay.visibleRect.size
          return WindowPlacement(size: CGSize(width: min(1280, room.width), height: min(820, room.height)))
        }
        .defaultLaunchBehavior(store.current == nil ? .suppressed : .presented)
        .commands { AccountCommands(store: store) }
      Window("Accounts", id: WindowName.accounts) { AccountsWindow(store: store) }
        .windowStyle(.hiddenTitleBar)
        .windowResizability(.contentSize)
        .windowBackgroundDragBehavior(.enabled)
        .defaultPosition(.center)
        .restorationBehavior(.disabled)
        .defaultLaunchBehavior(store.current == nil ? .presented : .suppressed)
        .commandsRemoved()
    #else
      WindowGroup { MainView(store: store) }
        .commands { AccountCommands(store: store) }
    #endif
  }
}

enum WindowName {
  static let main = "main"
  static let accounts = "accounts"
}

/// Also on an iPad with a keyboard.
struct AccountCommands: Commands {
  let store: AccountStore
  #if os(macOS)
    @Environment(\.openWindow) private var openWindow
  #endif

  var body: some Commands {
    CommandGroup(after: .toolbar) {
      Button("Reload") { store.current.map { store.session(of: $0).reload() } }
        .keyboardShortcut("r")
        .disabled(store.current == nil)
    }
    CommandMenu("Accounts") {
      ForEach(Array(store.accounts.prefix(9).enumerated()), id: \.element.id) { index, account in
        Button("\(account.title) (\(account.server.name))") {
          store.currentId = account.id
          #if os(macOS)
            openWindow(id: WindowName.main)
          #else
            store.isChoosing = false
          #endif
        }
        .keyboardShortcut(KeyEquivalent(Character("\(index + 1)")), modifiers: .control)
      }
      Divider()
      Button("All accounts…") {
        #if os(macOS)
          openWindow(id: WindowName.accounts)
        #else
          store.isChoosing = true
        #endif
      }
    }
  }
}
