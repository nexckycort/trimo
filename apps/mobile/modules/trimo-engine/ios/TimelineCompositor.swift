import AVFoundation
import CoreImage
import CoreImage.CIFilterBuiltins
import Metal

struct VideoLayer {
  let trackID: CMPersistentTrackID
  let upright: CGAffineTransform
  let size: CGSize
  let filter: ClipFilter?
  let effect: ClipEffect?
  let framing: ClipFraming
  var still: CIImage? = nil
  let look: LookFilter?
  var stabilizer: ClipStabilizer? = nil
  var mask: MaskFilter? = nil
  let opacity = CIFilter.colorMatrix()

  func image(
    at time: CMTime,
    canvas: CGRect,
    backdrop: Backdrop,
    fallback: CIImage,
    source: (CMPersistentTrackID) -> CVPixelBuffer?
  ) -> CIImage? {
    guard let frame = still ?? source(trackID).map({ uprightFrame($0, at: time) }) else {
      return nil
    }
    let framed = framedImage(frame, at: time, canvas: canvas, backdrop: backdrop, fallback: fallback)
    return effect?.apply(to: framed, canvas: canvas, timeUs: time.microseconds) ?? framed
  }

  private func uprightFrame(_ buffer: CVPixelBuffer, at time: CMTime) -> CIImage {
    let frame = CIImage(cvPixelBuffer: buffer)
    guard let stabilizer else { return frame.transformed(by: upright) }
    return frame.clampedToExtent()
      .transformed(by: upright.concatenating(stabilizer.transform(at: time, size: size)))
      .cropped(to: CGRect(origin: .zero, size: size))
  }

  private func framedImage(_ frame: CIImage, at time: CMTime, canvas: CGRect, backdrop: Backdrop, fallback: CIImage) -> CIImage {
    let filtered = filter?.apply(to: frame) ?? frame
    let values = framing.values(at: time.microseconds)
    let cropRect = framing.cropRect(in: size)
    let placement = framing.placement(of: cropRect, values: values, in: canvas.size)
    let positioned = filtered.cropped(to: cropRect).transformed(by: placement)
    let graded = look?.apply(to: positioned) ?? positioned
    let placed = mask?.apply(to: graded, placement: placement) ?? graded
    if mask == nil, values[4] >= 1, placement.covers(canvas, inside: cropRect) {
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
  let store: SceneStore
  private let plan: FramePlan

  init(plan: FramePlan, store: SceneStore) {
    timeRange = plan.timeRange
    requiredSourceTrackIDs = plan.trackIDs.map { NSNumber(value: $0) }
    self.plan = plan
    self.store = store
  }

  func renderFrame(at time: CMTime, source: (CMPersistentTrackID) -> CVPixelBuffer?) -> CIImage {
    store.render(plan, at: time, source: source)
  }
}

enum TimelineCompositorError: Error {
  case unknownInstruction
  case noPixelBuffer
}

final class TimelineCompositor: NSObject, AVVideoCompositing, @unchecked Sendable {
  private static let context = MTLCreateSystemDefaultDevice().map {
    CIContext(mtlDevice: $0, options: [.cacheIntermediates: false])
  } ?? CIContext(options: [.cacheIntermediates: false])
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
