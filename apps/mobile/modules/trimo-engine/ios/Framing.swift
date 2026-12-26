import CoreGraphics
import CoreImage
import CoreImage.CIFilterBuiltins

struct TimelineCrop: Decodable, Equatable {
  let left: Double
  let top: Double
  let right: Double
  let bottom: Double
}

struct TimelineBackground: Decodable, Equatable {
  let kind: String
  let color: String?
  let amount: Double?
}

struct ClipFraming {
  let startUs: Double
  let transform: SIMD8<Double>
  let keyframes: Keyframes
  var crop: TimelineCrop
  let flipX: Bool
  let flipY: Bool
  let mask: TimelineMask?

  init(_ segment: TimelineSegment) {
    startUs = segment.startUs
    transform = segment.transform.values
    keyframes = Keyframes(
      offsetsUs: segment.keyframes.map(\.offsetUs),
      values: segment.keyframes.map(\.transform.values),
      easings: segment.keyframes.map(\.easing)
    )
    crop = segment.crop
    flipX = segment.flipX
    flipY = segment.flipY
    mask = segment.mask
  }

  func values(at timeUs: Double) -> SIMD8<Double> {
    keyframes.isEmpty ? transform : keyframes.evaluate(at: timeUs - startUs)
  }

  func cropRect(in size: CGSize) -> CGRect {
    CGRect(
      x: size.width * crop.left,
      y: size.height * crop.bottom,
      width: size.width * max(0.01, 1 - crop.left - crop.right),
      height: size.height * max(0.01, 1 - crop.top - crop.bottom)
    )
  }

  func placement(of cropRect: CGRect, values: SIMD8<Double>, in canvas: CGSize) -> CGAffineTransform {
    let fit = min(canvas.width / cropRect.width, canvas.height / cropRect.height) * CGFloat(max(values[2], 0.01))
    return CGAffineTransform(translationX: -cropRect.midX, y: -cropRect.midY)
      .concatenating(CGAffineTransform(scaleX: flipX ? -fit : fit, y: flipY ? -fit : fit))
      .concatenating(CGAffineTransform(rotationAngle: -CGFloat(values[3]) * .pi / 180))
      .concatenating(CGAffineTransform(
        translationX: CGFloat(values[0]) * canvas.width,
        y: (1 - CGFloat(values[1])) * canvas.height
      ))
  }
}

enum Backdrop {
  case color(CIImage)
  case blur(BackdropBlur)

  init(_ background: TimelineBackground, canvas: CGSize) {
    if background.kind == "blur" {
      self = .blur(BackdropBlur(sigma: 1.5 + 4.5 * min(max(background.amount ?? 0.5, 0), 1)))
      return
    }
    let value = UInt32((background.color ?? "#000000").dropFirst(), radix: 16) ?? 0
    let color = CIColor(
      red: CGFloat((value >> 16) & 0xFF) / 255,
      green: CGFloat((value >> 8) & 0xFF) / 255,
      blue: CGFloat(value & 0xFF) / 255
    )
    self = .color(CIImage(color: color).cropped(to: CGRect(origin: .zero, size: canvas)))
  }

  func image(behind frame: CIImage, canvas: CGRect, fallback: CIImage) -> CIImage {
    switch self {
    case let .color(image):
      return image
    case let .blur(blur):
      return blur.image(behind: frame, canvas: canvas, fallback: fallback)
    }
  }
}

final class BackdropBlur {
  private static let longSide: CGFloat = 180

  private let downscale = CIFilter.lanczosScaleTransform()
  private let blur = CIFilter.gaussianBlur()

  init(sigma: Double) {
    downscale.aspectRatio = 1
    blur.radius = Float(sigma)
  }

  func image(behind frame: CIImage, canvas: CGRect, fallback: CIImage) -> CIImage {
    let extent = frame.extent
    guard extent.width > 0, extent.height > 0 else { return fallback }
    downscale.inputImage = frame
    downscale.scale = Float(min(1, Self.longSide / max(extent.width, extent.height)))
    defer {
      downscale.inputImage = nil
      blur.inputImage = nil
    }
    guard let small = downscale.outputImage else { return fallback }
    blur.inputImage = small.clampedToExtent()
    guard let blurred = blur.outputImage else { return fallback }
    let fill = max(canvas.width / small.extent.width, canvas.height / small.extent.height)
    return blurred
      .transformed(by: CGAffineTransform(translationX: -small.extent.midX, y: -small.extent.midY)
        .concatenating(CGAffineTransform(scaleX: fill, y: fill))
        .concatenating(CGAffineTransform(translationX: canvas.midX, y: canvas.midY)))
      .cropped(to: canvas)
  }
}

extension CGAffineTransform {
  func covers(_ canvas: CGRect, inside rect: CGRect) -> Bool {
    let inverse = inverted()
    let slack: CGFloat = 0.5
    let inner = rect.insetBy(dx: -slack, dy: -slack)
    return inner.contains(CGPoint(x: canvas.minX, y: canvas.minY).applying(inverse))
      && inner.contains(CGPoint(x: canvas.maxX, y: canvas.minY).applying(inverse))
      && inner.contains(CGPoint(x: canvas.minX, y: canvas.maxY).applying(inverse))
      && inner.contains(CGPoint(x: canvas.maxX, y: canvas.maxY).applying(inverse))
  }
}
