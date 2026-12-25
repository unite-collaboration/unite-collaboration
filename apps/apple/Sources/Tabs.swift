import SwiftUI
import WebKit

/// What the page says about its tabs, see `apps/web/src/hooks/use-tabs.ts`. The page decides what is in them and when they are
/// there, the system what they look like.
struct Tabs: Decodable, Equatable {
  struct Tab: Decodable, Equatable {
    /// What the page calls it.
    let place: String
    let title: String
    /// The name of an SF Symbol.
    let symbol: String
    let count: Int
    /// A picture instead of the symbol and the title, such as somebody's face.
    var image: String?
  }
  var tabs: [Tab]?
  var current: String?
  var isShown: Bool
  /// Something is open on top of the page, such as a menu.
  var isCovered: Bool?
  /// `light` or `dark`, if somebody has chosen that for this account.
  var theme: String?

  init?(_ text: String) {
    guard let tabs = try? JSONDecoder().decode(Self.self, from: Data(text.utf8)) else { return nil }
    self = tabs
  }

  var scheme: ColorScheme? {
    switch theme {
    case "light": .light
    case "dark": .dark
    default: nil
    }
  }
}

#if os(iOS)
  /// Shows a page, with its tabs in front. There is only one page: it moves to whichever tab is open.
  final class PageController: UITabBarController, UITabBarControllerDelegate {
    private let webView: PageView
    /// Not `tabs`: a tab bar controller has something of that name.
    private var state: Tabs?

    init(webView: PageView) {
      self.webView = webView
      super.init(nibName: nil, bundle: nil)
      delegate = self
      // At the bottom, also where an iPad shows the page as narrow as on a phone.
      traitOverrides.horizontalSizeClass = .compact
      view.backgroundColor = .clear
      if #available(iOS 26, *) { tabBarMinimizeBehavior = .onScrollDown }
      viewControllers = [PlaceController()]
      hideTabs(true, animated: false)
      placePage()
    }

    @available(*, unavailable) required init?(coder _: NSCoder) { nil }

    func update(_ new: Tabs?) {
      guard new != state else { return }
      let wasShown = state?.isShown ?? false
      state = new
      if let items = new?.tabs, !items.isEmpty {
        if viewControllers?.count != items.count {
          viewControllers = items.map { _ in PlaceController() }
        }
        for (controller, item) in zip(viewControllers ?? [], items) {
          let face = item.image.flatMap { Data(base64Encoded: $0) }.flatMap { UIImage(data: $0, scale: 3) }
          controller.tabBarItem.title = face == nil ? item.title : nil
          controller.tabBarItem.image = face?.withRenderingMode(.alwaysOriginal) ?? UIImage(systemName: item.symbol)
          controller.tabBarItem.accessibilityLabel = item.title
          controller.tabBarItem.badgeValue =
            item.count > 0 ? (item.count > 99 ? "99+" : String(item.count)) : nil
        }
        if let index = items.firstIndex(where: { $0.place == new?.current }) { selectedIndex = index }
        placePage()
      }
      let isShown = new?.isShown ?? false
      if isShown != wasShown { hideTabs(!isShown, animated: view.window != nil) }
      let isCovered = new?.isCovered ?? false
      tabBar.isUserInteractionEnabled = !isCovered
      UIView.animate(withDuration: 0.15) { self.tabBar.alpha = isCovered ? 0 : 1 }
    }

    /// Behind everything, once nobody sees it any more.
    func releasePage() {
      if webView.superview?.isDescendant(of: view) == true { webView.keepAwake() }
    }

    func tabBarController(_: UITabBarController, didSelect _: UIViewController) {
      placePage()
      guard let items = state?.tabs, items.indices.contains(selectedIndex) else { return }
      let place = items[selectedIndex].place
      state?.current = place
      // The page goes there, or to its top if it is there already.
      webView.callAsyncJavaScript(
        "dispatchEvent(new CustomEvent('unite:tab', { detail: place }))", arguments: ["place": place],
        in: nil, in: .page)
    }

    private func placePage() {
      guard let controller = selectedViewController, let frame = controller.view as? PageFrame,
        webView.superview !== frame
      else { return }
      webView.show(in: frame)
      // Tells the system what scrolls, so that the tabs get out of the way.
      controller.setContentScrollView(webView.scrollView)
    }

    private func hideTabs(_ isHidden: Bool, animated: Bool) {
      if #available(iOS 18, *) {
        setTabBarHidden(isHidden, animated: animated)
      } else {
        tabBar.isHidden = isHidden
      }
    }
  }

  private final class PlaceController: UIViewController {
    override func loadView() { view = PageFrame() }
  }
#endif
