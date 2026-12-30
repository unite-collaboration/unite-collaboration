import OSLog
import SwiftUI
import UserNotifications
import WebKit

/// Shows what is new, in the way of the system. The page decides what that is while the app runs. When it does not, a server
/// that is set up for it reaches the device through Apple.
@MainActor
final class Notifications: NSObject {
  static let shared = Notifications()
  private static let log = Logger(subsystem: Route.logs, category: "notifications")

  /// Somebody has clicked on one before anybody listened: the account and the page.
  private var missed: (UUID, String)?
  private var onOpen: ((UUID, String) -> Void)?
  private var onAct: ((Act, UUID) async -> Bool)?

  /// What somebody does with an entry of their inbox right from its notification.
  struct Act: Sendable {
    let id: UUID
    /// Without one, they have dealt with it.
    var reply: String?
  }
  /// The same as in `apple-channel.ts`.
  nonisolated private static let category = "news"

  /// What Apple calls this device. Nothing if the app was signed without the right to it.
  private var token: String?
  private var waiting: [CheckedContinuation<Void, Never>] = []

  private var center: UNUserNotificationCenter { .current() }

  /// Before the app has started, or a click that has started it gets lost.
  func start() {
    center.delegate = self
    let done = UNNotificationAction(identifier: "done", title: String(localized: "Done"))
    let reply = UNTextInputNotificationAction(
      identifier: "reply", title: String(localized: "Reply…"), options: .authenticationRequired,
      textInputButtonTitle: String(localized: "Send"), textInputPlaceholder: "")
    center.setNotificationCategories([
      UNNotificationCategory(identifier: Self.category, actions: [reply, done], intentIdentifiers: [])
    ])
  }

  /// What the page asks, see `apps/web/src/lib/app.ts`.
  func answer(_ message: [String: Any], for account: UUID, isLookedAt: Bool) async -> [String: Any] {
    switch message["do"] as? String {
    case "allow":
      _ = try? await center.requestAuthorization(options: [.alert, .sound, .badge])
      await register()
    case "badge": await count(message["count"] as? Int ?? 0, for: account)
    case "show" where isLookedAt: Self.log.notice("Not shown: somebody is looking")
    case "show":
      if let id = message["id"] as? String, let title = message["title"] as? String {
        await show(id: id, title: title, text: message["text"] as? String ?? "", for: account)
      }
    case "settings": openSettings()
    case "forget": await forget(account)
    default: break
    }
    return await state(for: account)
  }

  private func state(for account: UUID) async -> [String: Any] {
    let permission =
      switch await center.notificationSettings().authorizationStatus {
      case .notDetermined: "undecided"
      case .denied: "denied"
      default: "granted"
      }
    var state: [String: Any] = ["permission": permission]
    if let token {
      #if DEBUG
        let environment = "development"
      #else
        let environment = "production"
      #endif
      state["device"] = [
        "kind": "apple", "token": token, "environment": environment, "account": account.uuidString.lowercased(),
      ]
    }
    return state
  }

  private func show(id: String, title: String, text: String, for account: UUID) async {
    let content = UNMutableNotificationContent()
    content.title = title
    content.body = text
    content.sound = .default
    content.categoryIdentifier = Self.category
    content.threadIdentifier = account.uuidString.lowercased()
    content.userInfo = ["id": id, "account": account.uuidString.lowercased()]
    // More about the same thing replaces what was there.
    do {
      try await center.add(UNNotificationRequest(identifier: id, content: content, trigger: nil))
      // Not what it says: that is nobody else's business.
      Self.log.notice("Shown")
    } catch { Self.log.error("Not shown: \(error, privacy: .public)") }
  }

  /// What was shown says what is in the workspace.
  func forget(_ account: UUID) async {
    let own = await center.deliveredNotifications()
      .filter { $0.request.content.threadIdentifier == account.uuidString.lowercased() }
      .map(\.request.identifier)
    center.removeDeliveredNotifications(withIdentifiers: own)
    await count(0, for: account)
  }

  // MARK: The number on the icon

  private static let counts = "badges"

