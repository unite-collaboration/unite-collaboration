import AppIntents
import SwiftUI

/// What the menus, the shortcuts of the system and the icon of the app can do. The page does it, see `apps/web/src/lib/app.ts`.
enum Command: String {
  case newTask = "new:task"
  case newProject = "new:project"
  case newMeeting = "new:meeting"
  case newDocument = "new:document"
  case newCompany = "new:company"
  case newContact = "new:contact"
  case search
  case sidebar
}

/// Something outside of the windows wants to do something, perhaps before there is anybody who listens.
@MainActor
final class Actions {
  static let shared = Actions()
  private var missed: Command?
  private var onRun: ((Command) -> Void)?

  func run(_ command: Command) {
    if let onRun { onRun(command) } else { missed = command }
  }

  func listen(_ onRun: @escaping (Command) -> Void) {
    self.onRun = onRun
    if let missed { onRun(missed) }
    missed = nil
  }
}

// MARK: Shortcuts of the system, also for Siri and Spotlight

struct NewTaskIntent: AppIntent {
  static let title: LocalizedStringResource = "New task"
  static let openAppWhenRun = true

  @MainActor func perform() async throws -> some IntentResult {
    Actions.shared.run(.newTask)
    return .result()
  }
}

struct SearchIntent: AppIntent {
  static let title: LocalizedStringResource = "Search"
  static let openAppWhenRun = true

  @MainActor func perform() async throws -> some IntentResult {
    Actions.shared.run(.search)
    return .result()
  }
}

struct UniteShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: NewTaskIntent(), phrases: ["New task in \(.applicationName)"], shortTitle: "New task",
      systemImageName: "plus.circle")
    AppShortcut(
      intent: SearchIntent(), phrases: ["Search in \(.applicationName)"], shortTitle: "Search",
      systemImageName: "magnifyingglass")
  }
}

// MARK: Menus

private struct SessionKey: FocusedValueKey {
  typealias Value = Session
}

extension FocusedValues {
  /// The page of the window in front.
  var session: Session? {
    get { self[SessionKey.self] }
    set { self[SessionKey.self] = newValue }
  }
}

/// The menus of a Mac, and of an iPad with a keyboard.
struct UniteCommands: Commands {
  let store: AccountStore
  @FocusedValue(\.session) private var focused
  #if os(macOS)
    @Environment(\.openWindow) private var openWindow
  #endif
  private static let help = URL(
    string: "https://github.com/unite-collaboration/unite-collaboration/tree/main/apps/docs/src/content/docs")!

  var body: some Commands {
    CommandGroup(replacing: .newItem) {
      Button("New task") { run(.newTask) }.keyboardShortcut("n").disabled(isEmpty)
      Menu("New") {
        Button("Project") { run(.newProject) }
        Button("Meeting") { run(.newMeeting) }
        Button("Document") { run(.newDocument) }
        Button("Company") { run(.newCompany) }
        Button("Contact") { run(.newContact) }
      }
      .disabled(isEmpty)
      #if os(macOS)
        Divider()
        Button("Open in new window") { session?.openWindow() }
          .keyboardShortcut("n", modifiers: [.command, .shift])
          .disabled(isEmpty)
      #endif
    }
    CommandGroup(replacing: .appSettings) {
      Button("Settings…") { go(to: "/settings") }.keyboardShortcut(",").disabled(isEmpty)
    }
    CommandGroup(replacing: .textEditing) {
      Button("Search…") { run(.search) }.keyboardShortcut("f").disabled(isEmpty)
    }
    CommandGroup(replacing: .sidebar) {
      Button("Show or hide sidebar") { run(.sidebar) }
        .keyboardShortcut("s", modifiers: [.command, .control])
        .disabled(isEmpty)
      Button("Reload") { session?.reload() }.keyboardShortcut("r").disabled(isEmpty)
      Divider()
    }
    CommandMenu("Go") {
      Button("Back") { session?.webView.goBack() }.keyboardShortcut("[").disabled(isEmpty)
      Button("Forward") { session?.webView.goForward() }.keyboardShortcut("]").disabled(isEmpty)
      Divider()
      Group {
        Button("Today") { go(to: "/today") }
        Button("Inbox") { go(to: "/inbox") }
        Button("Messages") { go(to: "/messages") }
        Button("Tasks") { go(to: "/tasks") }
        Button("Projects") { go(to: "/projects") }
        Button("Meetings") { go(to: "/meetings") }
        Button("Documents") { go(to: "/documents") }
        Button("Contacts") { go(to: "/contacts") }
      }
      .disabled(isEmpty)
    }
    CommandMenu("Accounts") {
      ForEach(Array(store.accounts.prefix(9).enumerated()), id: \.element.id) { index, account in
        Button("\(account.title) (\(account.server.name))") { show(account) }
          .keyboardShortcut(KeyEquivalent(Character("\(index + 1)")))
      }
      Divider()
      Button("All accounts…", action: showAccounts)
    }
    CommandGroup(replacing: .help) {
      Link("Help for unite", destination: Self.help)
    }
  }

  private var isEmpty: Bool { store.current == nil }
  private var session: Session? { focused ?? store.current.map { store.session(of: $0) } }

  private func run(_ command: Command) {
    showWindow()
    session?.run(command)
  }

  private func go(to page: String) {
    showWindow()
    session?.open(page)
  }

  /// Without one, nobody would see what happens.
  private func showWindow() {
    #if os(macOS)
      if focused == nil { openWindow(id: WindowName.main) }
    #endif
  }

  private func show(_ account: Account) {
    store.currentId = account.id
    #if os(macOS)
      openWindow(id: WindowName.main)
    #else
      store.isChoosing = false
    #endif
  }

  private func showAccounts() {
    #if os(macOS)
      openWindow(id: WindowName.accounts)
    #else
      store.isChoosing = true
    #endif
  }
}
