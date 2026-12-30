import AppIntents
import SwiftUI

/// What the menus, the shortcuts of the system and the icon of the app can do. The page does it, see `apps/web/src/lib/app.ts`.
enum Command: String {
  case newTask = "new:task"
  case newProject = "new:project"
  case newGoal = "new:goal"
  case newMeeting = "new:meeting"
  case newAutomation = "new:automation"
  case newDocument = "new:document"
  case newCompany = "new:company"
  case newContact = "new:contact"
  case newOpportunity = "new:opportunity"
  case newProposal = "new:proposal"
  case newInvoice = "new:invoice"
  case newIncome = "new:income"
  case newExpense = "new:expense"
  case newIdea = "new:idea"
  case newFeedback = "new:feedback"
  case record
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

struct RecordMeetingIntent: AppIntent {
  static let title: LocalizedStringResource = "Record a meeting"
  static let openAppWhenRun = true

  @MainActor func perform() async throws -> some IntentResult {
    Actions.shared.run(.record)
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
      intent: RecordMeetingIntent(), phrases: ["Record a meeting in \(.applicationName)"], shortTitle: "Record a meeting",
      systemImageName: "mic")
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

/// In the same groups and with the same names and icons as in the sidebar, see `apps/web/src/lib/navigation.ts`.
@MainActor
private enum Entries {
  struct Record {
    let title: LocalizedStringKey
    let icon: String
    let command: Command
  }

  struct Place {
    let title: LocalizedStringKey
    let icon: String
    let page: String
  }

  static let records: [[Record]] = [
    [
      Record(title: "New task", icon: "task", command: .newTask),
      Record(title: "New project", icon: "project", command: .newProject),
      Record(title: "New goal", icon: "goal", command: .newGoal),
      Record(title: "New meeting", icon: "meeting", command: .newMeeting),
      Record(title: "New automation", icon: "automation", command: .newAutomation),
      Record(title: "New document", icon: "document", command: .newDocument),
    ],
    [
      Record(title: "New company", icon: "company", command: .newCompany),
      Record(title: "New contact", icon: "contact", command: .newContact),
      Record(title: "New opportunity", icon: "opportunity", command: .newOpportunity),
      Record(title: "New proposal", icon: "proposal", command: .newProposal),
    ],
    [
      Record(title: "New invoice", icon: "invoice", command: .newInvoice),
      Record(title: "New income", icon: "income", command: .newIncome),
      Record(title: "New expense", icon: "expense", command: .newExpense),
    ],
    [
      Record(title: "New idea", icon: "idea", command: .newIdea),
      Record(title: "New feedback", icon: "feedback", command: .newFeedback),
    ],
  ]

  static let places: [[Place]] = [
    [
      Place(title: "Today", icon: "today", page: "/today"),
      Place(title: "Inbox", icon: "inbox", page: "/inbox"),
      Place(title: "Messages", icon: "messages", page: "/messages"),
    ],
    [
      Place(title: "Tasks", icon: "task", page: "/tasks"),
      Place(title: "Projects", icon: "project", page: "/projects"),
      Place(title: "Goals", icon: "goal", page: "/goals"),
      Place(title: "Meetings", icon: "meeting", page: "/meetings"),
      Place(title: "Automations", icon: "automation", page: "/automations"),
    ],
    [
      Place(title: "Documents", icon: "document", page: "/documents"),
      Place(title: "Files", icon: "file", page: "/files"),
      Place(title: "Ideas", icon: "idea", page: "/ideas"),
      Place(title: "Feedback", icon: "feedback", page: "/feedback"),
    ],
    [
      Place(title: "Companies", icon: "company", page: "/companies"),
      Place(title: "Contacts", icon: "contact", page: "/contacts"),
      Place(title: "Opportunities", icon: "opportunity", page: "/opportunities"),
      Place(title: "Proposals", icon: "proposal", page: "/proposals"),
    ],
    [
      // Alone in a menu, "Overview" would not say of what.
      Place(title: "Finances", icon: "finances", page: "/finances"),
      Place(title: "Income", icon: "income", page: "/income"),
      Place(title: "Expenses", icon: "expense", page: "/expenses"),
    ],
    [Place(title: "Trash", icon: "trash", page: "/trash")],
  ]
}

/// With one of the icons of the page, `Menu-…` in `Assets.xcassets`.
private struct MenuButton: View {
  let title: LocalizedStringKey
  let icon: String
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      Label { Text(title) } icon: { Image("Menu-\(icon)") }
    }
    .labelStyle(.titleAndIcon)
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
      ForEach(Entries.records.indices, id: \.self) { group in
        if group > 0 { Divider() }
        ForEach(Entries.records[group], id: \.command) { record in
          MenuButton(title: record.title, icon: record.icon) { run(record.command) }
            .keyboardShortcut(record.command == .newTask ? KeyboardShortcut("n") : nil)
        }
      }
      .disabled(isEmpty)
      Divider()
      MenuButton(title: "Record a meeting", icon: "meeting") { run(.record) }
        .keyboardShortcut("r", modifiers: [.command, .shift])
        .disabled(isEmpty)
      #if os(macOS)
        Divider()
        Button("Open in new window") { session?.openWindow() }
          .keyboardShortcut("n", modifiers: [.command, .shift])
          .disabled(isEmpty)
      #endif
    }
    CommandGroup(replacing: .appSettings) {
      MenuButton(title: "Settings…", icon: "settings") { go(to: "/settings") }
        .keyboardShortcut(",").disabled(isEmpty)
    }
    CommandGroup(replacing: .textEditing) {
      MenuButton(title: "Search…", icon: "search") { run(.search) }
        .keyboardShortcut("f").disabled(isEmpty)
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
      ForEach(Entries.places.indices, id: \.self) { group in
        Divider()
        ForEach(Entries.places[group], id: \.page) { place in
          MenuButton(title: place.title, icon: place.icon) { go(to: place.page) }
        }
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
