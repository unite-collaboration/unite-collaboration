import XCTest

/// Takes the pictures for the website and the docs, see `scripts/pictures.sh`. Not a test, but only a test can look at an
/// iPhone together with its tabs.
@MainActor
final class PicturesTests: XCTestCase {
  private struct Shot: Decodable {
    let name: String
    let page: String
  }

  func testPictures() throws {
    continueAfterFailure = false
    let given = ProcessInfo.processInfo.environment
    guard let server = given["UNITE_SERVER"], let list = given["PICTURES"] else { throw XCTSkip("Only for scripts/pictures.sh") }
    let shots = try JSONDecoder().decode([Shot].self, from: Data(list.utf8))
    let app = XCUIApplication()
    app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_GB", "--invented-voices", "--without-accounts"]
    #if os(iOS)
      if UIDevice.current.userInterfaceIdiom == .pad { XCUIDevice.shared.orientation = .landscapeLeft }
    #endif
    app.launch()
    #if os(macOS)
      app.activate()
    #endif

    let address = app.textFields["address"]
    XCTAssert(address.waitForExistence(timeout: 60))
    for _ in 1...3 where address.value as? String != server {
      #if os(macOS)
        address.click()
      #else
        address.tap()
      #endif
      if let old = address.value as? String, old != "unite.example.org" {
        address.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: old.count))
      }
      address.typeText(server)
      wait(1)
    }
    let button = app.buttons["add-server"]
    #if os(macOS)
      button.click()
    #else
      button.tap()
    #endif
    XCTAssert(button.waitForNonExistence(timeout: 60), "The demo does not answer")
    wait(15)

    #if os(iOS)
      // Or the question about notifications would be on every picture.
      let allow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons
        .matching(NSPredicate(format: "label IN %@", ["Allow", "Erlauben"])).firstMatch
      if allow.waitForExistence(timeout: 30) { allow.tap() }
      for shot in shots {
        let link = server.replacing("http:", with: "unite:") + "/demo/?" + shot.page
        XCUIDevice.shared.system.open(URL(string: link)!)
        XCTAssert(app.wait(for: .runningForeground, timeout: 30), "The link opened something else")
        // Until everybody in the demo is there, and what is to be done has been done. The first one has to load everything.
        wait(shot.name == shots.first?.name ? 30 : 9)
        let isRecording = shot.page.contains("do=record")
        if isRecording {
          pageButton(app, "Start recording").tap()
          XCTAssert(pageButton(app, "End the recording").waitForExistence(timeout: 20), "It does not record")
          wait(12)
        }
        // Now and then, the question comes later than that.
        if allow.exists {
          allow.tap()
          wait(2)
        }
        let picture = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        picture.name = shot.name
        picture.lifetime = .keepAlways
        add(picture)
        if isRecording { pageButton(app, "End the recording").tap() }
      }
    #endif
  }

  private func pageButton(_ app: XCUIApplication, _ name: String) -> XCUIElement {
    app.webViews.buttons.matching(NSPredicate(format: "label == %@ OR title == %@", name, name)).firstMatch
  }

  private func wait(_ seconds: TimeInterval) { RunLoop.current.run(until: .now + seconds) }
}
