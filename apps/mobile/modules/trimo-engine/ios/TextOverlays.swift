import CoreGraphics
import CoreImage
import CoreMedia
import CoreText
import Foundation

struct TextLayer {
  let rendered: CIImage
  let placed: CIImage
  let canvas: CGSize
  let startUs: Double
  let maxSize: Double
  let keyframes: Keyframes
  let timeRange: CMTimeRange

  func image(at time: CMTime) -> CIImage {
    guard !keyframes.isEmpty else { return placed }
    let values = keyframes.evaluate(at: time.microseconds - startUs)
    let scale = CGFloat(values[2] / maxSize)
    return rendered.transformed(by: CGAffineTransform(
      translationX: -rendered.extent.width / 2,
      y: -rendered.extent.height / 2
    )
    .concatenating(CGAffineTransform(scaleX: scale, y: scale))
    .concatenating(CGAffineTransform(
      translationX: CGFloat(values[0]) * canvas.width,
      y: (1 - CGFloat(values[1])) * canvas.height
    )))
  }
}

enum TextOverlays {
  static func render(_ texts: [TimelineText], into canvas: CGSize) -> [TextLayer] {
    texts.compactMap { text in
      let keyframes = text.animation
      let maxSize = keyframes.max(2) ?? text.size
      guard let bitmap = bitmap(for: text, size: maxSize, canvas: canvas) else { return nil }
      let image = CIImage(cgImage: bitmap)
      let originX = (CGFloat(text.x) * canvas.width - image.extent.width / 2).rounded()
      let originY = ((1 - CGFloat(text.y)) * canvas.height - image.extent.height / 2).rounded()
      return TextLayer(
        rendered: image,
        placed: image.transformed(by: CGAffineTransform(translationX: originX, y: originY)),
        canvas: canvas,
        startUs: text.startUs,
        maxSize: maxSize,
        keyframes: keyframes,
        timeRange: CMTimeRange(start: cmTime(us: text.startUs), end: cmTime(us: text.endUs))
      )
    }
  }

  private static func bitmap(for text: TimelineText, size: Double, canvas: CGSize) -> CGImage? {
    let fontSize = CGFloat(size) * canvas.height
    let font = CTFontCreateUIFontForLanguage(.emphasizedSystem, fontSize, nil)
      ?? CTFontCreateWithName("Helvetica-Bold" as CFString, fontSize, nil)
    let attributes: [NSAttributedString.Key: Any] = [
      NSAttributedString.Key(kCTFontAttributeName as String): font,
      NSAttributedString.Key(kCTForegroundColorAttributeName as String): color(hex: text.color),
      NSAttributedString.Key(kCTParagraphStyleAttributeName as String): centered(),
    ]
    let string = NSAttributedString(string: text.text, attributes: attributes)
    let framesetter = CTFramesetterCreateWithAttributedString(string as CFAttributedString)
    let suggested = CTFramesetterSuggestFrameSizeWithConstraints(
      framesetter,
      CFRange(location: 0, length: 0),
      nil,
      CGSize(width: canvas.width * 0.9, height: .greatestFiniteMagnitude),
      nil
    )
    let textSize = CGSize(width: ceil(suggested.width), height: ceil(suggested.height) + 1)
    let paddingX = fontSize * 0.4
    let paddingY = fontSize * 0.2
    let width = Int(ceil(textSize.width + paddingX * 2))
    let height = Int(ceil(textSize.height + paddingY * 2))
    guard
      width > 0, height > 0,
      let space = CGColorSpace(name: CGColorSpace.sRGB),
      let context = CGContext(
        data: nil,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: 0,
        space: space,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
      )
    else { return nil }

    if text.background {
      let box = CGRect(x: 0, y: 0, width: width, height: height)
      let radius = min(fontSize * 0.25, box.width / 2, box.height / 2)
      context.addPath(CGPath(roundedRect: box, cornerWidth: radius, cornerHeight: radius, transform: nil))
      context.setFillColor(CGColor(gray: 0, alpha: 0.55))
      context.fillPath()
    }
    context.textMatrix = .identity
    let textRect = CGRect(origin: CGPoint(x: paddingX, y: paddingY), size: textSize)
    let frame = CTFramesetterCreateFrame(
      framesetter,
      CFRange(location: 0, length: 0),
      CGPath(rect: textRect, transform: nil),
      nil
    )
    CTFrameDraw(frame, context)
    return context.makeImage()
  }

  private static func centered() -> CTParagraphStyle {
    withUnsafeBytes(of: CTTextAlignment.center) { bytes in
      var setting = CTParagraphStyleSetting(spec: .alignment, valueSize: bytes.count, value: bytes.baseAddress!)
      return CTParagraphStyleCreate(&setting, 1)
    }
  }

  private static func color(hex: String) -> CGColor {
    let value = UInt32(hex.dropFirst(), radix: 16) ?? 0xFFFFFF
    return CGColor(
      srgbRed: CGFloat((value >> 16) & 0xFF) / 255,
      green: CGFloat((value >> 8) & 0xFF) / 255,
      blue: CGFloat(value & 0xFF) / 255,
      alpha: 1
    )
  }
}