  /// Of all accounts together. Those that were not opened since the start count with what they had.
  private func count(_ number: Int, for account: UUID) async {
    var counts = UserDefaults.standard.dictionary(forKey: Self.counts) as? [String: Int] ?? [:]
    counts[account.uuidString] = number > 0 ? number : nil
    UserDefaults.standard.set(counts, forKey: Self.counts)
    try? await center.setBadgeCount(counts.values.reduce(0, +))
  }

  private func openSettings() {
    #if os(macOS)
      let pane = "x-apple.systempreferences:com.apple.Notifications-Settings.extension"
      URL(string: pane).map { _ = NSWorkspace.shared.open($0) }
    #else
      URL(string: UIApplication.openNotificationSettingsURLString).map { UIApplication.shared.open($0) }
    #endif
  }

  // MARK: The token

  private func register() async {
    guard token == nil else { return }
    #if os(macOS)
      NSApp.registerForRemoteNotifications()
    #else
      UIApplication.shared.registerForRemoteNotifications()
    #endif
    // Without a connection, Apple does not answer at all.
    let limit = Task {
      try await Task.sleep(for: .seconds(5))
      settle(nil)
    }
    await withCheckedContinuation { waiting.append($0) }
    limit.cancel()
  }

  /// Without any account, Apple has nothing to deliver here.
  func stop() {
    token = nil
    #if os(macOS)
      NSApp?.unregisterForRemoteNotifications()
    #else
      UIApplication.shared.unregisterForRemoteNotifications()
    #endif
  }

  func settle(_ data: Data?) {
    if let data { token = data.map { String(format: "%02x", $0) }.joined() }
    let all = waiting
    waiting = []
    for each in all { each.resume() }
  }

  /// Notifications come from outside, so nothing in them is used as an address.
  private func open(account: String?, id: String?) {
    guard let account = account.flatMap(UUID.init), let id = id.flatMap(UUID.init) else { return }
    let page = "/inbox/\(id.uuidString.lowercased())"
    if let onOpen { onOpen(account, page) } else { missed = (account, page) }
  }

  private func act(account: String?, id: String?, reply: String?) async {
    guard let account = account.flatMap(UUID.init), let id = id.flatMap(UUID.init) else { return }
    if await onAct?(Act(id: id, reply: reply), account) == true { return }
    // What somebody has written must not get lost.
    let title = String(localized: "This did not reach the server. Open unite to try again.")
    await show(id: id.uuidString.lowercased(), title: title, text: reply ?? "", for: account)
  }

  /// Somebody clicks on one: which account it is about, and the page.
  func listen(
    _ onOpen: @escaping (UUID, String) -> Void, onAct: @escaping (Act, UUID) async -> Bool
  ) {
    self.onOpen = onOpen
    self.onAct = onAct
    if let (account, page) = missed { onOpen(account, page) }
    missed = nil
  }
}

extension Notifications: UNUserNotificationCenterDelegate {
  /// Also while the app is in front: it may be about another account than the one that is open.
  nonisolated func userNotificationCenter(
    _: UNUserNotificationCenter, willPresent _: UNNotification
  ) async -> UNNotificationPresentationOptions {
    [.banner, .list, .sound, .badge]
  }

  nonisolated func userNotificationCenter(
    _: UNUserNotificationCenter, didReceive response: UNNotificationResponse
  ) async {
    let info = response.notification.request.content.userInfo
    let (account, id) = (info["account"] as? String, info["id"] as? String)
    switch response.actionIdentifier {
    case "done": await act(account: account, id: id, reply: nil)
    case "reply": await act(account: account, id: id, reply: (response as? UNTextInputNotificationResponse)?.userText ?? "")
    case UNNotificationDefaultActionIdentifier: await open(account: account, id: id)
    default: break
    }
  }
}

