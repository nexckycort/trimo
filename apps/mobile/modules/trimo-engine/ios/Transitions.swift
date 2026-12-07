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
  private let channelMatrix = CIFilter.colorMatrix()
  private let channelMaximum = CIFilter.maximumCompositing()

  private static let zoom: CGFloat = 1
  private static let maxBlur: CGFloat = 0.04
  private static let wipeEdge: CGFloat = 0.02
  private static let spinShrink: CGFloat = 0.5
  private static let glitchSlices = 8
  private static let glitchShift: CGFloat = 0.08
  private static let glitchSplit: CGFloat = 0.02
  private static let glitchSteps: CGFloat = 10

  init(outgoing: VideoLayer, incoming: VideoLayer, kind: String, window: CMTimeRange) {
    self.outgoing = outgoing
    self.incoming = incoming
    self.kind = kind
    self.window = window
    wipeMask.color0 = CIColor.white
    wipeMask.color1 = CIColor.black
    channelMatrix.biasVector = CIVector(x: 0, y: 0, z: 0, w: 1)
    channelMatrix.aVector = CIVector(x: 0, y: 0, z: 0, w: 0)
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
    case "flash":
      let white = CIImage.white.cropped(to: canvas)
      return p < 0.5 ? dissolve(from, white, 2 * p) : dissolve(white, to, 2 * p - 1)
    case "slideLeft":
      return slide(from, by: CGPoint(x: -p * width, y: 0), to, by: CGPoint(x: (1 - p) * width, y: 0), over: black)
    case "slideRight":
      return slide(from, by: CGPoint(x: p * width, y: 0), to, by: CGPoint(x: -(1 - p) * width, y: 0), over: black)
    case "slideUp":
      return slide(from, by: CGPoint(x: 0, y: p * height), to, by: CGPoint(x: 0, y: -(1 - p) * height), over: black)
    case "slideDown":
      return slide(from, by: CGPoint(x: 0, y: -p * height), to, by: CGPoint(x: 0, y: (1 - p) * height), over: black)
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
    case "zoomBlur":
      return dissolve(
        scaled(blurred(from, radius: Self.maxBlur * width * p, with: outgoingBlur, canvas), 1 + Self.zoom * p, canvas),
        scaled(blurred(to, radius: Self.maxBlur * width * (1 - p), with: incomingBlur, canvas), 1 + Self.zoom * (1 - p), canvas),
        p
      )
    case "spin":
      let shrink = 1 - Self.spinShrink * sin(.pi * p)
      return dissolve(
        turned(from, by: .pi * p, shrink, canvas, over: black),
        turned(to, by: .pi * p - .pi, shrink, canvas, over: black),
        p
      )
    case "glitch":
      return glitched(p < 0.5 ? from : to, p, canvas)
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

  private func turned(_ image: CIImage, by turn: CGFloat, _ scale: CGFloat, _ canvas: CGRect, over black: CIImage) -> CIImage {
    image.transformed(by: CGAffineTransform(translationX: -canvas.midX, y: -canvas.midY)
      .concatenating(CGAffineTransform(scaleX: scale, y: scale))
      .concatenating(CGAffineTransform(rotationAngle: -turn))
      .concatenating(CGAffineTransform(translationX: canvas.midX, y: canvas.midY)))
      .cropped(to: canvas)
      .composited(over: black)
  }

  private func glitched(_ image: CIImage, _ p: CGFloat, _ canvas: CGRect) -> CIImage {
    let strength = 1 - abs(2 * p - 1)
    guard strength > 0 else { return image }
    let step = min(floor(p * Self.glitchSteps), Self.glitchSteps - 1)
    let split = Self.glitchSplit * strength * canvas.width
    let source = image.clampedToExtent()
    let channels = maximum(
      maximum(channel(source, red: 1, green: 0, blue: 0, shift: -split), channel(source, red: 0, green: 1, blue: 0, shift: 0)),
      channel(source, red: 0, green: 0, blue: 1, shift: split)
    )
    let bandHeight = canvas.height / CGFloat(Self.glitchSlices)
    return (0..<Self.glitchSlices).reduce(CIImage.empty()) { bands, slice in
      let jitter = (CGFloat(slice) * 0.754877 + step * 0.56984).truncatingRemainder(dividingBy: 1) * 2 - 1
      let band = CGRect(x: canvas.minX, y: canvas.maxY - CGFloat(slice + 1) * bandHeight, width: canvas.width, height: bandHeight)
      return channels
        .transformed(by: CGAffineTransform(translationX: -jitter * Self.glitchShift * strength * canvas.width, y: 0))
        .cropped(to: band)
        .composited(over: bands)
    }
  }

  private func channel(_ image: CIImage, red: CGFloat, green: CGFloat, blue: CGFloat, shift: CGFloat) -> CIImage {
    channelMatrix.inputImage = image
    channelMatrix.rVector = CIVector(x: red, y: 0, z: 0, w: 0)
    channelMatrix.gVector = CIVector(x: 0, y: green, z: 0, w: 0)
    channelMatrix.bVector = CIVector(x: 0, y: 0, z: blue, w: 0)
    defer { channelMatrix.inputImage = nil }
    return (channelMatrix.outputImage ?? image).transformed(by: CGAffineTransform(translationX: shift, y: 0))
  }

  private func maximum(_ a: CIImage, _ b: CIImage) -> CIImage {
    channelMaximum.inputImage = a
    channelMaximum.backgroundImage = b
    defer {
      channelMaximum.inputImage = nil
      channelMaximum.backgroundImage = nil
    }
    return channelMaximum.outputImage ?? a
  }

  private func blurred(_ image: CIImage, radius: CGFloat, with filter: CIFilter & CIGaussianBlur, _ canvas: CGRect) -> CIImage {
    guard radius > 0.5 else { return image }
    filter.inputImage = image.clampedToExtent()
    filter.radius = Float(radius)
    defer { filter.inputImage = nil }
    return filter.outputImage?.cropped(to: canvas) ?? image
  }
}
