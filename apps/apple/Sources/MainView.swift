import QuickLook
import SwiftUI

/// The page of the account that is open.
struct MainView: View {
  let store: AccountStore
  #if os(macOS)
    @Environment(\.openWindow) private var openWindow
    @Environment(\.dismissWindow) private var dismissWindow
  #endif

  var body: some View {
    #if os(macOS)
      Group {
        if let account = store.current {
          page(of: account)
            .ignoresSafeArea()
        } else {
          Color.clear
        }
      }
      // Any narrower, the page would fold the sidebar away and get below the buttons of the window.
      .frame(minWidth: 800, minHeight: 480)
      .navigationTitle(store.current?.title ?? "unite")
      .onChange(of: store.isChoosing, initial: true) {
        guard store.isChoosing else { return }
        store.isChoosing = false
        openWindow(id: WindowName.accounts)
      }
      .onChange(of: store.current == nil, initial: true) {
        guard store.current == nil else { return }
        openWindow(id: WindowName.accounts)
        dismissWindow(id: WindowName.main)
      }
      .opensWindows(of: store)
      .onOpenURL { url in DeepLink(url).map(store.open) }
      .task { await store.clean() }
    #else
      Group {
        if let account = store.current {
          page(of: account)
        } else {
          AddServerView(link: store.unknown) { store.add($0, from: store.unknown) }
            .id(store.unknown?.server)
            .background { Rectangle().fill(.background).ignoresSafeArea() }
        }
      }
      .sheet(isPresented: isChoosing) { AccountsSheet(store: store) }
      .onOpenURL { url in DeepLink(url).map(store.open) }
      .task { await store.clean() }
    #endif
  }

  private func page(of account: Account) -> some View {
    SessionView(session: store.session(of: account)).id(account.id)
  }

  #if os(iOS)
    /// Without an account, there is nothing to choose from.
    private var isChoosing: Binding<Bool> {
      Binding { store.isChoosing && store.current != nil } set: { store.isChoosing = $0 }
    }
  #endif
}

#if os(macOS)
  /// A page in a window of its own. Each of them is new, also for the same page.
  struct PageAddress: Codable, Hashable {
    var id = UUID()
    let account: UUID
    let page: String
  }

  struct PageWindow: View {
    let store: AccountStore
    let address: PageAddress
    @State private var session: Session?
    @Environment(\.dismiss) private var dismiss

    var body: some View {
      Group {
        if let session { SessionView(session: session).ignoresSafeArea() } else { Color.clear }
      }
      .frame(minWidth: 480, minHeight: 400)
      .navigationTitle(session?.account.title ?? "unite")
      .opensWindows(of: store)
      .onAppear { if session == nil { session = store.extraSession(for: address) } }
      .onDisappear { session.map(store.close) }
      .onChange(of: store.accounts.contains { $0.id == address.account }, initial: true) { _, isThere in
        if !isThere { dismiss() }
      }
    }
  }

  extension View {
    /// Only a view can do that, and any window that is there does.
    fileprivate func opensWindows(of store: AccountStore) -> some View { modifier(WindowOpener(store: store)) }
  }

  private struct WindowOpener: ViewModifier {
    let store: AccountStore
    @Environment(\.openWindow) private var openWindow

    func body(content: Content) -> some View {
      content.onChange(of: store.wantedWindow) { _, wanted in
        guard let wanted, store.wantedWindow != nil else { return }
        store.wantedWindow = nil
        openWindow(id: WindowName.page, value: wanted)
      }
    }
  }

  /// The overview in a window of its own. It closes when somebody has chosen.
  struct AccountsWindow: View {
    let store: AccountStore
    @Environment(\.openWindow) private var openWindow
    @Environment(\.dismissWindow) private var dismissWindow

    var body: some View {
      AccountsView(store: store, onOpen: showPage)
        .frame(width: 460, height: 480)
        .onOpenURL { url in
          guard let link = DeepLink(url) else { return }
          store.open(link)
          if store.unknown == nil { showPage() } else { store.isChoosing = false }
        }
        .onDisappear { store.unknown = nil }
    }

    private func showPage() {
      openWindow(id: WindowName.main)
      dismissWindow(id: WindowName.accounts)
    }
  }
#endif

struct SessionView: View {
  @Bindable var session: Session

  var body: some View {
    page
      // WebKit moves the page itself when the keyboard opens.
      .ignoresSafeArea(.keyboard)
      // The page itself keeps clear of the bars of the system there.
      .ignoresSafeArea(.container, edges: .vertical)
      .background { (session.pageColor ?? .clear).ignoresSafeArea() }
      .preferredColorScheme(session.scheme)
      // For the menus.
      .focusedSceneValue(\.session, session)
      .overlay { if session.isUnreachable { unreachable } }
      .quickLookPreview($session.preview)
  }

  private var page: some View {
    #if os(iOS)
      WebView(webView: session.webView, tabs: session.tabs)
    #else
      WebView(webView: session.webView)
    #endif
  }

  private var unreachable: some View {
    ContentUnavailableView {
      Label("No connection", systemImage: "wifi.slash")
    } description: {
      Text("\(session.account.server.name) cannot be reached right now.")
    } actions: {
      Button("Try again") { session.open() }.isMainButton()
      Button("All accounts") { session.onChoose() }
    }
    .background(.background)
  }
}
