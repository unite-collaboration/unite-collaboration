@preconcurrency import AVFoundation
import Hearing

/// Whatever a device gives, in one channel at `soundRate`. Used only by the one thread that hears.
///
/// The system mixes channels only if it knows what each is for. A row of microphones, or a box with one microphone in the first of
/// eight sockets, does not say so: then most of it, or everything, would be missing.
final class Resampler: @unchecked Sendable {
  private let converter: AVAudioConverter
  private let target: AVAudioFormat
  private let single: AVAudioFormat

  init?(from format: AVAudioFormat) {
    guard format.sampleRate > 0, format.channelCount > 0,
      let target = AVAudioFormat(
        commonFormat: .pcmFormatFloat32, sampleRate: Double(soundRate), channels: 1, interleaved: false),
      let single = AVAudioFormat(
        commonFormat: .pcmFormatFloat32, sampleRate: format.sampleRate, channels: 1, interleaved: false),
      let converter = AVAudioConverter(from: format.commonFormat == .pcmFormatFloat32 ? single : format, to: target)
    else { return nil }
    converter.downmix = true
    self.single = single
    self.converter = converter
    self.target = target
  }

  func convert(_ buffer: AVAudioPCMBuffer) -> [Float] {
    guard buffer.frameLength > 0, let buffer = mixed(buffer) else { return [] }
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

  private func mixed(_ buffer: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
    guard let channels = buffer.floatChannelData else { return buffer }
    let (count, frames) = (Int(buffer.format.channelCount), Int(buffer.frameLength))
    guard let result = AVAudioPCMBuffer(pcmFormat: single, frameCapacity: buffer.frameLength), let target = result.floatChannelData?[0]
    else { return nil }
    result.frameLength = buffer.frameLength
    let isMixed = buffer.format.isInterleaved
    let all = (0..<count).map { channel in
      isMixed
        ? stride(from: channel, to: frames * count, by: count).map { channels[0][$0] }
        : Array(UnsafeBufferPointer(start: channels[channel], count: frames))
    }
    for (index, sample) in Mixing.one(of: all).enumerated() { target[index] = sample }
    return result
  }
}
