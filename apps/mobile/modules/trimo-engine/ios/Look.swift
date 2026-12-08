import CoreImage
import CoreImage.CIFilterBuiltins

struct TimelineAdjust: Decodable, Equatable {
  let brightness: Double
  let contrast: Double
  let saturation: Double
  let temperature: Double
  let tint: Double
  let vignette: Double
  let exposure: Double
  let highlights: Double
  let shadows: Double
  let sharpen: Double
  let fade: Double

  var isColorNeutral: Bool {
    brightness == 0 && contrast == 0 && saturation == 0 && temperature == 0 && tint == 0 && exposure == 0 && fade == 0
  }

  var isToned: Bool {
    highlights != 0 || shadows != 0
  }

  // Mirrors EngineAdjust.colorMatrix on Android, applied to gamma-encoded values like Media3's SDR pipeline.
  func colorMatrix() -> CIFilter {
    let gain = 1 + contrast * 0.5
    let amount = 1 + saturation
    let exposed = pow(2, exposure)
    let faded = 1 - fade * 0.25
    let lift = fade * 0.2
    let luma = [0.2126, 0.7152, 0.0722]
    let channel = [1 + temperature * 0.1, 1 - tint * 0.1, 1 - temperature * 0.1].map { $0 * faded }
    let shift = (brightness * 0.25 - 0.5) * gain + 0.5
    let rows = (0..<3).map { row in
      (0..<3).map { column in
        channel[row] * ((1 - amount) * luma[column] + (row == column ? amount : 0)) * gain * exposed
      }
    }
    let filter = CIFilter.colorMatrix()
    filter.rVector = CIVector(x: rows[0][0], y: rows[0][1], z: rows[0][2], w: 0)
    filter.gVector = CIVector(x: rows[1][0], y: rows[1][1], z: rows[1][2], w: 0)
    filter.bVector = CIVector(x: rows[2][0], y: rows[2][1], z: rows[2][2], w: 0)
    filter.biasVector = CIVector(
      x: channel[0] * shift + lift,
      y: channel[1] * shift + lift,
      z: channel[2] * shift + lift,
      w: 0
    )
    return filter
  }
}

struct TimelineLut: Decodable, Equatable {
  let uri: String
  let intensity: Double
}

struct TimelineChroma: Decodable, Equatable, Hashable {
  let color: String
  let similarity: Double
  let smoothness: Double
  let spill: Double
}

struct TimelineMask: Decodable, Equatable, Hashable {
  let shape: String
  let feather: Double
  let invert: Bool
}

struct ColorCube {
  let dimension: Int
  let data: Data
  var intensity: Double = 1
}

struct Look {
  let adjust: TimelineAdjust
  let lut: ColorCube?
  let chroma: ColorCube?
  let mask: CIImage?

  var isNeutral: Bool {
    adjust.isColorNeutral && !adjust.isToned && adjust.sharpen == 0 && adjust.vignette == 0 && lut == nil && chroma == nil &&
      mask == nil
  }

  func filter(in extent: CGRect) -> LookFilter? {
    isNeutral ? nil : LookFilter(look: self, extent: extent)
  }
}

final class LookFilter {
  private static let linear = CGColorSpace(name: CGColorSpace.linearSRGB)!

  private let toGamma: CIFilter?
  private let toLinear: CIFilter?
  private let sharpen: LookKernels.Sharpen?
  private let tone: CIVector?
  private let chroma: CIFilter?
  private let matrix: CIFilter?
  private let lut: CIFilter?
  private let lutMix: CIFilter?
  private let shaded: CIFilter?
  private let vignette: CIFilter?
  private let masked: CIFilter?

