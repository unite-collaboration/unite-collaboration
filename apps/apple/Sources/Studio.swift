#if os(iOS)
  import ActivityKit
  import AVFAudio
  import BackgroundTasks
#endif
import Ears
import Hearing
import OSLog
import Observation
import SwiftUI
import WebKit

/// Listens to meetings and to whoever dictates: one for the whole app, because there is one microphone. What it decides is in the
/// package `Listening`. Here it gets to know the device, and the pages of all accounts, see `apps/web/src/lib/recorder.ts`.
@MainActor
final class Studio {
  static let shared = Studio()

  let models: Models?
  let recorder: Recorder
  let desk: Desk
  #if os(macOS)
    let dictation: Dictation
    private let keyboard = Keyboard()
    private let hotkeys = Hotkeys()
    private var notch: Notch?
  #else
    private let activity = LiveActivity()
    private var sleeping = UIBackgroundTaskIdentifier.invalid
  #endif
  /// Somebody wants to see the meeting that is being recorded: the account and the page.
  var onOpen: (UUID, String) -> Void = { _, _ in }
  var accountOf: (UUID) -> Account? = { _ in nil }
  /// The account that is open, for what begins without a page.
  var currentAccount: () -> Account? = { nil }

  private var pages: [Page] = []
  private var ticking: Task<Void, Never>?
  private var awake: (any NSObjectProtocol)?

  private struct Page {
    weak var webView: WKWebView?
    let account: String
    let isMain: Bool
    var told: Desk.State?
  }

  private init() {
    let folder = URL.applicationSupportDirectory.appending(path: "Recordings", directoryHint: .isDirectory)
    let voices = VoiceStore(folder: URL.applicationSupportDirectory.appending(path: "Voices", directoryHint: .isDirectory))
    #if DEBUG
      let isInvented = CommandLine.arguments.contains("--invented-voices")
    #else
      let isInvented = false
    #endif
    // Tests must not fetch 800 MB.
    let isTested = ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil
    let models = isInvented || isTested ? nil : Models()
    self.models = models
    let ear = models.map { Ear($0) }
    var meeting: any Capture = DeviceCapture(hearsOthers: true)
    var listener: any Listener = NoListener()
    var live: (any LiveListener)?
    if let ear { (listener, live) = (ear, ear) }
    #if DEBUG
      if isInvented {
        meeting = InventedCapture()
        listener = InventedListener()
        live = InventedListener()
      }
    #endif
    recorder = Recorder(folder: folder, capture: meeting, listener: listener, live: live)
    desk = Desk(recorder: recorder, voices: voices, incoming: Incoming(read: SoundFiles.read))
    #if os(macOS)
      var speech: any Capture = DeviceCapture(hearsOthers: false)
      var writer: any Writer = NoListener()
      if let ear { writer = ear }
      #if DEBUG
        if isInvented {
          speech = InventedCapture()
          writer = InventedListener()
        }
      #endif
      dictation = Dictation(capture: speech, writer: writer, typist: keyboard)
    #endif
    desk.modelState = { models?.state ?? .ready }
    desk.loadModels = { models?.load() }
    desk.openSettings = { Permissions.open($0) }
    models?.whenReady = { [recorder] in recorder.work() }
    #if os(macOS)
      hotkeys.onPress = { [dictation] in
        if dictation.phase != .listening { Task { await ear?.prepare() } }
        dictation.press()
      }
      hotkeys.onRelease = { [dictation] in dictation.release() }
      hotkeys.onCancel = { [dictation] in Task { await dictation.cancel() } }
      desk.dictation = { [hotkeys] in
        .init(isOn: hotkeys.isOn, hotkey: hotkeys.hotkey, isAllowed: Keyboard.isAllowed, isByHand: Keyboard.isByHand)
      }
      desk.changeDictation = { [weak self, hotkeys] isOn, hotkey in
        if isOn, !hotkeys.isOn { Keyboard.ask() }
        defer { self?.tellPages() }
        return hotkeys.change(isOn: isOn, hotkey)
      }
    #endif
  }