/// The system tells only this about the token.
#if os(macOS)
  @MainActor
  final class AppDelegate: NSObject, NSApplicationDelegate {
    static var onOpen: (URL) -> Void = { _ in }
    /// Of several files at once, `onOpenURL` gets only the first, and the others come here.
    func application(_: NSApplication, open rest: [URL]) { rest.forEach(Self.onOpen) }
    func applicationWillFinishLaunching(_: Notification) { Notifications.shared.start() }
    /// It stays connected without a window, and says what is new.
    func applicationShouldTerminateAfterLastWindowClosed(_: NSApplication) -> Bool { false }
    /// What was recorded is not lost, however somebody quits.
    func applicationShouldTerminate(_ app: NSApplication) -> NSApplication.TerminateReply {
      guard Studio.shared.isInUse else { return .terminateNow }
      Task {
        await Studio.shared.finish()
        app.reply(toApplicationShouldTerminate: true)
      }
      return .terminateLater
    }
    /// The menu of its icon in the Dock.
    func applicationDockMenu(_: NSApplication) -> NSMenu? {
      let menu = NSMenu()
      menu.addItem(withTitle: String(localized: "New task"), action: #selector(newTask), keyEquivalent: "").target = self
      menu.addItem(withTitle: String(localized: "Record a meeting"), action: #selector(record), keyEquivalent: "").target = self
      menu.addItem(withTitle: String(localized: "Search"), action: #selector(search), keyEquivalent: "").target = self
      return menu
    }
    @objc private func newTask() { Actions.shared.run(.newTask) }
    @objc private func record() { Actions.shared.run(.record) }
    @objc private func search() { Actions.shared.run(.search) }
    func application(_: NSApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
      Notifications.shared.settle(token)
    }
    func application(_: NSApplication, didFailToRegisterForRemoteNotificationsWithError _: Error) {
      Notifications.shared.settle(nil)
    }
  }
#else
  final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(
      _: UIApplication, willFinishLaunchingWithOptions _: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
      Notifications.shared.start()
      // What a finger that rests on the icon finds.
      UIApplication.shared.shortcutItems = [
        UIApplicationShortcutItem(
          type: Command.newTask.rawValue, localizedTitle: String(localized: "New task"), localizedSubtitle: nil,
          icon: UIApplicationShortcutIcon(systemImageName: "plus.circle")),
        UIApplicationShortcutItem(
          type: Command.record.rawValue, localizedTitle: String(localized: "Record a meeting"), localizedSubtitle: nil,
          icon: UIApplicationShortcutIcon(systemImageName: "mic")),
        UIApplicationShortcutItem(
          type: Command.search.rawValue, localizedTitle: String(localized: "Search"), localizedSubtitle: nil,
          icon: UIApplicationShortcutIcon(systemImageName: "magnifyingglass")),
      ]
      return true
    }
    func application(
      _: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
      options.shortcutItem.flatMap { Command(rawValue: $0.type) }.map(Actions.shared.run)
      let configuration = UISceneConfiguration(name: nil, sessionRole: session.role)
      configuration.delegateClass = SceneDelegate.self
      return configuration
    }
    func application(_: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
      Notifications.shared.settle(token)
    }
    func application(_: UIApplication, didFailToRegisterForRemoteNotificationsWithError _: Error) {
      Notifications.shared.settle(nil)
    }
  }
#endif

#if os(iOS)
  /// The system tells only this about the icon while the app runs.
  final class SceneDelegate: NSObject, UIWindowSceneDelegate {
    func windowScene(
      _: UIWindowScene, performActionFor item: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void
    ) {
      let command = Command(rawValue: item.type)
      command.map(Actions.shared.run)
      completionHandler(command != nil)
    }
  }
#endif

/// Lets the page of an account ask, and wait for the answer.
final class NotificationReceiver: NSObject, WKScriptMessageHandlerWithReply {
  private let account: Account
  private let isExtra: Bool
  init(account: Account, isExtra: Bool) {
    self.account = account
    self.isExtra = isExtra
  }

  func userContentController(
    _: WKUserContentController, didReceive message: WKScriptMessage
  ) async -> (Any?, String?) {
    // Only pages of the server, in case the way to sign in ever shows another one.
    guard message.frameInfo.isMainFrame, let body = message.body as? [String: Any],
      let url = message.webView?.url, account.server.contains(url)
    else { return (nil, "Not for this page") }
    // The first window of the account says what is new.
    let isLookedAt = isExtra || (message.webView.map(isLookedAt) ?? false)
    return (await Notifications.shared.answer(body, for: account.id, isLookedAt: isLookedAt), nil)
  }

  private func isLookedAt(_ page: WKWebView) -> Bool {
    #if os(macOS)
      NSApp.isActive && page.window?.isKeyWindow == true
    #else
      UIApplication.shared.applicationState == .active && (page as? PageView)?.isShown == true
    #endif
  }
}
