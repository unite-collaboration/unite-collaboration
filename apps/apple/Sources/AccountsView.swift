import SwiftUI

/// Who it is, and on which server.
struct AccountLabel: View {
  let account: Account
  let isOpen: Bool

  var body: some View {
    HStack(spacing: 12) {
      Text(account.title.prefix(1).uppercased())
        .font(.headline)
        .frame(width: 40, height: 40)
        .background(.tint.opacity(0.15), in: .circle)
        .foregroundStyle(.tint)
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 2) {
        Text(account.person ?? String(localized: "Not signed in")).fontWeight(.medium)
        Text(account.server.name).font(.callout).foregroundStyle(.secondary)
      }
      .lineLimit(1)
      Spacer(minLength: 8)
      if isOpen {
        Image(systemName: "checkmark").foregroundStyle(.tint).accessibilityLabel("Open now")
      }
    }
    .contentShape(.rect)
  }
}

extension View {
  func asksToRemove(_ account: Binding<Account?>, from store: AccountStore) -> some View {
    confirmationDialog(
      "Remove this account?",
      isPresented: Binding { account.wrappedValue != nil } set: { if !$0 { account.wrappedValue = nil } },
      titleVisibility: .visible, presenting: account.wrappedValue
    ) { account in
      Button("Remove", role: .destructive) { Task { await store.remove(account) } }
      Button("Cancel", role: .cancel) {}
    } message: { _ in
      Text("This signs you out and deletes the copy on this device, also changes that were not sent yet.")
    }
  }

  /// The one thing to do on a screen.
  @ViewBuilder func isMainButton() -> some View {
    if #available(iOS 26, macOS 26, *) {
      buttonStyle(.glassProminent)
    } else {
      buttonStyle(.borderedProminent)
    }
  }
}

#if os(macOS)
  /// All accounts on this device in a window of its own, and the address of a server for a new one. On iOS, see `AccountsSheet`.
  struct AccountsView: View {
    let store: AccountStore
    /// Somebody has chosen an account, or added one.
    let onOpen: () -> Void

    @State private var isAdding = false
    @State private var removing: Account?

    private var isAsking: Bool { isAdding || store.accounts.isEmpty || store.unknown != nil }

    var body: some View {
      Group {
        if isAsking {
          AddServerView(link: store.unknown, onAdd: add)
            .id(store.unknown?.server)
            .overlay(alignment: .topLeading) { if !store.accounts.isEmpty { back } }
        } else {
          overview
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background { Rectangle().fill(.background).ignoresSafeArea() }
      .animation(.snappy, value: isAsking)
      .asksToRemove($removing, from: store)
    }

    private var overview: some View {
      ScrollView {
        VStack(spacing: 24) {
          Image("Mark").resizable().scaledToFit().frame(width: 80, height: 80).accessibilityHidden(true)
          Text("Your accounts").font(.title2.bold())
          VStack(spacing: 8) {
            ForEach(store.accounts) { account in row(account) }
          }
          Button("Add account", systemImage: "plus") { isAdding = true }
            .controlSize(.large)
            .accessibilityIdentifier("add-account")
        }
        .frame(maxWidth: 380)
        .padding(24)
        .padding(.top, 24)
        .frame(maxWidth: .infinity)
      }
      .scrollBounceBehavior(.basedOnSize)
    }

    private func row(_ account: Account) -> some View {
      HStack(spacing: 0) {
        Button {
          store.currentId = account.id
          onOpen()
        } label: {
          AccountLabel(account: account, isOpen: account.id == store.currentId)
        }
        .buttonStyle(.plain)
        Menu {
          Button("Remove…", systemImage: "trash", role: .destructive) { removing = account }
        } label: {
          Image(systemName: "ellipsis").frame(width: 36, height: 36).contentShape(.rect)
        }
        .menuStyle(.button)
        .buttonStyle(.plain)
        .menuIndicator(.hidden)
        .foregroundStyle(.secondary)
        .accessibilityLabel("More about \(account.title)")
      }
      .padding(.leading, 12)
      .padding(.trailing, 6)
      .padding(.vertical, 10)
      .background(.quaternary.opacity(0.5), in: .rect(cornerRadius: 14))
    }

    private var back: some View {
      Button("Back", systemImage: "chevron.backward") {
        isAdding = false
        store.unknown = nil
      }
      .labelStyle(.iconOnly)
      .controlSize(.large)
      .padding()
    }

    private func add(_ server: ServerAddress) {
      isAdding = false
      store.add(server, from: store.unknown)
      onOpen()
    }
  }
#endif
