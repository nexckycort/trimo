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
  private var running: (key: String, task: Task<Void, Error>)?

  func analyze(uri: String, key: String, outputUri: String, onProgress: @escaping @Sendable (Double) -> Void) async throws -> String {
    guard running == nil else { throw MotionError.busy }
    let task = Task.detached(priority: .utility) {
      try await Self.run(uri: uri, outputUri: outputUri, onProgress: onProgress)
    }
    running = (key, task)
    defer { running = nil }
    try await task.value
    return outputUri
  }

  func cancel(key: String) {
    guard let running, running.key == key else { return }
    running.task.cancel()
  }

  private nonisolated static func run(
    uri: String,
    outputUri: String,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws {
    let track = try await MotionEstimator.track(of: resolveMediaURL(uri), onProgress: onProgress)
    try Task.checkCancellation()
    let data = try JSONEncoder().encode(track)
    let target = resolveMediaURL(outputUri)
    let directory = target.deletingLastPathComponent()
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    let temporary = directory.appendingPathComponent("\(target.lastPathComponent).\(UUID().uuidString).tmp")
    do {
      try data.write(to: temporary)
      if FileManager.default.fileExists(atPath: target.path) {
        _ = try FileManager.default.replaceItemAt(target, withItemAt: temporary)
      } else {
        try FileManager.default.moveItem(at: temporary, to: target)
      }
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
  var confidence: [Double] = []
  var cut: [Bool] = []

  mutating func append(timeUs: Int, _ motion: MotionStep) {
    timesUs.append(timeUs)
    dx.append(Self.rounded(motion.dx))
    dy.append(Self.rounded(motion.dy))
    rotation.append(Self.rounded(motion.rotation))
    scale.append(Self.rounded(motion.scale))
    confidence.append(motion.confidence)
    cut.append(motion.cut)
  }

  private static func rounded(_ value: Double) -> Double {
    (value * 1e6).rounded() / 1e6 + 0
  }
}

struct MotionStep {
  static let identity = MotionStep(dx: 0, dy: 0, rotation: 0, scale: 1)
  static let unknown = MotionStep(dx: 0, dy: 0, rotation: 0, scale: 1, confidence: 0)

  let dx: Double
  let dy: Double
  let rotation: Double
  let scale: Double
  var confidence = 1.0
  var cut = false
}

private final class CancelFlag: @unchecked Sendable {
  private let lock = NSLock()
  private var cancelled = false

  var isCancelled: Bool { lock.withLock { cancelled } }

  func cancel() {
    lock.withLock { cancelled = true }
  }
}

private struct MotionReader: @unchecked Sendable {
  let reader: AVAssetReader
  let output: AVAssetReaderTrackOutput
  let pool: CVPixelBufferPool
  let toFrame: CGAffineTransform
  let size: CGSize
  let startUs: Double
  let durationUs: Double
}

enum MotionEstimator {
  private static let analysisSize: CGFloat = 320
  private static let sampleIntervalUs = 9_000
  private static let progressInterval: CFTimeInterval = 0.1
  private static let queue = DispatchQueue(label: "trimo.motion", qos: .utility)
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

    let motion = MotionReader(
      reader: reader,
      output: output,
      pool: pool,
      toFrame: toFrame,
      size: size,
      startUs: timeRange.start.microseconds,
      durationUs: max(timeRange.duration.microseconds, 1)
    )
    let flag = CancelFlag()
    return try await withTaskCancellationHandler {
      try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<MotionTrackFile, Error>) in
        queue.async {
          continuation.resume(with: Result { try read(motion, cancelled: flag, onProgress: onProgress) })
        }
      }
    } onCancel: {
      flag.cancel()
    }
  }

  private static func read(
    _ motion: MotionReader,
    cancelled: CancelFlag,
    onProgress: @Sendable (Double) -> Void
  ) throws -> MotionTrackFile {
    let reader = motion.reader
    guard !cancelled.isCancelled else { throw CancellationError() }
    guard reader.startReading() else { throw reader.error ?? MotionError.cannotRead }
    let sequence = VNSequenceRequestHandler()
    var file = MotionTrackFile(version: 3, width: Int(motion.size.width), height: Int(motion.size.height))
    var previous: CVPixelBuffer?
    var lastProgressTime: CFTimeInterval = 0
    let bounds = CGRect(origin: .zero, size: motion.size)
    do {
      while let sample = motion.output.copyNextSampleBuffer() {
        if cancelled.isCancelled { throw CancellationError() }
        let timeUs = Int(CMSampleBufferGetPresentationTimeStamp(sample).microseconds.rounded())
        guard
          timeUs >= 0,
          file.timesUs.last.map({ timeUs - $0 >= sampleIntervalUs }) ?? true,
          let buffer = CMSampleBufferGetImageBuffer(sample)
        else { continue }
        try autoreleasepool {
          let frame = try pooled(motion.pool)
          context.render(CIImage(cvPixelBuffer: buffer).transformed(by: motion.toFrame), to: frame, bounds: bounds, colorSpace: nil)
          file.append(timeUs: timeUs, previous.map { step(from: $0, to: frame, size: motion.size, handler: sequence) } ?? .identity)
          previous = frame
        }
        let now = CACurrentMediaTime()
        if now - lastProgressTime >= progressInterval {
          lastProgressTime = now
          onProgress(min(max((Double(timeUs) - motion.startUs) / motion.durationUs, 0), 0.99))
        }
      }
      if cancelled.isCancelled { throw CancellationError() }
      if reader.status == .failed { throw reader.error ?? MotionError.cannotRead }
    } catch {
      reader.cancelReading()
      throw error
    }
    return file
  }

  static func step(from previous: CVPixelBuffer, to current: CVPixelBuffer, size: CGSize, handler: VNSequenceRequestHandler) -> MotionStep {
    let request = VNHomographicImageRegistrationRequest(targetedCVPixelBuffer: previous, options: [:])
    guard
      (try? handler.perform([request], on: current)) != nil,
      let warp = request.results?.first?.warpTransform
    else { return .unknown }
    return similarity(of: warp, size: size) ?? .unknown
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
    guard abs(step.rotation) <= 0.05, abs(step.scale - 1) <= 0.05 else {
      return MotionStep(dx: 0, dy: 0, rotation: 0, scale: 1, confidence: 0, cut: true)
    }
    return step
  }

  private static func pooled(_ pool: CVPixelBufferPool) throws -> CVPixelBuffer {
    var buffer: CVPixelBuffer?
    CVPixelBufferPoolCreatePixelBuffer(nil, pool, &buffer)
    guard let buffer else { throw MotionError.cannotRender }
    return buffer
  }
}
