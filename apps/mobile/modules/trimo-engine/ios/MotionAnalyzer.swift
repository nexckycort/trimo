import AVFoundation
import CoreImage
import QuartzCore
import simd
import Vision

enum MotionError: Error {
  case busy
  case noVideoTrack
  case cannotRead
  case cannotRender
}

@MainActor
final class MotionAnalyzer {
  private var task: Task<Void, Error>?

  func analyze(uri: String, outputUri: String, onProgress: @escaping @Sendable (Double) -> Void) async throws -> String {
    guard task == nil else { throw MotionError.busy }
    let task = Task.detached(priority: .utility) {
      try await Self.run(uri: uri, outputUri: outputUri, onProgress: onProgress)
    }
    self.task = task
    defer { self.task = nil }
    try await task.value
    return outputUri
  }

  func cancel() {
    task?.cancel()
  }

  private nonisolated static func run(
    uri: String,
    outputUri: String,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws {
    let track = try await MotionEstimator.track(of: resolveMediaURL(uri), onProgress: onProgress)
    let data = try JSONEncoder().encode(track)
    let target = resolveMediaURL(outputUri)
    let directory = target.deletingLastPathComponent()
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    let temporary = directory.appendingPathComponent(".motion-\(UUID().uuidString).tmp")
    do {
      try data.write(to: temporary)
      if FileManager.default.fileExists(atPath: target.path) {
        try FileManager.default.removeItem(at: target)
      }
      try FileManager.default.moveItem(at: temporary, to: target)
    } catch {
      try? FileManager.default.removeItem(at: temporary)
      throw error
    }
    onProgress(1)
  }
}

struct MotionTrackFile: Encodable {
  let version: Int
  let width: Int
  let height: Int
  var timesUs: [Int] = []
  var dx: [Double] = []
  var dy: [Double] = []
  var rotation: [Double] = []
  var scale: [Double] = []

  mutating func append(timeUs: Int, _ motion: MotionStep) {
    timesUs.append(timeUs)
    dx.append(motion.dx)
    dy.append(motion.dy)
    rotation.append(motion.rotation)
    scale.append(motion.scale)
  }
}

struct MotionStep {
  static let identity = MotionStep(dx: 0, dy: 0, rotation: 0, scale: 1)

  let dx: Double
  let dy: Double
  let rotation: Double
  let scale: Double
}

enum MotionEstimator {
  private static let analysisSize: CGFloat = 320
  private static let sampleIntervalUs = 30_000
  private static let progressInterval: CFTimeInterval = 0.1
  private static let context = CIContext(options: [.workingColorSpace: NSNull(), .outputColorSpace: NSNull(), .cacheIntermediates: false])

  static func track(of source: URL, onProgress: @escaping @Sendable (Double) -> Void) async throws -> MotionTrackFile {
    let asset = AVURLAsset(url: source, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
    guard let track = try await asset.loadTracks(withMediaType: .video).first else { throw MotionError.noVideoTrack }
    let (naturalSize, preferredTransform, timeRange) = try await track.load(.naturalSize, .preferredTransform, .timeRange)

    let (upright, orientedSize) = uprightTransform(naturalSize: naturalSize, preferredTransform: preferredTransform)
    let fit = min(1, analysisSize / max(orientedSize.width, orientedSize.height, 1))
    let size = CGSize(width: evenDimension(orientedSize.width * fit), height: evenDimension(orientedSize.height * fit))
    let readSize = CGSize(width: evenDimension(naturalSize.width * fit), height: evenDimension(naturalSize.height * fit))
    let toFrame = CGAffineTransform(scaleX: naturalSize.width / readSize.width, y: naturalSize.height / readSize.height)
      .concatenating(upright)
      .concatenating(CGAffineTransform(scaleX: size.width / orientedSize.width, y: size.height / orientedSize.height))

    let reader = try AVAssetReader(asset: asset)
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarFullRange,
      kCVPixelBufferWidthKey as String: Int(readSize.width),
      kCVPixelBufferHeightKey as String: Int(readSize.height),
    ])
    output.alwaysCopiesSampleData = false
    guard reader.canAdd(output) else { throw MotionError.cannotRead }
    reader.add(output)

