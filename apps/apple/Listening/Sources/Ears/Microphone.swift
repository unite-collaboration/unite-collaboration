@preconcurrency import AVFoundation
import Hearing

#if os(macOS)
  import CoreAudio
#endif

/// Always the microphone the system has chosen, also if somebody plugs in another one in the middle.
actor Microphone {
  private let sound: @Sendable (Sound) -> Void
  private let event: @Sendable (CaptureEvent) -> Void
  private var engine: AVAudioEngine?
  private var watchers: [any NSObjectProtocol] = []
  private var restart: Task<Void, Never>?
  private var isRunning = false
  #if os(macOS)
    private var device: DeviceWatcher?
  #endif

  init(sound: @escaping @Sendable (Sound) -> Void, event: @escaping @Sendable (CaptureEvent) -> Void) {
    self.sound = sound
    self.event = event
  }

  func start() throws {
    #if os(iOS)
      let session = AVAudioSession.sharedInstance()
      do {
        // Without Bluetooth: headphones hear only whoever wears them, and there are others in the room.
        try session.setCategory(.playAndRecord, mode: .default, options: [.mixWithOthers, .defaultToSpeaker])
        try session.setActive(true)
      } catch { throw Problem.noMicrophone }
    #endif
    isRunning = true
    do { try open() } catch {
      isRunning = false
      throw error
    }
    watch()
  }

  func stop() {
    isRunning = false
    restart?.cancel()
    for watcher in watchers { NotificationCenter.default.removeObserver(watcher) }
    watchers = []
    #if os(macOS)
      device = nil
    #endif
    close()
    #if os(iOS)
      try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    #endif
  }

  private func open() throws {
    #if os(macOS)
      guard DeviceWatcher.hasInput else { throw Problem.noMicrophone }
    #endif
    let engine = AVAudioEngine()
    let input = engine.inputNode
    let format = input.outputFormat(forBus: 0)
    guard let resampler = Resampler(from: format) else { throw Problem.noMicrophone }
    input.installTap(onBus: 0, bufferSize: 4_800, format: format, block: Self.hear(resampler, sound))
    engine.prepare()
    do { try engine.start() } catch {
      input.removeTap(onBus: 0)
      throw Problem.noMicrophone
    }
    self.engine = engine
  }

  /// Not a part of the actor: the system calls this from a thread of its own.
  private nonisolated static func hear(_ resampler: Resampler, _ sound: @escaping @Sendable (Sound) -> Void)
    -> @Sendable (AVAudioPCMBuffer, AVAudioTime) -> Void
  {
    { buffer, time in
      let samples = resampler.convert(buffer)
      let at =
        time.isHostTimeValid
        ? AVAudioTime.seconds(forHostTime: time.hostTime)
        : AVAudioTime.seconds(forHostTime: mach_absolute_time()) - Double(buffer.frameLength) / buffer.format.sampleRate
      if !samples.isEmpty { sound(Sound(track: .room, samples: samples, at: at)) }
    }
  }

  private func close() {
    engine?.inputNode.removeTap(onBus: 0)
    engine?.stop()
    engine = nil
  }

  private func watch() {
    let center = NotificationCenter.default
    watchers.append(
      center.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil, queue: nil) { [weak self] _ in
        Task { await self?.changed() }
      })
    #if os(macOS)
      device = DeviceWatcher(kAudioHardwarePropertyDefaultInputDevice) { [weak self] in Task { await self?.changed() } }
    #else
      watchers.append(
        center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: nil) { [weak self] note in
          let type = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt).flatMap(AVAudioSession.InterruptionType.init)
          Task { await self?.interrupted(type == .began) }
        })
      watchers.append(
        center.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: nil) { [weak self] _ in
          Task { await self?.changed() }
        })
    #endif
  }

  /// Several of these come at once when headphones connect, and the new microphone takes a moment.
  private func changed() {
    guard isRunning else { return }
    restart?.cancel()
    restart = Task {
      for wait in [0.3, 1, 2, 4] {
        try? await Task.sleep(for: .seconds(wait))
        guard !Task.isCancelled, isRunning else { return }
        if engine?.isRunning == true, wait == 0.3, !hasOtherFormat { return }
        close()
        if (try? open()) != nil { return }
      }
      event(.failed(.noMicrophone))
    }
  }

  private var hasOtherFormat: Bool {
    #if os(macOS)
      // Another device can have the same format.
      true
    #else
      false
    #endif
  }

  #if os(iOS)
    private func interrupted(_ hasBegun: Bool) {
      guard isRunning else { return }
      if hasBegun {
        restart?.cancel()
        close()
        event(.interrupted)
      } else {
        restart = Task {
          for wait in [0.2, 1, 3] {
            try? await Task.sleep(for: .seconds(wait))
            guard !Task.isCancelled, isRunning else { return }
            if (try? AVAudioSession.sharedInstance().setActive(true)) != nil, (try? open()) != nil {
              event(.resumed)
              return
            }
          }
        }
      }
    }
  #endif
}

/// The microphones and, on a Mac, whatever it plays.
@MainActor public final class DeviceCapture: Capture {
  private let hearsOthers: Bool
  private var microphone: Microphone?
  #if os(macOS)
    private var system: SystemSound?
  #endif

  /// - Parameter hearsOthers: only for meetings. Nobody dictates with somebody else's voice.
  public init(hearsOthers: Bool) { self.hearsOthers = hearsOthers }

  public func now() -> Double { AVAudioTime.seconds(forHostTime: mach_absolute_time()) }

  public func start(
    sound: @escaping @Sendable (Sound) -> Void, event: @escaping @MainActor @Sendable (CaptureEvent) -> Void
  ) async throws -> [Track] {
    guard await AVAudioApplication.requestRecordPermission() else { throw Problem.notAllowed }
    let tell: @Sendable (CaptureEvent) -> Void = { value in Task { @MainActor in event(value) } }
    let microphone = Microphone(sound: sound, event: tell)
    try await microphone.start()
    self.microphone = microphone
    #if os(macOS)
      if hearsOthers {
        let system = SystemSound(sound: sound, event: tell)
        // A meeting in one room needs only the microphone, so that this is no reason to give up.
        if await system.start() {
          self.system = system
          return [.room, .others]
        }
      }
    #endif
    return [.room]
  }

  public func stop() async {
    await microphone?.stop()
    microphone = nil
    #if os(macOS)
      await system?.stop()
      system = nil
    #endif
  }
}