  /// When the app is opened. The models come from the internet, the first time.
  func begin() {
    models?.begin()
    recorder.work()
    #if os(macOS)
      let notch = Notch(recorder: recorder, dictation: dictation)
      notch.onOpen = { [weak self] in self?.openMeeting() }
      self.notch = notch
      hotkeys.begin()
      // They may have allowed something in the settings of the system meanwhile.
      NotificationCenter.default.addObserver(forName: NSApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in
        MainActor.assumeIsolated { Studio.shared.tellPages() }
      }
    #else
      activity.begin(recorder) { [weak self] recording in
        UUID(uuidString: recording.account).flatMap { self?.accountOf($0) }.flatMap { Studio.link(to: recording.meeting, of: $0) }
      }
      RecordingRemote.act = { [weak self] in try await self?.act($0) }
      prepareForLater()
      NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { _ in
        MainActor.assumeIsolated { Studio.shared.stayAwake() }
      }
      NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { _ in
        MainActor.assumeIsolated { Studio.shared.recorder.work() }
      }
    #endif
    #if os(macOS)
      follow { [dictation] in dictation.phase == .listening } then: { [hotkeys] in hotkeys.listenForCancel($0) }
    #endif
    follow { [weak self] in self?.isBusy ?? false } then: { [weak self] in self?.keepTime($0) }
    follow { [weak self] in self?.signs } then: { [weak self] _ in self?.tellPages() }
  }

  // MARK: Time

  private var isListening: Bool {
    #if os(macOS)
      if dictation.phase == .listening { return true }
    #endif
    return recorder.phase == .recording
  }

  private var isBusy: Bool { isListening || recorder.working != nil }

  /// While it listens or thinks, the device must not fall asleep by itself.
  private func keepTime(_ isBusy: Bool) {
    ticking?.cancel()
    ticking = nil
    if let awake { ProcessInfo.processInfo.endActivity(awake) }
    awake = nil
    guard isBusy else { return }
    awake = ProcessInfo.processInfo.beginActivity(options: .userInitiated, reason: "Listens to a meeting")
    ticking = Task { [weak self] in
      while !Task.isCancelled {
        self?.recorder.tick()
        #if os(macOS)
          self?.dictation.tick()
        #endif
        try? await Task.sleep(for: .milliseconds(100))
      }
    }
  }

  #if os(iOS)
    /// A recording goes on in the background. For a transcript, the system leaves it a moment; what is not done by then goes on when
    /// somebody opens the app again.
    private func stayAwake() {
      guard sleeping == .invalid, recorder.working != nil || recorder.isActive else { return }
      sleeping = UIApplication.shared.beginBackgroundTask { [weak self] in
        MainActor.assumeIsolated { self?.goToSleep() }
      }
      Task {
        while recorder.isActive || recorder.working != nil, sleeping != .invalid { try? await Task.sleep(for: .seconds(1)) }
        endBackgroundTask()
      }
    }

    private func goToSleep() {
      guard !recorder.isActive else { return endBackgroundTask() }
      goOnLater()
      Task { await recorder.rest() }
      // Whoever takes longer is ended by the system.
      Task {
        try? await Task.sleep(for: .seconds(1))
        endBackgroundTask()
      }
    }

    private func endBackgroundTask() {
      guard sleeping != .invalid else { return }
      UIApplication.shared.endBackgroundTask(sleeping)
      sleeping = .invalid
    }

    private static let later = "\(Bundle.main.bundleIdentifier ?? "").transcripts"

    /// The transcript of a long meeting takes more than the moment the system leaves an app. It gives more time later, mostly while the
    /// device is not in use, so that the text is there when somebody opens unite.
    private func prepareForLater() {
      BGTaskScheduler.shared.register(forTaskWithIdentifier: Self.later, using: .main) { task in
        nonisolated(unsafe) let task = task
        MainActor.assumeIsolated { Studio.shared.goOn(task) }
      }
    }

