import SwiftUI
import WebKit

/// What the page says about its tabs, see `apps/web/src/hooks/use-tabs.ts`. The page decides what is in them and when they are
/// there, the system what they look like.
struct Tabs: Decodable, Equatable {
  struct Tab: Decodable, Equatable {
    /// What the page calls it.
    let place: String
    let title: String
    /// The name of an SF Symbol, where the app has no picture of its own.
    let symbol: String
    let count: Int
    /// A picture instead, such as somebody's face.
    var image: String?
  }
  var tabs: [Tab]?
  /// What the search is called. It is no place: it opens over the page. Older servers have none.
  var search: String?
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
      let finger = UILongPressGestureRecognizer(target: self, action: #selector(followFinger))
      finger.minimumPressDuration = 0
      finger.allowableMovement = .infinity
      // It only watches.
      finger.cancelsTouchesInView = false
      finger.delaysTouchesEnded = false
      finger.delegate = name
      tabBar.addGestureRecognizer(finger)
      view.addSubview(name)
    }

    @available(*, unavailable) required init?(coder _: NSCoder) { nil }

    func update(_ new: Tabs?) {
      guard new != state else { return }
      let wasShown = state?.isShown ?? false
      state = new
      if let items = new?.tabs, !items.isEmpty {
        let search = new?.search
        if viewControllers?.count != items.count + (search == nil ? 0 : 1) {
          viewControllers = items.map { _ in PlaceController() } + (search == nil ? [] : [searchController])
        }
        searchController.tabBarItem.accessibilityLabel = search
        for (controller, item) in zip(viewControllers ?? [], items) {
          // Without a name: it appears above a finger, see `TabName`.
          let own = item.image.flatMap { Data(base64Encoded: $0) }.flatMap { UIImage(data: $0, scale: 3) }?
            .withRenderingMode(.alwaysOriginal)
          let icon = own ?? UIImage(named: "Tab-\(item.place)") ?? UIImage(systemName: item.symbol)
          controller.tabBarItem.title = nil
          controller.tabBarItem.image = icon
          controller.tabBarItem.selectedImage = own ?? UIImage(named: "Tab-\(item.place)-on") ?? icon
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

    // MARK: The name of a tab, as long as a finger is on it, also while it slides on to the next

    private let name = TabName()

    @objc private func followFinger(_ finger: UIGestureRecognizer) {
      switch finger.state {
      case .began, .changed:
        guard let button = button(at: finger.location(in: tabBar)), let text = button.accessibilityLabel else { return }
        view.bringSubviewToFront(name)
        name.show(text, above: button.convert(button.bounds, to: view), within: view.bounds.inset(by: view.layoutMargins))
      case .ended, .cancelled, .failed: name.hide()
      default: break
      }
    }

    /// What the system has made of a tab. If that ever changes, there is no name, and everything else goes on.
    private func button(at place: CGPoint) -> UIView? {
      let names = Set((state?.tabs?.map(\.title) ?? []) + [state?.search].compactMap(\.self))
      func find(in parent: UIView) -> UIView? {
        for each in parent.subviews.reversed() where !each.isHidden && each.alpha > 0 {
          if let found = find(in: each) { return found }
          let isAt = each.convert(each.bounds, to: tabBar).contains(place)
          if isAt, let label = each.accessibilityLabel, names.contains(label) { return each }
        }
        return nil
      }
      return find(in: tabBar)
    }

    /// Behind everything, once nobody sees it any more.
    func releasePage() {
      if webView.superview?.isDescendant(of: view) == true { webView.keepAwake() }
    }

    /// The system shows it apart from the others, as a button of its own.
    private let searchController: UIViewController = {
      let controller = PlaceController()
      controller.tabBarItem = UITabBarItem(tabBarSystemItem: .search, tag: 0)
      return controller
    }()

    func tabBarController(_: UITabBarController, shouldSelect controller: UIViewController) -> Bool {
      guard controller === searchController else { return true }
      tellPage("search")
      return false
    }

    func tabBarController(_: UITabBarController, didSelect _: UIViewController) {
      placePage()
      guard let items = state?.tabs, items.indices.contains(selectedIndex) else { return }
      let place = items[selectedIndex].place
      state?.current = place
      tellPage(place)
    }

    /// The page goes there, or to its top if it is there already.
    private func tellPage(_ place: String) {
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

  /// In the look of a tooltip of the page, see `tab-bar.tsx`.
  private final class TabName: UIView, UIGestureRecognizerDelegate {
    private let label = UILabel()
    private var hiding: Task<Void, Never>?

    init() {
      super.init(frame: .zero)
      backgroundColor = .label
      alpha = 0
      isUserInteractionEnabled = false
      // The tab says it already.
      accessibilityElementsHidden = true
      label.textColor = .systemBackground
      label.font = .preferredFont(forTextStyle: .subheadline)
      label.textAlignment = .center
      addSubview(label)
    }

    @available(*, unavailable) required init?(coder _: NSCoder) { nil }

    func show(_ text: String, above tab: CGRect, within room: CGRect) {
      hiding?.cancel()
      guard text != label.text || alpha < 1 else { return }
      label.text = text
      let size = CGSize(width: label.intrinsicContentSize.width + 26, height: label.intrinsicContentSize.height + 14)
      let half = size.width / 2
      // Not beyond the edge of the screen.
      let x = min(max(tab.midX, room.minX + half), max(room.maxX - half, room.minX + half))
      let isNew = alpha == 0
      let place = { [self] in
        bounds.size = size
        center = CGPoint(x: x, y: tab.minY - 14 - size.height / 2)
        label.frame = bounds
        layer.cornerRadius = size.height / 2
      }
      let isCalm = UIAccessibility.isReduceMotionEnabled
      if isNew {
        place()
        transform = isCalm ? .identity : CGAffineTransform(scaleX: 0.8, y: 0.8).translatedBy(x: 0, y: 8)
      }
      UIView.animate(withDuration: 0.25, delay: 0, usingSpringWithDamping: 0.8, initialSpringVelocity: 0) {
        if !isNew, !isCalm { place() }
        self.alpha = 1
        self.transform = .identity
      }
      if !isNew, isCalm { place() }
    }

    func gestureRecognizer(
      _: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith _: UIGestureRecognizer
    ) -> Bool { true }

    /// Not at once, so that a short tap is enough to read it.
    func hide() {
      hiding?.cancel()
      hiding = Task {
        try? await Task.sleep(for: .seconds(0.9))
        guard !Task.isCancelled else { return }
        UIView.animate(withDuration: 0.2) { self.alpha = 0 }
      }
    }
  }

  private final class PlaceController: UIViewController {
    override func loadView() { view = PageFrame() }
  }
#endif
