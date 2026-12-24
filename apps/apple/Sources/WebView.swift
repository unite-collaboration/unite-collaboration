import SwiftUI
import WebKit

/// Shows the page of a session. The session keeps it, so that nothing is lost when another account is shown.
#if os(macOS)
  struct WebView: NSViewRepresentable {
    let webView: PageView
    func makeNSView(context _: Context) -> PageView { webView }
    func updateNSView(_: PageView, context _: Context) {}
  }

  /// The page goes up to the top of the window, where it leaves room for the buttons and says when somebody wants to move the
  /// window, see `apps/web/src/lib/app.ts`.
  final class PageView: WKWebView {
    private var lastPress: NSEvent?
    private var watching: [NSObjectProtocol] = []

    /// Before the page is shown for the first time.
    var titlebarScript: WKUserScript {
      WKUserScript(
        source: "document.documentElement.dataset.titlebar = 'app'",
        injectionTime: .atDocumentStart, forMainFrameOnly: true)
    }

    override func mouseDown(with event: NSEvent) {
      lastPress = event
      super.mouseDown(with: event)
    }

    func moveWindow() {
      guard let window, let press = lastPress, press.window === window else { return }
      if press.clickCount == 2 {
        // What people have chosen in the settings of the system.
        switch UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") {
        case "None": break
        case "Minimize": window.performMiniaturize(nil)
        default: window.performZoom(nil)
        }
      } else if NSEvent.pressedMouseButtons & 1 == 1 {
        window.performDrag(with: press)
      }
    }

    /// In full screen there are no buttons, so nothing has to make room for them.
    func tellTitlebar() {
      let isFull = window?.styleMask.contains(.fullScreen) ?? false
      let change = isFull ? "delete root.dataset.titlebar" : "root.dataset.titlebar = 'app'"
      evaluateJavaScript("{ const root = document.documentElement; \(change) }")
    }

    override func viewDidMoveToWindow() {
      super.viewDidMoveToWindow()
      watching.forEach(NotificationCenter.default.removeObserver)
      watching = []
      guard let window else { return }
      tellTitlebar()
      for name in [NSWindow.didEnterFullScreenNotification, NSWindow.didExitFullScreenNotification] {
        watching.append(
          NotificationCenter.default.addObserver(forName: name, object: window, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.tellTitlebar() }
          })
      }
    }
  }
#else
  typealias PageView = WKWebView

  struct WebView: UIViewRepresentable {
    let webView: PageView
    func makeUIView(context _: Context) -> PageView { webView }
    func updateUIView(_: PageView, context _: Context) {}
  }
#endif
