import AVFoundation
import CoreImage
import CoreImage.CIFilterBuiltins

struct VideoLayer {
  let trackID: CMPersistentTrackID
  let upright: CGAffineTransform
  let size: CGSize
  let filter: CIFilter?
  let framing: ClipFraming
  var still: CIImage? = nil
  let look: LookFilter?
  let opacity = CIFilter.colorMatrix()

  var requiredTrackID: CMPersistentTrackID? { still == nil ? trackID : nil }

  func image(
    at time: CMTime,
    canvas: CGRect,
    backdrop: Backdrop,
    fallback: CIImage,
    source: (CMPersistentTrackID) -> CVPixelBuffer?
  ) -> CIImage? {
    guard let frame = still ?? source(trackID).map({ CIImage(cvPixelBuffer: $0).transformed(by: upright) }) else {
      return nil
    }
    let filtered = frame.filtered(by: filter)
    let values = framing.values(at: time.microseconds)
    let cropRect = framing.cropRect(in: size)
    let placement = framing.placement(of: cropRect, values: values, in: canvas.size)
    let positioned = filtered.cropped(to: cropRect).transformed(by: placement)
    let placed = look?.apply(to: positioned) ?? positioned
    if values[4] >= 1, placement.covers(canvas, inside: cropRect) {
      return placed
    }
    let faded: CIImage
    if values[4] < 1 {
      opacity.aVector = CIVector(x: 0, y: 0, z: 0, w: CGFloat(max(values[4], 0)))
      faded = placed.filtered(by: opacity)
    } else {
      faded = placed
    }
    return faded.composited(over: backdrop.image(behind: filtered, canvas: canvas, fallback: fallback))
  }
}

final class FrameInstruction: NSObject, AVVideoCompositionInstructionProtocol, @unchecked Sendable {
  let timeRange: CMTimeRange
  let enablePostProcessing = false
  let containsTweening = true
  let requiredSourceTrackIDs: [NSValue]?
  let passthroughTrackID = kCMPersistentTrackID_Invalid
  private let layer: VideoLayer?
  private let overlays: [OverlayLayer]
  private let texts: [TextLayer]
  private let background: CIImage
  private let backdrop: Backdrop

  init(
    timeRange: CMTimeRange,
    canvas: CGSize,
    backdrop: Backdrop,
    layer: VideoLayer?,
    overlays: [OverlayLayer],
    texts: [TextLayer]
  ) {
    self.timeRange = timeRange
    self.layer = layer
    self.overlays = overlays.filter { $0.timeRange.intersection(timeRange).duration > .zero }
    self.texts = texts.filter { $0.timeRange.intersection(timeRange).duration > .zero }
    let trackIDs = [layer?.requiredTrackID].compactMap { $0 } + self.overlays.compactMap(\.trackID)
    requiredSourceTrackIDs = trackIDs.map { NSNumber(value: $0) }
    self.backdrop = backdrop
    if case let .color(image) = backdrop {
      background = image
    } else {
      background = CIImage.black.cropped(to: CGRect(origin: .zero, size: canvas))
    }
  }

  func renderFrame(at time: CMTime, source: (CMPersistentTrackID) -> CVPixelBuffer?) -> CIImage {
    let video = layer.flatMap {
      $0.image(at: time, canvas: background.extent, backdrop: backdrop, fallback: background, source: source)
    }
    let layered = overlays.reduce(video ?? background) { image, overlay in
      guard overlay.timeRange.containsTime(time), let top = overlay.image(at: time, source: source) else { return image }
      return overlay.composite(top, over: image)
    }
    let frame = texts.reduce(layered) { image, text in
      text.timeRange.containsTime(time) ? text.image(at: time).composited(over: image) : image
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
    Self.context.render(
      instruction.renderFrame(at: request.compositionTime) { request.sourceFrame(byTrackID: $0) },
      to: output,
      bounds: CGRect(origin: .zero, size: request.renderContext.size),
      colorSpace: Self.colorSpace
    )
    request.finish(withComposedVideoFrame: output)
  }
}
