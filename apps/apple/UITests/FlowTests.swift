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
    let language = ["-AppleLanguages", "(en)", "-AppleLocale", "en_GB", "--invented-voices"]
    // Without what an earlier try has left behind.
    app.launchArguments = language + ["--without-accounts"]
    #if os(iOS)
      // Most people hold a tablet across. Only then, the sidebar is always there.
      if !isPhone { XCUIDevice.shared.orientation = .landscapeLeft }
    #endif
    app.launch()
    app.launchArguments = language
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
    signIn(as: "Mira Example", isFirst: true)
    picture("first account")

    openAccounts(of: "Mira")
    picture("accounts")
    press(app.buttons["add-account"])
    enter(server!)
    signIn(as: "Jonas Example")
    picture("second account")

    openAccounts(of: "Jonas")
    let mira = app.buttons.matching(named("Mira Example", "BEGINSWITH")).firstMatch
    XCTAssert(mira.waitForExistence(timeout: 10))
    picture("two accounts")
    press(mira)
    waitForPage(of: "Mira")
    picture("switched back")

    #if os(macOS)
      let window = app.windows.firstMatch
      let before = window.frame.origin
      // Next to the buttons of the window are the first places, and beyond them it can be moved.
      let corner = window.coordinate(withNormalizedOffset: .zero)
      corner.withOffset(CGVector(dx: 140, dy: 26)).click()
      XCTAssert(app.webViews.staticTexts["Nothing new"].firstMatch.waitForExistence(timeout: 20), "The inbox did not open")
      picture("inbox next to the buttons")
      let fold = app.webViews.buttons["Toggle Sidebar"].firstMatch
      press(fold)
      picture("folded sidebar")
      press(fold)
      let bar = corner.withOffset(CGVector(dx: 600, dy: 26))
      bar.click(forDuration: 0.3, thenDragTo: bar.withOffset(CGVector(dx: 40, dy: 30)))
      picture("moved")
      XCTAssertNotEqual(window.frame.origin, before, "The top of the page does not move the window")
    #endif

    // Starts with the account that was open last.
    app.terminate()
    app.launch()
    waitForPage(of: "Mira")
    picture("started again")
    #if os(macOS)
      XCTAssertGreaterThanOrEqual(app.windows.firstMatch.frame.minX, 0, "The window starts beyond the edge of the screen")
    #endif

    follow("/documents")
    XCTAssert(app.webViews.staticTexts["Documents"].firstMatch.waitForExistence(timeout: 60))
    picture("page of a link")

    #if os(iOS)
      // Only a phone has tabs, and they are those of the system.
      if isPhone {
        for tab in ["Profile", "Today", "Messages", "Content"] {
          press(app.tabBars.buttons[tab])
          XCTAssert(app.webViews.staticTexts[tab].firstMatch.waitForExistence(timeout: 20), "\(tab) did not open")
          picture("tab \(tab)")
        }
        // The name is there as long as the finger is, so the picture is taken meanwhile.
        let meanwhile = Timer.scheduledTimer(
          timeInterval: 3, target: self, selector: #selector(pictureOfName), userInfo: nil, repeats: false)
        app.tabBars.buttons["Today"].press(
          forDuration: 0.5, thenDragTo: app.tabBars.buttons["Messages"], withVelocity: .default, thenHoldForDuration: 5)
        XCTAssertFalse(meanwhile.isValid, "There was no time for a picture")
        XCTAssert(app.webViews.staticTexts["Messages"].firstMatch.waitForExistence(timeout: 20), "Sliding did not open it")
        press(app.tabBars.buttons["Search"])
        let field = app.webViews.descendants(matching: .any)
          .matching(NSPredicate(format: "label == 'Search' OR placeholderValue == 'Search in everything'")).firstMatch
        XCTAssert(field.waitForExistence(timeout: 20), "The search did not open")
        picture("search")
        // Fails if the field does not have the focus.
        app.typeText("program")
        picture("search with words")
        let input = app.webViews.descendants(matching: .any)
          .matching(NSPredicate(format: "placeholderValue == 'Search in everything'")).firstMatch
        if input.exists { XCTAssertGreaterThan(input.frame.minX, 45, "iOS has zoomed into the page") }

        // The keyboard must not move a window, or what somebody writes in would be out of sight.
        follow("/meetings")
        let new = app.webViews.buttons["New meeting"].firstMatch
        XCTAssert(new.waitForExistence(timeout: 60))
        press(new)
        let heading = app.webViews.staticTexts["New meeting"].firstMatch
        XCTAssert(heading.waitForExistence(timeout: 20))
        picture("new meeting")
        // The title has the focus, so the lower half is the keyboard. What scrolls is between it and the heading.
        let files = app.webViews.buttons["Choose files"].firstMatch
        XCTAssert(files.waitForExistence(timeout: 20))
        for _ in 1...16 where files.frame.minY > app.frame.height * 0.42 {
          app.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.4))
            .press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.32)))
        }
        picture("end of the new meeting")
        let place = heading.frame.minY
        // The text is right above. Close to its end, or the heading is there instead when the page has scrolled further.
        files.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0)).withOffset(CGVector(dx: 0, dy: -60)).tap()
        picture("writing in a window")
        for line in 1...14 { app.typeText("Line \(line)\n") }
        app.typeText("The end")
        picture("writing more")
        let end = app.webViews.staticTexts["The end"].firstMatch
        XCTAssert(end.waitForExistence(timeout: 20), "Nothing was written")
        XCTAssertEqual(heading.frame.minY, place, accuracy: 4, "The window has moved")
        XCTAssertLessThan(end.frame.maxY, app.keyboards.firstMatch.frame.minY, "The keyboard is in front of the text")
        XCTAssertGreaterThan(end.frame.minY, heading.frame.maxY, "The text is out of sight")
      }
    #endif

    follow("/settings/notifications")
    let toggle = app.webViews.switches.firstMatch
    XCTAssert(toggle.waitForExistence(timeout: 60))
    picture("settings")
    #if os(iOS)
      // Turned on by the answer after signing in.
      let explained = NSPredicate(format: "label CONTAINS 'As long as the app is running'")
      XCTAssert(app.webViews.staticTexts.matching(explained).firstMatch.waitForExistence(timeout: 60))
      picture("notifications on")

      // Something happens to Mira while Jonas uses the app.
      if isPhone { press(app.tabBars.buttons["Profile"]) }
      openAccounts(of: "Mira")
      press(app.buttons.matching(named("Jonas Example", "BEGINSWITH")).firstMatch)
      waitForPage(of: "Jonas")
      // Long enough for the system to put the page of Mira to sleep, if it could.
      RunLoop.current.run(until: .now + 20)
      let assigned = expectation(description: "The task is assigned")
      Task {
        do { try await assignTask("Order paper", to: "Mira Example") } catch { XCTFail("\(error)") }
        assigned.fulfill()
      }
      let banner = XCUIApplication(bundleIdentifier: "com.apple.springboard").descendants(matching: .any)
        .matching(NSPredicate(format: "label CONTAINS 'assigned you'")).firstMatch
      // It is there for a few seconds only.
      XCTAssert(banner.waitForExistence(timeout: 60), "No notification")
      picture("notification", quickly: true)
      banner.tap()
      wait(for: [assigned], timeout: 60)
      XCTAssert(app.webViews.staticTexts.matching(NSPredicate(format: "label CONTAINS 'Order paper'")).firstMatch
        .waitForExistence(timeout: 30))
      picture("inbox of Mira")

      follow("/tasks")
      let card = app.webViews.links.matching(NSPredicate(format: "label CONTAINS 'Order paper'")).firstMatch
      XCTAssert(card.waitForExistence(timeout: 30))
      card.press(forDuration: 1)
      let entry = app.webViews.descendants(matching: .any).matching(named("Open page")).firstMatch
      XCTAssert(entry.waitForExistence(timeout: 10), "A finger that rests does not open the menu")
      picture("menu of a task")
      press(entry)
      XCTAssert(entry.waitForNonExistence(timeout: 10))
      picture("task")

      if !isPhone {
        XCUIDevice.shared.orientation = .portrait
        picture("upright")
        press(app.webViews.buttons.matching(named("Toggle Sidebar")).firstMatch, until: menu(of: "Mira"))
        picture("sidebar over the page")
      }
    #else
      // From the menus of the Mac.
      app.typeKey("n", modifierFlags: .command)
      let cancel = app.webViews.buttons.matching(named("Cancel")).firstMatch
      XCTAssert(cancel.waitForExistence(timeout: 20), "The menu makes no new task")
      picture("new task")
      press(cancel)
      XCTAssert(cancel.waitForNonExistence(timeout: 10))
      let count = app.windows.count
      app.typeKey("n", modifierFlags: [.command, .shift])
      let isOpen = XCTNSPredicateExpectation(
        predicate: NSPredicate { [app] _, _ in MainActor.assumeIsolated { app.windows.count > count } }, object: nil)
      wait(for: [isOpen], timeout: 20)
      XCTAssert(app.windows.firstMatch.webViews.switches.firstMatch.waitForExistence(timeout: 60))
      picture("another window")
      app.menuBars.menuBarItems["Go"].click()
      picture("menu")
      app.typeKey(.escape, modifierFlags: [])
    #endif
    recordMeeting()
  }

  #if os(iOS)
    private var isRecording = false
  #endif

  /// With invented voices: a simulator has neither ears nor the models.
  private func recordMeeting() {
    let meeting = UUID().uuidString.lowercased()
    let isThere = expectation(description: "There is a meeting")
    Task {
      do { try await create("meeting", meeting) { _ in ["title": "Weekly"] } } catch { XCTFail("\(error)") }
      isThere.fulfill()
    }
    wait(for: [isThere], timeout: 60)
    follow("/meetings/\(meeting)?part=notes")
    let start = app.webViews.buttons.matching(named("Start recording")).firstMatch
    XCTAssert(start.waitForExistence(timeout: 60), "Nothing offers to record")
    picture("before the recording")
    press(start)
    let end = app.webViews.buttons.matching(named("End the recording")).firstMatch
    XCTAssert(end.waitForExistence(timeout: 20), "It does not record")
    let caption = app.webViews.descendants(matching: .any).matching(named("Show the live transcript")).firstMatch
    XCTAssert(caption.waitForExistence(timeout: 30), "It does not write along")
    RunLoop.current.run(until: .now + 5)
    picture("recording")
    press(caption)
    let live = app.webViews.staticTexts.matching(named("plan for the week", "CONTAINS")).firstMatch
    XCTAssert(live.waitForExistence(timeout: 20), "The transcript does not show what is said")
    picture("the live transcript")
    #if os(macOS)
      pointAtIsland()
      picture("pointing at the island")
    #endif
    #if os(iOS)
      isRecording = true
      XCUIDevice.shared.press(.home)
      let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
      let sign = system.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'Recording'")).firstMatch
      // The system has never drawn it before, and a machine at GitHub is slow.
      if isPhone { XCTAssert(sign.waitForExistence(timeout: 60), "The Dynamic Island does not say that it records") }
      picture("recording in the background")
      if isPhone {
        system.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.035)).press(forDuration: 1.5)
        RunLoop.current.run(until: .now + 1)
        picture("recording in the open island")
        XCUIDevice.shared.press(.home)
        RunLoop.current.run(until: .now + 1)
        // What comes from the top looks like the lock screen, and has the same in it.
        system.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.005))
          .press(forDuration: 0.1, thenDragTo: system.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.9)))
        XCTAssert(sign.waitForExistence(timeout: 60), "The lock screen does not say that it records")
      } else {
        // On a tablet it has nothing of that. The second press wakes it up again.
        let lock = NSSelectorFromString("pressLockButton")
        if XCUIDevice.shared.responds(to: lock) {
          for _ in 1...2 {
            XCUIDevice.shared.perform(lock)
            RunLoop.current.run(until: .now + 3)
          }
        }
      }
      picture("recording on the lock screen")
      XCUIDevice.shared.press(.home)
      app.activate()
    #endif
    follow("/tasks")
    XCTAssert(app.webViews.buttons.matching(named("Pause the recording")).firstMatch.waitForExistence(timeout: 20))
    picture("recording on another page")
    follow("/meetings/\(meeting)?part=notes")
    press(app.webViews.buttons.matching(named("End the recording")).firstMatch)
    picture("after the recording")
    follow("/meetings/\(meeting)?part=transcript")
    let said = app.webViews.staticTexts.matching(named("The brochure goes to the printer on Thursday.")).firstMatch
    XCTAssert(said.waitForExistence(timeout: 60), "There is no transcript")
    picture("transcript")
    #if os(macOS)
      press(app.webViews.popUpButtons.matching(NSPredicate(format: "title CONTAINS 'Person 1'")).firstMatch)
    #else
      // What opens a menu is no button there.
      press(app.webViews.otherElements.matching(NSPredicate(format: "label BEGINSWITH 'Who is that' AND label ENDSWITH 'Person 1'")).firstMatch)
    #endif
    RunLoop.current.run(until: .now + 2)
    picture("who is that")
    #if os(macOS)
      goOn(with: meeting)
    #endif
  }

  #if os(macOS)
    /// The same meeting later, on a Mac with a camera in its screen.
    private func goOn(with meeting: String) {
      app.terminate()
      app.launchArguments.append("--camera")
      app.launch()
      waitForPage(of: "Mira")
      follow("/meetings/\(meeting)?part=transcript")
      press(app.webViews.buttons.matching(named("Record more")).firstMatch)
      let end = app.webViews.buttons.matching(named("End the recording")).firstMatch
      XCTAssert(end.waitForExistence(timeout: 20), "It does not record again")
      RunLoop.current.run(until: .now + 2)
      picture("recording around the camera")
      pointAtIsland()
      picture("pointing at the camera")
      press(end)
      let again = app.webViews.staticTexts.matching(named("The brochure goes to the printer on Thursday.")).element(boundBy: 1)
      XCTAssert(again.waitForExistence(timeout: 60), "Nothing was added")
      picture("transcript of both parts")
    }

    private func pointAtIsland() {
      app.windows.firstMatch.coordinate(withNormalizedOffset: .zero)
        .withOffset(CGVector(dx: XCUIScreen.main.screenshot().image.size.width / 2 - app.windows.firstMatch.frame.minX, dy: 12 - app.windows.firstMatch.frame.minY))
        .hover()
      RunLoop.current.run(until: .now + 1)
    }
  #endif

  private func assignTask(_ title: String, to name: String) async throws {
    try await create("task", UUID().uuidString.lowercased()) { actors in
      let person = try XCTUnwrap(actors.first { $0["name"] as? String == name }?["id"] as? String)
      return ["title": title, "assigneeId": person]
    }
  }

  /// As a guest who is somewhere else.
  private func create(_ type: String, _ id: String, _ data: ([[String: Any]]) throws -> [String: Any]) async throws {
    let api = URL(string: server!)!.appending(path: "api")
    let session = URLSession(configuration: .ephemeral)
    let (_, page) = try await session.data(from: api.appending(path: "session/google"))
    var choice = URLComponents(url: page.url!, resolvingAgainstBaseURL: false)!
    choice.path = "/choose"
    choice.queryItems! += [URLQueryItem(name: "email", value: "guest@gmail.com"), URLQueryItem(name: "name", value: "Guest")]
    _ = try await session.data(from: choice.url!)
    let (pulled, _) = try await session.data(from: URL(string: "\(api)/sync/pull?cursor=0")!)
    let actors = (try JSONSerialization.jsonObject(with: pulled) as? [String: Any])?["actors"] as? [[String: Any]]
    var request = URLRequest(url: api.appending(path: "sync/push"))
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "content-type")
    let change: [String: Any] = [
      "id": UUID().uuidString.lowercased(), "op": "create", "type": type, "entityId": id, "data": try data(actors ?? []),
    ]
    request.httpBody = try JSONSerialization.data(withJSONObject: ["mutations": [change]])
    let (answer, _) = try await session.data(for: request)
    XCTAssert(String(decoding: answer, as: UTF8.self).contains("applied"), String(decoding: answer, as: UTF8.self))
  }

  /// Like a click on it in another program.
  private func follow(_ page: String) {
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

  private func enter(_ text: String) {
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
    XCTAssert(problem.exists || !button.exists, "Nothing happened after entering \(text)")
  }

  private func signIn(as name: String, isFirst: Bool = false) {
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
    private var asking: [XCUIApplication] { [app, XCUIApplication(bundleIdentifier: "com.apple.springboard")] }
    private func agreeing(in place: XCUIApplication) -> XCUIElementQuery {
      place.buttons.matching(labels(["Continue", "Fortfahren"]))
    }

    private func isAsked(within seconds: TimeInterval) -> Bool {
      let end = Date.now.addingTimeInterval(seconds)
      while Date.now < end {
        if asking.contains(where: { agreeing(in: $0).firstMatch.exists }) { return true }
        RunLoop.current.run(until: .now + 0.5)
      }
      return false
    }
  #endif

  /// "unite" wants to use "localhost" to sign in.
  private func agree() {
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
    app.webViews.descendants(matching: .any).matching(named("\(name) Example")).firstMatch
  }

  /// The account is in the sidebar, and on a phone behind the first tab.
  private func waitForPage(of name: String) {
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
    private var isPhone: Bool { UIDevice.current.userInterfaceIdiom == .phone }
  #endif

  private func openAccounts(of name: String) {
    let item = app.webViews.descendants(matching: .any).matching(named("Switch account")).firstMatch
    #if os(iOS)
      if isPhone { press(app.tabBars.buttons["Profile"], until: item) }
    #endif
    if !item.exists { press(menu(of: name), until: item) }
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

  /// What an element is called: on a Mac, much of a page has a title instead of a label, and words have a value.
  private func named(_ name: String, _ how: String = "==") -> NSPredicate {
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
      tree.name = "98 \(each.label)"
      add(tree)
    }
    #if os(macOS)
      _ = smallWindow()
    #endif
    XCTFail("Did not find \(what)")
    return find(apps[0]).firstMatch
  }

  private func press(_ element: XCUIElement) {
    #if os(macOS)
      // The place, not the element: for an item of a menu in a page, a test would wait for a menu of the Mac.
      element.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).click()
    #else
      element.tap()
    #endif
  }

  @objc private func pictureOfName() { picture("name of a tab", quickly: true) }

  private func picture(_ name: String, quickly: Bool = false) {
    // For what moves.
    if !quickly { RunLoop.current.run(until: .now + 1) }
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
