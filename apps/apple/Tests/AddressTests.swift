import Foundation
import Testing

@testable import Unite

@Suite struct AddressTests {
  @Test(arguments: [
    ("unite.example.org", "https://unite.example.org"),
    ("  https://Unite.Example.org/tasks?who=me ", "https://unite.example.org"),
    ("https://unite.example.org:443/", "https://unite.example.org"),
    ("unite.example.org:8443", "https://unite.example.org:8443"),
    ("localhost:5173", "http://localhost:5173"),
  ])
  func takesWhatPeopleType(text: String, address: String) {
    #expect(ServerAddress(text)?.url.absoluteString == address)
  }

  @Test(arguments: ["", "unite", "http://unite.example.org", "ftp://a.example", "https://me:secret@a.example", "javascript:alert(1)"])
  func refusesWhatIsNotSafeOrNoServer(text: String) {
    #expect(ServerAddress(text) == nil)
  }

  @Test func asksTheServerWhatItIs() throws {
    let asked = try #require(ServerAddress("www.example.org"))
    let read = { (json: String) in
      Result { () throws(ServerProblem) in try ServerAddress.read(Data(json.utf8), askedAt: asked) }
    }
    #expect(
      try read(#"{"status":"ok","name":"unite","apps":1,"address":"https://unite.example.org"}"#).get().name
        == "unite.example.org")
    #expect(try read(#"{"status":"ok","name":"unite","apps":1}"#).get() == asked)
    #expect(read(#"{"status":"ok"}"#) == .failure(.tooOld))
    #expect(read("<html>") == .failure(.notUnite))
  }
}

@Suite struct DeepLinkTests {
  @Test(arguments: [
    ("unite://unite.example.org/tasks/1?who=me", "https://unite.example.org/tasks/1?who=me"),
    ("unite://unite.example.org", "https://unite.example.org/"),
    ("unite://unite.example.org:8443/inbox", "https://unite.example.org:8443/inbox"),
    ("unite://localhost:3000/tasks", "http://localhost:3000/tasks"),
    ("https://unite.example.org/documents/a%20b", "https://unite.example.org/documents/a%20b"),
  ])
  func leadsToAPage(link: String, page: String) {
    #expect(DeepLink(URL(string: link)!)?.url.absoluteString == page)
  }

  @Test(arguments: [
    "unite://google?state=app.x&code=1", "unite://microsoft?state=app.x&code=1", "unite://oidc?state=app.x&code=1",
    "unite://unite.example.org/api/session/google",
    "unite://unite.example.org/API/session", "unite://unite.example.org/tasks/../api/session",
    "unite://unite.example.org//evil.example/",
    "unite://unite.example.org/./api/session", "unite://unite.example.org/%2e/api/session",
    "unite://unite.example.org/tasks/%2E%2e/api/session", "unite://unite.example.org/%61pi/session",
    "unite://unite.example.org/%ff/../api/session", "unite://unite.example.org/api/session/%ff",
    "unite://unite.example.org/%2Fapi/session", "unite://unite.example.org/%5Capi/session", "unite://me@unite.example.org/tasks",
    "http://unite.example.org/tasks", "file:///etc/passwd", "unite:tasks",
  ])
  func onlyShowsPages(link: String) {
    #expect(DeepLink(URL(string: link)!) == nil)
  }
}

@Suite struct RouteTests {
  let server = ServerAddress("unite.example.org")!
  func route(_ text: String) -> Route { Route(URL(string: text)!, from: server) }

  @Test func staysOnTheServer() {
    #expect(route("https://unite.example.org/tasks") == .stay)
    #expect(route("https://unite.example.org/api/session/google/callback?state=app.x&app=true") == .stay)
    #expect(route("https://unite.example.org/api/session/google?app=true") == .stay)
    #expect(route("https://unite.example.org.evil.example/") == .leave(URL(string: "https://unite.example.org.evil.example/")!))
    #expect(route("file:///etc/passwd") == .refuse)
    #expect(route("unite://google?state=app.x") == .refuse)
  }

  @Test func saysThatAnAppAsks() {
    let start = "https://unite.example.org/api/session/google"
    #expect(route(start) == .signIn(URL(string: "\(start)?app=true")!))
    #expect(route("\(start)?allow=true") == .signIn(URL(string: "\(start)?allow=true&app=true")!))
  }

