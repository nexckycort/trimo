import AVFoundation

enum VideoProbe {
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
