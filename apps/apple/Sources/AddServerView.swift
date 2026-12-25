import SwiftUI

/// Asks where the server is. Everything after that, such as signing in, is up to the server.
struct AddServerView: View {
  let onAdd: (ServerAddress) -> Void

  @State private var text: String
  @State private var problem: ServerProblem?
  @State private var isChecking = false
  @FocusState private var isFocused: Bool

  /// A link fills in its server, and somebody still has to agree.
  init(link: DeepLink? = nil, onAdd: @escaping (ServerAddress) -> Void) {
    self.onAdd = onAdd
    _text = State(initialValue: link?.server.name ?? "")
  }

  var body: some View {
    VStack(spacing: 24) {
      Image("Mark").resizable().scaledToFit().frame(width: 96, height: 96).accessibilityHidden(true)
      VStack(spacing: 8) {
        Text("Where is your unite?").font(.title2.bold())
        Text("Enter the address of your server. You get it from whoever runs it.")
          .foregroundStyle(.secondary)
          .multilineTextAlignment(.center)
      }
      VStack(alignment: .leading, spacing: 8) {
        TextField("Address", text: $text, prompt: Text(verbatim: "unite.example.org"))
          #if os(iOS)
            .textFieldStyle(.plain)
            .padding(.horizontal, 20)
            .frame(minHeight: 52)
            .background(Color(uiColor: .tertiarySystemFill), in: .capsule)
          #else
            .textFieldStyle(.roundedBorder)
            .controlSize(.large)
          #endif
          .autocorrectionDisabled()
          .focused($isFocused)
          .onSubmit(add)
          .accessibilityIdentifier("address")
          #if os(iOS)
            .textInputAutocapitalization(.never)
            .keyboardType(.URL)
            .submitLabel(.continue)
          #endif
        if let problem {
          Text(problem.text).font(.callout).foregroundStyle(.red).fixedSize(horizontal: false, vertical: true)
            .accessibilityIdentifier("problem")
        }
      }
      Button(action: add) {
        ZStack {
          Text("Continue").opacity(isChecking ? 0 : 1)
          if isChecking { ProgressView().controlSize(.small) }
        }
        .frame(maxWidth: .infinity)
      }
      .isMainButton()
      .buttonBorderShape(.capsule)
      .controlSize(.large)
      .disabled(ServerAddress(text) == nil || isChecking)
      .accessibilityIdentifier("add-server")
    }
    .frame(maxWidth: 360)
    .padding(24)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .onAppear { isFocused = true }
    .onChange(of: text) { problem = nil }
  }

  private func add() {
    guard let address = ServerAddress(text), !isChecking else { return }
    isChecking = true
    problem = nil
    Task {
      do throws(ServerProblem) {
        onAdd(try await address.check())
      } catch {
        problem = error
      }
      isChecking = false
    }
  }
}
