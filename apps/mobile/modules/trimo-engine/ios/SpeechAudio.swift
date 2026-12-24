import AVFoundation

let speechSampleRate = 16_000.0

struct SpeechChunk {
  let samples: [Float]
  let startSample: Int

  var startUs: Double { Double(startSample) * 1_000_000 / speechSampleRate }
  var durationUs: Double { Double(samples.count) * 1_000_000 / speechSampleRate }

  var isSilent: Bool {
    guard !samples.isEmpty else { return true }
    let energy = samples.reduce(0) { $0 + $1 * $1 } / Float(samples.count)
    return energy < SpeechAudio.silenceEnergy
  }

  func pcmBuffer() -> AVAudioPCMBuffer? {
    guard
      let format = AVAudioFormat(standardFormatWithSampleRate: speechSampleRate, channels: 1),
      let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count)),
      let channel = buffer.floatChannelData?[0]
    else { return nil }
    buffer.frameLength = AVAudioFrameCount(samples.count)
    samples.withUnsafeBufferPointer { source in
      guard let base = source.baseAddress else { return }
      channel.update(from: base, count: samples.count)
    }
    return buffer
  }
}

struct SpeechChunker {
  let maxSamples: Int
  let minSamples: Int
  private var buffer: [Float] = []
  private var startSample = 0

  init(maxSeconds: Double) {
    maxSamples = Int(maxSeconds * speechSampleRate)
    minSamples = maxSamples * 2 / 5
  }

  mutating func push(_ samples: [Float]) -> [SpeechChunk] {
    buffer.append(contentsOf: samples)
    var chunks: [SpeechChunk] = []
    while buffer.count >= maxSamples {
      chunks.append(emit(quietestCut()))
    }
    return chunks
  }

  mutating func finish() -> SpeechChunk? {
    buffer.isEmpty ? nil : emit(buffer.count)
  }

  private mutating func emit(_ count: Int) -> SpeechChunk {
    let chunk = SpeechChunk(samples: Array(buffer[0..<count]), startSample: startSample)
    buffer.removeFirst(count)
    startSample += count
    return chunk
  }

  private func quietestCut() -> Int {
    let window = Int(speechSampleRate) / 50
    var best = maxSamples
    var bestEnergy = Float.greatestFiniteMagnitude
    var start = minSamples
    while start + window <= maxSamples {
      var energy: Float = 0
      for index in start..<(start + window) { energy += abs(buffer[index]) }
      if energy < bestEnergy {
        bestEnergy = energy
        best = start + window / 2
      }
      start += window
    }
    return best
  }
}

enum SpeechAudio {
  static let silenceEnergy: Float = (40.0 / 32768.0) * (40.0 / 32768.0)

  static func read(
    uri: String,
    inUs: Double,
    outUs: Double,
    maxChunkSeconds: Double,
    onChunk: (SpeechChunk) async throws -> Void
  ) async throws {
    let asset = await AVURLAsset(url: openMediaURL(uri))
    guard let track = try await asset.loadTracks(withMediaType: .audio).first else { return }
    let reader = try AVAssetReader(asset: asset)
    reader.timeRange = CMTimeRange(start: cmTime(us: inUs), end: cmTime(us: outUs))
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
      AVFormatIDKey: kAudioFormatLinearPCM,
      AVSampleRateKey: speechSampleRate,
      AVNumberOfChannelsKey: 1,
      AVLinearPCMBitDepthKey: 32,
      AVLinearPCMIsFloatKey: true,
      AVLinearPCMIsBigEndianKey: false,
      AVLinearPCMIsNonInterleaved: false,
    ])
    output.alwaysCopiesSampleData = false
    reader.add(output)
    guard reader.startReading() else { throw reader.error ?? CaptionError.failed }
    defer { reader.cancelReading() }

    var chunker = SpeechChunker(maxSeconds: maxChunkSeconds)
    while let sample = output.copyNextSampleBuffer() {
      try Task.checkCancellation()
      guard let block = CMSampleBufferGetDataBuffer(sample) else { continue }
      let length = CMBlockBufferGetDataLength(block)
      var samples = [Float](repeating: 0, count: length / MemoryLayout<Float>.size)
      let status = samples.withUnsafeMutableBytes { bytes in
        CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: bytes.count, destination: bytes.baseAddress!)
      }
      guard status == kCMBlockBufferNoErr else { throw CaptionError.failed }
      for chunk in chunker.push(samples) { try await onChunk(chunk) }
    }
    if reader.status == .failed { throw reader.error ?? CaptionError.failed }
    if let chunk = chunker.finish() { try await onChunk(chunk) }
  }
}

enum CaptionError: Error {
  case busy
  case unavailable
  case language
  case permission
  case failed
}
