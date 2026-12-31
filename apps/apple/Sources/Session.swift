import Combine
import OSLog
import Observation
import SwiftUI
import WebKit

/// Never an address: it can say who somebody is.
private let log = Logger(subsystem: Route.logs, category: "page")

/// The page of one account, with cookies and a copy of the workspace that no other account sees.
@MainActor
@Observable
final class Session: NSObject {
  let account: Account
  let webView: PageView
  /// The page could not be loaded.
  private(set) var isUnreachable = false
  /// The page that is shown is the kept one.
  private(set) var isOffline = false
  /// So that what is beside the page looks the same.
  private(set) var pageColor: Color?
  /// None before the page has said so. Only on iOS.
  private(set) var tabs: Tabs?
  /// What somebody has chosen for this account, also while the page loads again.
  private(set) var scheme: ColorScheme?
  /// A file somebody opened.
  var preview: URL? {
    didSet { if preview == nil, let oldValue { Self.forget(oldValue) } }
  }

  @ObservationIgnored var onPerson: (String?) -> Void = { _ in }
  /// Somebody wants to see a page in another window. Only on a Mac.
  @ObservationIgnored var onWindow: (String) -> Void = { _ in }
  @ObservationIgnored var onChoose: () -> Void = {}
  /// Whether another account shows this address. Otherwise it is for the browser.
  @ObservationIgnored var onLeave: (URL) -> Bool = { _ in false }
  /// Where the provider is asked, such as Google. Tests put something in its place.
  @ObservationIgnored var askProvider: (URL) async -> URL?
  /// Whether the server is about to say where the provider is.
  @ObservationIgnored private var isAskingProvider = false
  @ObservationIgnored private var watching: Set<AnyCancellable> = []
  @ObservationIgnored private var downloads: [ObjectIdentifier: URL] = [:]
  /// Where the page that is being loaded comes from.
  @ObservationIgnored private var source = Source.server
  /// Shows the kept page if the server takes too long.
  @ObservationIgnored private var patience: Task<Void, Never>?
  @ObservationIgnored private var keeping: Task<Void, Never>?
  /// A page somebody wants to see, until it is there.
  @ObservationIgnored private var wanted: URL?
  @ObservationIgnored private var isSignedIn = false
  /// Where they are now, if it has to be loaded again. Not kept any longer: the app always starts with the first page.
  @ObservationIgnored private var page: String?
  /// What the page does once it is there.
  @ObservationIgnored private var command: Command?
  /// What somebody has given to the app for this account.
  @ObservationIgnored private let files = Files()

  private enum Source { case server, offlinePage, cache }
  /// On a train, a connection may be there and hardly deliver anything.
  static let patience = Duration.seconds(5)

  /// `isExtra` is a further window for the same account. What is new, the first one says.
  init(account: Account, isExtra: Bool = false) {
    self.account = account
    let configuration = WKWebViewConfiguration()
    configuration.websiteDataStore = WKWebsiteDataStore(forIdentifier: account.id)
    // After the name of the browser. The list of devices shows it.
    configuration.applicationNameForUserAgent = "unite/1.0"
    // Accounts that are not shown stay connected as well.
    configuration.preferences.inactiveSchedulingPolicy = .none
    webView = PageView(frame: .zero, configuration: configuration)
    let browser = SystemBrowser()
    askProvider = { await browser.open($0) }
    super.init()
    configuration.userContentController.add(MessageReceiver(session: self), name: "unite")
    configuration.userContentController.addScriptMessageHandler(
      NotificationReceiver(account: account, isExtra: isExtra), contentWorld: .page, name: "uniteNotifications")
    configuration.userContentController.addScriptMessageHandler(
      RecorderReceiver(account: account, isMain: !isExtra), contentWorld: .page, name: "uniteRecorder")
    configuration.userContentController.addScriptMessageHandler(
      FilesReceiver(files: files, account: account), contentWorld: .page, name: "uniteFiles")
    Studio.shared.add(webView, of: account.id, isMain: !isExtra)
    webView.navigationDelegate = self
    webView.uiDelegate = self
    webView.allowsBackForwardNavigationGestures = true
    #if os(macOS)
      configuration.userContentController.addUserScript(webView.titlebarScript)
    #endif
    #if DEBUG
      webView.isInspectable = true
    #endif
    #if os(iOS)
      configuration.userContentController.add(MessageReceiver(session: self), name: "uniteTabs")
      webView.publisher(for: \.underPageBackgroundColor).sink { [weak self] color in
        self?.pageColor = color.map { Color(uiColor: $0) }
      }.store(in: &watching)
    #endif
    // The page changes its address without loading again, such as after signing in.
    webView.publisher(for: \.url).sink { [weak self] _ in
      Task { await self?.readPerson() }
    }.store(in: &watching)
    #if os(iOS)
      // Only when the store knows this session: changing the window makes SwiftUI draw at once, which would ask for another.
      Task { if webView.superview == nil { webView.keepAwake() } }
    #endif
    open()
  }

