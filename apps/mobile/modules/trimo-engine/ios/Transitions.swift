import AVFoundation
import CoreImage
import CoreImage.CIFilterBuiltins

struct TimelineTransition: Decodable, Equatable {
  let kind: String
  let durationUs: Double
}

extension Array where Element == TimelineSegment {
  var hasTransitions: Bool { contains { $0.transition != nil } }

  func crossfadeUs(at index: Int) -> (fadeIn: Double, fadeOut: Double) {
    (index > 0 ? self[index - 1].transition?.durationUs ?? 0 : 0, self[index].transition?.durationUs ?? 0)
  }
}

final class TransitionLayer {
  let outgoing: VideoLayer
  let incoming: VideoLayer
  let kind: String
  let window: CMTimeRange
  private let crossfade = CIFilter.dissolveTransition()
  private let outgoingBlur = CIFilter.gaussianBlur()
  private let incomingBlur = CIFilter.gaussianBlur()
  private let wipeMask = CIFilter.smoothLinearGradient()
  private let wipe = CIFilter.blendWithMask()

  private static let zoom: CGFloat = 1
  private static let maxBlur: CGFloat = 0.04
  private static let wipeEdge: CGFloat = 0.02

  init(outgoing: VideoLayer, incoming: VideoLayer, kind: String, window: CMTimeRange) {
    self.outgoing = outgoing
    self.incoming = incoming
    self.kind = kind
    self.window = window
    wipeMask.color0 = CIColor.white
    wipeMask.color1 = CIColor.black
  }

  var requiredTrackIDs: [CMPersistentTrackID] {
    [outgoing.requiredTrackID, incoming.requiredTrackID].compactMap { $0 }
  }

  func progress(at time: CMTime) -> CGFloat {
    let duration = window.duration.seconds
    guard duration > 0 else { return 1 }
    return CGFloat(min(max((time - window.start).seconds / duration, 0), 1))
  }

  func blend(from: CIImage, to: CIImage, at time: CMTime, canvas: CGRect, black: CIImage) -> CIImage {
    let p = progress(at: time)
    let width = canvas.width
    let height = canvas.height
    switch kind {
    case "fade":
      return p < 0.5 ? dissolve(from, black, 2 * p) : dissolve(black, to, 2 * p - 1)
    case "slideLeft":
      return slide(from, by: CGPoint(x: -p * width, y: 0), to, by: CGPoint(x: (1 - p) * width, y: 0), over: black)
    case "slideRight":
      return slide(from, by: CGPoint(x: p * width, y: 0), to, by: CGPoint(x: -(1 - p) * width, y: 0), over: black)
    case "slideUp":
      return slide(from, by: CGPoint(x: 0, y: p * height), to, by: CGPoint(x: 0, y: -(1 - p) * height), over: black)
    case "zoomIn":
      return dissolve(scaled(from, 1 + Self.zoom * p, canvas), to, p)
    case "zoomOut":
      return dissolve(from, scaled(to, 1 + Self.zoom * (1 - p), canvas), p)
    case "wipe":
      let edge = (-Self.wipeEdge + p * (1 + 2 * Self.wipeEdge)) * width
      wipeMask.point0 = CGPoint(x: edge - Self.wipeEdge * width, y: 0)
      wipeMask.point1 = CGPoint(x: edge + Self.wipeEdge * width, y: 0)
      wipe.inputImage = to
      wipe.backgroundImage = from
      wipe.maskImage = wipeMask.outputImage?.cropped(to: canvas)
      defer {
        wipe.inputImage = nil
        wipe.backgroundImage = nil
        wipe.maskImage = nil
      }
      return wipe.outputImage ?? to
    case "blur":
      return dissolve(
        blurred(from, radius: Self.maxBlur * width * p, with: outgoingBlur, canvas),
        blurred(to, radius: Self.maxBlur * width * (1 - p), with: incomingBlur, canvas),
        p
      )
    default:
      return dissolve(from, to, p)
    }
  }

  private func dissolve(_ from: CIImage, _ to: CIImage, _ time: CGFloat) -> CIImage {
    crossfade.inputImage = from
    crossfade.targetImage = to
    crossfade.time = Float(time)
    defer {
      crossfade.inputImage = nil
      crossfade.targetImage = nil
    }
    return crossfade.outputImage ?? to
  }

  private func slide(_ from: CIImage, by fromOffset: CGPoint, _ to: CIImage, by toOffset: CGPoint, over black: CIImage) -> CIImage {
    to.transformed(by: CGAffineTransform(translationX: toOffset.x, y: toOffset.y))
      .composited(over: from.transformed(by: CGAffineTransform(translationX: fromOffset.x, y: fromOffset.y)))
      .composited(over: black)
  }

  private func scaled(_ image: CIImage, _ scale: CGFloat, _ canvas: CGRect) -> CIImage {
    image.transformed(by: CGAffineTransform(translationX: -canvas.midX, y: -canvas.midY)
      .concatenating(CGAffineTransform(scaleX: scale, y: scale))
      .concatenating(CGAffineTransform(translationX: canvas.midX, y: canvas.midY)))
      .cropped(to: canvas)
  }

  private func blurred(_ image: CIImage, radius: CGFloat, with filter: CIFilter & CIGaussianBlur, _ canvas: CGRect) -> CIImage {
    guard radius > 0.5 else { return image }
    filter.inputImage = image.clampedToExtent()
    filter.radius = Float(radius)
    defer { filter.inputImage = nil }
    return filter.outputImage?.cropped(to: canvas) ?? image
  }
}
