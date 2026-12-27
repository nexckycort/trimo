import CoreGraphics
import CoreImage
import CoreImage.CIFilterBuiltins
import CoreMedia
import Foundation

final class TextLayer {
  let timeRange: CMTimeRange
  private let text: TimelineText
  private let canvas: CGSize
  private let maxSize: Double
  private let keyframes: Keyframes
  private lazy var opacity = CIFilter.colorMatrix()
  private var drawn: DrawnText?
  private var prepared = false

  init(_ text: TimelineText, canvas: CGSize) {
    self.text = text
    self.canvas = canvas
    maxSize = text.maxSize
    keyframes = text.animation
    timeRange = CMTimeRange(start: cmTime(us: text.startUs), end: cmTime(us: text.endUs))
  }

  func hide() {
    drawn = nil
    prepared = false
  }

  func prepare() {
    guard !prepared else { return }
    prepared = true
    TextBitmaps.prepare(text, size: maxSize, canvas: canvas)
  }

  func image(at time: CMTime) -> CIImage {
    drawn = drawn ?? DrawnText(text, maxSize: maxSize, canvas: canvas)
    guard let drawn else { return .empty() }
    guard !keyframes.isEmpty || text.isAnimated else { return drawn.placed }
    let timeUs = time.microseconds
    let values = keyframes.isEmpty
      ? SIMD8(text.x, text.y, text.size, 0, 0, 0, 0, 0)
      : keyframes.evaluate(at: timeUs - text.startUs)
    let animation = text.isAnimated ? TextAnimationState(text: text, timeUs: timeUs) : TextAnimationState()
    guard animation.opacity > 0 else { return .empty() }
    let scale = CGFloat(values[2] / maxSize * animation.scale)
    let moved = drawn.effects.image(animation).transformed(by: CGAffineTransform(
      translationX: -drawn.rendered.extent.width / 2,
      y: -drawn.rendered.extent.height / 2
    )
    .concatenating(CGAffineTransform(scaleX: scale, y: scale))
    .concatenating(text.turn(adding: animation.rotation))
    .concatenating(CGAffineTransform(
      translationX: CGFloat(values[0] + animation.dx) * canvas.width,
      y: (1 - CGFloat(values[1] + animation.dy)) * canvas.height
    )))
    guard animation.opacity < 1 else { return moved }
    opacity.aVector = CIVector(x: 0, y: 0, z: 0, w: CGFloat(animation.opacity))
    return moved.filtered(by: opacity)
  }
}

private struct DrawnText {
  let rendered: CIImage
  let placed: CIImage
  let effects: TextEffects

  init?(_ text: TimelineText, maxSize: Double, canvas: CGSize) {
    guard let bitmap = TextBitmaps.bitmap(of: text, size: maxSize, canvas: canvas) else { return nil }
    let image = CIImage(cgImage: bitmap.image)
    let originX = (CGFloat(text.x) * canvas.width - image.extent.width / 2).rounded()
    let originY = ((1 - CGFloat(text.y)) * canvas.height - image.extent.height / 2).rounded()
    rendered = image
    placed = (text.rotation ?? 0) == 0
      ? image.transformed(by: CGAffineTransform(translationX: originX, y: originY))
      : image.transformed(by: CGAffineTransform(translationX: -image.extent.width / 2, y: -image.extent.height / 2)
        .concatenating(text.turn())
        .concatenating(CGAffineTransform(
          translationX: CGFloat(text.x) * canvas.width,
          y: (1 - CGFloat(text.y)) * canvas.height
        )))
    effects = TextEffects(
      rendered: image,
      fontSize: bitmap.fontSize,
      halo: bitmap.halo,
      reveal: bitmap.reveal,
      color: CIColor(cgColor: TextRenderer.color(hex: text.color))
    )
  }
}

enum TextBitmaps {
  private static let budgetBytes = 32 * 1024 * 1024
  private static let lock = NSLock()
  private static let queue = DispatchQueue(label: "trimo.text-bitmaps", qos: .userInitiated)
  private static var held: [BitmapKey: (rendered: RenderedText, usedAt: Int)] = [:]
  private static var bytes = 0
  private static var uses = 0

  static func bitmap(of text: TimelineText, size: Double, canvas: CGSize) -> RenderedText? {
    let key = BitmapKey(text, size: size, canvas: canvas)
    if let known = lock.withLock({ use(key) }) { return known }
    guard let rendered = TextRenderer.render(text, size: size, canvas: canvas) else { return nil }
    lock.withLock { hold(rendered, for: key) }
    return rendered
  }

  static func prepare(_ text: TimelineText, size: Double, canvas: CGSize) {
    queue.async { _ = bitmap(of: text, size: size, canvas: canvas) }
  }

  private static func use(_ key: BitmapKey) -> RenderedText? {
    uses += 1
    held[key]?.usedAt = uses
    return held[key]?.rendered
  }

  private static func hold(_ rendered: RenderedText, for key: BitmapKey) {
    bytes += rendered.bytes - (held.updateValue((rendered, uses), forKey: key)?.rendered.bytes ?? 0)
    while bytes > budgetBytes, held.count > 1, let oldest = held.min(by: { $0.value.usedAt < $1.value.usedAt }) {
      held[oldest.key] = nil
      bytes -= oldest.value.rendered.bytes
    }
  }

  private struct BitmapKey: Hashable {
    let text: String
    let size: Double
    let color: String
    let background: Bool
    let box: TimelineTextBox?
    let font: String
    let align: String
    let strokeColor: String?
    let strokeWidth: Double?
    let shadow: Bool
    let revealed: Bool
    let glowing: Bool
    let margin: CGFloat
    let spans: [TimelineTextSpan]
    let width: CGFloat
    let height: CGFloat

    init(_ text: TimelineText, size: Double, canvas: CGSize) {
      self.text = text.text
      self.size = size
      color = text.color
      background = text.background
      box = text.box
      font = text.font
      align = text.align
      strokeColor = text.stroke?.color
      strokeWidth = text.stroke?.width
      shadow = text.shadow
      revealed = text.isRevealed
      glowing = text.isGlowing
      margin = text.effectMargin
      spans = text.spans
      width = canvas.width
      height = canvas.height
    }
  }
}

extension TimelineText {
  // Clockwise on screen, which is a negative angle in Core Image's y-up space.
  func turn(adding degrees: Double = 0) -> CGAffineTransform {
    CGAffineTransform(rotationAngle: -CGFloat((rotation ?? 0) + degrees) * .pi / 180)
  }

  var maxSize: Double { animation.max(2) ?? size }
}