    let attributes: [String: Any] = [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
      kCVPixelBufferWidthKey as String: Int(size.width),
      kCVPixelBufferHeightKey as String: Int(size.height),
      kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any](),
    ]
    var pool: CVPixelBufferPool?
    CVPixelBufferPoolCreate(nil, nil, attributes as CFDictionary, &pool)
    guard let pool else { throw MotionError.cannotRender }

    guard reader.startReading() else { throw reader.error ?? MotionError.cannotRead }
    var file = MotionTrackFile(version: 1, width: Int(size.width), height: Int(size.height))
    var previous: CVPixelBuffer?
    var lastProgressTime: CFTimeInterval = 0
    let bounds = CGRect(origin: .zero, size: size)
    let durationUs = max(timeRange.duration.microseconds, 1)
    do {
      while let sample = output.copyNextSampleBuffer() {
        try Task.checkCancellation()
        let timeUs = Int(CMSampleBufferGetPresentationTimeStamp(sample).microseconds.rounded())
        guard
          timeUs >= 0,
          file.timesUs.last.map({ timeUs - $0 >= sampleIntervalUs }) ?? true,
          let buffer = CMSampleBufferGetImageBuffer(sample)
        else { continue }
        try autoreleasepool {
          let frame = try pooled(pool)
          context.render(CIImage(cvPixelBuffer: buffer).transformed(by: toFrame), to: frame, bounds: bounds, colorSpace: nil)
          file.append(timeUs: timeUs, previous.map { step(from: $0, to: frame, size: size) } ?? .identity)
          previous = frame
        }
        let now = CACurrentMediaTime()
        if now - lastProgressTime >= progressInterval {
          lastProgressTime = now
          onProgress(min(max((Double(timeUs) - timeRange.start.microseconds) / durationUs, 0), 0.99))
        }
      }
      if reader.status == .failed { throw reader.error ?? MotionError.cannotRead }
    } catch {
      reader.cancelReading()
      throw error
    }
    return file
  }

  static func step(from previous: CVPixelBuffer, to current: CVPixelBuffer, size: CGSize) -> MotionStep {
    let request = VNHomographicImageRegistrationRequest(targetedCVPixelBuffer: previous, options: [:])
    guard
      (try? VNImageRequestHandler(cvPixelBuffer: current, orientation: .up, options: [:]).perform([request])) != nil,
      let warp = request.results?.first?.warpTransform
    else { return .identity }
    return similarity(of: warp, size: size) ?? .identity
  }

  // Vision maps the targeted (previous) frame onto the handler's (current) one in pixels with y up.
  static func similarity(of warp: simd_float3x3, size: CGSize) -> MotionStep? {
    let center = SIMD2<Double>(Double(size.width) / 2, Double(size.height) / 2)
    let offsets = [
      SIMD2<Double>(-1, -1), SIMD2<Double>(1, -1), SIMD2<Double>(-1, 1), SIMD2<Double>(1, 1),
    ].map { $0 * center / 2 }
    let mapped = offsets.compactMap { offset -> SIMD2<Double>? in
      let point = center + offset
      let projected = warp * SIMD3<Float>(Float(point.x), Float(point.y), 1)
      guard abs(projected.z) > 1e-6 else { return nil }
      return SIMD2<Double>(Double(projected.x / projected.z), Double(projected.y / projected.z))
    }
    guard mapped.count == offsets.count else { return nil }
    let mean = mapped.reduce(SIMD2<Double>(0, 0), +) / Double(mapped.count)
    var norm = 0.0
    var a = 0.0
    var b = 0.0
    for (offset, point) in zip(offsets, mapped) {
      let moved = point - mean
      norm += offset.x * offset.x + offset.y * offset.y
      a += offset.x * moved.x + offset.y * moved.y
      b += offset.x * moved.y - offset.y * moved.x
    }
    a /= norm
    b /= norm
    let shift = mean - center
    let step = MotionStep(
      dx: shift.x / Double(size.width),
      dy: -shift.y / Double(size.height),
      rotation: -atan2(b, a),
      scale: (a * a + b * b).squareRoot()
    )
    guard [step.dx, step.dy, step.rotation, step.scale].allSatisfy(\.isFinite), step.scale > 0 else { return nil }
    return step
  }

  private static func pooled(_ pool: CVPixelBufferPool) throws -> CVPixelBuffer {
    var buffer: CVPixelBuffer?
    CVPixelBufferPoolCreatePixelBuffer(nil, pool, &buffer)
    guard let buffer else { throw MotionError.cannotRender }
    return buffer
  }
}
