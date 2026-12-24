import SwiftUI

/// Where everything starts: all accounts on this device, and the address of a server for a new one. No server has a part in it.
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
    .confirmationDialog(
      "Remove this account?", isPresented: isRemoving, titleVisibility: .visible, presenting: removing
    ) { account in
      Button("Remove", role: .destructive) { Task { await store.remove(account) } }
      Button("Cancel", role: .cancel) {}
    } message: { _ in
      Text("This signs you out and deletes the copy on this device, also changes that were not sent yet.")
    }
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
          if account.id == store.currentId {
            Image(systemName: "checkmark").foregroundStyle(.tint).accessibilityLabel("Open now")
          }
        }
        .contentShape(.rect)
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

  private var isRemoving: Binding<Bool> {
    Binding { removing != nil } set: { if !$0 { removing = nil } }
  }

  private func add(_ server: ServerAddress) {
    let link = store.unknown
    store.unknown = nil
    isAdding = false
    // Not if somebody has typed another address.
    store.add(server, page: link?.server == server ? link?.page : nil)
    onOpen()
  }
}
