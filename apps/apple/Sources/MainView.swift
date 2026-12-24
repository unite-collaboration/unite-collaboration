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
            .overlay(alignment: .topLeading) {
              // Below the buttons of the window.
              if account.person == nil { back.padding(.leading, 16).padding(.top, 12) }
            }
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
      .onOpenURL { url in DeepLink(url).map(store.open) }
      .task { await store.clean() }
    #else
      Group {
        if let account = store.current, !store.isChoosing {
          page(of: account)
            .safeAreaInset(edge: .top, spacing: 0) {
              if account.person == nil {
                HStack {
                  back
                  Spacer()
                }
                .padding(.horizontal)
                .padding(.vertical, 8)
              }
            }
            .transition(.move(edge: .trailing))
        } else {
          AccountsView(store: store) { store.isChoosing = false }
            .transition(.move(edge: .leading))
        }
      }
      .animation(.snappy, value: store.isChoosing)
      .onOpenURL { url in DeepLink(url).map(store.open) }
      .task { await store.clean() }
    #endif
  }

  private func page(of account: Account) -> some View {
    SessionView(session: store.session(of: account)).id(account.id)
  }

  /// The page itself leads to the overview only after signing in.
  private var back: some View {
    Button("All accounts", systemImage: "chevron.backward") { store.isChoosing = true }
  }
}

#if os(macOS)
  /// The overview in a window of its own. It closes when somebody has chosen.
  struct AccountsWindow: View {
    let store: AccountStore
    @Environment(\.openWindow) private var openWindow
    @Environment(\.dismissWindow) private var dismissWindow

    var body: some View {
      AccountsView(store: store, onOpen: showPage)
        .frame(width: 460, height: 560)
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
  #if os(iOS)
    @Environment(\.horizontalSizeClass) private var width
    /// On a phone, the sidebar is out of sight.
    private var edge: Color { (width == .compact ? session.pageColor : session.barColor) ?? .clear }
  #else
    private let edge = Color.clear
  #endif

  var body: some View {
    WebView(webView: session.webView)
      // WebKit moves the page itself when the keyboard opens.
      .ignoresSafeArea(.keyboard)
      // The page itself keeps clear of the bar of the system there.
      .ignoresSafeArea(.container, edges: .bottom)
      .background { edge.ignoresSafeArea() }
      .overlay { if session.isUnreachable { unreachable } }
      .quickLookPreview($session.preview)
  }

  private var unreachable: some View {
    ContentUnavailableView {
      Label("No connection", systemImage: "wifi.slash")
    } description: {
      Text("\(session.account.server.name) cannot be reached right now.")
    } actions: {
      Button("Try again") { session.open() }.buttonStyle(.borderedProminent)
      Button("All accounts") { session.onChoose() }
    }
    .background(.background)
  }
}
