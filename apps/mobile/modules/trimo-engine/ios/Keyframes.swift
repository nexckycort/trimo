import Foundation

struct TimelineKeyframe: Decodable, Equatable {
  let offsetUs: Double
  let transform: TimelineTransform
  let easing: String
}

struct TimelineTextKeyframe: Decodable, Equatable {
  let offsetUs: Double
  let x: Double
  let y: Double
  let size: Double
  let easing: String
}

struct Keyframes {
  private let offsetsUs: [Double]
  private let values: [SIMD8<Double>]
  private let easings: [String]

  init(offsetsUs: [Double], values: [SIMD8<Double>], easings: [String]) {
    self.offsetsUs = offsetsUs
    self.values = values
    self.easings = easings
  }

  var isEmpty: Bool { offsetsUs.isEmpty }

  func evaluate(at offsetUs: Double) -> SIMD8<Double> {
    let last = offsetsUs.count - 1
    var index = 0
    for candidate in 0...last where offsetsUs[candidate] <= offsetUs {
      index = candidate
    }
    let next = min(index + 1, last)
    if index == next || offsetUs <= offsetsUs[index] {
      return values[index]
    }
    let linear = (offsetUs - offsetsUs[index]) / (offsetsUs[next] - offsetsUs[index])
    let t = Self.ease(easings[index], linear)
    var delta = values[next] - values[index]
    delta[Self.rotationLane] = Self.wrapDegrees(delta[Self.rotationLane])
    var value = values[index] + delta * t
    value[Self.rotationLane] = Self.wrapDegrees(value[Self.rotationLane])
    return value
  }

  static let rotationLane = 3

  private static func ease(_ easing: String, _ t: Double) -> Double {
    switch easing {
    case "hold": return 0
    case "easeIn": return t * t * t
    case "easeOut": return 1 - (1 - t) * (1 - t) * (1 - t)
    case "easeInOut": return t * t * (3 - 2 * t)
    default: return t
    }
  }

  private static func wrapDegrees(_ degrees: Double) -> Double {
    if degrees > 180 { return degrees - 360 }
    if degrees < -180 { return degrees + 360 }
    return degrees
  }

  func max(_ channel: Int) -> Double? {
    values.map { $0[channel] }.max()
  }
}

extension TimelineTransform {
  var values: SIMD8<Double> { SIMD8(x, y, scale, rotation, opacity, 0, 0, 0) }
}

extension Keyframes {
  init(_ keyframes: [TimelineKeyframe]) {
    self.init(
      offsetsUs: keyframes.map(\.offsetUs),
      values: keyframes.map(\.transform.values),
      easings: keyframes.map(\.easing)
    )
  }
}

extension TimelineText {
  var animation: Keyframes {
    Keyframes(
      offsetsUs: keyframes.map(\.offsetUs),
      values: keyframes.map { SIMD8($0.x, $0.y, $0.size, 0, 0, 0, 0, 0) },
      easings: keyframes.map(\.easing)
    )
  }
}
