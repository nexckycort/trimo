import CoreGraphics
import CoreImage
import CoreImage.CIFilterBuiltins
import CoreText
import Foundation
import ImageIO
import UniformTypeIdentifiers

struct RenderedText {
  let image: CGImage
  let fontSize: CGFloat
  let halo: CIImage?
  let reveal: TextReveal?

  var bytes: Int { image.bytesPerRow * image.height * (halo == nil ? 1 : 2) }
}

enum TextRenderer {
  private static let haloRadius = 0.25
  private static let darkLuminance = 0.25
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
    let margin = fontSize * text.effectMargin
    let paddingX = fontSize * 0.4 + bleed + margin
    let paddingY = fontSize * 0.2 + bleed + margin
    let width = Int(ceil(textSize.width + paddingX * 2))
    let height = Int(ceil(textSize.height + paddingY * 2 + shadowDy))
    guard let context = makeContext(width: width, height: height) else { return nil }

    let textRect = CGRect(origin: CGPoint(x: paddingX, y: paddingY + shadowDy), size: textSize)
    let path = CGPath(rect: textRect, transform: nil)
    let frame = CTFramesetterCreateFrame(framesetter, CFRange(location: 0, length: 0), path, nil)
    if text.background {
      let whole = CGRect(x: 0, y: 0, width: width, height: height).insetBy(dx: margin, dy: margin)
      let boxes = text.box?.lines == true ? lineBoxes(frame, origin: textRect.origin, fontSize: fontSize) : [whole]
      for box in boxes {
        let radius = min(fontSize * CGFloat(text.box?.radius ?? 0.25), box.width / 2, box.height / 2)
        context.addPath(CGPath(roundedRect: box, cornerWidth: radius, cornerHeight: radius, transform: nil))
      }
      context.setFillColor(text.box.map { color(hex: $0.color) } ?? CGColor(gray: 0, alpha: 0.55))
      context.fillPath()
      if text.box?.tail == true && text.box?.lines == false {
        let x = whole.maxX
        let y = whole.minY
        let r = min(fontSize * CGFloat(text.box?.radius ?? 0), whole.width / 2, whole.height / 2)
        context.move(to: CGPoint(x: x - r, y: y + r))
        context.addLine(to: CGPoint(x: x - r * 0.12, y: y + r))
        context.addQuadCurve(to: CGPoint(x: x, y: y), control: CGPoint(x: x - r * 0.16, y: y + r * 0.25))
        context.addQuadCurve(to: CGPoint(x: x - r, y: y + r * 0.35), control: CGPoint(x: x - r * 0.65, y: y))
        context.fillPath()
      }
    }
    context.textMatrix = .identity
    if text.shadow {
      context.setShadow(offset: CGSize(width: 0, height: -shadowDy), blur: shadowRadius, color: CGColor(gray: 0, alpha: 0.63))
    }
    if let stroke = text.stroke {
      context.setLineJoin(.round)
      let outline = CTFramesetterCreateWithAttributedString(attributed(text, fontSize: fontSize, stroke: stroke))
      CTFrameDraw(CTFramesetterCreateFrame(outline, CFRange(location: 0, length: 0), path, nil), context)
      context.setShadow(offset: .zero, blur: 0, color: nil)
    }
    CTFrameDraw(frame, context)
    guard let image = context.makeImage() else { return nil }
    let reveal = text.isRevealed ? revealMap(text.text, frame: frame, origin: textRect.origin, height: CGFloat(height)) : nil
    let halo = text.isGlowing ? glowHalo(text, fontSize: fontSize, path: path, width: width, height: height) : nil
    return RenderedText(image: image, fontSize: fontSize, halo: halo, reveal: reveal)
  }

  private static func lineBoxes(_ frame: CTFrame, origin: CGPoint, fontSize: CGFloat) -> [CGRect] {
    let lines = CTFrameGetLines(frame) as? [CTLine] ?? []
    var origins = [CGPoint](repeating: .zero, count: lines.count)
    CTFrameGetLineOrigins(frame, CFRange(location: 0, length: 0), &origins)
    return zip(lines, origins).compactMap { line, start in
      var ascent: CGFloat = 0
      var descent: CGFloat = 0
      let width = CTLineGetTypographicBounds(line, &ascent, &descent, nil) - CTLineGetTrailingWhitespaceWidth(line)
      guard width > 0 else { return nil }
      return CGRect(
        x: origin.x + start.x,
        y: origin.y + start.y - descent,
        width: CGFloat(width),
        height: ascent + descent
      ).insetBy(dx: -fontSize * 0.4, dy: -fontSize * 0.1)
    }
  }

  private static func makeContext(width: Int, height: Int) -> CGContext? {
    guard width > 0, height > 0, let space = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
    return CGContext(
      data: nil,
      width: width,
      height: height,
      bitsPerComponent: 8,
      bytesPerRow: 0,
      space: space,
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    )
  }

  private static func glowHalo(_ text: TimelineText, fontSize: CGFloat, path: CGPath, width: Int, height: Int) -> CIImage? {
    guard let context = makeContext(width: width, height: height) else { return nil }
    let own = color(hex: text.color)
    let light = luminance(own) < darkLuminance ? CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1) : own
    let glyphs = CTFramesetterCreateWithAttributedString(attributed(text, fontSize: fontSize, stroke: nil, tint: light))
    CTFrameDraw(CTFramesetterCreateFrame(glyphs, CFRange(location: 0, length: 0), path, nil), context)
    guard let image = context.makeImage().map({ CIImage(cgImage: $0) }) else { return nil }
    let blur = CIFilter.gaussianBlur()
    blur.radius = Float(Double(fontSize) * haloRadius / 2)
    return image.filtered(by: blur).cropped(to: image.extent)
  }

  private static func luminance(_ color: CGColor) -> Double {
    let linear = (color.components ?? [1, 1, 1]).prefix(3).map { value in
      value <= 0.04045 ? Double(value) / 12.92 : pow((Double(value) + 0.055) / 1.055, 2.4)
    }
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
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
    var cursorLows: [CGFloat] = []
    var cursorHighs: [CGFloat] = []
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
      var ascent: CGFloat = 0
      var descent: CGFloat = 0
      CTLineGetTypographicBounds(line, &ascent, &descent, nil)
      cursorLows.append(origin.y + origins[index].y - descent)
      cursorHighs.append(origin.y + origins[index].y + ascent)
      highs.append(index == 0 ? height : lows[index - 1])
      lows.append(index == lines.count - 1 ? 0 : origin.y + origins[index].y - descent)
    }
    return TextReveal(
      count: lineOf.count,
      wordEnds: RevealCut.wordEnds(string),
      lineOf: lineOf,
      rightOf: rightOf,
      firstLeft: origin.x + (origins.first?.x ?? 0),
      lineLows: lows,
      lineHighs: highs,
      cursorLows: cursorLows,
      cursorHighs: cursorHighs
    )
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

  private static func attributed(_ text: TimelineText, fontSize: CGFloat, stroke: TimelineStroke?, tint: CGColor? = nil) -> CFAttributedString {
    var attributes: [NSAttributedString.Key: Any] = [
      NSAttributedString.Key(kCTFontAttributeName as String): TextFonts.font(text.font, size: fontSize),
      NSAttributedString.Key(kCTForegroundColorAttributeName as String): tint ?? color(hex: text.color),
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
          value: TextFonts.font(span.font ?? text.font, size: fontSize * CGFloat(span.sizeScale ?? 1)),
          range: range
        )
      }
      if tint == nil, let hex = span.color {
        string.addAttribute(NSAttributedString.Key(kCTForegroundColorAttributeName as String), value: color(hex: hex), range: range)
      }
    }
    return string as CFAttributedString
  }

  private static func paragraph(_ align: String) -> CTParagraphStyle {
    let alignment: CTTextAlignment = align == "left" ? .left : align == "right" ? .right : .center
    return withUnsafeBytes(of: alignment) { bytes in
      var setting = CTParagraphStyleSetting(spec: .alignment, valueSize: bytes.count, value: bytes.baseAddress!)
      return CTParagraphStyleCreate(&setting, 1)
    }
  }

  static func color(hex: String, fallback: UInt32 = 0xFFFFFF) -> CGColor {
    let value = UInt32(hex.dropFirst(), radix: 16) ?? fallback
    return CGColor(
      srgbRed: CGFloat((value >> 16) & 0xFF) / 255,
      green: CGFloat((value >> 8) & 0xFF) / 255,
      blue: CGFloat(value & 0xFF) / 255,
      alpha: 1
    )
  }
}
