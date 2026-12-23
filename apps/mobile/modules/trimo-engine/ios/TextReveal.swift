import CoreGraphics
import CoreImage
import CoreImage.CIFilterBuiltins
import Foundation

struct RevealCut: Equatable {
  private static let word = try! NSRegularExpression(pattern: "\\S+")

  let shown: Int
  let next: Int
  let nextOpacity: Double

  init(fraction: Double, by: String, count: Int, wordEnds: [Int]) {
    guard fraction < 1 else {
      self.init(shown: count, next: count, nextOpacity: 0)
      return
    }
    guard by != "letter" else {
      let letters = min(count, max(0, Int(floor(fraction * Double(count)))))
      self.init(shown: letters, next: letters, nextOpacity: 0)
      return
    }
    let reached = max(0, fraction) * Double(wordEnds.count)
    let words = Int(floor(reached))
    let shown = words == 0 ? 0 : wordEnds[words - 1]
    let fades = by == "wordFade" && words < wordEnds.count
    self.init(shown: shown, next: fades ? wordEnds[words] : shown, nextOpacity: fades ? reached - Double(words) : 0)
  }

  private init(shown: Int, next: Int, nextOpacity: Double) {
    self.shown = shown
    self.next = next
    self.nextOpacity = nextOpacity
  }

  static func wordEnds(_ string: String) -> [Int] {
    let units = Array(string.utf16)
    return word.matches(in: string, range: NSRange(location: 0, length: units.count)).map { match in
      match.range.location + match.range.length - units[..<match.range.location].filter { $0 == 10 }.count
    }
  }
}

struct TextReveal {
  private static let cursorWidth: CGFloat = 0.06

  let count: Int
  let wordEnds: [Int]
  let lineOf: [Int]
  let rightOf: [CGFloat]
  let firstLeft: CGFloat
  let lineLows: [CGFloat]
  let lineHighs: [CGFloat]
  let cursorLows: [CGFloat]
  let cursorHighs: [CGFloat]
  let fade = CIFilter.colorMatrix()

  func image(of rendered: CIImage, cut: RevealCut) -> CIImage {
    guard cut.shown < count else { return rendered }
    let last = max(cut.shown, cut.next) - 1
    guard last >= 0 else { return .empty() }
    let line = lineOf[last]
    let size = rendered.extent.size
    let shownRight = cut.shown > 0 && lineOf[cut.shown - 1] == line ? rightOf[cut.shown - 1] : 0
    let above = CGRect(x: 0, y: lineHighs[line], width: size.width, height: max(0, size.height - lineHighs[line]))
    let shown = strip(of: rendered, line: line, from: 0, to: shownRight)
      .composited(over: line > 0 ? rendered.cropped(to: above) : .empty())
    guard cut.next > cut.shown else { return shown }
    fade.aVector = CIVector(x: 0, y: 0, z: 0, w: CGFloat(cut.nextOpacity))
    return strip(of: rendered, line: line, from: shownRight, to: rightOf[last]).filtered(by: fade).composited(over: shown)
  }

  func cursor(after shown: Int, fontSize: CGFloat, color: CIColor) -> CIImage {
    guard !cursorLows.isEmpty else { return .empty() }
    let line = shown > 0 ? lineOf[shown - 1] : 0
    return CIImage(color: color).cropped(to: CGRect(
      x: shown > 0 ? rightOf[shown - 1] : firstLeft,
      y: cursorLows[line],
      width: max(2, fontSize * Self.cursorWidth),
      height: cursorHighs[line] - cursorLows[line]
    ))
  }

  private func strip(of rendered: CIImage, line: Int, from left: CGFloat, to right: CGFloat) -> CIImage {
    guard right > left else { return .empty() }
    return rendered.cropped(to: CGRect(x: left, y: lineLows[line], width: right - left, height: lineHighs[line] - lineLows[line]))
  }
}
