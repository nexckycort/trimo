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
    var detector = OnsetDetector()
    var reported = 0.0
    let spanUs = max(endUs - startUs, 1)

    try PCM16Reader.read(
      asset: asset,
      track: track,
      range: CMTimeRange(start: cmTime(us: startUs), end: cmTime(us: endUs)),
      failure: BeatDetectorError.readFailed
    ) { samples, count, channels, sampleRate, bufferUs in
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