  func open() {
    isUnreachable = false
    source = .server
    webView.load(URLRequest(url: wanted ?? page.flatMap(address(of:)) ?? account.server.page("/")))
  }

  /// Goes to a page of the app. If it is open already, nothing is loaded again, so that nobody loses what they are writing.
  func open(_ page: String) {
    guard let url = address(of: page) else { return }
    wanted = url
    guard !webView.isLoading, !isUnreachable, account.person != nil || isSignedIn else { return open() }
    Task {
      // The same as going back and forth, see `lib/route.ts`.
      let script = "history.pushState(null, '', page); dispatchEvent(new PopStateEvent('popstate'))"
      do {
        _ = try await webView.callAsyncJavaScript(
          script, arguments: ["page": page], contentWorld: .defaultClient)
        wanted = nil
      } catch { open() }
    }
  }

  private func address(of page: String) -> URL? {
    guard let url = URL(string: page, relativeTo: account.server.url)?.absoluteURL,
      account.server.contains(url)
    else { return nil }
    return url
  }

  /// If the page is not there yet, it does that as soon as it is.
  func run(_ command: Command) {
    self.command = command
    if !webView.isLoading, !isUnreachable { tellCommand() }
  }

  private func tellCommand() {
    guard let command else { return }
    self.command = nil
    webView.callAsyncJavaScript(
      "globalThis.uniteCommand = command; dispatchEvent(new Event('unite:command'))",
      arguments: ["command": command.rawValue], in: nil, in: .page)
  }

  /// Hands a file over to the page. One that is not ready yet asks by itself once it is.
  func give(_ file: URL) async {
    if await files.add(file) { tellFiles() }
  }

  private func tellFiles() { webView.evaluateJavaScript("dispatchEvent(new Event('unite:files'))") }

  /// What is open here, in another window.
  func openWindow() { page.map(onWindow) }

  fileprivate func show(_ tabs: Tabs) {
    self.tabs = tabs
    scheme = tabs.scheme
  }

  func reload() {
    if isUnreachable || webView.url == nil { open() } else { webView.reload() }
  }

  /// Before its data is deleted.
  func close() {
    watching = []
    patience?.cancel()
    keeping?.cancel()
    webView.stopLoading()
    webView.navigationDelegate = nil
    webView.uiDelegate = nil
    webView.configuration.userContentController.removeAllScriptMessageHandlers()
    #if os(iOS)
      webView.close()
    #else
      webView.removeFromSuperview()
    #endif
    webView.loadHTMLString("", baseURL: nil)
    files.forget()
    preview = nil
  }

  /// Ends the session on the server. Works without the page, which may never have been opened.
  /// Says whether the server knows it now.
  static func signOut(of server: ServerAddress, cookies: WKHTTPCookieStore) async -> Bool {
    guard await !own(cookies, for: server).isEmpty else { return true }
    // Anything else may come from something in between, such as the network of a hotel.
    return await ask(server, cookies: cookies, "DELETE", "/api/session") == 204
  }

  private static func own(_ cookies: WKHTTPCookieStore, for server: ServerAddress) async -> [HTTPCookie] {
    let host = server.url.host()
    return await cookies.allCookies().filter { $0.domain == host }
  }

  /// Asks the server without the page. Nothing if it does not answer.
  static func ask(
    _ server: ServerAddress, cookies: WKHTTPCookieStore, _ method: String, _ path: String, body: [String: String]? = nil
  ) async -> Int? {
    var request = URLRequest(url: server.page(path), timeoutInterval: 10)
    request.httpMethod = method
    request.allHTTPHeaderFields = HTTPCookie.requestHeaderFields(with: await own(cookies, for: server))
    request.httpShouldHandleCookies = false
    if let body {
      request.setValue("application/json", forHTTPHeaderField: "content-type")
      request.httpBody = try? JSONEncoder().encode(body)
    }
    let session = URLSession(configuration: .ephemeral, delegate: NoRedirects(), delegateQueue: nil)
    defer { session.finishTasksAndInvalidate() }
    return await session.answer(to: request)?.1.statusCode
  }

