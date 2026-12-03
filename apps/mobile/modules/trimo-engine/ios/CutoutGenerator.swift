import AVFoundation
import CoreImage
import ImageIO
import Vision

enum CutoutError: Error {
  case invalidKey
  case busy
  case noVideoTrack
  case emptyRange
  case cannotRead
  case cannotWrite
  case noPerson
  case unsupported
}

struct CutoutMatteFile: Sendable {
  let uri: String
  let width: Int
  let height: Int

  var dictionary: [String: Any] { ["uri": uri, "width": width, "height": height] }
}

@MainActor
final class CutoutGenerator {
  private var task: Task<CutoutMatteFile, Error>?

  func create(
    uri: String,
    kind: String,
    inUs: Double,
    outUs: Double,
    key: String,
    outputUri: String,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> [String: Any] {
    guard task == nil else { throw CutoutError.busy }
    let task = Task.detached(priority: .utility) {
      try await Self.run(uri: uri, isImage: kind == "image", inUs: inUs, outUs: outUs, key: key, outputUri: outputUri, onProgress: onProgress)
    }
    self.task = task
    defer { self.task = nil }
    return try await task.value.dictionary
  }

  func cancel() {
    task?.cancel()
  }

  private nonisolated static func run(
    uri: String,
    isImage: Bool,
    inUs: Double,
    outUs: Double,
    key: String,
    outputUri: String,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> CutoutMatteFile {
    guard ProxyGenerator.isSafeFileName(key) else { throw CutoutError.invalidKey }
    let target = resolveMediaURL(outputUri)
    if ProxyGenerator.fileSize(target) > 0 {
      let size = try await existingSize(target, isImage: isImage)
      return CutoutMatteFile(uri: outputUri, width: Int(size.width), height: Int(size.height))
    }
    let directory = target.deletingLastPathComponent()
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    let temporary = directory.appendingPathComponent(".\(key)-\(UUID().uuidString).\(target.pathExtension)")
    do {
      let size: CGSize
      if isImage {
        size = try MatteSegmenter.photo(resolveMediaURL(uri), to: temporary)
      } else {
        size = try await MatteSegmenter.video(
          resolveMediaURL(uri),
          range: CMTimeRange(start: cmTime(us: inUs), end: cmTime(us: outUs)),
          to: temporary,
          onProgress: onProgress
        )
      }
      if FileManager.default.fileExists(atPath: target.path) {
        try FileManager.default.removeItem(at: target)
      }
      try FileManager.default.moveItem(at: temporary, to: target)
      onProgress(1)
      return CutoutMatteFile(uri: outputUri, width: Int(size.width), height: Int(size.height))
    } catch {
      try? FileManager.default.removeItem(at: temporary)
      throw error
    }
  }

  private nonisolated static func existingSize(_ url: URL, isImage: Bool) async throws -> CGSize {
    if isImage {
      return OverlayMatte.still(at: url)?.extent.size ?? .zero
    }
    guard let track = try await AVURLAsset(url: url).loadTracks(withMediaType: .video).first else {
      throw CutoutError.noVideoTrack
    }
    return try await track.load(.naturalSize)
  }
}

enum MatteSegmenter {
  private static let maxLongSide: CGFloat = 360
  private static let maxPhotoSide: CGFloat = 720
  private static let keyFrameInterval = 8
  private static let bitRate = 800_000
  private static let minCoverage = 0.01
  private static let backpressure: UInt64 = 5_000_000
  private static let context = CIContext(options: [.workingColorSpace: NSNull(), .outputColorSpace: NSNull(), .cacheIntermediates: false])

  static func video(
    _ source: URL,
    range requested: CMTimeRange,
    to destination: URL,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> CGSize {
    let asset = AVURLAsset(url: source, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
    guard let track = try await asset.loadTracks(withMediaType: .video).first else { throw CutoutError.noVideoTrack }
    let (naturalSize, preferredTransform, frameRate) = try await track.load(.naturalSize, .preferredTransform, .nominalFrameRate)
    let range = try await requested.intersection(track.load(.timeRange))
    guard range.duration > .zero else { throw CutoutError.emptyRange }

    let (upright, orientedSize) = uprightTransform(naturalSize: naturalSize, preferredTransform: preferredTransform)
    let scale = min(1, maxLongSide / max(orientedSize.width, orientedSize.height, 1))
    let size = CGSize(width: evenDimension(orientedSize.width * scale), height: evenDimension(orientedSize.height * scale))
    let readSize = CGSize(width: evenDimension(naturalSize.width * scale), height: evenDimension(naturalSize.height * scale))

    let reader = try AVAssetReader(asset: asset)
    reader.timeRange = range
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarFullRange,
      kCVPixelBufferWidthKey as String: Int(readSize.width),
      kCVPixelBufferHeightKey as String: Int(readSize.height),
    ])
    output.alwaysCopiesSampleData = false
    guard reader.canAdd(output) else { throw CutoutError.cannotRead }
    reader.add(output)

    let writer = try AVAssetWriter(outputURL: destination, fileType: .mp4)
    let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: Int(size.width),
      AVVideoHeightKey: Int(size.height),
      AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: bitRate,
        AVVideoMaxKeyFrameIntervalKey: keyFrameInterval,
        AVVideoAllowFrameReorderingKey: false,
        AVVideoExpectedSourceFrameRateKey: frameRate > 0 ? frameRate : 30,
      ],
    ])
    input.expectsMediaDataInRealTime = false
    let bgra: [String: Any] = [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
      kCVPixelBufferWidthKey as String: Int(size.width),
      kCVPixelBufferHeightKey as String: Int(size.height),
      kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any](),
    ]
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: bgra)
    guard writer.canAdd(input) else { throw CutoutError.cannotWrite }
    writer.add(input)
    var framePool: CVPixelBufferPool?
    CVPixelBufferPoolCreate(nil, nil, bgra as CFDictionary, &framePool)
    guard let framePool else { throw CutoutError.cannotWrite }

    guard reader.startReading() else { throw reader.error ?? CutoutError.cannotRead }
    guard writer.startWriting() else { throw writer.error ?? CutoutError.cannotWrite }
    writer.startSession(atSourceTime: .zero)

    let request = personRequest()
    let bounds = CGRect(origin: .zero, size: size)
    let fit = CGAffineTransform(scaleX: scale, y: scale)
    var maxCoverage = 0.0
    var reported = 0.0
    do {
      while let sample = output.copyNextSampleBuffer() {
        try Task.checkCancellation()
        let time = CMSampleBufferGetPresentationTimeStamp(sample)
        guard time >= range.start, time < range.end, let buffer = CMSampleBufferGetImageBuffer(sample) else { continue }
        let frame = try pooled(framePool)
        let readScale = CGAffineTransform(scaleX: naturalSize.width / readSize.width, y: naturalSize.height / readSize.height)
        context.render(
          CIImage(cvPixelBuffer: buffer).transformed(by: readScale.concatenating(upright).concatenating(fit)),
          to: frame,
          bounds: bounds,
          colorSpace: nil
        )
        let (mask, coverage) = try segment(VNImageRequestHandler(cvPixelBuffer: frame, orientation: .up), request: request)
        maxCoverage = max(maxCoverage, coverage)
        guard let pool = adaptor.pixelBufferPool else { throw writer.error ?? CutoutError.cannotWrite }
        let matte = try pooled(pool)
        context.render(fitted(mask, to: size), to: matte, bounds: bounds, colorSpace: nil)
        while !input.isReadyForMoreMediaData {
          guard writer.status == .writing else { throw writer.error ?? CutoutError.cannotWrite }
          try await Task.sleep(nanoseconds: backpressure)
        }
        guard adaptor.append(matte, withPresentationTime: time - range.start) else {
          throw writer.error ?? CutoutError.cannotWrite
        }
        let progress = 0.99 * (time - range.start).seconds / range.duration.seconds
        if progress - reported >= 0.01 {
          reported = progress
          onProgress(progress)
        }
      }
      if reader.status == .failed { throw reader.error ?? CutoutError.cannotRead }
      if maxCoverage < minCoverage { throw CutoutError.noPerson }
    } catch {
      reader.cancelReading()
      writer.cancelWriting()
      throw error
    }
    input.markAsFinished()
    await writer.finishWriting()
    guard writer.status == .completed else { throw writer.error ?? CutoutError.cannotWrite }
    return size
  }

  static func photo(_ source: URL, to destination: URL) throws -> CGSize {
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: maxPhotoSide,
    ]
    guard
      let imageSource = CGImageSourceCreateWithURL(source as CFURL, nil),
      let photo = CGImageSourceCreateThumbnailAtIndex(imageSource, 0, options as CFDictionary)
    else { throw CutoutError.cannotRead }
    let request = personRequest()
    request.qualityLevel = .accurate
    let (mask, coverage) = try segment(VNImageRequestHandler(cgImage: photo, orientation: .up), request: request)
    guard coverage >= minCoverage else { throw CutoutError.noPerson }
    let size = CGSize(width: photo.width, height: photo.height)
    let gray = CGColorSpaceCreateDeviceGray()
    do {
      try context.writePNGRepresentation(of: fitted(mask, to: size), to: destination, format: .L8, colorSpace: gray)
    } catch {
      throw CutoutError.cannotWrite
    }
    return size
  }

  private static func personRequest() -> VNGeneratePersonSegmentationRequest {
    let request = VNGeneratePersonSegmentationRequest()
    request.qualityLevel = .balanced
    request.outputPixelFormat = kCVPixelFormatType_OneComponent8
    return request
  }

  private static func segment(
    _ handler: VNImageRequestHandler,
    request: VNGeneratePersonSegmentationRequest
  ) throws -> (CIImage, Double) {
    do {
      try handler.perform([request])
    } catch {
      throw CutoutError.unsupported
    }
    guard let mask = request.results?.first?.pixelBuffer else { throw CutoutError.unsupported }
    return (CIImage(cvPixelBuffer: mask, options: [.colorSpace: NSNull()]), coverage(of: mask))
  }

  private static func coverage(of mask: CVPixelBuffer) -> Double {
    CVPixelBufferLockBaseAddress(mask, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(mask, .readOnly) }
    guard let base = CVPixelBufferGetBaseAddress(mask) else { return 0 }
    let width = CVPixelBufferGetWidth(mask)
    let height = CVPixelBufferGetHeight(mask)
    let stride = CVPixelBufferGetBytesPerRow(mask)
    let bytes = base.assumingMemoryBound(to: UInt8.self)
    var sum = 0
    for row in 0..<height {
      let line = bytes + row * stride
      for column in 0..<width {
        sum += Int(line[column])
      }
    }
    return width * height == 0 ? 0 : Double(sum) / Double(width * height * 255)
  }

  private static func fitted(_ mask: CIImage, to size: CGSize) -> CIImage {
    mask.transformed(by: CGAffineTransform(scaleX: size.width / mask.extent.width, y: size.height / mask.extent.height))
  }

  private static func pooled(_ pool: CVPixelBufferPool) throws -> CVPixelBuffer {
    var buffer: CVPixelBuffer?
    CVPixelBufferPoolCreatePixelBuffer(nil, pool, &buffer)
    guard let buffer else { throw CutoutError.cannotWrite }
    return buffer
  }
}
