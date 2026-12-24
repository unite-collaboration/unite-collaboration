import QuickLook
import SwiftUI

struct MainView: View {
  @Bindable var store: AccountStore

  var body: some View {
    Group {
      if let account = store.current {
        SessionView(session: store.session(of: account)).id(account.id)
      } else {
        AddServerView(link: store.unknown) { add($0, from: store.unknown) }.id(store.unknown?.server)
      }
    }
    .sheet(isPresented: $store.isChoosing) { AccountsView(store: store) }
    .sheet(isPresented: isAskedForMore) {
      NavigationStack {
        AddServerView(link: store.unknown) { add($0, from: store.unknown) }
          .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { store.unknown = nil } }
          }
      }
      #if os(macOS)
        .frame(width: 440, height: 420)
      #endif
    }
    .onOpenURL { url in DeepLink(url).map(store.open) }
    #if os(macOS)
      .frame(minWidth: 480, minHeight: 480)
      .navigationTitle(store.current?.title ?? "unite")
      .navigationSubtitle(store.current?.person == nil ? "" : store.current?.server.name ?? "")
      .toolbar {
        if store.current != nil {
          Button("Accounts", systemImage: "person.2") { store.isChoosing = true }
        }
      }
    #endif
  }

  /// A link leads to a server that is not here. Without any account, the first screen asks already.
  private var isAskedForMore: Binding<Bool> {
    Binding { store.unknown != nil && store.current != nil } set: { if !$0 { store.unknown = nil } }
  }

  private func add(_ server: ServerAddress, from link: DeepLink?) {
    store.unknown = nil
    // Not if somebody has typed another address.
    store.add(server, page: link?.server == server ? link?.page : nil)
  }
}

struct SessionView: View {
  @Bindable var session: Session

  var body: some View {
    WebView(webView: session.webView)
      // WebKit moves the page itself when the keyboard opens.
      .ignoresSafeArea(.keyboard)
      .background { (session.barColor ?? .clear).ignoresSafeArea() }
      .overlay { if session.isUnreachable { unreachable } }
      .quickLookPreview($session.preview)
      #if os(macOS)
        .toolbarBackground(session.barColor ?? .clear, for: .windowToolbar)
      #endif
  }

  private var unreachable: some View {
    ContentUnavailableView {
      Label("No connection", systemImage: "wifi.slash")
    } description: {
      Text("\(session.account.server.name) cannot be reached right now.")
    } actions: {
      Button("Try again") { session.open() }.buttonStyle(.borderedProminent)
      Button("Other accounts") { session.onChoose() }
    }
    .background(.background)
  }
}