  /// Shows the kept page at an address of the server, where it finds the copy of the workspace. Says whether there is one.
  private func showOfflinePage(at url: URL?) -> Bool {
    let url = url ?? wanted ?? webView.url ?? account.server.page("/")
    // Signing in and files need the server.
    guard account.server.contains(url), !url.path().hasPrefix("/api/"),
      let page = OfflinePage.read(for: account.id)
    else { return false }
    log.notice("Shows the kept page")
    source = .offlinePage
    webView.loadSimulatedRequest(URLRequest(url: url), responseHTML: page.html)
    return true
  }

  /// Gets the page of the server for the next time without a connection.
  private func keepOfflinePage() {
    keeping?.cancel()
    keeping = Task {
      let known = OfflinePage.read(for: account.id)?.version
      guard let page = await OfflinePage.load(from: account.server, knowing: known), !Task.isCancelled else { return }
      do { try page.keep(for: account.id) } catch { log.error("Could not keep the page: \(error)") }
    }
  }

  /// The page remembers who is signed in, and forgets it when they sign out.
  private func readPerson() async {
    guard let url = webView.url, account.server.contains(url) else { return }
    let script = "return JSON.parse(localStorage.getItem('unite:actor') ?? 'null')?.name ?? null"
    guard
      let found = try? await webView.callAsyncJavaScript(script, contentWorld: .defaultClient)
    else { return }
    isSignedIn = found is String
    onPerson(found as? String)
    // The way to a provider and back is no place to go on.
    let path = url.path()
    if ["/api/", "/sign-in", "/signed-in"].contains(where: path.hasPrefix) { return }
    page = isSignedIn ? path + (url.query().map { "?\($0)" } ?? "") : nil
  }

  private func signIn(_ url: URL) async {
    guard let answer = await askProvider(url), let next = Route.finish(answer, on: account.server)
    else { return }
    webView.load(URLRequest(url: next))
  }

  private func leave(to url: URL) {
    if onLeave(url) { return }
    #if os(macOS)
      NSWorkspace.shared.open(url)
    #else
      UIApplication.shared.open(url)
    #endif
  }
}

/// The page may ask for the overview of accounts, and learns nothing about it. On iOS it also says what is in its tabs. WebKit would keep the session alive.
private final class MessageReceiver: NSObject, WKScriptMessageHandler {
  weak var session: Session?
  init(session: Session) { self.session = session }

  func userContentController(_: WKUserContentController, didReceive message: WKScriptMessage) {
    guard message.frameInfo.isMainFrame else { return }
    if message.name == "uniteTabs" {
      (message.body as? String).flatMap(Tabs.init).map { session?.show($0) }
      return
    }
    switch message.body as? String {
    case "accounts": session?.onChoose()
    #if os(iOS)
      case "press" where session?.webView.isShown == true:
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
    #else
      case "drag": session?.webView.moveWindow()
    #endif
    default: break
    }
  }
}