  @Test func opensOnlyTheWayBackToThisServerInTheWindowForSigningIn() {
    let google = "https://accounts.google.com/o/oauth2/v2/auth"
    let back = "redirect_uri=https%3A%2F%2Funite.example.org%2Fapi%2Fsession%2Fgoogle%2Fcallback"
    let own = "\(google)?\(back)&state=app.x"
    #expect(route(own) == .askProvider(URL(string: own)!))
    for other in [
      "\(google)?\(back)&state=x", "\(google)?state=app.x", "\(own)&\(back)", "\(own)&state=app.y",
      "\(google)?redirect_uri=https%3A%2F%2Fevil.example%2F&state=app.x",
      "\(own)&redirect_uri=https%3A%2F%2Fevil.example%2F",
      "https://accounts.google.com/Logout?\(back)&state=app.x", "https://evil.example/?\(back)&state=app.x",
      "http://localhost:3001/auth?\(back)&state=app.x",
    ] {
      #expect(route(other) == .leave(URL(string: other)!))
    }
    let standIn = URL(
      string: "http://localhost:3001/auth?redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fapi%2Fsession%2Fgoogle%2Fcallback&state=app.x")!
    #expect(Route(standIn, from: ServerAddress("localhost:3000")!) == .askProvider(standIn))
  }

  @Test func opensOtherProvidersOnlyWhereTheyAre() {
    let back = { (provider: String) in
      "redirect_uri=https%3A%2F%2Funite.example.org%2Fapi%2Fsession%2F\(provider)%2Fcallback&state=app.x"
    }
    let microsoft = "https://login.microsoftonline.com/72f988bf-86f1-41af-91ab-2d7cd011db47/oauth2/v2.0/authorize?"
    let own = microsoft + back("microsoft")
    #expect(route(own) == .askProvider(URL(string: own)!))
    let company = "https://login.example.org/realms/company/protocol/openid-connect/auth?" + back("oidc")
    // Only if the server has sent the page there, and not a link in it.
    #expect(Route(URL(string: company)!, from: server, isAsked: true) == .askProvider(URL(string: company)!))
    for other in [
      company, microsoft + back("google"), "https://login.microsoftonline.com/common/oauth2/v2.0/authorize?" + back("microsoft"),
      "https://evil.example/?" + back("microsoft"), "https://unite.example.org.evil.example/?" + back("other"),
    ] {
      #expect(route(other) == .leave(URL(string: other)!))
    }
    for other in ["http://login.example.org/auth?" + back("oidc"), "https://evil.example/?" + back("google")] {
      #expect(Route(URL(string: other)!, from: server, isAsked: true) == .leave(URL(string: other)!))
    }
  }

  @Test func takesTheAnswerBackToTheServer() {
    let answer = URL(string: "unite://google?state=app.x&code=4%2F0a%2Bb&more=1")!
    let next = Route.finish(answer, on: server)
    #expect(next?.path() == "/api/session/google/callback")
    let query = URLComponents(url: next!, resolvingAgainstBaseURL: false)?.queryItems
    #expect(query?.map(\.name) == ["state", "code", "app"])
    #expect(query?[1].value == "4/0a+b")
    #expect(Route.finish(URL(string: "https://evil.example/?code=1")!, on: server) == nil)
    #expect(Route.finish(URL(string: "unite://other?state=app.x&code=1")!, on: server) == nil)
    let company = Route.finish(URL(string: "unite://oidc?state=app.x&code=1&iss=https%3A%2F%2Flogin.example.org")!, on: server)
    #expect(company?.path() == "/api/session/oidc/callback")
    #expect(company?.query()?.contains("iss=") == true)
  }
}

/// Says that it is done, at times without having said anything.
private final class Silent: URLProtocol, @unchecked Sendable {
  override class func canInit(with _: URLRequest) -> Bool { true }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
  override func stopLoading() {}
  override func startLoading() {
    guard let url = request.url, url.path() != "/never" else { return }
    if url.path() == "/answer" {
      let answer = HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: nil)!
      client?.urlProtocol(self, didReceive: answer, cacheStoragePolicy: .notAllowed)
      client?.urlProtocol(self, didLoad: Data("yes".utf8))
    }
    client?.urlProtocolDidFinishLoading(self)
  }
}

@Suite struct AnswerTests {
  private func ask(_ path: String) async -> (Data, HTTPURLResponse)? {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.protocolClasses = [Silent.self]
    let session = URLSession(configuration: configuration)
    defer { session.finishTasksAndInvalidate() }
    return await session.answer(to: URLRequest(url: URL(string: "https://unite.example.org\(path)")!))
  }

  @Test func givesTheAnswer() async throws {
    let answer = try #require(await ask("/answer"))
    #expect(String(decoding: answer.0, as: UTF8.self) == "yes")
    #expect(answer.1.statusCode == 200)
  }

  /// The app ended here before, only at times.
  @Test func survivesNoAnswerAtAll() async { #expect(await ask("/nothing") == nil) }

  @Test(.timeLimit(.minutes(1))) func canBeStopped() async {
    let asking = Task { await ask("/never") == nil }
    try? await Task.sleep(for: .milliseconds(100))
    asking.cancel()
    #expect(await asking.value)
  }
}
