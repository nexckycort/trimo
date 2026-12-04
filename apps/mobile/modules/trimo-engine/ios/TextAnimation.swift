import Foundation

struct TimelineTextAnimation: Decodable, Equatable {
  let kind: String
  let durationUs: Double

  var activeUs: Double { kind == "none" ? 0 : durationUs }
}

struct TimelineStroke: Decodable, Equatable {
  let color: String
  let width: Double
}

struct TimelineTextSpan: Decodable, Hashable {
  let start: Int
  let end: Int
  let font: String?
  let color: String?
  let sizeScale: Double?
}

struct TextAnimationState {
  private static let slideDistance = 0.1
  private static let bounceHeight = 0.15

  var opacity = 1.0
  var dx = 0.0
  var dy = 0.0
  var scale = 1.0
  var revealFraction = 1.0

  init() {}

  init(text: TimelineText, timeUs: Double) {
    let windows = text.animationWindows
    apply(text.animIn.kind, Self.progress(timeUs - text.startUs, windows.inUs), direction: 1)
    apply(text.animOut.kind, Self.progress(text.endUs - timeUs, windows.outUs), direction: -1)
  }

  static func revealedCharacters(_ revealFraction: Double, count: Int) -> Int {
    min(count, max(0, Int(floor(revealFraction * Double(count)))))
  }

  private mutating func apply(_ kind: String, _ p: Double, direction: Double) {
    switch kind {
    case "fade":
      opacity *= p
    case "slideUp", "slideDown":
      let eased = 1 - (1 - p) * (1 - p) * (1 - p)
      let sign = kind == "slideUp" ? direction : -direction
      opacity *= eased
      dy += sign * (1 - eased) * Self.slideDistance
    case "pop":
      let q = p - 1
      opacity *= min(1, p * 3)
      scale *= max(0.01, 1 + 2.70158 * q * q * q + 1.70158 * q * q)
    case "typewriter":
      revealFraction = min(revealFraction, p)
    case "bounce":
      opacity *= min(1, p * 4)
      dy += -(1 - Self.bounceOut(p)) * Self.bounceHeight
    default:
      break
    }
  }

  private static func progress(_ elapsedUs: Double, _ durationUs: Double) -> Double {
    durationUs <= 0 ? 1 : min(1, max(0, elapsedUs / durationUs))
  }

  private static func bounceOut(_ p: Double) -> Double {
    if p < 1 / 2.75 { return 7.5625 * p * p }
    if p < 2 / 2.75 { return 7.5625 * (p - 1.5 / 2.75) * (p - 1.5 / 2.75) + 0.75 }
    if p < 2.5 / 2.75 { return 7.5625 * (p - 2.25 / 2.75) * (p - 2.25 / 2.75) + 0.9375 }
    return 7.5625 * (p - 2.625 / 2.75) * (p - 2.625 / 2.75) + 0.984375
  }
}

extension TimelineText {
  var animationWindows: (inUs: Double, outUs: Double) {
    let totalUs = animIn.activeUs + animOut.activeUs
    let lengthUs = max(0, endUs - startUs)
    let fit = totalUs > lengthUs ? lengthUs / totalUs : 1
    return (animIn.activeUs * fit, animOut.activeUs * fit)
  }

  var isAnimated: Bool { animIn.activeUs > 0 || animOut.activeUs > 0 }

  var isTypewriter: Bool { animIn.kind == "typewriter" || animOut.kind == "typewriter" }
}