    private func goOnLater() {
      guard recorder.working != nil || !recorder.waiting().isEmpty else { return }
      let request = BGProcessingTaskRequest(identifier: Self.later)
      try? BGTaskScheduler.shared.submit(request)
    }

    private func goOn(_ task: BGTask) {
      // The system calls this from a thread of its own.
      task.expirationHandler = { @Sendable in
        Task { @MainActor in await Studio.shared.recorder.rest() }
      }
      recorder.work()
      Task {
        await recorder.finishWork()
        let isDone = !recorder.waiting().contains { !recorder.isGivenUp($0) }
        if !isDone { goOnLater() }
        task.setTaskCompleted(success: isDone)
      }
    }

    /// Why it does not record from the lock screen. The system shows it.
    private enum Refusal: Error, CustomLocalizedStringResourceConvertible {
      case account, microphone, activity
      var localizedStringResource: LocalizedStringResource {
        switch self {
        case .account: "Sign in to unite first."
        case .microphone: "Allow unite to use the microphone first."
        case .activity: "Allow Live Activities for unite first."
        }
      }
    }

    /// Nobody can be asked for anything there. Which meeting it is, the page finds out as soon as it is open.
    private func startFromOutside() async throws {
      guard !recorder.isActive else { return }
      guard let account = currentAccount(), account.person != nil else { throw Refusal.account }
      guard AVAudioApplication.shared.recordPermission == .granted else { throw Refusal.microphone }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { throw Refusal.activity }
      guard await recorder.start(account: account.id.uuidString, meeting: "", title: "") else { throw Refusal.microphone }
      activity.update(recorder)
    }

    /// From the lock screen, the control center or the Dynamic Island.
    private func act(_ action: RecordingRemote.Action) async throws {
      switch action {
      case .start: try await startFromOutside()
      case .open: Actions.shared.run(.record)
      case .pause: await recorder.pause()
      case .resume: await recorder.resume()
      case .stop:
        await recorder.stop()
        if UIApplication.shared.applicationState == .background { stayAwake() }
      }
    }
  #endif

  var isInUse: Bool { recorder.isActive || recorder.working != nil }

  /// Before the app ends: what was recorded becomes a transcript the next time. A model that is busy is not waited for.
  func finish() async {
    await recorder.stop()
    let rest = Task { await recorder.rest() }
    let patience = Task { try? await Task.sleep(for: .seconds(2)) }
    await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
      var isDone = false
      func finish() {
        if !isDone { done.resume() }
        isDone = true
      }
      Task { await rest.value; finish() }
      Task { await patience.value; finish() }
    }
  }

  static func link(to meeting: String, of account: Account) -> URL? {
    let page =
      meeting.isEmpty
      ? account.server.page("/meetings") : account.server.page("/meetings/\(meeting)", [URLQueryItem(name: "part", value: "notes")])
    return URL(string: page.absoluteString.replacing(/^https?/, with: Route.scheme))
  }

  private func openMeeting() {
    guard let recording = recorder.current, let account = UUID(uuidString: recording.account) else { return }
    onOpen(account, "/meetings/\(recording.meeting)?part=notes")
  }

  // MARK: Pages

  /// Whatever a page may want to hear about.
  private struct Signs: Equatable {
    var phase: Recorder.Phase
    var seconds: Int
    var revision: Int
    var model: ModelState
    var isDeaf: Bool
    var isInterrupted: Bool
    var hasOthers: Bool
    var problem: Problem?
    var isWorking: Bool
  }

  private var signs: Signs {
    Signs(
      phase: recorder.phase, seconds: Int(recorder.seconds), revision: recorder.revision, model: models?.state ?? .ready,
      isDeaf: recorder.isDeaf, isInterrupted: recorder.isInterrupted, hasOthers: recorder.hasOthers, problem: recorder.problem,
      isWorking: recorder.working != nil)
  }

  func add(_ webView: WKWebView, of account: UUID, isMain: Bool) {
    pages.removeAll { $0.webView == nil }
    pages.append(Page(webView: webView, account: account.uuidString, isMain: isMain))
  }

  /// Each page hears only what is about its own account, and only what is new.
  func tellPages() {
    pages.removeAll { $0.webView == nil }
    for index in pages.indices {
      let state = desk.state(of: pages[index].account, isMain: pages[index].isMain)
      guard state != pages[index].told else { continue }
      pages[index].told = state
      pages[index].webView?.callAsyncJavaScript(
        "dispatchEvent(new CustomEvent('unite:recorder', { detail: JSON.parse(state) }))",
        arguments: ["state": desk.text(of: state)], in: nil, in: .page)
    }
  }

  /// Everything of an account that is no longer on this device.
  func forget(_ account: UUID) async {
    await desk.forget(account.uuidString)
  }

  /// Watches a value for as long as the app runs, and acts when it is another one.
  private func follow<Value: Equatable & Sendable>(
    _ value: @escaping @MainActor () -> Value, then act: @escaping @MainActor (Value) -> Void
  ) {
    Task { @MainActor in
      var before: Value?
      while true {
        let (changes, change) = AsyncStream.makeStream(of: Void.self)
        let current = withObservationTracking {
          value()
        } onChange: {
          // It says so before it has changed.
          change.finish()
        }
        if current != before { act(current) }
        before = current
        for await _ in changes {}
      }
    }
  }
}

