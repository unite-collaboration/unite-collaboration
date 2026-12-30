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
    Files.forgetAll()
    #if DEBUG
      if CommandLine.arguments.contains("--without-accounts") { AccountStore.reset() }
    #endif
    let store = AccountStore()
    _store = State(initialValue: store)
    Notifications.shared.listen { store.open($1, in: $0) } onAct: { await store.act($0, in: $1) }
    Actions.shared.listen { store.run($0) }
    Studio.shared.onOpen = { store.open($1, in: $0) }
    Studio.shared.accountOf = { id in store.accounts.first { $0.id == id } }
    Studio.shared.currentAccount = { store.current }
    Studio.shared.begin()
    #if os(macOS)
      AppDelegate.onOpen = { store.open($0) }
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
        .commands { UniteCommands(store: store) }
      Window("Accounts", id: WindowName.accounts) { AccountsWindow(store: store) }
        .windowResizability(.contentSize)
        .defaultPosition(.center)
        .restorationBehavior(.disabled)
        .defaultLaunchBehavior(store.current == nil ? .presented : .suppressed)
        .commandsRemoved()
      WindowGroup("unite", id: WindowName.page, for: PageAddress.self) { $address in
        if let address { PageWindow(store: store, address: address) }
      }
      .windowStyle(.hiddenTitleBar)
      .defaultSize(width: 960, height: 760)
      .restorationBehavior(.disabled)
      .commandsRemoved()
    #else
      WindowGroup { MainView(store: store) }
        .commands { UniteCommands(store: store) }
    #endif
  }
}

enum WindowName {
  static let main = "main"
  static let accounts = "accounts"
  /// A page next to the others.
  static let page = "page"
}
