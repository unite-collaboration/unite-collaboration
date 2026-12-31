import XCTest

/// What all tests of the whole app have in common. They run against a real server with invented people, and every step leaves
/// a picture. Each test stands on its own: whatever it needs, it makes itself.
@MainActor
class Flow: XCTestCase {
  let server = ProcessInfo.processInfo.environment["UNITE_SERVER"]
  let app = XCUIApplication()
  var step = 0
  #if os(iOS)
    var isRecording = false
  #endif

  /// Signing in takes a slow simulator a minute, so a test goes on with what the one before has left behind, unless that failed.
  private static var isMiraIn = false

  /// Not `async`: then a test that fails ends the whole program with it, and those after it have to wait for a new one.
  nonisolated override func setUpWithError() throws {
    nonisolated(unsafe) let test = self
    try MainActor.assumeIsolated {
      test.continueAfterFailure = false
      try XCTSkipIf(test.server == nil, "Needs a server, see scripts/serve.sh")
      #if os(iOS)
        // Most people hold a tablet across. Only then, the sidebar is always there.
        if !test.isPhone { XCUIDevice.shared.orientation = .landscapeLeft }
      #endif
    }
  }

  /// What the pictures of a test begin with: `testRecording` has "recording 03 the live transcript".
  var topic: String {
    let words = name.split { !$0.isLetter }
    return String(words.last ?? "").replacing("test", with: "").lowercased()
  }

  /// As if it was new.
  func launchEmpty() {
    Self.isMiraIn = false
    launch(["--without-accounts"])
    XCTAssert(app.textFields["address"].waitForExistence(timeout: 60), "The app does not ask for a server")
  }

  func launch(_ more: [String] = []) {
    app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_GB", "--invented-voices"] + more
    app.launch()
    #if os(macOS)
      app.activate()
    #endif
  }

  /// With Mira signed in.
  func begin() {
    if Self.isMiraIn {
      launch()
      waitForPage(of: "Mira")
    } else {
      launchEmpty()
      enter(server!)
      signIn(as: "Mira Example", isFirst: true)
      Self.isMiraIn = true
    }
  }

  /// From the list of accounts. Whoever is not there yet signs in.
  func change(to name: String, from other: String) {
    openAccounts(of: other)
    let account = app.buttons.matching(named(name, "BEGINSWITH")).firstMatch
    if account.waitForExistence(timeout: 5) {
      press(account)
      waitForPage(of: String(name.prefix { $0 != " " }))
    } else {
      press(app.buttons["add-account"])
      enter(server!)
      signIn(as: name)
    }
  }

  func assignTask(_ title: String, to name: String) async throws {
    try await create("task", UUID().uuidString.lowercased()) { actors in
      let person = try XCTUnwrap(actors.first { $0["name"] as? String == name }?["id"] as? String)
      return ["title": title, "assigneeId": person]
    }
  }

  /// Never `data(for:)`: once in a while it ends the whole program, see `answer(to:)` in the app.
  private func answer(to request: URLRequest, in session: URLSession) async throws -> (Data, URLResponse) {
    try await withCheckedThrowingContinuation { goOn in
      session.dataTask(with: request) { data, response, error in
        if let data, let response { goOn.resume(returning: (data, response)) } else {
          goOn.resume(throwing: error ?? URLError(.badServerResponse))
        }
      }.resume()
    }
  }

