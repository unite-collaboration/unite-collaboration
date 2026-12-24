import XCTest

/// What somebody does on their first day, against a real server with invented people. Every step leaves a picture.
@MainActor
final class FlowTests: XCTestCase {
  private let server = ProcessInfo.processInfo.environment["UNITE_SERVER"]
  private let app = XCUIApplication()
  private var step = 0

  override func setUp() async throws {
    continueAfterFailure = false
    try XCTSkipIf(server == nil, "Needs a server, see scripts/serve.sh")
    app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_GB"]
    app.launch()
    #if os(macOS)
      app.activate()
    #endif
  }

  /// Not `async`: such a test goes on after something has failed.
  func testTwoAccounts() throws {
    let address = app.textFields["address"]
    XCTAssert(address.waitForExistence(timeout: 30))
    picture("start")
    enter("localhost:3999")
    XCTAssert(app.staticTexts["This server cannot be reached. Check the address and your connection."].waitForExistence(timeout: 30))
    picture("wrong address")

    enter(server!)
    signIn(as: "Mira Example")
    picture("first account")

    openAccounts(of: "Mira")
    picture("accounts")
    press(app.buttons["add-account"])
    enter(server!)
    signIn(as: "Jonas Example")
    picture("second account")

    openAccounts(of: "Jonas")
    let mira = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Mira Example'")).firstMatch
    XCTAssert(mira.waitForExistence(timeout: 10))
    picture("two accounts")
    press(mira)
    showSidebar(of: "Mira")
    picture("switched back")

    #if os(macOS)
      let window = app.windows.firstMatch
      let before = window.frame.origin
      // Above the search, next to the buttons of the window.
      let bar = window.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: 160, dy: 14))
      bar.click(forDuration: 0.3, thenDragTo: bar.withOffset(CGVector(dx: 40, dy: 30)))
      picture("moved")
      XCTAssertNotEqual(window.frame.origin, before, "The top of the page does not move the window")
    #endif

    // Starts with the account that was open last.
    app.terminate()
    app.launch()
    showSidebar(of: "Mira")
    picture("started again")

    app.open(URL(string: server!.replacing("http:", with: "unite:") + "/documents")!)
    XCTAssert(app.webViews.staticTexts["Documents"].firstMatch.waitForExistence(timeout: 60))
    picture("page of a link")

    app.open(URL(string: server!.replacing("http:", with: "unite:") + "/settings/notifications")!)
    let toggle = app.webViews.switches.firstMatch
    XCTAssert(toggle.waitForExistence(timeout: 60))
    picture("settings")
    #if os(iOS)
      press(toggle)
      let allow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons
        .matching(labels(["Allow", "Erlauben"])).firstMatch
      if allow.waitForExistence(timeout: 60) { allow.tap() }
      let explained = NSPredicate(format: "label CONTAINS 'As long as the app is running'")
      XCTAssert(app.webViews.staticTexts.matching(explained).firstMatch.waitForExistence(timeout: 60))
      picture("notifications on")

      // Something happens to Mira while Jonas uses the app.
      if !menu(of: "Mira").exists { press(app.webViews.buttons["Toggle Sidebar"].firstMatch) }
      openAccounts(of: "Mira")
      press(app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Jonas Example'")).firstMatch)
      showSidebar(of: "Jonas")
      let assigned = expectation(description: "The task is assigned")
      Task {
        do { try await assignTask("Order paper", to: "Mira Example") } catch { XCTFail("\(error)") }
        assigned.fulfill()
      }
      wait(for: [assigned], timeout: 60)
      let banner = XCUIApplication(bundleIdentifier: "com.apple.springboard").descendants(matching: .any)
        .matching(NSPredicate(format: "label CONTAINS 'assigned you'")).firstMatch
      XCTAssert(banner.waitForExistence(timeout: 30), "No notification")
      picture("notification")
      banner.tap()
      XCTAssert(app.webViews.staticTexts.matching(NSPredicate(format: "label CONTAINS 'Order paper'")).firstMatch
        .waitForExistence(timeout: 30))
      picture("inbox of Mira")
    #endif
  }

  /// As a guest who is somewhere else.
  private func assignTask(_ title: String, to name: String) async throws {
    let api = URL(string: server!)!.appending(path: "api")
    let session = URLSession(configuration: .ephemeral)
    let (_, page) = try await session.data(from: api.appending(path: "session/google"))
    var choice = URLComponents(url: page.url!, resolvingAgainstBaseURL: false)!
    choice.path = "/choose"
    choice.queryItems! += [URLQueryItem(name: "email", value: "guest@gmail.com"), URLQueryItem(name: "name", value: "Guest")]
    _ = try await session.data(from: choice.url!)
    let (pulled, _) = try await session.data(from: URL(string: "\(api)/sync/pull?cursor=0")!)
    let actors = (try JSONSerialization.jsonObject(with: pulled) as? [String: Any])?["actors"] as? [[String: Any]]
    let person = try XCTUnwrap(actors?.first { $0["name"] as? String == name }?["id"] as? String)
    var request = URLRequest(url: api.appending(path: "sync/push"))
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "content-type")
    let task: [String: Any] = [
      "id": UUID().uuidString.lowercased(), "op": "create", "type": "task", "entityId": UUID().uuidString.lowercased(),
      "data": ["title": title, "assigneeId": person],
    ]
    request.httpBody = try JSONSerialization.data(withJSONObject: ["mutations": [task]])
    let (answer, _) = try await session.data(for: request)
    XCTAssert(String(decoding: answer, as: UTF8.self).contains("applied"), String(decoding: answer, as: UTF8.self))
  }

  private func enter(_ text: String) {
    let field = app.textFields["address"]
    XCTAssert(field.waitForExistence(timeout: 10))
    press(field)
    let old = (field.value as? String) ?? ""
    if old != "unite.example.org" {
      field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: old.count))
    }
    field.typeText(text)
    press(app.buttons["add-server"])
  }

  private func signIn(as name: String) {
    let button = app.webViews.links["Sign in with Google"]
    XCTAssert(button.waitForExistence(timeout: 60))
    picture("sign in")
    press(button)
    agree()
    #if os(iOS)
      let places = [app, other("com.apple.SafariViewService")]
    #else
      let places = [other("com.apple.Safari"), app]
    #endif
    let person = NSPredicate(format: "label BEGINSWITH %@", name)
    let link = wait(in: places.compactMap(\.self), for: { $0.links.matching(person) }, "\(name) at Google")
    picture("at Google")
    press(link)
    let first = String(name.prefix { $0 != " " })
    showSidebar(of: first)
  }

  /// "unite" wants to use "localhost" to sign in.
  private func agree() {
    #if os(iOS)
      let asking = [app, XCUIApplication(bundleIdentifier: "com.apple.springboard")]
      press(wait(in: asking, for: { $0.buttons.matching(labels(["Continue", "Fortfahren"])) }, "the question of the system"))
    #else
      // Whatever a test does while such a question is open, it would first press "Cancel" by itself.
      let monitor = addUIInterruptionMonitor(withDescription: "The question of the system") { [labels] question in
        let button = question.buttons.matching(labels(["Continue", "Fortfahren"])).firstMatch
        guard button.exists else { return false }
        button.click()
        return true
      }
      defer { removeUIInterruptionMonitor(monitor) }
      let end = Date.now.addingTimeInterval(60)
      while Date.now < end, smallWindow() == nil { RunLoop.current.run(until: .now + 1) }
      guard let question = smallWindow() else { return XCTFail("Did not find the question of the system") }
      picture("question")
      // Like somebody's hand, without the test looking at what is open. The right one of its two buttons.
      let button = CGPoint(x: question.minX + question.width * 0.72, y: question.minY + question.height * 0.875)
      for type in [CGEventType.mouseMoved, .leftMouseDown, .leftMouseUp] {
        CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: button, mouseButton: .left)?
          .post(tap: .cghidEventTap)
        Thread.sleep(forTimeInterval: 0.2)
      }
      print("Pressed at", Date.now)
      RunLoop.current.run(until: .now + 3)
      if smallWindow() == nil { return picture("after the question") }
      print("It is still there")
      if let asking = other("com.apple.UserNotificationCenter") {
        let button = asking.buttons.matching(labels(["Continue", "Fortfahren"])).firstMatch
        if button.waitForExistence(timeout: 10) { return button.click() }
      }
      // Only so that the test notices the question.
      app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.95)).click()
    #endif
  }

  #if os(macOS)
    /// What another program shows in front of the app, if it has the size of a question.
    private func smallWindow() -> CGRect? {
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
  private func menu(of name: String) -> XCUIElement {
    app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "\(name) Example")).firstMatch
  }

  /// On a phone it is closed at first.
  private func showSidebar(of name: String) {
    let toggle = app.webViews.buttons["Toggle Sidebar"].firstMatch
    // While it is open, there is nothing else.
    let end = Date.now.addingTimeInterval(60)
    while Date.now < end, !toggle.exists, !menu(of: name).exists { RunLoop.current.run(until: .now + 0.5) }
    if !menu(of: name).waitForExistence(timeout: 5) {
      XCTAssert(toggle.exists, "Nobody is signed in")
      picture("page of \(name)")
      press(toggle)
    }
    XCTAssert(menu(of: name).waitForExistence(timeout: 20))
  }

  private func openAccounts(of name: String) {
    let item = app.webViews.descendants(matching: .any).matching(
      NSPredicate(format: "label == 'Switch account'")).firstMatch
    press(menu(of: name), until: item)
    picture("menu of \(name)")
    press(item, until: app.buttons["add-account"])
  }

  /// While something is still moving, it may miss that it was pressed.
  private func press(_ element: XCUIElement, until next: XCUIElement) {
    for _ in 1...3 where !next.exists {
      if element.exists { press(element) }
      _ = next.waitForExistence(timeout: 10)
    }
    XCTAssert(next.exists, "Nothing happened after pressing \(element)")
  }

  /// The system speaks the language of the device, whatever the app speaks.
  private func labels(_ any: [String]) -> NSPredicate { NSPredicate(format: "label IN %@", any) }

  /// A program of the system. On a Mac, the test ends if there is none of that name.
  private func other(_ id: String) -> XCUIApplication? {
    #if os(macOS)
      guard NSWorkspace.shared.urlForApplication(withBundleIdentifier: id) != nil else { return nil }
    #endif
    return XCUIApplication(bundleIdentifier: id)
  }

  private func wait(
    in apps: [XCUIApplication], for find: (XCUIApplication) -> XCUIElementQuery, _ what: String
  ) -> XCUIElement {
    let end = Date.now.addingTimeInterval(60)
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
    #if os(macOS)
      _ = smallWindow()
    #endif
    XCTFail("Did not find \(what)")
    return find(apps[0]).firstMatch
  }

  private func press(_ element: XCUIElement) {
    #if os(macOS)
      element.click()
    #else
      element.tap()
    #endif
  }

  private func picture(_ name: String) {
    // For what moves.
    RunLoop.current.run(until: .now + 1)
    step += 1
    let picture = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
    picture.name = String(format: "%02d %@", step, name)
    picture.lifetime = .keepAlways
    add(picture)
  }

  override func record(_ issue: XCTIssue) {
    var issue = issue
    let (image, elements) = MainActor.assumeIsolated {
      (XCUIScreen.main.screenshot().pngRepresentation, XCUIApplication().debugDescription)
    }
    let screen = XCTAttachment(data: image, uniformTypeIdentifier: "public.png")
    screen.name = "99 failed"
    issue.add(screen)
    let tree = XCTAttachment(string: elements)
    tree.name = "99 what was there"
    issue.add(tree)
    super.record(issue)
  }
}
