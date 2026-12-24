import Foundation

struct TimelineTextAnimation: Decodable, Equatable {
  let kind: String
  let durationUs: Double
  let unit: String?
  let cursor: Bool?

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
  private static let zoomFrom = 0.3
  private static let spinDegrees = 180.0
  private static let blurRadius = 0.5

  var opacity = 1.0
  var dx = 0.0
  var dy = 0.0
  var scale = 1.0
  var rotation = 0.0
  var blur = 0.0
  var glow = 0.0
  var wave = 0.0
  var wavePhase = 0.0
  var revealFraction = 1.0
  var revealBy = "letter"
  var cursor = false

  init() {}

  init(text: TimelineText, timeUs: Double) {
    let windows = text.animationWindows
    apply(text.animIn, Self.progress(timeUs - text.startUs, windows.inUs), direction: 1)
    apply(text.animOut, Self.progress(text.endUs - timeUs, windows.outUs), direction: -1)
    text.animLoop.apply(to: &self, timeUs: timeUs, fromUs: text.startUs + windows.inUs, toUs: text.endUs - windows.outUs)
    cursor = text.showsCursor(at: timeUs, inUs: windows.inUs, outUs: windows.outUs)
  }

  private mutating func apply(_ animation: TimelineTextAnimation, _ p: Double, direction: Double) {
    guard p < 1 else { return }
    let eased = 1 - (1 - p) * (1 - p) * (1 - p)
    let away = (1 - eased) * Self.slideDistance * direction
    switch animation.kind {
    case "fade":
      opacity *= p
    case "slideUp", "slideDown":
      opacity *= eased
      dy += animation.kind == "slideUp" ? away : -away
    case "slideLeft", "slideRight":
      opacity *= eased
      dx += animation.kind == "slideLeft" ? away : -away
    case "pop":
      let q = p - 1
      opacity *= min(1, p * 3)
      scale *= max(0.01, 1 + 2.70158 * q * q * q + 1.70158 * q * q)
    case "zoom":
      opacity *= min(1, p * 2)
      scale *= Self.zoomFrom + (1 - Self.zoomFrom) * eased
    case "bounce":
      opacity *= min(1, p * 4)
      dy -= (1 - Self.bounceOut(p)) * Self.bounceHeight
    case "blur":
      opacity *= p
      blur = (1 - p) * Self.blurRadius
    case "spin":
      opacity *= min(1, p * 2)
      rotation -= direction * (1 - eased) * Self.spinDegrees
      scale *= 0.5 + 0.5 * eased
    case "glow":
      opacity *= min(1, p * 2)
      glow = 1 - p
    case "typewriter":
      revealFraction = p
      revealBy = animation.unit == "word" ? "word" : "letter"
    case "words":
      revealFraction = p
      revealBy = "wordFade"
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

  var isAnimated: Bool { animIn.activeUs > 0 || animOut.activeUs > 0 || animLoop.kind != "none" }

  var isRevealed: Bool { has("typewriter") || has("words") }

  var isGlowing: Bool { has("glow") || animLoop.kind == "glow" }

  var effectMargin: CGFloat {
    if isGlowing || has("blur") { return 0.6 }
    return animLoop.kind == "wave" ? 0.2 : 0
  }

  private func has(_ kind: String) -> Bool { animIn.kind == kind || animOut.kind == kind }
}