extension Session: WKNavigationDelegate {
  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction
  ) async -> WKNavigationActionPolicy {
    if action.shouldPerformDownload { return .download }
    // A new window is decided on below, and what is embedded in a page by the policy of the server.
    guard let url = action.request.url, action.targetFrame?.isMainFrame == true else { return .allow }
    // A redirect comes right after the page that leads there. What somebody clicks on is something else.
    let isAsked = isAskingProvider && action.navigationType == .other
    isAskingProvider = Route.isStart(url, on: account.server)
    switch Route(url, from: account.server, isAsked: isAsked) {
    #if os(macOS)
      case .stay where action.navigationType == .linkActivated && action.modifierFlags.contains(.command):
        openWindow(for: url)
    #endif
    case .stay: return .allow
    case .signIn(let start): webView.load(URLRequest(url: start))
    case .askProvider(let page): Task { await signIn(page) }
    case .leave(let page): leave(to: page)
    case .refuse: break
    }
    return .cancel
  }

  func webView(
    _: WKWebView, decidePolicyFor response: WKNavigationResponse
  ) async -> WKNavigationResponsePolicy {
    // The server is being updated, and only what is in front of it answers.
    if response.isForMainFrame, source == .server, let answer = response.response as? HTTPURLResponse,
      (502...504).contains(answer.statusCode), OfflinePage.isKept(for: account.id)
    {
      let url = answer.url
      Task { _ = showOfflinePage(at: url) }
      return .cancel
    }
    return response.canShowMIMEType ? .allow : .download
  }

  func webView(_ webView: WKWebView, didStartProvisionalNavigation _: WKNavigation!) {
    patience?.cancel()
    guard source == .server, OfflinePage.isKept(for: account.id) else { return }
    let url = webView.url
    patience = Task {
      try? await Task.sleep(for: Self.patience)
      if !Task.isCancelled { _ = showOfflinePage(at: url) }
    }
  }

  func webView(_: WKWebView, didCommit _: WKNavigation!) {
    patience?.cancel()
    isUnreachable = false
    isOffline = source == .offlinePage
    source = .server
    wanted = nil
    tabs = nil
  }

  func webView(_: WKWebView, didFinish _: WKNavigation!) {
    log.notice("Loaded")
    #if os(macOS)
      self.webView.tellTitlebar()
    #else
      self.webView.tellVisibility()
    #endif
    tellCommand()
    Task { await readPerson() }
    if !isOffline { keepOfflinePage() }
  }

  func webView(_ webView: WKWebView, didFailProvisionalNavigation _: WKNavigation!, withError error: Error) {
    let (domain, code) = ((error as NSError).domain, (error as NSError).code)
    log.notice("Could not load: \(domain, privacy: .public) \(code)")
    // Stopped on purpose, such as the way to a provider.
    if domain == "WebKitErrorDomain", code == 102 { return }
    // It also says so if there is no copy in the cache.
    if domain == NSURLErrorDomain, code == NSURLErrorCancelled, source != .cache { return }
    patience?.cancel()
    guard source == .server else {
      isUnreachable = true
      return
    }
    let failed = (error as NSError).userInfo[NSURLErrorFailingURLErrorKey] as? URL
    if showOfflinePage(at: failed) { return }
    // Servers that are too old for that page: there may be a copy in the cache.
    source = .cache
    let page = wanted ?? webView.url ?? account.server.page("/")
    webView.load(URLRequest(url: page, cachePolicy: .returnCacheDataDontLoad))
  }

  /// The system ends pages that were in the background for long, and when there is little memory also one that is still
  /// loading. That one has nothing yet that could be loaded again.
  func webViewWebContentProcessDidTerminate(_: WKWebView) {
    log.notice("The page was ended by the system")
    reload()
  }

  func webView(_: WKWebView, navigationAction _: WKNavigationAction, didBecome download: WKDownload) {
    download.delegate = self
  }

  func webView(_: WKWebView, navigationResponse _: WKNavigationResponse, didBecome download: WKDownload) {
    download.delegate = self
  }
}

extension Session: WKUIDelegate {
  /// Links that ask for a new window: files of the server are shown here, everything else in the browser.
  func webView(
    _ webView: WKWebView, createWebViewWith _: WKWebViewConfiguration,
    for action: WKNavigationAction, windowFeatures _: WKWindowFeatures
  ) -> WKWebView? {
    guard let url = action.request.url else { return nil }
    switch Route(url, from: account.server) {
    case .stay where url.path().hasPrefix("/api/"):
      Task { await webView.startDownload(using: action.request).delegate = self }
    #if os(macOS)
      case .stay: openWindow(for: url)
    #else
      case .stay: webView.load(action.request)
    #endif
    case .leave(let page): leave(to: page)
    case .signIn, .askProvider, .refuse: break
    }
    return nil
  }

  #if os(macOS)
    private func openWindow(for url: URL) {
      onWindow(url.path() + (url.query().map { "?\($0)" } ?? ""))
    }

    func webView(
      _: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame _: WKFrameInfo
    ) async -> [URL]? {
      let panel = NSOpenPanel()
      panel.allowsMultipleSelection = parameters.allowsMultipleSelection
      panel.canChooseDirectories = parameters.allowsDirectories
      return await panel.begin() == .OK ? panel.urls : nil
    }
  #endif
}

extension Session: WKDownloadDelegate {
  private static let folder = FileManager.default.temporaryDirectory.appending(path: "files")

  /// Files are only there while somebody looks at them. Who wants to keep one saves it from there.
  static func forgetFiles() {
    try? FileManager.default.removeItem(at: folder)
  }

  private static func forget(_ file: URL) {
    try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
  }

  func download(
    _ download: WKDownload, decideDestinationUsing _: URLResponse, suggestedFilename name: String
  ) async -> URL? {
    // One folder for each, so that the file keeps its name.
    let folder = Self.folder.appending(path: UUID().uuidString)
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let file = folder.appending(path: (name as NSString).lastPathComponent)
    downloads[ObjectIdentifier(download)] = file
    return file
  }

  func downloadDidFinish(_ download: WKDownload) {
    preview = downloads.removeValue(forKey: ObjectIdentifier(download))
  }

  func download(_ download: WKDownload, didFailWithError _: Error, resumeData _: Data?) {
    if let file = downloads.removeValue(forKey: ObjectIdentifier(download)) { Self.forget(file) }
  }
}
