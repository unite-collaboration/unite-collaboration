#if os(iOS)
  import SwiftUI

  /// All accounts on this device, in front of the page somebody came from.
  struct AccountsSheet: View {
    let store: AccountStore

    @State private var isAdding = false
    @State private var removing: Account?
    @State private var height = PresentationDetent.medium
    @Environment(\.dismiss) private var dismiss

    var body: some View {
      NavigationStack {
        List {
          ForEach(store.accounts) { account in
            Button { open(account) } label: {
              AccountLabel(account: account, isOpen: account.id == store.currentId)
            }
            .foregroundStyle(.primary)
            .swipeActions { removeButton(account) }
            .contextMenu { removeButton(account) }
          }
        }
        .navigationTitle("Your accounts")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
          ToolbarItem(placement: .cancellationAction) { close }
          ToolbarItem(placement: .primaryAction) {
            Button("Add account", systemImage: "plus") { isAdding = true }
              .accessibilityIdentifier("add-account")
          }
        }
        .navigationDestination(isPresented: isAsking) {
          AddServerView(link: store.unknown, onAdd: add).id(store.unknown?.server)
        }
      }
      .presentationDetents([.medium, .large], selection: $height)
      // The keyboard leaves too little of half a screen.
      .onChange(of: isAsking.wrappedValue, initial: true) { if isAsking.wrappedValue { height = .large } }
      .asksToRemove($removing, from: store)
      .onDisappear { store.unknown = nil }
    }

    @ViewBuilder private var close: some View {
      if #available(iOS 26, *) {
        Button(role: .close) { dismiss() }
      } else {
        Button("Close", systemImage: "xmark") { dismiss() }
      }
    }

    private func removeButton(_ account: Account) -> some View {
      // Not `destructive`: the list would take the row away before somebody has agreed.
      Button("Remove…", systemImage: "trash") { removing = account }.tint(.red)
    }

    private var isAsking: Binding<Bool> {
      Binding { isAdding || store.unknown != nil } set: { isAsking in
        guard !isAsking else { return }
        isAdding = false
        store.unknown = nil
      }
    }

    private func open(_ account: Account) {
      store.currentId = account.id
      dismiss()
    }

    private func add(_ server: ServerAddress) {
      store.add(server, from: store.unknown)
      dismiss()
    }
  }
#endif
