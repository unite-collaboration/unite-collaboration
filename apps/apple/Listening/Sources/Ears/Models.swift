@preconcurrency import CoreML
import FluidAudio
import Foundation
import Hearing
import Network
import OSLog
import Observation

/// The models that understand speech. They come from the internet when the app is opened for the first time, about 780 MB, and stay.
/// Nobody chooses among them. What each one is for, and why this one, is in `docs/planning/02-tech-stack.md`.
///
/// - Parakeet Ultra: from speech to words, in 25 languages
/// - Nemotron 3 Diarization: who speaks when, for up to eight people
/// - WeSpeaker: what a voice sounds like
/// - LocalVQE: takes the loudspeaker out of the microphone, only on a Mac
@MainActor @Observable public final class Models {
  public private(set) var state: ModelState
  /// Something waits for them, for example a recording.
  public var whenReady: () -> Void = {}

  private var task: Task<Void, Never>?
  private var isForced = false
  private var path: (isThere: Bool, isExpensive: Bool) = (false, true)
  private let monitor = NWPathMonitor()

  public init() {
    state = Self.isSupported ? (Self.areHere ? .ready : .waiting) : .unsupported
    ModelHub.offlineMode = Self.areHere
  }

  /// Without the part of the processor that is made for this, an hour of talking would take hours.
  nonisolated static var isSupported: Bool {
    #if arch(arm64)
      true
    #else
      false
    #endif
  }

  /// All of it is here and was loaded once. The version belongs to the package: another one may want other files.
  nonisolated private static let mark = URL.applicationSupportDirectory.appending(path: "FluidAudio/unite-0.18.8")
  nonisolated static var areHere: Bool { FileManager.default.fileExists(atPath: mark.path) }

  /// Called when the app is opened. Loads what is missing, but not at the expense of somebody's mobile data.
  public func begin() {
    guard state != .ready, state != .unsupported else { return }
    monitor.pathUpdateHandler = { [weak self] path in
      let now = (path.status == .satisfied, path.isExpensive || path.isConstrained)
      Task { @MainActor in
        self?.path = now
        self?.loadIfPossible()
      }
    }
    monitor.start(queue: .main)
  }

  /// Somebody wants them now, whatever it costs.
  public func load() {
    isForced = true
    loadIfPossible()
  }

  /// They are here but do not work, for example because the system has tidied up.
  func broken() {
    guard state == .ready else { return }
    Self.forget()
    state = .waiting
    begin()
  }

  nonisolated static func forget() {
    try? FileManager.default.removeItem(at: mark)
    ModelHub.offlineMode = false
  }

  private func loadIfPossible() {
    guard task == nil, state != .ready, state != .unsupported, path.isThere, isForced || !path.isExpensive else { return }
    // They need 800 MB, and as much again while the system prepares them for the processor.
    let free = try? URL.homeDirectory.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
      .volumeAvailableCapacityForImportantUsage
    if let free, free < 2_000_000_000 {
      state = .failed(.full)
      return
    }
    state = .loading(0)
    task = Task {
      var wait = 5.0
      while !Task.isCancelled {
        do {
          try await Self.fetch { share in
            Task { @MainActor in self.progress(share) }
          }
          state = .ready
          ModelHub.offlineMode = true
          monitor.cancel()
          whenReady()
          break
        } catch {
          Logger(subsystem: "unite", category: "models").error("\(error.localizedDescription, privacy: .public)")
          // What has arrived stays, the next attempt goes on from there.
          try? await Task.sleep(for: .seconds(wait))
          wait *= 3
          if wait > 200 {
            state = .failed(.failed)
            break
          }
        }
      }
      task = nil
    }
  }

  private func progress(_ share: Double) {
    if case .loading(let before) = state { state = .loading(max(before, min(share, 0.99))) }
  }

  /// Fetches and loads each of them once: the first time takes the system a while, and nobody should wait for that after a meeting.
  nonisolated static func fetch(progress: @escaping @Sendable (Double) -> Void) async throws {
    ModelHub.offlineMode = false
    let folder = URL.applicationSupportDirectory.appending(path: "FluidAudio", directoryHint: .isDirectory)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    // They can be fetched again at any time, so they are no part of a backup.
    var place = folder
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try place.setResourceValues(values)

    #if os(macOS)
      let whole = 776.0
    #else
      let whole = 757.0
    #endif
    @Sendable func part(_ from: Double, _ size: Double) -> ProgressHandler {
      { progress((from + size * $0.fractionCompleted) / whole) }
    }
    _ = try await speech(part(0, 633))
    _ = try await speakers(part(633, 102))
    _ = try await fingerprints(part(735, 22))
    #if os(macOS)
      _ = try await echo(part(757, 19))
    #endif
    try Data().write(to: mark)
  }

  /// Never the graphics processor: an iPhone does not allow that to an app nobody looks at.
  private nonisolated static var configuration: MLModelConfiguration {
    let configuration = MLModelConfiguration()
    configuration.computeUnits = .cpuAndNeuralEngine
    return configuration
  }

  nonisolated static func speech(_ progress: ProgressHandler? = nil) async throws -> AsrManager {
    let models = try await AsrModels.downloadAndLoad(configuration: configuration, version: .ultra, progressHandler: progress)
    let manager = AsrManager()
    try await manager.loadModels(models)
    return manager
  }

  nonisolated static let speakersConfig = Nemotron3Config.preset(named: "c128-split-w8a8")!

  nonisolated static func speakers(_ progress: ProgressHandler? = nil) async throws -> Nemotron3Models {
    try await Nemotron3Models.loadFromHuggingFace(
      config: speakersConfig, computeUnits: .cpuAndNeuralEngine, progressHandler: progress)
  }

  nonisolated static func fingerprints(_ progress: ProgressHandler? = nil) async throws -> OfflineDiarizerManager {
    let models = try await OfflineDiarizerModels.load(configuration: configuration, progressHandler: progress)
    let manager = OfflineDiarizerManager()
    manager.initialize(models: models)
    return manager
  }

  #if os(macOS)
    nonisolated static func echo(_ progress: ProgressHandler? = nil) async throws -> LocalVqeManager {
      try await LocalVqeManager(progressHandler: progress)
    }
  #endif
}
