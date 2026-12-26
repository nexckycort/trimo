import AVFoundation
import ExpoModulesCore

struct VideoShot: Record {
  @Field var timeUs: Double = 0
  @Field var left: Double = 0
  @Field var top: Double = 0
  @Field var right: Double = 0
  @Field var bottom: Double = 0
  @Field var maxSize: Int = 0
  @Field var outputUri: String = ""

  var cropWidth: Double { 1 - left - right }
  var cropHeight: Double { 1 - top - bottom }
}

enum ShotExtractor {
  private static let frameTolerance = CMTime(value: 1, timescale: 60)

  static func extract(uri: String, shots: [VideoShot]) async throws {
    let missing = shots
      .filter { !FileManager.default.fileExists(atPath: resolveMediaURL($0.outputUri).path) }
      .sorted { $0.timeUs < $1.timeUs }
    guard let first = missing.first else { return }
    try FileManager.default.createDirectory(
      at: resolveMediaURL(first.outputUri).deletingLastPathComponent(), withIntermediateDirectories: true
    )
    let url = await openMediaURL(uri)
    if ThumbnailGenerator.isImage(url) {
      for shot in missing {
        let side = Int(Double(shot.maxSize) / min(shot.cropWidth, shot.cropHeight))
        try write(ThumbnailGenerator.downscaledImage(at: url, maxPixelSize: side), of: shot)
      }
      return
    }
    let asset = AVURLAsset(url: url, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
    let generator = AVAssetImageGenerator(asset: asset)
    generator.appliesPreferredTrackTransform = true
    generator.requestedTimeToleranceBefore = frameTolerance
    generator.requestedTimeToleranceAfter = frameTolerance
    let lastFrameUs = try await max(0, asset.load(.duration).microseconds - 1_000_000 / 30)
    for shot in missing {
      try Task.checkCancellation()
      generator.maximumSize = CGSize(width: Double(shot.maxSize) / shot.cropWidth, height: Double(shot.maxSize) / shot.cropHeight)
      let (image, _) = try await generator.image(at: cmTime(us: min(max(shot.timeUs, 0), lastFrameUs)))
      try write(image, of: shot)
    }
  }

  private static func write(_ image: CGImage, of shot: VideoShot) throws {
    let width = Double(image.width)
    let height = Double(image.height)
    let crop = CGRect(
      x: (width * shot.left).rounded(),
      y: (height * shot.top).rounded(),
      width: max(1, (width * shot.cropWidth).rounded()),
      height: max(1, (height * shot.cropHeight).rounded())
    )
    try ThumbnailGenerator.writeJPEG(image.cropping(to: crop) ?? image, to: resolveMediaURL(shot.outputUri))
  }
}
