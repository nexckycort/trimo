import AVFoundation

enum AudioLoudness {
  static let measureRate = 48_000
  static let channels = 2

  static func pcmSettings(rate: Int) -> [String: Any] {
    [
      AVFormatIDKey: kAudioFormatLinearPCM,
      AVSampleRateKey: rate,
      AVNumberOfChannelsKey: channels,
      AVLinearPCMBitDepthKey: 16,
      AVLinearPCMIsFloatKey: false,
      AVLinearPCMIsBigEndianKey: false,
      AVLinearPCMIsNonInterleaved: false,
    ]
  }

  static func measure(
    composition: AVComposition,
    audioMix: AVAudioMix?,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> LoudnessReading {
    let tracks = composition.tracks(withMediaType: .audio)
    guard !tracks.isEmpty else { return LoudnessReading(integratedLufs: nil, truePeakDbtp: nil) }
    let pass = try MeasurePass(composition: composition, tracks: tracks, audioMix: audioMix, onProgress: onProgress)
    return try await withTaskCancellationHandler {
      try await Task.detached(priority: .utility) { try pass.run() }.value
    } onCancel: {
      pass.cancel()
    }
  }
}

private final class MeasurePass: @unchecked Sendable {
  private let reader: AVAssetReader
  private let output: AVAssetReaderAudioMixOutput
  private let durationSeconds: Double
  private let onProgress: @Sendable (Double) -> Void

  init(
    composition: AVComposition,
    tracks: [AVAssetTrack],
    audioMix: AVAudioMix?,
    onProgress: @escaping @Sendable (Double) -> Void
  ) throws {
    reader = try AVAssetReader(asset: composition)
    output = AVAssetReaderAudioMixOutput(audioTracks: tracks, audioSettings: AudioLoudness.pcmSettings(rate: AudioLoudness.measureRate))
    output.alwaysCopiesSampleData = false
    output.audioMix = audioMix
    output.audioTimePitchAlgorithm = .spectral
    guard reader.canAdd(output) else { throw ProxyError.cannotRead }
    reader.add(output)
    durationSeconds = composition.duration.seconds
    self.onProgress = onProgress
  }

  func cancel() {
    reader.cancelReading()
  }

  func run() throws -> LoudnessReading {
    guard reader.startReading() else { throw reader.error ?? ProxyError.cannotRead }
    var meter = LoudnessMeter(channels: AudioLoudness.channels, rate: Double(AudioLoudness.measureRate))
    var floats: [Float] = []
    var lastReport = CACurrentMediaTime()
    while let buffer = output.copyNextSampleBuffer() {
      try append(buffer, to: &floats)
      floats.withUnsafeBufferPointer { meter.add($0) }
      let now = CACurrentMediaTime()
      if now - lastReport >= 0.1, durationSeconds > 0 {
        lastReport = now
        onProgress(min(max(CMSampleBufferGetPresentationTimeStamp(buffer).seconds / durationSeconds, 0), 1))
      }
    }
    guard reader.status == .completed else { throw reader.error ?? CancellationError() }
    return meter.finish()
  }

  private func append(_ buffer: CMSampleBuffer, to floats: inout [Float]) throws {
    guard let block = CMSampleBufferGetDataBuffer(buffer) else { throw ProxyError.cannotRead }
    let length = CMBlockBufferGetDataLength(block)
    var samples = [Int16](repeating: 0, count: length / MemoryLayout<Int16>.size)
    let status = samples.withUnsafeMutableBytes {
      CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: length, destination: $0.baseAddress!)
    }
    guard status == kCMBlockBufferNoErr else { throw ProxyError.cannotRead }
    floats = samples.map { Float($0) / 32_768 }
  }
}

final class SampleGain: @unchecked Sendable {
  private let gain: Float
  private(set) var failed = false

  init(decibels: Double) {
    gain = Float(pow(10, decibels / 20))
  }

  func apply(_ buffer: CMSampleBuffer) -> CMSampleBuffer? {
    guard let block = CMSampleBufferGetDataBuffer(buffer) else { return buffer }
    let length = CMBlockBufferGetDataLength(block)
    var samples = [Int16](repeating: 0, count: length / MemoryLayout<Int16>.size)
    let copied = samples.withUnsafeMutableBytes {
      CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: length, destination: $0.baseAddress!)
    }
    guard copied == kCMBlockBufferNoErr else { return fail() }
    samples = samples.map { Int16(max(-32_768, min(32_767, (Float($0) * gain).rounded()))) }
    let replaced = samples.withUnsafeBytes {
      CMBlockBufferReplaceDataBytes(with: $0.baseAddress!, blockBuffer: block, offsetIntoDestination: 0, dataLength: length)
    }
    return replaced == kCMBlockBufferNoErr ? buffer : fail()
  }

  private func fail() -> CMSampleBuffer? {
    failed = true
    return nil
  }
}
