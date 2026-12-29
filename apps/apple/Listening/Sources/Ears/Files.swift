@preconcurrency import AVFoundation
import Hearing

/// Reads the sound of whatever the system can play: voice memos, recordings of other programs, also videos of a meeting.
public enum SoundFiles {
  /// Piece by piece: hours of sound are more than a phone gives an app.
  @Sendable public static func read(_ file: URL, to sound: URL) async throws -> Double {
    let target = try SoundFile(sound)
    do {
      // Some files only point to others, on this device or elsewhere. Nobody asked for those.
      let asset = AVURLAsset(
        url: file, options: [AVURLAssetReferenceRestrictionsKey: AVAssetReferenceRestrictions.forbidAll.rawValue])
      let tracks = (try? await asset.loadTracks(withMediaType: .audio)) ?? []
      // Some kinds of files are known only to one of the two.
      if tracks.isEmpty { try readPlain(file, target) } else { try readTracks(tracks, of: asset, target) }
      try target.close()
      return target.seconds
    } catch {
      try? target.close()
      throw error
    }
  }

  /// All of them mixed: some programs put the microphone and the others into tracks of their own.
  private static func readTracks(_ tracks: [AVAssetTrack], of asset: AVAsset, _ target: SoundFile) throws {
    let reader = try AVAssetReader(asset: asset)
    let output = AVAssetReaderAudioMixOutput(
      audioTracks: tracks,
      audioSettings: [
        AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: soundRate, AVNumberOfChannelsKey: 1, AVLinearPCMBitDepthKey: 32,
        AVLinearPCMIsFloatKey: true, AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsNonInterleaved: false,
      ])
    guard reader.canAdd(output) else { throw Problem.unreadable }
    reader.add(output)
    guard reader.startReading() else { throw reader.error ?? Problem.unreadable }
    while let sample = output.copyNextSampleBuffer() {
      try Task.checkCancellation()
      guard let block = CMSampleBufferGetDataBuffer(sample) else { continue }
      var samples = [Float](repeating: 0, count: CMBlockBufferGetDataLength(block) / MemoryLayout<Float>.size)
      let status = samples.withUnsafeMutableBytes {
        CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: $0.count, destination: $0.baseAddress!)
      }
      guard status == kCMBlockBufferNoErr else { throw Problem.unreadable }
      try target.write(samples)
    }
    // A file that is broken at its end is still worth what came before.
    if reader.status == .failed, target.seconds < 1 { throw reader.error ?? Problem.unreadable }
  }

  private static func readPlain(_ file: URL, _ target: SoundFile) throws {
    let source = try AVAudioFile(forReading: file)
    guard let resampler = Resampler(from: source.processingFormat),
      let buffer = AVAudioPCMBuffer(pcmFormat: source.processingFormat, frameCapacity: AVAudioFrameCount(source.processingFormat.sampleRate))
    else { throw Problem.unreadable }
    while source.framePosition < source.length {
      try Task.checkCancellation()
      try source.read(into: buffer)
      if buffer.frameLength == 0 { break }
      try target.write(resampler.convert(buffer))
    }
  }
}