  init(look: Look, extent: CGRect) {
    let chroma = look.chroma.map(Self.cube)
    let matrix = look.adjust.isColorNeutral ? nil : look.adjust.colorMatrix()
    let lut = look.lut.map(Self.cube)
    let ramp = look.adjust.vignette == 0 ? nil : Self.vignette(look.adjust.vignette, in: extent)
    let sharpen = look.adjust.sharpen == 0 ? nil : LookKernels.Sharpen(amount: look.adjust.sharpen, in: extent)
    let tone = look.adjust.isToned ? CIVector(x: look.adjust.shadows, y: look.adjust.highlights) : nil
    let grades = chroma != nil || matrix != nil || lut != nil || ramp != nil || sharpen != nil || tone != nil
    self.sharpen = sharpen
    self.tone = tone
    self.chroma = chroma
    self.matrix = matrix
    self.lut = lut
    lutMix = look.lut.flatMap { cube -> CIFilter? in
      guard cube.intensity < 1 else { return nil }
      let filter = CIFilter.dissolveTransition()
      filter.time = Float(max(cube.intensity, 0))
      return filter
    }
    shaded = ramp?.shade
    vignette = ramp?.blend
    toGamma = grades ? CIFilter.linearToSRGBToneCurve() : nil
    toLinear = grades ? CIFilter.sRGBToneCurveToLinear() : nil
    masked = look.mask.map { mask in
      let filter = CIFilter.blendWithMask()
      filter.backgroundImage = CIImage.empty()
      filter.maskImage = mask
      return filter
    }
  }

  func apply(to image: CIImage) -> CIImage {
    let gamma = image.filtered(by: toGamma)
    let sharpened = sharpen?.apply(to: gamma) ?? gamma
    let matrixed = sharpened.filtered(by: chroma).filtered(by: matrix)
    let ungraded = tone.flatMap { LookKernels.tone(matrixed, amounts: $0) } ?? matrixed
    var graded = ungraded.filtered(by: lut)
    if let lutMix {
      lutMix.setValue(ungraded, forKey: kCIInputImageKey)
      lutMix.setValue(graded, forKey: kCIInputTargetImageKey)
      graded = lutMix.outputImage ?? graded
      lutMix.setValue(nil, forKey: kCIInputImageKey)
      lutMix.setValue(nil, forKey: kCIInputTargetImageKey)
    }
    if let shaded, let vignette {
      vignette.setValue(graded.filtered(by: shaded), forKey: kCIInputImageKey)
      vignette.setValue(graded, forKey: kCIInputBackgroundImageKey)
      graded = vignette.outputImage ?? graded
      vignette.setValue(nil, forKey: kCIInputImageKey)
      vignette.setValue(nil, forKey: kCIInputBackgroundImageKey)
    }
    return graded.filtered(by: toLinear).filtered(by: masked)
  }

  private static func cube(_ cube: ColorCube) -> CIFilter {
    let filter = CIFilter.colorCube()
    filter.cubeDimension = Float(cube.dimension)
    filter.cubeData = cube.data
    return filter
  }

  // Blends a darkened (or lightened) copy in through a radial ramp, which keeps the layer's alpha.
  private static func vignette(_ amount: Double, in extent: CGRect) -> (shade: CIFilter, blend: CIFilter) {
    let shade = CIFilter.colorMatrix()
    let keep = CGFloat(1 - abs(amount))
    shade.rVector = CIVector(x: keep, y: 0, z: 0, w: 0)
    shade.gVector = CIVector(x: 0, y: keep, z: 0, w: 0)
    shade.bVector = CIVector(x: 0, y: 0, z: keep, w: 0)
    if amount < 0 {
      shade.biasVector = CIVector(x: 1 - keep, y: 1 - keep, z: 1 - keep, w: 0)
    }
    let halfDiagonal = hypot(extent.width, extent.height) / 2
    let ramp = CIFilter.radialGradient()
    ramp.center = CGPoint(x: extent.midX, y: extent.midY)
    ramp.radius0 = Float(halfDiagonal * 0.4)
    ramp.radius1 = Float(halfDiagonal)
    ramp.color0 = CIColor(red: 0, green: 0, blue: 0, alpha: 1, colorSpace: linear) ?? .black
    ramp.color1 = CIColor(red: 1, green: 1, blue: 1, alpha: 1, colorSpace: linear) ?? .white
    let blend = CIFilter.blendWithMask()
    blend.maskImage = ramp.outputImage?.cropped(to: extent)
    return (shade: shade, blend: blend)
  }
}
