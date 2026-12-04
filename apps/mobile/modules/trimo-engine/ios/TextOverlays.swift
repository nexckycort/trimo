import CoreGraphics
import CoreImage
import CoreImage.CIFilterBuiltins
import CoreMedia
import CoreText
import Foundation

struct TextLayer {
  let rendered: CIImage
  let placed: CIImage
  let canvas: CGSize
  let text: TimelineText
  let maxSize: Double
  let keyframes: Keyframes
  let reveal: TextReveal?
  let timeRange: CMTimeRange
  let opacity = CIFilter.colorMatrix()

  func image(at time: CMTime) -> CIImage {
    guard !keyframes.isEmpty || text.isAnimated else { return placed }
    let timeUs = time.microseconds
    let values = keyframes.isEmpty
      ? SIMD8(text.x, text.y, text.size, 0, 0, 0, 0, 0)
      : keyframes.evaluate(at: timeUs - text.startUs)
    let animation = text.isAnimated ? TextAnimationState(text: text, timeUs: timeUs) : TextAnimationState()
    guard animation.opacity > 0 else { return .empty() }
    let scale = CGFloat(values[2] / maxSize * animation.scale)
    let source = reveal?.image(of: rendered, revealFraction: animation.revealFraction) ?? rendered
    let moved = source.transformed(by: CGAffineTransform(
      translationX: -rendered.extent.width / 2,
      y: -rendered.extent.height / 2
    )
    .concatenating(CGAffineTransform(scaleX: scale, y: scale))
    .concatenating(text.turn)
    .concatenating(CGAffineTransform(
      translationX: CGFloat(values[0] + animation.dx) * canvas.width,
      y: (1 - CGFloat(values[1] + animation.dy)) * canvas.height
    )))
    guard animation.opacity < 1 else { return moved }
    opacity.aVector = CIVector(x: 0, y: 0, z: 0, w: CGFloat(animation.opacity))
    return moved.filtered(by: opacity)
  }
}

struct TextReveal {
  let count: Int
  let lineOf: [Int]
  let rightOf: [CGFloat]
  let lineLows: [CGFloat]
  let lineHighs: [CGFloat]

  func image(of rendered: CIImage, revealFraction: Double) -> CIImage? {
    let revealed = TextAnimationState.revealedCharacters(revealFraction, count: count)
    guard revealed < count else { return nil }
    guard revealed > 0 else { return .empty() }
    let last = revealed - 1
    let line = lineOf[last]
    let size = rendered.extent.size
    let partial = rendered.cropped(to: CGRect(
      x: 0,
      y: lineLows[line],
      width: rightOf[last],
      height: lineHighs[line] - lineLows[line]
    ))
    guard lineHighs[line] < size.height else { return partial }
    return rendered
      .cropped(to: CGRect(x: 0, y: lineHighs[line], width: size.width, height: size.height - lineHighs[line]))
      .composited(over: partial)
  }
}

enum TextOverlays {
  private static let lock = NSLock()
  private static var bitmaps: [BitmapKey: RenderedText] = [:]

  static func render(_ texts: [TimelineText], into canvas: CGSize) -> [TextLayer] {
    let cached = lock.withLock { bitmaps }
    var used: [BitmapKey: RenderedText] = [:]
    let layers = texts.compactMap { text -> TextLayer? in
      let keyframes = text.animation
      let maxSize = text.maxSize
      let key = BitmapKey(text, size: maxSize, canvas: canvas)
      guard let bitmap = used[key] ?? cached[key] ?? TextRenderer.render(text, size: maxSize, canvas: canvas) else {
        return nil
      }
      used[key] = bitmap
      let image = CIImage(cgImage: bitmap.image)
      let originX = (CGFloat(text.x) * canvas.width - image.extent.width / 2).rounded()
      let originY = ((1 - CGFloat(text.y)) * canvas.height - image.extent.height / 2).rounded()
      let placed = (text.rotation ?? 0) == 0
        ? image.transformed(by: CGAffineTransform(translationX: originX, y: originY))
        : image.transformed(by: CGAffineTransform(translationX: -image.extent.width / 2, y: -image.extent.height / 2)
          .concatenating(text.turn)
          .concatenating(CGAffineTransform(
            translationX: CGFloat(text.x) * canvas.width,
            y: (1 - CGFloat(text.y)) * canvas.height
          )))
      return TextLayer(
        rendered: image,
        placed: placed,
        canvas: canvas,
        text: text,
        maxSize: maxSize,
        keyframes: keyframes,
        reveal: bitmap.reveal,
        timeRange: CMTimeRange(start: cmTime(us: text.startUs), end: cmTime(us: text.endUs))
      )
    }
    lock.withLock { bitmaps = used }
    return layers
  }

  private struct BitmapKey: Hashable {
    let text: String
    let size: Double
    let color: String
    let background: Bool
    let font: String
    let align: String
    let strokeColor: String?
    let strokeWidth: Double?
    let shadow: Bool
    let typewriter: Bool
    let spans: [TimelineTextSpan]
    let width: CGFloat
    let height: CGFloat

    init(_ text: TimelineText, size: Double, canvas: CGSize) {
      self.text = text.text
      self.size = size
      color = text.color
      background = text.background
      font = text.font
      align = text.align
      strokeColor = text.stroke?.color
      strokeWidth = text.stroke?.width
      shadow = text.shadow
      typewriter = text.isTypewriter
      spans = text.spans
      width = canvas.width
      height = canvas.height
    }
  }
}

extension TimelineText {
  // Clockwise on screen, which is a negative angle in Core Image's y-up space.
  var turn: CGAffineTransform {
    CGAffineTransform(rotationAngle: -CGFloat(rotation ?? 0) * .pi / 180)
  }

  var maxSize: Double { animation.max(2) ?? size }
}
