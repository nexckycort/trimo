import AVFoundation

enum AudioEnergyError: Error {
  case readFailed
}

enum AudioEnergy {
  private static let windowsPerSecond = 100.0

  static func measure(uri: String, startUs: Double, endUs: Double) async throws -> [String: Any] {
    let asset = await AVURLAsset(url: openMediaURL(uri), options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
    guard let track = try await asset.loadTracks(withMediaType: .audio).first else {
      return ["hasAudio": false, "windowUs": 10_000.0, "energies": [Double]()]
    }
    return try await withCheckedThrowingContinuation { continuation in
      DispatchQueue.global(qos: .utility).async {
        continuation.resume(with: Result {
          try read(asset: asset, track: track, startUs: startUs, endUs: endUs)
        })
      }
    }
  }

  private static func read(
    asset: AVAsset,
    track: AVAssetTrack,
    startUs: Double,
    endUs: Double
  ) throws -> [String: Any] {
    var energies: [Double] = []
    var windowFrames = 0
    var windowEnergy = 0.0
    var channelCount = 1
    var sampleRate = 0.0

    func closeWindow() {
      energies.append(windowEnergy / Double(windowFrames * channelCount))
      windowEnergy = 0
      windowFrames = 0
    }

    try PCM16Reader.read(
      asset: asset,
      track: track,
      range: CMTimeRange(start: cmTime(us: startUs), end: cmTime(us: endUs)),
      failure: AudioEnergyError.readFailed
    ) { samples, count, channels, rate, _ in
      channelCount = channels
      sampleRate = rate
      let target = max(Int(sampleRate / windowsPerSecond), 1)
      for frame in 0..<(count / channelCount) {
        for channel in 0..<channelCount {
          let value = Double(samples[frame * channelCount + channel]) / 32768
          windowEnergy += value * value
        }
        windowFrames += 1
        if windowFrames >= target { closeWindow() }
      }
    }
    if windowFrames > 0 { closeWindow() }
    let windowFramesPerSecond = max(Int(sampleRate / windowsPerSecond), 1)
    return [
      "hasAudio": true,
      "windowUs": sampleRate > 0 ? Double(windowFramesPerSecond) * 1_000_000 / sampleRate : 10_000.0,
      "energies": energies,
    ]
  }
}
