import SwiftUI

/// Every account on this device: choose one, add one, or remove one.
struct AccountsView: View {
  let store: AccountStore

  @Environment(\.dismiss) private var dismiss
  @State private var removing: Account?
  @State private var isAdding = false

  var body: some View {
    NavigationStack {
      List {
        Section {
          ForEach(store.accounts) { account in row(account) }
        }
        Section {
          Button("Add account", systemImage: "plus") { isAdding = true }
            .accessibilityIdentifier("add-account")
        }
      }
      .navigationTitle("Accounts")
      #if os(iOS)
        .navigationBarTitleDisplayMode(.inline)
      #endif
      .navigationDestination(isPresented: $isAdding) {
        AddServerView { server in
          store.add(server)
          dismiss()
        }
      }
      .toolbar {
        ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
      }
    }
    #if os(macOS)
      .frame(width: 440, height: 420)
    #else
      .presentationDetents([.medium, .large])
    #endif
    .confirmationDialog(
      "Remove this account?", isPresented: isRemoving, presenting: removing
    ) { account in
      Button("Remove", role: .destructive) {
        Task {
          await store.remove(account)
          if store.accounts.isEmpty { dismiss() }
        }
      }
      Button("Cancel", role: .cancel) {}
    } message: { _ in
      Text("This signs you out and deletes the copy on this device, also changes that were not sent yet.")
    }
  }

  private var isRemoving: Binding<Bool> {
    Binding { removing != nil } set: { if !$0 { removing = nil } }
  }

  private func row(_ account: Account) -> some View {
    HStack {
      Button {
        store.currentId = account.id
        dismiss()
      } label: {
        HStack {
          VStack(alignment: .leading, spacing: 2) {
            Text(account.person ?? String(localized: "Not signed in"))
            Text(account.server.name).font(.caption).foregroundStyle(.secondary)
          }
          Spacer()
          if account.id == store.currentId {
            Image(systemName: "checkmark").foregroundStyle(.tint).accessibilityLabel("Open now")
          }
        }
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      Button("Remove", systemImage: "trash", role: .destructive) { removing = account }
        .labelStyle(.iconOnly)
        .buttonStyle(.borderless)
    }
  }
}
