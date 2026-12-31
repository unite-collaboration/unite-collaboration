import Foundation
import Testing
import WebKit

@testable import Unite

private let address = ProcessInfo.processInfo.environment["UNITE_SERVER"].flatMap(ServerAddress.init)

/// Against a real server with the stand-in for Google: `scripts/serve.sh`.
@MainActor
@Suite(.serialized, .enabled(if: address != nil))
struct ServerTests {
  let server = address!
  let defaults: UserDefaults
  let store: AccountStore

  init() {
    let name = "test-\(UUID())"
    defaults = UserDefaults(suiteName: name)!
    store = AccountStore(defaults: defaults)
  }

  /// Chooses a person like in the window of the system, without showing it.
  private func choose(_ name: String) -> (URL) async -> URL? {
    { page in
      var parts = URLComponents(url: page, resolvingAgainstBaseURL: false)!
      parts.path = "/choose"
      parts.queryItems! += [
        URLQueryItem(name: "email", value: "\(name.lowercased())@example.org"),
        URLQueryItem(name: "name", value: name),
      ]
      let stopper = Stopper()
      let session = URLSession(configuration: .ephemeral, delegate: stopper, delegateQueue: nil)
      _ = await session.answer(to: URLRequest(url: parts.url!))
      return stopper.end
    }
  }

  private func signIn(_ name: String) async throws -> Account {
    let account = store.add(try await server.check())
    let session = store.session(of: account)
    session.askProvider = choose(name)
    try await until { session.webView.url != nil && !session.webView.isLoading }
    _ = try await session.webView.evaluateJavaScript("location.href = '/api/session/google'; 0")
    try await until { store.accounts.first { $0.id == account.id }?.person == name }
    return account
  }

  private func status(_ account: Account) async throws -> Int? {
    try await store.session(of: account).webView.callAsyncJavaScript(
      "return (await fetch('/api/session')).status", contentWorld: .defaultClient) as? Int
  }

  @Test(.timeLimit(.minutes(6)))
  func keepsTwoPeopleOnOneServerApart() async throws {
    let mira = try await signIn("Mira")
    let jonas = try await signIn("Jonas")
    #expect(store.current?.id == jonas.id)
    #expect(try await status(mira) == 200)
    #expect(store.accounts.map(\.person) == ["Mira", "Jonas"])
    // At the next start.
    #expect(AccountStore(defaults: defaults).accounts == store.accounts)

    let cookies = WKWebsiteDataStore(forIdentifier: jonas.id).httpCookieStore
    let old = await cookies.allCookies().filter { $0.name == "unite_session" }
    #expect(old.count == 1)
    await store.remove(jonas)
    #expect(store.current?.id == mira.id)
    #expect(try await status(mira) == 200)
    // Neither on the device nor on the server.
    var request = URLRequest(url: server.page("/api/session"))
    request.allHTTPHeaderFields = HTTPCookie.requestHeaderFields(with: old)
    let (_, response) = try #require(await URLSession(configuration: .ephemeral).answer(to: request))
    #expect(response.statusCode == 401)
    let left = await WKWebsiteDataStore(forIdentifier: jonas.id).httpCookieStore.allCookies()
    #expect(left.isEmpty)
    await store.remove(mira)
    #expect(store.accounts.isEmpty)
  }

  @Test(.timeLimit(.minutes(6)))
  func signsOutLaterIfTheServerCannotBeReached() async throws {
    let cookie = HTTPCookie(properties: [
      .name: "unite_session", .value: "secret", .domain: "localhost", .path: "/", .expires: Date.now + 3600,
    ])!
    let away = store.add(ServerAddress("localhost:3999")!)
    // Kept, or WebKit forgets what it has not written yet.
    let data = WKWebsiteDataStore(forIdentifier: away.id)
    let cookies = data.httpCookieStore
    await cookies.setCookie(cookie)
    await store.remove(away)
    #expect(store.accounts.isEmpty)
    #expect(store.unheard.map(\.account.id) == [away.id])
    #expect(await cookies.allCookies().map(\.name) == ["unite_session"])
    // Also after a restart.
    #expect(AccountStore(defaults: defaults).unheard.map(\.account.id) == [away.id])
    withExtendedLifetime(data) {}
  }

