import XCTest

/// What has to work in every version, with every push: the app starts, finds its server, and somebody is and stays signed in.
final class EssentialTests: Flow {
  func testStart() throws {
    launchEmpty()
    picture("start")
    enter("localhost:3999")
    XCTAssert(app.staticTexts["This server cannot be reached. Check the address and your connection."].waitForExistence(timeout: 30))
    picture("wrong address")
    enter(server!)
    signIn(as: "Mira Example", isFirst: true)
    picture("first account")
    app.terminate()
    launch()
    waitForPage(of: "Mira")
    picture("started again")
  }
}

/// What somebody does on their first days, one thing per test. Runs every night, and with every change to `apps/apple`.
final class FlowTests: Flow {
  func testAccounts() throws {
    begin()
    change(to: "Jonas Example", from: "Mira")
    picture("second account")
    openAccounts(of: "Jonas")
    let mira = app.buttons.matching(named("Mira Example", "BEGINSWITH")).firstMatch
    XCTAssert(mira.waitForExistence(timeout: 10))
    picture("two accounts")
    press(mira)
    waitForPage(of: "Mira")
    picture("switched back")
    // Starts with the account that was open last.
    app.terminate()
    launch()
    waitForPage(of: "Mira")
  }

  func testLinks() throws {
    begin()
    follow("/documents")
    XCTAssert(app.webViews.staticTexts["Documents"].firstMatch.waitForExistence(timeout: 60))
    picture("page of a link")
    #if os(iOS)
      if !isPhone {
        XCUIDevice.shared.orientation = .portrait
        picture("upright")
        press(app.webViews.buttons.matching(named("Toggle Sidebar")).firstMatch, until: menu(of: "Mira"))
        picture("sidebar over the page")
      }
    #endif
  }

  #if os(iOS)
    /// Only a phone has tabs, and they are those of the system.
    func testTabs() throws {
      try XCTSkipUnless(isPhone, "Only a phone has tabs")
      begin()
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
    }

    func testKeyboard() throws {
      try XCTSkipUnless(isPhone, "Only on a phone there is so little room")
      begin()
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

    /// Something happens to Mira while Jonas uses the app.
    func testNotifications() throws {
      begin()
      follow("/settings/notifications")
      XCTAssert(app.webViews.switches.firstMatch.waitForExistence(timeout: 60))
      picture("settings")
      // Turned on by the answer after signing in.
      let explained = NSPredicate(format: "label CONTAINS 'As long as the app is running'")
      XCTAssert(app.webViews.staticTexts.matching(explained).firstMatch.waitForExistence(timeout: 60))
      picture("notifications on")

      if isPhone { press(app.tabBars.buttons["Profile"]) }
      change(to: "Jonas Example", from: "Mira")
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
    }

    func testFinger() throws {
      begin()
      let isThere = expectation(description: "There is a task")
      Task {
        do { try await create("task", UUID().uuidString.lowercased()) { _ in ["title": "Water the plants"] } } catch { XCTFail("\(error)") }
        isThere.fulfill()
      }
      wait(for: [isThere], timeout: 60)
      follow("/tasks?who=all")
      let card = app.webViews.links.matching(NSPredicate(format: "label CONTAINS 'Water the plants'")).firstMatch
      XCTAssert(card.waitForExistence(timeout: 60))
      card.press(forDuration: 1)
      let entry = app.webViews.descendants(matching: .any).matching(named("Open page")).firstMatch
      XCTAssert(entry.waitForExistence(timeout: 10), "A finger that rests does not open the menu")
      picture("menu of a task")
      press(entry)
      XCTAssert(entry.waitForNonExistence(timeout: 10))
      picture("task")
    }
  #else
    func testWindow() throws {
      begin()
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
      app.terminate()
      launch()
      waitForPage(of: "Mira")
      XCTAssertGreaterThanOrEqual(app.windows.firstMatch.frame.minX, 0, "The window starts beyond the edge of the screen")
    }

    func testMenus() throws {
      begin()
      follow("/settings/notifications")
      XCTAssert(app.webViews.switches.firstMatch.waitForExistence(timeout: 60))
      picture("settings")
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
    }
  #endif

  /// With invented voices: a simulator has neither ears nor the models.
  func testRecording() throws {
    begin()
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
      let sign = system.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'Recording' OR label CONTAINS 'Aufnahme'")).firstMatch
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
      launch(["--camera"])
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
}
