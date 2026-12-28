import AVFoundation

enum VideoProbe {
  static func matchingTimestamps(source: String, proxy: String) async throws -> Bool {
    let original = try await sampleTimes(uri: source)
    let derived = try await sampleTimes(uri: proxy)
    guard !original.isEmpty, !derived.isEmpty else { return false }
    var index = 0
    for time in derived {
      while index < original.count, original[index] < time - 1_000 {
        index += 1
      }
      guard index < original.count, original[index] <= time + 1_000 else { return false }
      index += 1
    }
    return true
  }

  private static func sampleTimes(uri: String) async throws -> [Double] {
    let asset = await AVURLAsset(url: openMediaURL(uri), options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
    guard let track = try await asset.loadTracks(withMediaType: .video).first else {
      throw VideoProbeException(uri)
    }
    let reader = try AVAssetReader(asset: asset)
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: nil)
    output.alwaysCopiesSampleData = false
    guard reader.canAdd(output) else { throw VideoProbeException(uri) }
    reader.add(output)
    guard reader.startReading() else { throw reader.error ?? VideoProbeException(uri) }

    var times: [Double] = []
    while let sample = output.copyNextSampleBuffer() {
      if Task.isCancelled {
        reader.cancelReading()
        throw CancellationError()
      }
      let time = CMSampleBufferGetPresentationTimeStamp(sample)
      guard time.isNumeric else {
        reader.cancelReading()
        throw VideoProbeException(uri)
      }
      times.append(time.microseconds)
    }
    guard reader.status == .completed else { throw reader.error ?? VideoProbeException(uri) }
    return times.sorted()
  }

  static func probe(uri: String) async throws -> [String: Double] {
    let asset = await AVURLAsset(url: openMediaURL(uri), options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
    let duration = try await asset.load(.duration)
    guard let track = try await asset.loadTracks(withMediaType: .video).first else {
      throw VideoProbeException(uri)
    }
    let (size, transform) = try await track.load(.naturalSize, .preferredTransform)
    let displayed = CGRect(origin: .zero, size: size).applying(transform)
    return [
      "durationUs": duration.microseconds,
      "width": abs(displayed.width).rounded(),
      "height": abs(displayed.height).rounded(),
    ]
  }
}