  /// As a guest who is somewhere else.
  func create(_ type: String, _ id: String, _ data: ([[String: Any]]) throws -> [String: Any]) async throws {
    let api = URL(string: server!)!.appending(path: "api")
    let session = URLSession(configuration: .ephemeral)
    let (_, page) = try await answer(to: URLRequest(url: api.appending(path: "session/google")), in: session)
    var choice = URLComponents(url: page.url!, resolvingAgainstBaseURL: false)!
    choice.path = "/choose"
    choice.queryItems! += [URLQueryItem(name: "email", value: "guest@gmail.com"), URLQueryItem(name: "name", value: "Guest")]
    _ = try await answer(to: URLRequest(url: choice.url!), in: session)
    let (pulled, _) = try await answer(to: URLRequest(url: URL(string: "\(api)/sync/pull?cursor=0")!), in: session)
    let actors = (try JSONSerialization.jsonObject(with: pulled) as? [String: Any])?["actors"] as? [[String: Any]]
    var request = URLRequest(url: api.appending(path: "sync/push"))
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "content-type")
    let change: [String: Any] = [
      "id": UUID().uuidString.lowercased(), "op": "create", "type": type, "entityId": id, "data": try data(actors ?? []),
    ]
    request.httpBody = try JSONSerialization.data(withJSONObject: ["mutations": [change]])
    let (answer, _) = try await answer(to: request, in: session)
    XCTAssert(String(decoding: answer, as: UTF8.self).contains("applied"), String(decoding: answer, as: UTF8.self))
  }

  /// Like a click on it in another program.
  func follow(_ page: String) {
    let link = URL(string: server!.replacing("http:", with: "unite:") + page)!
    #if os(macOS)
      // `app.open` would start the app once more.
      XCTAssert(NSWorkspace.shared.open(link))
    #else
      if isRecording {
        // `app.open` starts the app anew, and a recording ends with it.
        XCUIDevice.shared.system.open(link)
        XCTAssert(app.wait(for: .runningForeground, timeout: 30), "The link opened something else")
      } else {
        app.open(link)
      }
    #endif
  }

  func enter(_ text: String) {
    let field = app.textFields["address"]
    XCTAssert(field.waitForExistence(timeout: 10))
    // Once in a while, a simulator loses everything that is typed.
    for _ in 1...3 where field.value as? String != text {
      press(field)
      let old = (field.value as? String) ?? ""
      if old != "unite.example.org" {
        field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: old.count))
      }
      field.typeText(text)
      let end = Date.now.addingTimeInterval(5)
      while Date.now < end, field.value as? String != text { RunLoop.current.run(until: .now + 0.2) }
    }
    XCTAssertEqual(field.value as? String, text, "The field does not take what is typed")
    let button = app.buttons["add-server"]
    let problem = app.staticTexts["problem"]
    // What was wrong with the address before is gone a moment later. Until then, it would look like an answer to this one.
    XCTAssert(problem.waitForNonExistence(timeout: 20), "The old problem is still there after entering \(text)")
    // On a slow machine, the keyboard is still moving the button away when it is pressed.
    for _ in 1...3 where button.exists && !problem.exists {
      press(button)
      let end = Date.now.addingTimeInterval(20)
      while Date.now < end, button.exists, !problem.exists { RunLoop.current.run(until: .now + 0.5) }
    }
    // While the app asks the server, the button is gone for a moment, and back a little before the answer.
    let end = Date.now.addingTimeInterval(20)
    while Date.now < end, button.exists, !problem.exists { RunLoop.current.run(until: .now + 0.2) }
    XCTAssert(problem.exists || !button.exists, "Nothing happened after entering \(text)")
  }

  func signIn(as name: String, isFirst: Bool = false) {
    let button = app.webViews.links["Sign in with Google"]
    XCTAssert(button.waitForExistence(timeout: 60))
    picture("sign in")
    press(button)
    #if os(iOS)
      // A slow simulator sometimes loses a tap: then the app never hears of it, and the system asks nothing.
      for _ in 1...2 where !isAsked(within: 30) && button.exists { press(button) }
    #endif
    agree()
    #if os(iOS)
      let places = [app, other("com.apple.SafariViewService")]
    #else
      let places = [other("com.apple.Safari"), app]
    #endif
    let person = named(name, "BEGINSWITH")
    let link = wait(in: places.compactMap(\.self), for: { $0.links.matching(person) }, "\(name) at Google")
    picture("at Google")
    press(link)
    #if os(iOS)
      // Right after it has opened, the page may miss that. A slow simulator needs long to close it, and then nothing is there to press.
      for _ in 1...2 where !link.waitForNonExistence(timeout: 60) { press(link) }
    #endif
    #if os(iOS)
      // The system asks only once for the whole app, in front of everything else. The tests without the page may have signed in
      // before: then the question was already there. Whether the answer has turned them on is checked in the settings.
      if isFirst {
        let allow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons
          .matching(labels(["Allow", "Erlauben"])).firstMatch
        if allow.waitForExistence(timeout: 30) {
          picture("asked about notifications")
          allow.tap()
        }
      }
    #endif
    let first = String(name.prefix { $0 != " " })
    waitForPage(of: first)
  }

  #if os(iOS)
    var asking: [XCUIApplication] { [app, XCUIApplication(bundleIdentifier: "com.apple.springboard")] }
    func agreeing(in place: XCUIApplication) -> XCUIElementQuery {
      place.buttons.matching(labels(["Continue", "Fortfahren"]))
    }

    func isAsked(within seconds: TimeInterval) -> Bool {
      let end = Date.now.addingTimeInterval(seconds)
      while Date.now < end {
        if asking.contains(where: { agreeing(in: $0).firstMatch.exists }) { return true }
        RunLoop.current.run(until: .now + 0.5)
      }
      return false
    }
  #endif

  /// "unite" wants to use "localhost" to sign in.
  func agree() {
    #if os(iOS)
      press(wait(in: asking, for: agreeing, "the question of the system"))
    #else
      // Its buttons have no label for tests, only a title. Whatever else a test does while it is open, it would first
      // press "Cancel" by itself.
      let isAgreeing = NSPredicate(format: "title IN %@", ["Continue", "Fortfahren"])
      let asking = other("com.apple.UserNotificationCenter") ?? app
      let button = asking.buttons.matching(isAgreeing).firstMatch
      let end = Date.now.addingTimeInterval(60)
      while Date.now < end, smallWindow() == nil { RunLoop.current.run(until: .now + 1) }
      picture("question")
      XCTAssert(button.waitForExistence(timeout: 20), "Did not find the question of the system: \(asking.debugDescription)")
      button.click()
    #endif
  }

  #if os(macOS)
    /// What another program shows in front of the app, if it has the size of a question.
    func smallWindow() -> CGRect? {
      let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
      let windows = (all as? [[String: Any]] ?? []).compactMap { info -> (String, CGRect)? in
        guard let owner = info[kCGWindowOwnerName as String] as? String,
          let bounds = info[kCGWindowBounds as String] as? NSDictionary,
          let frame = CGRect(dictionaryRepresentation: bounds)
        else { return nil }
        return (owner, frame)
      }
      print("On the screen:", windows)
      return windows.first { owner, frame in
        owner.lowercased() != "unite" && (200...400).contains(frame.width) && (180...360).contains(frame.height)
      }?.1
    }
  #endif

  /// What kind of element a button of a page becomes that opens a menu, every system decides anew.
  func menu(of name: String) -> XCUIElement {
    app.webViews.descendants(matching: .any).matching(named("\(name) Example")).firstMatch
  }

  /// The account is in the sidebar, and on a phone behind the first tab.
  func waitForPage(of name: String) {
    #if os(iOS)
      if isPhone {
        let profile = app.tabBars.buttons["Profile"]
        XCTAssert(profile.waitForExistence(timeout: 60), "Nobody is signed in")
        press(profile, until: menu(of: name))
      }
    #endif
    XCTAssert(menu(of: name).waitForExistence(timeout: 60), "\(name) is not signed in")
  }

  #if os(iOS)
    var isPhone: Bool { UIDevice.current.userInterfaceIdiom == .phone }
  #endif

  func openAccounts(of name: String) {
    let item = app.webViews.descendants(matching: .any).matching(named("Switch account")).firstMatch
    #if os(iOS)
      if isPhone { press(app.tabBars.buttons["Profile"], until: item) }
    #endif
    if !item.exists { press(menu(of: name), until: item) }
    picture("menu of \(name)")
    press(item, until: app.buttons["add-account"])
  }

  /// While something is still moving, it may miss that it was pressed.
  func press(_ element: XCUIElement, until next: XCUIElement) {
    for _ in 1...3 where !next.exists {
      if element.exists { press(element) }
      _ = next.waitForExistence(timeout: 10)
    }
    XCTAssert(next.exists, "Nothing happened after pressing \(element)")
  }

  /// What an element is called: on a Mac, much of a page has a title instead of a label, and words have a value.
  func named(_ name: String, _ how: String = "==") -> NSPredicate {
    #if os(macOS)
      // The value of a heading is a number there, in which nothing can be looked for.
      let words = NSPredicate(format: "SELF \(how) %@", name)
      return NSPredicate { element, _ in
        guard let element = element as? XCUIElementAttributes else { return false }
        return [element.label, element.title, element.value as? String ?? ""].contains { words.evaluate(with: $0) }
      }
    #else
      return NSPredicate(format: "label \(how) %@ OR title \(how) %@ OR value \(how) %@", name, name, name)
    #endif
  }

  /// The system speaks the language of the device, whatever the app speaks.
  func labels(_ any: [String]) -> NSPredicate { NSPredicate(format: "label IN %@", any) }

  /// A program of the system. On a Mac, the test ends if there is none of that name.
  func other(_ id: String) -> XCUIApplication? {
    #if os(macOS)
      guard NSWorkspace.shared.urlForApplication(withBundleIdentifier: id) != nil else { return nil }
    #endif
    return XCUIApplication(bundleIdentifier: id)
  }

  func wait(
    in apps: [XCUIApplication], for find: (XCUIApplication) -> XCUIElementQuery, _ what: String
  ) -> XCUIElement {
    // The first time, a slow machine needs long to open the page for signing in.
    let end = Date.now.addingTimeInterval(180)
    while Date.now < end {
      for each in apps {
        #if os(macOS)
          guard each.state != .notRunning else { continue }
        #endif
        let found = find(each).firstMatch
        if found.exists { return found }
      }
      RunLoop.current.run(until: .now + 0.5)
    }
    picture("missing")
    for each in apps where each.state != .notRunning {
      let tree = XCTAttachment(string: each.debugDescription)
      tree.name = "\(topic) 98 \(each.label)"
      add(tree)
    }
    #if os(macOS)
      _ = smallWindow()
    #endif
    XCTFail("Did not find \(what)")
    return find(apps[0]).firstMatch
  }

  func press(_ element: XCUIElement) {
    #if os(macOS)
      // The place, not the element: for an item of a menu in a page, a test would wait for a menu of the Mac.
      element.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).click()
    #else
      element.tap()
    #endif
  }

  @objc func pictureOfName() { picture("name of a tab", quickly: true) }

  func picture(_ name: String, quickly: Bool = false) {
    // For what moves.
    if !quickly { RunLoop.current.run(until: .now + 1) }
    step += 1
    let picture = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
    picture.name = String(format: "%@ %02d %@", topic, step, name)
    picture.lifetime = .keepAlways
    add(picture)
  }

  override func record(_ issue: XCTIssue) {
    var issue = issue
    nonisolated(unsafe) let test = self
    let (image, elements, topic) = MainActor.assumeIsolated {
      Self.isMiraIn = false
      return (XCUIScreen.main.screenshot().pngRepresentation, XCUIApplication().debugDescription, test.topic)
    }
    let screen = XCTAttachment(data: image, uniformTypeIdentifier: "public.png")
    screen.name = "\(topic) 99 failed"
    issue.add(screen)
    let tree = XCTAttachment(string: elements)
    tree.name = "\(topic) 99 what was there"
    issue.add(tree)
    super.record(issue)
  }
}
