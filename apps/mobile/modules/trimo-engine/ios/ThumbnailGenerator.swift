import AVFoundation
import CryptoKit
import ImageIO
import UniformTypeIdentifiers

enum ThumbnailError: Error {
  case unreadableImage
  case encodingFailed
}

enum ThumbnailGenerator {
  private static let jpegQuality = 0.8
  private static let frameTolerance = CMTime(value: 1, timescale: 60)

  static func generate(uri: String, timesUs: [Double], maxSize: Int) async throws -> [String] {
    let url = await openMediaURL(uri)
    let size = max(maxSize, 16)
    let directory = try cacheDirectory()
    let key = cacheKey(for: uri)

    if isImage(url) {
      let target = directory.appendingPathComponent("\(key)-still-\(size).jpg")
      if !FileManager.default.fileExists(atPath: target.path) {
        try writeJPEG(downscaledImage(at: url, maxPixelSize: size), to: target)
      }
      return Array(repeating: target.absoluteString, count: timesUs.count)
    }

    let asset = AVURLAsset(url: url, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
    let generator = AVAssetImageGenerator(asset: asset)
    generator.appliesPreferredTrackTransform = true
    generator.maximumSize = CGSize(width: size, height: size)
    let stepUs = zip(timesUs, timesUs.dropFirst()).map { abs($1 - $0) }.min() ?? 0
    let tolerance = max(frameTolerance, cmTime(us: stepUs / 2))
    generator.requestedTimeToleranceBefore = tolerance
    generator.requestedTimeToleranceAfter = tolerance

    var lastFrameUs: Double?
    var results: [String] = []
    results.reserveCapacity(timesUs.count)

    for timeUs in timesUs {
      try Task.checkCancellation()
      let target = directory.appendingPathComponent("\(key)-\(Int64(timeUs.rounded()))-\(size).jpg")
      if !FileManager.default.fileExists(atPath: target.path) {
        if lastFrameUs == nil {
          let durationUs = try await asset.load(.duration).microseconds
          lastFrameUs = max(0, durationUs - 1_000_000 / 30)
        }
        let clampedUs = min(max(timeUs, 0), lastFrameUs ?? 0)
        let (image, _) = try await generator.image(at: cmTime(us: clampedUs))
        try writeJPEG(image, to: target)
      }
      results.append(target.absoluteString)
    }
    return results
  }

  static func frame(uri: String, timeUs: Double, maxSize: Int, to target: URL) async throws {
    let url = await openMediaURL(uri)
    let size = max(maxSize, 16)
    try FileManager.default.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
    if isImage(url) {
      try writeJPEG(downscaledImage(at: url, maxPixelSize: size), to: target)
      return
    }
    let asset = AVURLAsset(url: url, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
    let generator = AVAssetImageGenerator(asset: asset)
    generator.appliesPreferredTrackTransform = true
    generator.maximumSize = CGSize(width: size, height: size)
    generator.requestedTimeToleranceBefore = .zero
    generator.requestedTimeToleranceAfter = .zero
    let lastFrameUs = try await max(0, asset.load(.duration).microseconds - 1_000_000 / 30)
    let (image, _) = try await generator.image(at: cmTime(us: min(max(timeUs, 0), lastFrameUs)))
    try writeJPEG(image, to: target)
  }

  private static func isImage(_ url: URL) -> Bool {
    guard let type = UTType(filenameExtension: url.pathExtension.lowercased()) else {
      return false
    }
    return type.conforms(to: .image)
  }

  private static func cacheDirectory() throws -> URL {
    let caches = try FileManager.default.url(
      for: .cachesDirectory, in: .userDomainMask, appropriateFor: nil, create: true
    )
    let directory = caches.appendingPathComponent("TrimoThumbnails", isDirectory: true)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    return directory
  }

  private static func cacheKey(for uri: String) -> String {
    SHA256.hash(data: Data(uri.utf8))
      .prefix(16)
      .map { String(format: "%02x", $0) }
      .joined()
  }

  private static func downscaledImage(at url: URL, maxPixelSize: Int) throws -> CGImage {
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceShouldCacheImmediately: true,
      kCGImageSourceThumbnailMaxPixelSize: maxPixelSize,
    ]
    guard
      let source = CGImageSourceCreateWithURL(url as CFURL, nil),
      let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
    else {
      throw ThumbnailError.unreadableImage
    }
    return image
  }

  // Encoded to a temp file first so a partially written JPEG never becomes a cache hit.
  private static func writeJPEG(_ image: CGImage, to target: URL) throws {
    let temporary = target.deletingLastPathComponent()
      .appendingPathComponent(".\(UUID().uuidString).jpg")
    guard let destination = CGImageDestinationCreateWithURL(
      temporary as CFURL, UTType.jpeg.identifier as CFString, 1, nil
    ) else {
      throw ThumbnailError.encodingFailed
    }
    let properties = [kCGImageDestinationLossyCompressionQuality: jpegQuality] as CFDictionary
    CGImageDestinationAddImage(destination, image, properties)
    guard CGImageDestinationFinalize(destination) else {
      try? FileManager.default.removeItem(at: temporary)
      throw ThumbnailError.encodingFailed
    }
    do {
      if FileManager.default.fileExists(atPath: target.path) {
        try FileManager.default.removeItem(at: target)
      }
      try FileManager.default.moveItem(at: temporary, to: target)
    } catch {
      try? FileManager.default.removeItem(at: temporary)
      if !FileManager.default.fileExists(atPath: target.path) {
        throw error
      }
    }
  }
}
