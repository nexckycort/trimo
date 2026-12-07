import CoreImage
import CoreImage.CIFilterBuiltins
import CoreMedia

struct TimelineFilter: Decodable, Equatable {
  let kind: String
  let intensity: Double
}

struct TimelineFilterSegment: Decodable, Equatable {
  let startUs: Double
  let endUs: Double
  let kind: String
  let intensity: Double
}

struct FilterLayer {
  let timeRange: CMTimeRange
  let filter: ClipFilter

  init?(_ segment: TimelineFilterSegment) {
    guard segment.endUs > segment.startUs,
      let filter = ClipFilter(TimelineFilter(kind: segment.kind, intensity: segment.intensity))
    else { return nil }
    self.filter = filter
    timeRange = CMTimeRange(start: cmTime(us: segment.startUs), end: cmTime(us: segment.endUs))
  }
}

final class ClipFilter {
  private let filter: CIFilter
  private let mix: (CIFilter & CIDissolveTransition)?
  private let toGamma: CIFilter?
  private let toLinear: CIFilter?

  init?(_ source: TimelineFilter?) {
    guard let source, source.intensity > 0 else { return nil }
    if let grade = VideoFilters.grade(source.kind, intensity: source.intensity) {
      filter = grade
      mix = nil
      toGamma = CIFilter.linearToSRGBToneCurve()
      toLinear = CIFilter.sRGBToneCurveToLinear()
      return
    }
    guard let filter = VideoFilters.make(source.kind) else { return nil }
    self.filter = filter
    let dissolve = CIFilter.dissolveTransition()
    dissolve.time = Float(source.intensity)
    mix = source.intensity < 1 ? dissolve : nil
    toGamma = nil
    toLinear = nil
  }

  func apply(to image: CIImage) -> CIImage {
    let filtered = image.filtered(by: toGamma).filtered(by: filter).filtered(by: toLinear)
    guard let mix else { return filtered }
    mix.inputImage = image
    mix.targetImage = filtered
    defer {
      mix.inputImage = nil
      mix.targetImage = nil
    }
    return mix.outputImage ?? filtered
  }
}

enum VideoFilters {
  static func make(_ kind: String) -> CIFilter? {
    switch kind {
    case "mono":
      return CIFilter.photoEffectMono()
    case "sepia":
      let filter = CIFilter.sepiaTone()
      filter.intensity = 0.9
      return filter
    case "vivid":
      return colorControls(saturation: 1.4, contrast: 1.1, brightness: 0)
    case "warm":
      return channelScale(red: 1.08, blue: 0.86)
    case "cool":
      return channelScale(red: 0.88, blue: 1.1)
    case "fade":
      return colorControls(saturation: 0.7, contrast: 0.75, brightness: 0.03)
    default:
      return nil
    }
  }

  private static let grades: [String: [CGFloat]] = [
    "goldenNight": [
      1.5278, -0.1466, -0.0148, -0.1432,
      -0.0389, 1.2721, -0.0132, -0.14,
      -0.0296, -0.0995, 1.0562, -0.1036,
    ],
    "highSaturation": [
      1.7316, -0.5046, -0.0509, -0.063,
      -0.1429, 1.3114, -0.0485, -0.06,
      -0.1357, -0.4566, 1.6563, -0.057,
    ],
    "tealOrange": [
      1.4513, -0.1392, -0.0141, -0.129,
      -0.0351, 1.147, -0.0119, -0.05,
      -0.0281, -0.0944, 1.0025, 0.05,
    ],
    "lasVegas": [
      1.5332, -0.3336, -0.0337, 0.007,
      -0.0937, 1.228, -0.0318, -0.0012,
      -0.0865, -0.2911, 1.3953, -0.0288,
    ],
    "orangeGreen": [
      1.3271, -0.0457, -0.0046, -0.1284,
      -0.0119, 1.1359, -0.004, -0.02,
      -0.0093, -0.0312, 0.9141, -0.0168,
    ],
    "goodNight": [
      1.426, -0.1762, -0.0178, -0.206,
      -0.0429, 1.0654, -0.0146, -0.114,
      -0.0357, -0.1202, 0.9959, 0.035,
    ],
  ]

  static func grade(_ kind: String, intensity: Double) -> CIFilter? {
    guard let rows = grades[kind] else { return nil }
    let amount = CGFloat(min(intensity, 1))
    func value(_ row: Int, _ column: Int) -> CGFloat {
      let identity: CGFloat = row == column ? 1 : 0
      return identity + (rows[row * 4 + column] - identity) * amount
    }
    func vector(_ row: Int) -> CIVector {
      CIVector(x: value(row, 0), y: value(row, 1), z: value(row, 2), w: 0)
    }
    let filter = CIFilter.colorMatrix()
    filter.rVector = vector(0)
    filter.gVector = vector(1)
    filter.bVector = vector(2)
    filter.biasVector = CIVector(x: value(0, 3), y: value(1, 3), z: value(2, 3), w: 0)
    return filter
  }

  private static func colorControls(saturation: Float, contrast: Float, brightness: Float) -> CIFilter {
    let filter = CIFilter.colorControls()
    filter.saturation = saturation
    filter.contrast = contrast
    filter.brightness = brightness
    return filter
  }

  private static func channelScale(red: CGFloat, blue: CGFloat) -> CIFilter {
    let filter = CIFilter.colorMatrix()
    filter.rVector = CIVector(x: red, y: 0, z: 0, w: 0)
    filter.bVector = CIVector(x: 0, y: 0, z: blue, w: 0)
    return filter
  }
}

extension CIImage {
  func filtered(by filter: CIFilter?) -> CIImage {
    guard let filter else { return self }
    filter.setValue(self, forKey: kCIInputImageKey)
    defer { filter.setValue(nil, forKey: kCIInputImageKey) }
    return filter.outputImage ?? self
  }
}
