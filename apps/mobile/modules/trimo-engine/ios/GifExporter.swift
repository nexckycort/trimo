import AVFoundation
import ImageIO
import Photos
import UniformTypeIdentifiers

enum GifExporter {
  static func run(
    composition: AVComposition,
    videoComposition: AVVideoComposition,
    options: ExportOptions,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> [String: String] {
    guard !options.gifDelays.isEmpty else { throw TimelineExportError.empty }
    let output = try TimelineExporter.outputURL(fileExtension: "gif")
    onProgress(0)
    do {
      try await write(composition, videoComposition: videoComposition, options: options, to: output, onProgress: onProgress)
      try Task.checkCancellation()
      let identifier = try await saveToPhotos(output)
      onProgress(1)
      return ["uri": "ph://\(identifier)", "fileUri": output.absoluteString]
    } catch {
      try? FileManager.default.removeItem(at: output)
      throw error
    }
  }

  private static func write(
    _ composition: AVComposition,
    videoComposition: AVVideoComposition,
    options: ExportOptions,
    to destination: URL,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws {
    let delays = options.gifDelays
    guard let target = CGImageDestinationCreateWithURL(destination as CFURL, UTType.gif.identifier as CFString, delays.count, nil) else {
      throw TimelineExportError.cannotSave
    }
    CGImageDestinationSetProperties(target, [
      kCGImagePropertyGIFDictionary as String: [kCGImagePropertyGIFLoopCount as String: 0],
    ] as CFDictionary)

    let generator = AVAssetImageGenerator(asset: composition)
    generator.videoComposition = videoComposition
    generator.requestedTimeToleranceBefore = .zero
    generator.requestedTimeToleranceAfter = .zero
    generator.maximumSize = videoComposition.renderSize
    let fps = Double(max(options.fps, 1))
    let lastSeconds = max(composition.duration.seconds - 0.5 / fps, 0)

    try await withTaskCancellationHandler {
      for (index, delay) in delays.enumerated() {
        try Task.checkCancellation()
        let time = CMTime(seconds: min(Double(index) / fps, lastSeconds), preferredTimescale: 600)
        let (image, _) = try await generator.image(at: time)
        CGImageDestinationAddImage(target, image, [
          kCGImagePropertyGIFDictionary as String: [
            kCGImagePropertyGIFDelayTime as String: Double(delay) / 100,
            kCGImagePropertyGIFUnclampedDelayTime as String: Double(delay) / 100,
          ],
        ] as CFDictionary)
        onProgress(Double(index + 1) / Double(delays.count))
      }
    } onCancel: {
      generator.cancelAllCGImageGeneration()
    }
    guard CGImageDestinationFinalize(target) else { throw TimelineExportError.cannotSave }
  }

  private static func saveToPhotos(_ file: URL) async throws -> String {
    let placeholder = PlaceholderIdentifier()
    try await PHPhotoLibrary.shared().performChanges {
      let request = PHAssetCreationRequest.forAsset()
      let resource = PHAssetResourceCreationOptions()
      resource.uniformTypeIdentifier = UTType.gif.identifier
      request.addResource(with: .photo, fileURL: file, options: resource)
      placeholder.value = request.placeholderForCreatedAsset?.localIdentifier
    }
    guard let identifier = placeholder.value else { throw TimelineExportError.cannotSave }
    return identifier
  }
}
