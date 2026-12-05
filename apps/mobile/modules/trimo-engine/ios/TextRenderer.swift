import CoreGraphics
import CoreText
import Foundation
import ImageIO
import UniformTypeIdentifiers

struct RenderedText {
  let image: CGImage
  let reveal: TextReveal?
}

enum TextRenderer {
  private static let word = try! NSRegularExpression(pattern: "\\S+")

  static func render(_ text: TimelineText, size: Double, canvas: CGSize) -> RenderedText? {
    let baseSize = CGFloat(size) * canvas.height
    let maxWidth = canvas.width * 0.9
    let widest = widestWord(attributed(text, fontSize: baseSize, stroke: nil))
    let fit = widest > maxWidth ? maxWidth / widest : 1
    let fontSize = baseSize * fit
    let strokeWidth = CGFloat(text.stroke?.width ?? 0) * fontSize
    let shadowRadius = text.shadow ? fontSize * 0.08 : 0
    let shadowDy = text.shadow ? fontSize * 0.04 : 0
    let fill = attributed(text, fontSize: fontSize, stroke: nil)
    let framesetter = CTFramesetterCreateWithAttributedString(fill)
    let suggested = CTFramesetterSuggestFrameSizeWithConstraints(
      framesetter,
      CFRange(location: 0, length: 0),
      nil,
      CGSize(width: max(maxWidth, widest * fit) + 1, height: .greatestFiniteMagnitude),
      nil
    )
    let textSize = CGSize(width: ceil(suggested.width), height: ceil(suggested.height) + 1)
    let bleed = strokeWidth / 2 + shadowRadius
    let paddingX = fontSize * 0.4 + bleed
    let paddingY = fontSize * 0.2 + bleed
    let width = Int(ceil(textSize.width + paddingX * 2))
    let height = Int(ceil(textSize.height + paddingY * 2 + shadowDy))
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
    let textRect = CGRect(origin: CGPoint(x: paddingX, y: paddingY + shadowDy), size: textSize)
    let path = CGPath(rect: textRect, transform: nil)
    if text.shadow {
      context.setShadow(offset: CGSize(width: 0, height: -shadowDy), blur: shadowRadius, color: CGColor(gray: 0, alpha: 0.63))
    }
    if let stroke = text.stroke {
      context.setLineJoin(.round)
      let outline = CTFramesetterCreateWithAttributedString(attributed(text, fontSize: fontSize, stroke: stroke))
      CTFrameDraw(CTFramesetterCreateFrame(outline, CFRange(location: 0, length: 0), path, nil), context)
      context.setShadow(offset: .zero, blur: 0, color: nil)
    }
    let frame = CTFramesetterCreateFrame(framesetter, CFRange(location: 0, length: 0), path, nil)
    CTFrameDraw(frame, context)
    guard let image = context.makeImage() else { return nil }
    let reveal = text.isTypewriter ? revealMap(text.text, frame: frame, origin: textRect.origin, height: CGFloat(height)) : nil
    return RenderedText(image: image, reveal: reveal)
  }

  static func writePNG(_ image: CGImage, to target: URL) -> Bool {
    guard let destination = CGImageDestinationCreateWithURL(
      target as CFURL, UTType.png.identifier as CFString, 1, nil
    ) else { return false }
    CGImageDestinationAddImage(destination, image, nil)
    return CGImageDestinationFinalize(destination)
  }

  private static func revealMap(_ string: String, frame: CTFrame, origin: CGPoint, height: CGFloat) -> TextReveal {
    let lines = CTFrameGetLines(frame) as? [CTLine] ?? []
    var origins = [CGPoint](repeating: .zero, count: lines.count)
    CTFrameGetLineOrigins(frame, CFRange(location: 0, length: 0), &origins)
    let units = Array(string.utf16)
    var lineOf: [Int] = []
    var rightOf: [CGFloat] = []
    var lows: [CGFloat] = []
    var highs: [CGFloat] = []
    for (index, line) in lines.enumerated() {
      let range = CTLineGetStringRange(line)
      let end = range.location + range.length
      let lineEnd = CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil) - CTLineGetTrailingWhitespaceWidth(line))
      let left = origin.x + origins[index].x
      for offset in range.location..<end where offset < units.count && units[offset] != 10 {
        let right = offset + 1 >= end ? lineEnd : CTLineGetOffsetForStringIndex(line, offset + 1, nil)
        lineOf.append(index)
        rightOf.append(left + right)
      }
      var descent: CGFloat = 0
      CTLineGetTypographicBounds(line, nil, &descent, nil)
      highs.append(index == 0 ? height : lows[index - 1])
      lows.append(index == lines.count - 1 ? 0 : origin.y + origins[index].y - descent)
    }
    return TextReveal(count: lineOf.count, lineOf: lineOf, rightOf: rightOf, lineLows: lows, lineHighs: highs)
  }

  private static func widestWord(_ string: CFAttributedString) -> CGFloat {
    let whole = CFAttributedStringGetString(string) as String
    return word.matches(in: whole, range: NSRange(location: 0, length: CFAttributedStringGetLength(string))).map { match in
      let line = CTLineCreateWithAttributedString(
        CFAttributedStringCreateWithSubstring(nil, string, CFRange(location: match.range.location, length: match.range.length))
      )
      return CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
    }.max() ?? 0
  }

  private static func attributed(_ text: TimelineText, fontSize: CGFloat, stroke: TimelineStroke?) -> CFAttributedString {
    var attributes: [NSAttributedString.Key: Any] = [
      NSAttributedString.Key(kCTFontAttributeName as String): font(text.font, size: fontSize),
      NSAttributedString.Key(kCTForegroundColorAttributeName as String): color(hex: text.color),
      NSAttributedString.Key(kCTParagraphStyleAttributeName as String): paragraph(text.align),
    ]
    if let stroke {
      attributes[NSAttributedString.Key(kCTStrokeWidthAttributeName as String)] = stroke.width * 100
      attributes[NSAttributedString.Key(kCTStrokeColorAttributeName as String)] = color(hex: stroke.color)
    }
    let string = NSMutableAttributedString(string: text.text, attributes: attributes)
    let length = string.length
    for span in text.spans {
      let start = min(max(span.start, 0), length)
      let end = min(max(span.end, start), length)
      guard end > start else { continue }
      let range = NSRange(location: start, length: end - start)
      if span.font != nil || span.sizeScale != nil {
        string.addAttribute(
          NSAttributedString.Key(kCTFontAttributeName as String),
          value: font(span.font ?? text.font, size: fontSize * CGFloat(span.sizeScale ?? 1)),
          range: range
        )
      }
      if let hex = span.color {
        string.addAttribute(NSAttributedString.Key(kCTForegroundColorAttributeName as String), value: color(hex: hex), range: range)
      }
    }
    return string as CFAttributedString
  }

  // Fonts come from the app bundle (UIAppFonts, added by the expo-font config plugin); CoreText silently substitutes a missing one.
  private static func font(_ id: String, size: CGFloat) -> CTFont {
    if id != "system" {
      let font = CTFontCreateWithName(id as CFString, size, nil)
      if CTFontCopyPostScriptName(font) as String == id { return font }
    }
    return CTFontCreateUIFontForLanguage(.emphasizedSystem, size, nil)
      ?? CTFontCreateWithName("Helvetica-Bold" as CFString, size, nil)
  }

  private static func paragraph(_ align: String) -> CTParagraphStyle {
    let alignment: CTTextAlignment = align == "left" ? .left : align == "right" ? .right : .center
    return withUnsafeBytes(of: alignment) { bytes in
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
