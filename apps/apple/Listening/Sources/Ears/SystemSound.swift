#if os(macOS)
  @preconcurrency import AVFoundation
  import CoreAudio
  import Hearing
  import OSLog

  /// Reads one value of a device or of the whole system.
  func audioValue<T>(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector, _ start: T) -> T? {
    var address = AudioObjectPropertyAddress(
      mSelector: selector, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
    var value = start
    var size = UInt32(MemoryLayout<T>.size)
    let status = withUnsafeMutablePointer(to: &value) { AudioObjectGetPropertyData(object, &address, 0, nil, &size, $0) }
    return status == noErr ? value : nil
  }

  private let system = AudioObjectID(kAudioObjectSystemObject)

  /// Tells when somebody chooses another microphone or other loudspeakers.
  final class DeviceWatcher: @unchecked Sendable {
    private var address: AudioObjectPropertyAddress
    private let block: AudioObjectPropertyListenerBlock
    private let queue = DispatchQueue(label: "unite.devices")

    init(_ selector: AudioObjectPropertySelector, _ changed: @escaping @Sendable () -> Void) {
      address = AudioObjectPropertyAddress(
        mSelector: selector, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
      block = { _, _ in changed() }
      AudioObjectAddPropertyListenerBlock(system, &address, queue, block)
    }

    deinit { AudioObjectRemovePropertyListenerBlock(system, &address, queue, block) }

    static var hasInput: Bool {
      guard let device = audioValue(system, kAudioHardwarePropertyDefaultInputDevice, AudioObjectID(0)) else { return false }
      return device != kAudioObjectUnknown
    }
  }

  /// What the computer plays, whatever app it comes from, without unite itself. The system asks for permission the first time.
  actor SystemSound {
    private let sound: @Sendable (Sound) -> Void
    private let event: @Sendable (CaptureEvent) -> Void
    private var tap = AudioObjectID(kAudioObjectUnknown)
    private var device = AudioObjectID(kAudioObjectUnknown)
    private var process: AudioDeviceIOProcID?
    private var watcher: DeviceWatcher?
    private var restart: Task<Void, Never>?
    private var check: Task<Void, Never>?
    private var isRunning = false
    private let ears = Ears()
    private static let queue = DispatchQueue(label: "unite.system-sound", qos: .userInitiated)
    private let log = Logger(subsystem: "unite", category: "system-sound")

    /// Whether anything at all has arrived. Without permission, the system gives nothing but zeros.
    private final class Ears: @unchecked Sendable {
      private let lock = NSLock()
      private var heard = false
      var hasHeard: Bool { lock.withLock { heard } }
      func listen(_ samples: [Float]) { if samples.contains(where: { $0 != 0 }) { lock.withLock { heard = true } } }
    }

    init(sound: @escaping @Sendable (Sound) -> Void, event: @escaping @Sendable (CaptureEvent) -> Void) {
      self.sound = sound
      self.event = event
    }

    func start() -> Bool {
      isRunning = true
      guard open() else {
        isRunning = false
        close()
        return false
      }
      watcher = DeviceWatcher(kAudioHardwarePropertyDefaultOutputDevice) { [weak self] in Task { await self?.changed() } }
      check = Task { await checkPermission() }
      return true
    }

    func stop() {
      isRunning = false
      watcher = nil
      restart?.cancel()
      check?.cancel()
      close()
    }

    private func changed() {
      guard isRunning else { return }
      restart?.cancel()
      restart = Task {
        for wait in [0.3, 1, 3] {
          try? await Task.sleep(for: .seconds(wait))
          guard !Task.isCancelled, isRunning else { return }
          close()
          if open() { return }
        }
        close()
      }
    }

    private func open() -> Bool {
      let mine = Self.processObject(getpid())
      let description = CATapDescription(monoGlobalTapButExcludeProcesses: mine.map { [$0] } ?? [])
      description.name = "unite"
      description.isPrivate = true
      description.muteBehavior = .unmuted
      guard failed(AudioHardwareCreateProcessTap(description, &tap)) == nil else { return false }
      guard let format = audioValue(tap, kAudioTapPropertyFormat, AudioStreamBasicDescription()),
        let heard = AVAudioFormat(standardFormatWithSampleRate: format.mSampleRate, channels: 1), let resampler = Resampler(from: heard),
        let output = audioValue(system, kAudioHardwarePropertyDefaultOutputDevice, AudioObjectID(0)),
        let uid = audioValue(output, kAudioDevicePropertyDeviceUID, "" as CFString)
      else { return false }

      let whole: [String: Any] = [
        kAudioAggregateDeviceNameKey: "unite", kAudioAggregateDeviceUIDKey: UUID().uuidString,
        kAudioAggregateDeviceMainSubDeviceKey: uid as String, kAudioAggregateDeviceIsPrivateKey: true,
        kAudioAggregateDeviceIsStackedKey: false, kAudioAggregateDeviceTapAutoStartKey: true,
        kAudioAggregateDeviceSubDeviceListKey: [[kAudioSubDeviceUIDKey: uid as String]],
        kAudioAggregateDeviceTapListKey: [
          [kAudioSubTapDriftCompensationKey: true, kAudioSubTapUIDKey: description.uuid.uuidString]
        ],
      ]
      guard failed(AudioHardwareCreateAggregateDevice(whole as CFDictionary, &device)) == nil,
        failed(AudioDeviceCreateIOProcIDWithBlock(&process, device, Self.queue, Self.hear(heard, resampler, ears, sound))) == nil,
        failed(AudioDeviceStart(device, process)) == nil
      else { return false }
      return true
    }

    /// Not a part of the actor: the system calls this on a queue of its own.
    private nonisolated static func hear(
      _ format: AVAudioFormat, _ resampler: Resampler, _ ears: Ears, _ sound: @escaping @Sendable (Sound) -> Void
    ) -> AudioDeviceIOBlock {
      { _, input, time, _, _ in
        // Headphones with a microphone come with streams of their own. The tap is the last one, with one channel.
        let streams = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: input))
        guard let last = streams.last, let data = last.mData else { return }
        let count = Int(last.mDataByteSize) / MemoryLayout<Float>.size
        guard count > 0, let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(count)),
          let place = buffer.floatChannelData?[0]
        else { return }
        buffer.frameLength = AVAudioFrameCount(count)
        memcpy(place, data, count * MemoryLayout<Float>.size)
        let samples = resampler.convert(buffer)
        guard !samples.isEmpty else { return }
        ears.listen(samples)
        let host = time.pointee.mFlags.contains(.hostTimeValid) ? time.pointee.mHostTime : mach_absolute_time()
        sound(Sound(track: .others, samples: samples, at: AVAudioTime.seconds(forHostTime: host)))
      }
    }

    private func close() {
      if device != kAudioObjectUnknown {
        AudioDeviceStop(device, process)
        if let process { AudioDeviceDestroyIOProcID(device, process) }
        AudioHardwareDestroyAggregateDevice(device)
      }
      if tap != kAudioObjectUnknown { AudioHardwareDestroyProcessTap(tap) }
      process = nil
      device = AudioObjectID(kAudioObjectUnknown)
      tap = AudioObjectID(kAudioObjectUnknown)
    }

    private func failed(_ status: OSStatus) -> OSStatus? {
      if status != noErr { log.error("system sound: \(status)") }
      return status == noErr ? nil : status
    }

    // MARK: Permission

    /// The system does not say whether it is allowed. If others play something for a while and nothing arrives, it is not.
    private func checkPermission() async {
      var silent = 0
      var isDeaf = false
      while !Task.isCancelled, isRunning {
        try? await Task.sleep(for: .seconds(2))
        if ears.hasHeard {
          if isDeaf { event(.deaf(false)) }
          return
        }
        silent = Self.isAnybodyPlaying ? silent + 2 : 0
        if silent >= 20, !isDeaf {
          isDeaf = true
          event(.deaf(true))
        }
      }
    }

    private static func processObject(_ pid: pid_t) -> AudioObjectID? {
      var address = AudioObjectPropertyAddress(
        mSelector: kAudioHardwarePropertyTranslatePIDToProcessObject, mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain)
      var (pid, object) = (pid, AudioObjectID(kAudioObjectUnknown))
      var size = UInt32(MemoryLayout<AudioObjectID>.size)
      let status = AudioObjectGetPropertyData(
        system, &address, UInt32(MemoryLayout<pid_t>.size), &pid, &size, &object)
      return status == noErr && object != kAudioObjectUnknown ? object : nil
    }

    private static var isAnybodyPlaying: Bool {
      var address = AudioObjectPropertyAddress(
        mSelector: kAudioHardwarePropertyProcessObjectList, mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain)
      var size: UInt32 = 0
      guard AudioObjectGetPropertyDataSize(system, &address, 0, nil, &size) == noErr, size > 0 else { return false }
      var list = [AudioObjectID](repeating: 0, count: Int(size) / MemoryLayout<AudioObjectID>.size)
      guard AudioObjectGetPropertyData(system, &address, 0, nil, &size, &list) == noErr else { return false }
      let mine = processObject(getpid())
      return list.contains { $0 != mine && audioValue($0, kAudioProcessPropertyIsRunningOutput, UInt32(0)) == 1 }
    }
  }
#endif
