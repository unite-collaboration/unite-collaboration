import Foundation
import Observation
import WebKit

/// Every account on this device. All that were opened stay connected, and one is shown.
@MainActor
@Observable
final class AccountStore {
  private(set) var accounts: [Account]
  var currentId: UUID? {
    didSet { save() }
  }
  /// Somebody wants to see the overview of all accounts. It is apart from the page: a window of its own on a Mac, and
  /// a sheet in front of the page elsewhere.
  var isChoosing = false

  #if os(macOS)
    /// Somebody wants to see this in a window of its own.
    var wantedWindow: PageAddress?
    @ObservationIgnored private var extras: [Session] = []
  #endif

  /// A link to a server that is not here yet. Somebody has to agree before it is added.
  var unknown: DeepLink?

  /// Of accounts that were removed, what could not be deleted yet.
  @ObservationIgnored private var leftovers: [UUID]
  /// Accounts that were removed while their server could not be reached. It hears of it later: until then, it would go on
  /// sending notifications to this device.
  @ObservationIgnored private(set) var unheard: [Removed]
  @ObservationIgnored private var sessions: [UUID: Session] = [:]
  @ObservationIgnored private let defaults: UserDefaults

  struct Removed: Codable, Equatable {
    var account: Account
    var on: Date
    /// By then, the server has ended the session by itself.
    var isOver: Bool { on < .now - 90 * 24 * 60 * 60 }
  }

  private struct Saved: Codable {
    var accounts: [Account] = []
    var currentId: UUID?
    var leftovers: [UUID] = []
    var unheard: [Removed]?
  }
  private static let key = "accounts"

  init(defaults: UserDefaults = .standard) {
    self.defaults = defaults
    let saved =
      defaults.data(forKey: Self.key).flatMap { try? JSONDecoder().decode(Saved.self, from: $0) }
      ?? Saved()
    accounts = saved.accounts
    currentId = saved.currentId ?? saved.accounts.first?.id
    leftovers = saved.leftovers
    unheard = saved.unheard ?? []
  }

  #if DEBUG
    /// For tests of the whole app, which start as if it was new.
    static func reset() { UserDefaults.standard.removeObject(forKey: key) }
  #endif

  var current: Account? { accounts.first { $0.id == currentId } }

  func session(of account: Account) -> Session {
    if let session = sessions[account.id] { return session }
    let session = Session(account: account)
    session.onPerson = { [weak self] person in self?.rename(account.id, to: person) }
    connect(session)
    sessions[account.id] = session
    return session
  }

  /// What every page can ask for, in whichever window it is.
  private func connect(_ session: Session) {
    let account = session.account
    session.onChoose = { [weak self] in self?.isChoosing = true }
    #if os(macOS)
      session.onWindow = { [weak self] page in self?.wantedWindow = PageAddress(account: account.id, page: page) }
    #endif
    session.onLeave = { [weak self] url in
      // A link to another server that is here as well.
      guard let self, let link = DeepLink(url), self.account(for: link.server) != nil else { return false }
      self.open(link)
      return true
    }
  }

  #if os(macOS)
    /// A page of an account in a further window. It ends with the window, or with the account.
    func extraSession(for address: PageAddress) -> Session? {
      guard let account = accounts.first(where: { $0.id == address.account }) else { return nil }
      let session = Session(account: account, isExtra: true)
      connect(session)
      session.open(address.page)
      extras.append(session)
      return session
    }

    func close(_ session: Session) {
      extras.removeAll { $0 === session }
      session.close()
    }
  #endif

  /// With a page, the way there goes on after signing in.
  @discardableResult
  func add(_ server: ServerAddress, page: String? = nil) -> Account {
    let account = Account(id: UUID(), server: server)
    accounts.append(account)
    if let page { session(of: account).open(page) }
    currentId = account.id
    return account
  }

  /// After somebody was asked for the address. A link has filled it in, unless they have typed another one.
  func add(_ server: ServerAddress, from link: DeepLink?) {
    unknown = nil
    isChoosing = false
    add(server, page: link?.server == server ? link?.page : nil)
  }

  /// Shows the page of a link in the account it belongs to. If there are several, the one that is open comes first, then
  /// those where somebody is signed in.
  func open(_ link: DeepLink) {
    isChoosing = false
    guard let account = account(for: link.server) else {
      unknown = link
      isChoosing = true
      return
    }
    unknown = nil
    currentId = account.id
    session(of: account).open(link.page)
  }

  /// From outside of the app: a link, or a file somebody has dropped onto its icon or shared with it.
  func open(_ url: URL) {
    if !url.isFileURL { return DeepLink(url).map(open) ?? () }
    // Without an account there is nowhere to put it.
    guard let account = current else { return isChoosing = true }
    isChoosing = false
    let session = session(of: account)
    Task { await session.give(url) }
  }

