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
    guard reader.canAdd(output) else { throw AudioEnergyError.readFailed }
    reader.add(output)
    guard reader.startReading() else { throw reader.error ?? AudioEnergyError.readFailed }

    var energies: [Double] = []
    var samples: [Int16] = []
    var windowFrames = 0
    var windowEnergy = 0.0
    var channelCount = 1
    var sampleRate = 0.0

    func closeWindow() {
      energies.append(windowEnergy / Double(windowFrames * channelCount))
      windowEnergy = 0
      windowFrames = 0
    }

    while let buffer = output.copyNextSampleBuffer() {
      guard
        let block = CMSampleBufferGetDataBuffer(buffer),
        let format = CMSampleBufferGetFormatDescription(buffer),
        let description = CMAudioFormatDescriptionGetStreamBasicDescription(format)?.pointee
      else { continue }
      channelCount = max(Int(description.mChannelsPerFrame), 1)
      sampleRate = description.mSampleRate
      let length = CMBlockBufferGetDataLength(block)
      let count = length / MemoryLayout<Int16>.size
      if samples.count < count {
        samples = [Int16](repeating: 0, count: count)
      }
      let status = samples.withUnsafeMutableBytes { bytes in
        CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: length, destination: bytes.baseAddress!)
      }
      guard status == kCMBlockBufferNoErr else { continue }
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
    guard reader.status == .completed else { throw reader.error ?? AudioEnergyError.readFailed }
    if windowFrames > 0 { closeWindow() }
    let windowFramesPerSecond = max(Int(sampleRate / windowsPerSecond), 1)
    return [
      "hasAudio": true,
      "windowUs": sampleRate > 0 ? Double(windowFramesPerSecond) * 1_000_000 / sampleRate : 10_000.0,
      "energies": energies,
    ]
  }
}
