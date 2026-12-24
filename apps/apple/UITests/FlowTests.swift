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
    // "unite" wants to use "localhost" to sign in. Every system asks from somewhere else.
    #if os(iOS)
      let asking = ["com.apple.springboard"]
    #else
      let asking = ["com.apple.Safari", "com.apple.AuthenticationServicesCore.AuthenticationServicesAgent"]
    #endif
    let agree = ([app] + asking.map { XCUIApplication(bundleIdentifier: $0) }).map { $0.buttons["Continue"].firstMatch }
    press(wait(for: agree, "the question of the system"))
    #if os(iOS)
      let places = [app, XCUIApplication(bundleIdentifier: "com.apple.SafariViewService")]
    #else
      let places = [XCUIApplication(bundleIdentifier: "com.apple.Safari"), app]
    #endif
    let person = NSPredicate(format: "label BEGINSWITH %@", name)
    let link = wait(for: places.map { $0.links.matching(person).firstMatch }, "\(name) at Google")
    picture("at Google")
    press(link)
    let first = String(name.prefix { $0 != " " })
    showSidebar(of: first)
  }

  private func menu(of name: String) -> XCUIElement {
    let isTheirs = NSPredicate(format: "label CONTAINS %@", name)
    return app.webViews.descendants(matching: .any)
      .matching(NSPredicate(format: "elementType IN %@", [
        XCUIElement.ElementType.button.rawValue, XCUIElement.ElementType.popUpButton.rawValue,
        XCUIElement.ElementType.menuButton.rawValue,
      ])).matching(isTheirs).firstMatch
  }

  /// On a phone it is closed at first.
  private func showSidebar(of name: String) {
    let toggle = app.webViews.buttons["Toggle Sidebar"].firstMatch
    XCTAssert(toggle.waitForExistence(timeout: 60), "Nobody is signed in")
    if !menu(of: name).waitForExistence(timeout: 5) {
      picture("page of \(name)")
      press(toggle)
    }
    XCTAssert(menu(of: name).waitForExistence(timeout: 20))
  }

  private func openAccounts(of name: String) {
    press(menu(of: name))
    let item = app.webViews.descendants(matching: .any).matching(
      NSPredicate(format: "label == 'Switch account'")).firstMatch
    XCTAssert(item.waitForExistence(timeout: 10))
    picture("menu of \(name)")
    press(item)
    XCTAssert(app.buttons["add-account"].waitForExistence(timeout: 10))
  }

  private func wait(for elements: [XCUIElement], _ what: String) -> XCUIElement {
    let end = Date.now.addingTimeInterval(60)
    while Date.now < end {
      if let found = elements.first(where: \.exists) { return found }
      RunLoop.current.run(until: .now + 0.5)
    }
    picture("missing")
    XCTFail("Did not find \(what)")
    return elements[0]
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
