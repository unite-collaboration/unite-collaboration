@preconcurrency import AVFoundation
import Hearing

/// Whatever a device gives, in one channel at `soundRate`. Used only by the one thread that hears.
final class Resampler: @unchecked Sendable {
  private let converter: AVAudioConverter
  private let target: AVAudioFormat

  init?(from format: AVAudioFormat) {
    guard format.sampleRate > 0, format.channelCount > 0,
      let target = AVAudioFormat(
        commonFormat: .pcmFormatFloat32, sampleRate: Double(soundRate), channels: 1, interleaved: false),
      let converter = AVAudioConverter(from: format, to: target)
    else { return nil }
    converter.downmix = true
    self.converter = converter
    self.target = target
  }

  func convert(_ buffer: AVAudioPCMBuffer) -> [Float] {
    guard buffer.frameLength > 0 else { return [] }
    let ratio = target.sampleRate / buffer.format.sampleRate
    let size = AVAudioFrameCount(Double(buffer.frameLength) * ratio) + 64
    guard let result = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: size) else { return [] }
    nonisolated(unsafe) var rest: AVAudioPCMBuffer? = buffer
    var error: NSError?
    converter.convert(to: result, error: &error) { _, status in
      defer { rest = nil }
      status.pointee = rest == nil ? .noDataNow : .haveData
      return rest
    }
    guard error == nil, let samples = result.floatChannelData?[0] else { return [] }
    return Array(UnsafeBufferPointer(start: samples, count: Int(result.frameLength)))
  }
}
