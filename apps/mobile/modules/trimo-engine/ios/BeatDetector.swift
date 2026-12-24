import AVFoundation

enum BeatDetectorError: Error {
  case noAudioTrack
  case readFailed
}

enum BeatDetector {
  static func detect(
    uri: String,
    startUs: Double,
    endUs: Double,
    progress: @escaping (Double) -> Void
  ) async throws -> [Double] {
    let asset = await AVURLAsset(url: openMediaURL(uri), options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
    guard let track = try await asset.loadTracks(withMediaType: .audio).first else {
      throw BeatDetectorError.noAudioTrack
    }
    return try await withCheckedThrowingContinuation { continuation in
      DispatchQueue.global(qos: .utility).async {
        continuation.resume(with: Result {
          try read(asset: asset, track: track, startUs: startUs, endUs: endUs, progress: progress)
        })
      }
    }
  }

  private static func read(
    asset: AVAsset,
    track: AVAssetTrack,
    startUs: Double,
    endUs: Double,
    progress: (Double) -> Void
  ) throws -> [Double] {
    let reader = try AVAssetReader(asset: asset)
    reader.timeRange = CMTimeRange(start: cmTime(us: startUs), end: cmTime(us: endUs))
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
      AVFormatIDKey: kAudioFormatLinearPCM,
      AVLinearPCMBitDepthKey: 16,
      AVLinearPCMIsFloatKey: false,
      AVLinearPCMIsBigEndianKey: false,
      AVLinearPCMIsNonInterleaved: false,
    ])
    output.alwaysCopiesSampleData = false
    guard reader.canAdd(output) else { throw BeatDetectorError.readFailed }
    reader.add(output)
    guard reader.startReading() else { throw reader.error ?? BeatDetectorError.readFailed }

    var detector = OnsetDetector()
    var samples: [Int16] = []
    var reported = 0.0
    let spanUs = max(endUs - startUs, 1)

    while let buffer = output.copyNextSampleBuffer() {
      guard
        let block = CMSampleBufferGetDataBuffer(buffer),
        let format = CMSampleBufferGetFormatDescription(buffer),
        let description = CMAudioFormatDescriptionGetStreamBasicDescription(format)?.pointee
      else { continue }
      let channels = max(Int(description.mChannelsPerFrame), 1)
      let sampleRate = description.mSampleRate
      let length = CMBlockBufferGetDataLength(block)
      let count = length / MemoryLayout<Int16>.size
      if samples.count < count {
        samples = [Int16](repeating: 0, count: count)
      }
      let status = samples.withUnsafeMutableBytes { bytes in
        CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: length, destination: bytes.baseAddress!)
      }
      guard status == kCMBlockBufferNoErr else { continue }
      let bufferUs = CMSampleBufferGetPresentationTimeStamp(buffer).microseconds
      for frame in 0..<(count / channels) {
        var sum: Float = 0
        for channel in 0..<channels {
          sum += Float(samples[frame * channels + channel]) / 32768
        }
        detector.add(sum / Float(channels), timeUs: bufferUs + Double(frame) * 1_000_000 / sampleRate, sampleRate: sampleRate)
      }
      let done = min(max((bufferUs - startUs) / spanUs, 0), 1)
      if done - reported >= 0.02 {
        reported = done
        progress(done)
      }
    }
    guard reader.status == .completed else { throw reader.error ?? BeatDetectorError.readFailed }
    return detector.beatsUs
  }
}

struct OnsetDetector {
  private static let windowsPerSecond = 50.0
  private static let historyWindows = 50
  private static let sensitivity = 1.5
  private static let minEnergy = 2e-4
  private static let minGapUs = 300_000.0

  private var history = [Double](repeating: 0, count: OnsetDetector.historyWindows)
  private var filled = 0
  private var cursor = 0
  private var windowFrames = 0
  private var windowEnergy = 0.0
  private var windowStartUs = 0.0
  private var lastBeatUs = -Double.greatestFiniteMagnitude
  private(set) var beatsUs: [Double] = []

  mutating func add(_ sample: Float, timeUs: Double, sampleRate: Double) {
    if windowFrames == 0 {
      windowStartUs = timeUs
    }
    windowEnergy += Double(sample * sample)
    windowFrames += 1
    guard Double(windowFrames) >= sampleRate / Self.windowsPerSecond else { return }
    let energy = windowEnergy / Double(windowFrames)
    windowFrames = 0
    windowEnergy = 0
    let average = history.reduce(0, +) / Double(max(filled, 1))
    if filled >= Self.historyWindows / 2,
       energy > Self.minEnergy,
       energy > average * Self.sensitivity,
       windowStartUs - lastBeatUs >= Self.minGapUs {
      lastBeatUs = windowStartUs
      beatsUs.append(windowStartUs)
    }
    history[cursor] = energy
    cursor = (cursor + 1) % Self.historyWindows
    filled = min(filled + 1, Self.historyWindows)
  }
}
