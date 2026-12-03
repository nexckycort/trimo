import AVFoundation
import CoreImage

struct VideoLayer {
  let trackID: CMPersistentTrackID
  let transform: CGAffineTransform
  let filter: CIFilter?

  func image(from source: CVPixelBuffer) -> CIImage {
    CIImage(cvPixelBuffer: source).transformed(by: transform).filtered(by: filter)
  }
}

final class FrameInstruction: NSObject, AVVideoCompositionInstructionProtocol, @unchecked Sendable {
  let timeRange: CMTimeRange
  let enablePostProcessing = false
  let containsTweening = true
  let requiredSourceTrackIDs: [NSValue]?
  let passthroughTrackID = kCMPersistentTrackID_Invalid
  let layer: VideoLayer?
  private let texts: [TextLayer]
  private let background: CIImage

  init(timeRange: CMTimeRange, canvas: CGSize, layer: VideoLayer?, texts: [TextLayer]) {
    self.timeRange = timeRange
    self.layer = layer
    self.texts = texts.filter { $0.timeRange.intersection(timeRange).duration > .zero }
    requiredSourceTrackIDs = layer.map { [NSNumber(value: $0.trackID)] } ?? []
    background = CIImage.black.cropped(to: CGRect(origin: .zero, size: canvas))
  }

  func renderFrame(source: CVPixelBuffer?, at time: CMTime) -> CIImage {
    let video = layer.flatMap { layer in source.map { layer.image(from: $0).composited(over: background) } }
    let frame = texts.reduce(video ?? background) { image, text in
      text.timeRange.containsTime(time) ? text.image.composited(over: image) : image
    }
    return frame.cropped(to: background.extent)
  }
}

enum TimelineCompositorError: Error {
  case unknownInstruction
  case noPixelBuffer
}

final class TimelineCompositor: NSObject, AVVideoCompositing, @unchecked Sendable {
  private static let context = CIContext(options: [.cacheIntermediates: false])
  private static let colorSpace = CGColorSpace(name: CGColorSpace.itur_709)
  private static let pixelBufferAttributes: [String: any Sendable] = [
    kCVPixelBufferPixelFormatTypeKey as String: [
      kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
      kCVPixelFormatType_32BGRA,
    ],
    kCVPixelBufferIOSurfacePropertiesKey as String: [String: Int](),
  ]

  private let renderQueue = DispatchQueue(label: "trimo.compositor", qos: .userInteractive)
  private let lock = NSLock()
  private var generation = 0

  var sourcePixelBufferAttributes: [String: any Sendable]? { Self.pixelBufferAttributes }

  var requiredPixelBufferAttributesForRenderContext: [String: any Sendable] { Self.pixelBufferAttributes }

  func renderContextChanged(_ newRenderContext: AVVideoCompositionRenderContext) {}

  func startRequest(_ request: AVAsynchronousVideoCompositionRequest) {
    let requested = lock.withLock { generation }
    renderQueue.async { [self] in
      guard requested == lock.withLock({ generation }) else {
        request.finishCancelledRequest()
        return
      }
      render(request)
    }
  }

  func cancelAllPendingVideoCompositionRequests() {
    lock.withLock { generation += 1 }
  }

  private func render(_ request: AVAsynchronousVideoCompositionRequest) {
    guard let instruction = request.videoCompositionInstruction as? FrameInstruction else {
      request.finish(with: TimelineCompositorError.unknownInstruction)
      return
    }
    guard let output = request.renderContext.newPixelBuffer() else {
      request.finish(with: TimelineCompositorError.noPixelBuffer)
      return
    }
    let source = instruction.layer.flatMap { request.sourceFrame(byTrackID: $0.trackID) }
    Self.context.render(
      instruction.renderFrame(source: source, at: request.compositionTime),
      to: output,
      bounds: CGRect(origin: .zero, size: request.renderContext.size),
      colorSpace: Self.colorSpace
    )
    request.finish(withComposedVideoFrame: output)
  }
}
