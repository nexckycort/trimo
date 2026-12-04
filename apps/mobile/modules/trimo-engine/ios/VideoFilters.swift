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

  init?(_ source: TimelineFilter?) {
    guard let source, source.intensity > 0, let filter = VideoFilters.make(source.kind) else { return nil }
    self.filter = filter
    let dissolve = CIFilter.dissolveTransition()
    dissolve.time = Float(source.intensity)
    mix = source.intensity < 1 ? dissolve : nil
  }

  func apply(to image: CIImage) -> CIImage {
    let filtered = image.filtered(by: filter)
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
