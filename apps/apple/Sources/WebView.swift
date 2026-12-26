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
      // An empty one makes the top as high as in the apps of the system, and moves the buttons to the middle of it: next to
      // them are the first places of the sidebar.
      let isFull = window.styleMask.contains(.fullScreen)
      window.toolbar = isFull ? nil : NSToolbar(identifier: "top")
      window.toolbarStyle = .unified
      window.titlebarSeparatorStyle = .none
      tellTitlebar()
      watching.append(
        // In full screen, it would be a bar of its own in front of the page.
        NotificationCenter.default.addObserver(
          forName: NSWindow.willEnterFullScreenNotification, object: window, queue: .main
        ) { [weak window] _ in MainActor.assumeIsolated { window?.toolbar = nil } })
      watching.append(
        NotificationCenter.default.addObserver(
          forName: NSWindow.didExitFullScreenNotification, object: window, queue: .main
        ) { [weak window] _ in MainActor.assumeIsolated { window?.toolbar = NSToolbar(identifier: "top") } })
      for name in [NSWindow.didEnterFullScreenNotification, NSWindow.didExitFullScreenNotification] {
        watching.append(
          NotificationCenter.default.addObserver(forName: name, object: window, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.tellTitlebar() }
          })
      }
    }
  }
#else
  struct WebView: UIViewControllerRepresentable {
    let webView: PageView
    let tabs: Tabs?

    func makeUIViewController(context _: Context) -> PageController { PageController(webView: webView) }
    func updateUIViewController(_ controller: PageController, context _: Context) { controller.update(tabs) }
    static func dismantleUIViewController(_ controller: PageController, coordinator _: ()) {
      // Afterwards: whatever changes the window makes SwiftUI draw at once, while it is still busy with this.
      Task { controller.releasePage() }
    }
  }

  /// Where a page is while somebody can see it.
  final class PageFrame: UIView {
    /// At first it has no size, so the page cannot simply grow along with it.
    override func layoutSubviews() {
      super.layoutSubviews()
      for page in subviews { page.frame = bounds }
    }
  }

  /// The system puts a page to sleep that is in no window, and its account would no longer hear what is new. So a page that
  /// is not shown stays in the window, behind everything else, and is told that nobody sees it.
  final class PageView: WKWebView {
    private var isClosed = false
    var isShown: Bool { superview is PageFrame && window != nil }

    func show(in frame: PageFrame) {
      place(in: frame)
      isUserInteractionEnabled = true
      accessibilityElementsHidden = false
      tellVisibility()
    }

    /// Before the app has a window there is nothing to do: the page that is shown comes first.
    func keepAwake() {
      let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
      guard !isClosed, let window = window ?? scenes.compactMap(\.keyWindow).first else { return }
      endEditing(true)
      place(in: window)
      isUserInteractionEnabled = false
      accessibilityElementsHidden = true
      tellVisibility()
    }

    func close() {
      isClosed = true
      removeFromSuperview()
    }

    private func place(in view: UIView) {
      // Without a size, the page would lay out everything anew each time.
      if !view.bounds.isEmpty { frame = view.bounds }
      autoresizingMask = view is PageFrame ? [] : [.flexibleWidth, .flexibleHeight]
      view.insertSubview(self, at: 0)
      view.setNeedsLayout()
    }

    /// WebKit takes a page for visible as soon as it is in a window. It would mark messages as read that nobody saw.
    func tellVisibility() {
      let change =
        superview is PageFrame
        ? "delete document.visibilityState; delete document.hidden"
        : """
          Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
          Object.defineProperty(document, "hidden", { configurable: true, get: () => true })
          """
      evaluateJavaScript("{ \(change); document.dispatchEvent(new Event('visibilitychange')) }")
    }
  }
#endif