  @Test(.timeLimit(.minutes(6)))
  func followsLinksToTheRightAccount() async throws {
    let link = try #require(DeepLink(URL(string: "unite://localhost:3000/documents")!))
    store.open(link)
    // Nothing is added without asking.
    #expect(store.accounts.isEmpty)
    #expect(store.unknown == link)

    let account = store.add(server, page: "/documents")
    let session = store.session(of: account)
    session.askProvider = choose("Mira")
    try await until { session.webView.url?.path() == "/documents" && !session.webView.isLoading }
    // The page remembers where somebody was only if they click.
    let click = """
      for (let tries = 0; tries < 600; tries++) {
        const link = [...document.links].find((link) => link.pathname === "/api/session/google");
        if (link) return link.click();
        await new Promise((done) => setTimeout(done, 100));
      }
      """
    _ = try await session.webView.callAsyncJavaScript(click, contentWorld: .page)
    try await until { store.accounts.first?.person == "Mira" }
    try await until { session.webView.url?.path() == "/documents" }

    // Without loading again.
    _ = try await session.webView.callAsyncJavaScript("window.kept = true", contentWorld: .page)
    store.open(try #require(DeepLink(URL(string: "unite://localhost:3000/tasks?who=me")!)))
    try await until { session.webView.url?.path() == "/tasks" }
    #expect(session.webView.url?.query() == "who=me")
    #expect(try await session.webView.callAsyncJavaScript("return window.kept", contentWorld: .page) as? Bool == true)

    // The next start begins with the first page again.
    let next = Session(account: try #require(store.accounts.first), isExtra: true)
    #expect(next.webView.url?.path() == "/")
    next.close()
    await store.remove(account)
  }

  /// Each page that opens ends the last question for the page without a connection, at any point of it.
  @Test(.timeLimit(.minutes(6)))
  func stopsAskingAtAnyTime() async throws {
    for round in 0..<200 {
      await withTaskGroup(of: Void.self) { group in
        for _ in 0..<20 {
          let asking = Task { await OfflinePage.load(from: server, knowing: nil) }
          let moment = Duration.microseconds(Int.random(in: 0..<(round % 2 == 0 ? 5_000 : 60_000)))
          group.addTask {
            try? await Task.sleep(for: moment)
            asking.cancel()
            _ = await asking.value
          }
        }
      }
    }
    let page = await OfflinePage.load(from: server, knowing: nil)
    #expect(page != nil)
  }

  /// The way back from Google stops at an address no server has.
  @Test(.timeLimit(.minutes(6)))
  func stopsOnTheWayBack() async throws {
    for _ in 0..<40 {
      await withTaskGroup(of: Void.self) { group in
        for _ in 0..<20 {
          group.addTask {
            let session = URLSession(configuration: .ephemeral, delegate: NoRedirects(), delegateQueue: nil)
            defer { session.finishTasksAndInvalidate() }
            let answer = await session.answer(to: URLRequest(url: server.page("/api/session/google")))
            #expect(answer?.1.statusCode == 302)
          }
        }
      }
    }
  }

  @Test(.timeLimit(.minutes(6)))
  func startsWithoutAConnection() async throws {
    let mira = try await signIn("Mira")
    try await until { OfflinePage.isKept(for: mira.id) }
    let page = try #require(OfflinePage.read(for: mira.id))
    // Nothing is loaded twice.
    #expect(await OfflinePage.load(from: server, knowing: page.version) == nil)

    // Another account has the page, but its server is gone.
    let away = Account(id: UUID(), server: ServerAddress("localhost:3999")!)
    try page.keep(for: away.id)
    let session = Session(account: away)
    try await until { session.isOffline && !session.webView.isLoading }
    #expect(!session.isUnreachable)
    #expect(session.webView.url?.absoluteString.hasPrefix("http://localhost:3999/") == true)
    // The app itself runs, not only its page.
    let shown = "return document.getElementById('root').childElementCount > 0"
    for _ in 0..<100 where try await run(shown, in: session) != true { try await Task.sleep(for: .milliseconds(100)) }
    #expect(try await run(shown, in: session) == true)
    session.close()
    OfflinePage.forget(away.id)

    await store.remove(mira)
    #expect(!OfflinePage.isKept(for: mira.id))
  }

  private func run(_ script: String, in session: Session) async throws -> Bool? {
    try await session.webView.callAsyncJavaScript(script, contentWorld: .page) as? Bool
  }

  @Test(.timeLimit(.minutes(3)))
  func staysSignedOutIfSomebodyClosesTheWindow() async throws {
    let account = store.add(server)
    let session = store.session(of: account)
    var asked = 0
    session.askProvider = { _ in
      asked += 1
      return nil
    }
    try await until { session.webView.url != nil && !session.webView.isLoading }
    _ = try await session.webView.evaluateJavaScript("location.href = '/api/session/google'; 0")
    try await until { asked == 1 }
    #expect(try await status(account) == 401)
    #expect(!session.isUnreachable)
    await store.remove(account)
  }
}

/// Without a server.
@MainActor
@Test(.timeLimit(.minutes(1)))
func saysWhenAServerCannotBeReached() async throws {
  let session = Session(account: Account(id: UUID(), server: ServerAddress("localhost:3999")!))
  try await until { session.isUnreachable }
  session.close()
}

@Test
func keepsOnlyThePageOfUnite() {
  let page = #"<!doctype html><html><head><meta charset="utf-8" /><meta name="unite-offline" content="1" />"#
  #expect(OfflinePage(Data(page.utf8), version: "1")?.html == page)
  #expect(OfflinePage(Data("<!doctype html><title>Hotel</title>".utf8), version: nil) == nil)
}

/// Follows until the address belongs to an app.
private final class Stopper: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
  var end: URL?
  func urlSession(
    _: URLSession, task _: URLSessionTask, willPerformHTTPRedirection _: HTTPURLResponse,
    newRequest request: URLRequest
  ) async -> URLRequest? {
    guard request.url?.scheme == Route.scheme else { return request }
    end = request.url
    return nil
  }
}

private struct TookTooLong: Error {}

@MainActor
private func until(_ isTrue: () -> Bool) async throws {
  // Simulators at GitHub are slow at first.
  for _ in 0..<1_800 {
    if isTrue() { return }
    try await Task.sleep(for: .milliseconds(100))
  }
  throw TookTooLong()
}