/// While the unit tests run, and before there are models.
private struct NoListener: Listener, Writer {
  func understand(_: [Track: URL]) async throws -> Understood { throw Recorder.NotReady() }
  func text(of _: [Float]) async throws -> String { throw Recorder.NotReady() }
}

/// Where the system asks what the app may do.
@MainActor
enum Permissions {
  static func open(_ about: String) {
    #if os(macOS)
      let place =
        switch about {
        case "system": "Privacy_ScreenCapture"
        case "typing": "Privacy_Accessibility"
        default: "Privacy_Microphone"
        }
      if about == "typing" { Keyboard.ask() }
      URL(string: "x-apple.systempreferences:com.apple.preference.security?\(place)").map { _ = NSWorkspace.shared.open($0) }
    #else
      URL(string: UIApplication.openSettingsURLString).map { UIApplication.shared.open($0) }
    #endif
  }
}

/// Lets the page of an account ask, and wait for the answer. Both are JSON.
final class RecorderReceiver: NSObject, WKScriptMessageHandlerWithReply {
  private let account: Account
  private let isMain: Bool
  init(account: Account, isMain: Bool) {
    self.account = account
    self.isMain = isMain
  }

  func userContentController(
    _: WKUserContentController, didReceive message: WKScriptMessage
  ) async -> (Any?, String?) {
    // Only pages of the server, in case the way to sign in ever shows another one.
    guard message.frameInfo.isMainFrame, let body = message.body as? String,
      let url = message.webView?.url, account.server.contains(url)
    else { return (nil, "Not for this page") }
    // Nobody is recorded by a page they do not see.
    if Self.isStart(body), message.webView.map(Self.isShown) != true { return ("false", nil) }
    let answer = await Studio.shared.desk.answer(Data(body.utf8), of: account.id.uuidString, isMain: isMain)
    Studio.shared.tellPages()
    return (answer, nil)
  }

  private static func isStart(_ body: String) -> Bool {
    let message = try? JSONSerialization.jsonObject(with: Data(body.utf8)) as? [String: Any]
    return ["start", "resume"].contains(message?["action"] as? String)
  }

  private static func isShown(_ page: WKWebView) -> Bool {
    #if os(macOS)
      page.window?.isVisible == true
    #else
      UIApplication.shared.applicationState != .background && (page as? PageView)?.isShown == true
    #endif
  }
}