  /// After a click on a notification.
  func open(_ page: String, in id: UUID) {
    guard let account = accounts.first(where: { $0.id == id }) else { return }
    isChoosing = false
    currentId = id
    session(of: account).open(page)
    showWindow(of: account, page: page)
  }

  /// From the icon of the app, or from a shortcut of the system.
  func run(_ command: Command) {
    guard let account = current else { return }
    isChoosing = false
    session(of: account).run(command)
    showWindow(of: account, page: "/")
  }

  private func showWindow(of account: Account, page: String) {
    #if os(macOS)
      // Leads back here, and brings the window along if it was closed.
      NSApp.activate()
      let link = account.server.page(page).absoluteString.replacing(/^https?/, with: Route.scheme)
      if !NSApp.windows.contains(where: { $0.isVisible && $0.canBecomeMain }) {
        URL(string: link).map { _ = NSWorkspace.shared.open($0) }
      }
    #endif
  }

  /// Deals with something in the inbox from its notification, also while no page is open. Says whether the server did it.
  func act(_ act: Notifications.Act, in id: UUID) async -> Bool {
    guard let account = accounts.first(where: { $0.id == id }) else { return false }
    let cookies = WKWebsiteDataStore(forIdentifier: id).httpCookieStore
    let path = "/api/inbox/\(act.id.uuidString.lowercased())/\(act.reply == nil ? "done" : "reply")"
    return await Session.ask(account.server, cookies: cookies, "POST", path, body: act.reply.map { ["text": $0] }) == 204
  }

  #if os(macOS)
    /// A Mac has room for all of them, so everybody hears what is new in every account from the start.
    func connectAll() {
      for account in accounts where account.person != nil { _ = session(of: account) }
    }
  #endif

  func account(for server: ServerAddress) -> Account? {
    let matching = accounts.filter { $0.server == server }
    return matching.first { $0.id == currentId } ?? matching.first { $0.person != nil } ?? matching.first
  }

  /// Signs out, and deletes everything of this account from the device. If the server cannot be reached, only the cookie
  /// stays, to sign out with it later.
  func remove(_ account: Account) async {
    let data = WKWebsiteDataStore(forIdentifier: account.id)
    await Notifications.shared.forget(account.id)
    let isHeard = await Session.signOut(of: account.server, cookies: data.httpCookieStore)
    sessions.removeValue(forKey: account.id)?.close()
    #if os(macOS)
      for session in extras where session.account.id == account.id { close(session) }
    #endif
    OfflinePage.forget(account.id)
    await Studio.shared.forget(account.id)
    accounts.removeAll { $0.id == account.id }
    // First, so that nothing is forgotten if the app ends now.
    if isHeard { leftovers.append(account.id) } else { unheard.append(Removed(account: account, on: .now)) }
    if currentId == account.id { currentId = accounts.first?.id } else { save() }
    if accounts.isEmpty { Notifications.shared.stop() }
    let types = isHeard ? WKWebsiteDataStore.allWebsiteDataTypes() : Self.allButCookies
    await data.removeData(ofTypes: types, modifiedSince: .distantPast)
    if isHeard { await clean() }
  }

  private static var allButCookies: Set<String> {
    WKWebsiteDataStore.allWebsiteDataTypes().subtracting([WKWebsiteDataTypeCookies])
  }

  /// Deletes what is left of accounts that were removed. WebKit refuses as long as it still uses it, so whatever
  /// remains is tried again at the next start.
  func clean() async {
    for removed in unheard {
      let account = removed.account
      let data = WKWebsiteDataStore(forIdentifier: account.id)
      // Again, in case the app has ended before all of it was gone.
      await data.removeData(ofTypes: Self.allButCookies, modifiedSince: .distantPast)
      let isHeard = await Session.signOut(of: account.server, cookies: data.httpCookieStore)
      guard isHeard || removed.isOver, let index = unheard.firstIndex(of: removed) else { continue }
      unheard.remove(at: index)
      leftovers.append(account.id)
    }
    for id in leftovers {
      do {
        try await WKWebsiteDataStore.remove(forIdentifier: id)
        leftovers.removeAll { $0 == id }
      } catch {
        continue
      }
    }
    save()
  }

  private func rename(_ id: UUID, to person: String?) {
    guard let index = accounts.firstIndex(where: { $0.id == id }), accounts[index].person != person
    else { return }
    accounts[index].person = person
    save()
  }

  private func save() {
    let saved = Saved(accounts: accounts, currentId: currentId, leftovers: leftovers, unheard: unheard)
    defaults.set(try? JSONEncoder().encode(saved), forKey: Self.key)
  }
}
