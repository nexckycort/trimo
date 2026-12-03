import CoreImage
import Foundation
import simd

enum LookAssets {
  private static let luts = Cache<String, ColorCube>()
  private static let chromas = Cache<TimelineChroma, ColorCube>()
  private static let masks = Cache<MaskKey, CIImage>()
  private static let chromaDimension = 32
  private static let maxFileDimension = 65
  private static let maxLutDimension = 64
  private static let resampledDimension = 33
  private static let maxMaskSide: CGFloat = 1024

  static func lut(_ lut: TimelineLut) -> ColorCube? {
    luts.value(for: lut.uri) { parseCube(at: lut.uri).map(cube) }
      .map { ColorCube(dimension: $0.dimension, data: $0.data, intensity: lut.intensity) }
  }

  static func chroma(_ chroma: TimelineChroma) -> ColorCube? {
    chromas.value(for: chroma) { keyCube(chroma) }
  }

  static func mask(_ mask: TimelineMask, size: CGSize) -> CIImage? {
    masks.value(for: MaskKey(mask: mask, width: size.width, height: size.height)) { maskImage(mask, size: size) }
  }

  private final class Cache<Key: Hashable, Value> {
    private let lock = NSLock()
    private var values: [Key: Value] = [:]

    func value(for key: Key, make: () -> Value?) -> Value? {
      if let hit = lock.withLock({ values[key] }) {
        return hit
      }
      guard let made = make() else { return nil }
      lock.withLock {
        if values.count >= 8 {
          values.removeAll()
        }
        values[key] = made
      }
      return made
    }
  }

  private struct MaskKey: Hashable {
    let mask: TimelineMask
    let width: CGFloat
    let height: CGFloat
  }

  private static func parseCube(at uri: String) -> (dimension: Int, rgb: [Float])? {
    guard let text = try? String(contentsOf: resolveMediaURL(uri), encoding: .utf8) else { return nil }
    var dimension = 0
    var rgb: [Float] = []
    for raw in text.split(whereSeparator: \.isNewline) {
      let line = raw.trimmingCharacters(in: .whitespaces)
      guard let first = line.first, first != "#" else { continue }
      if line.hasPrefix("LUT_3D_SIZE") {
        guard let size = Int(line.dropFirst("LUT_3D_SIZE".count).trimmingCharacters(in: .whitespaces)),
              (2...maxFileDimension).contains(size) else { return nil }
        dimension = size
        rgb.reserveCapacity(size * size * size * 3)
        continue
      }
      if first.isLetter { continue }
      let values = line.split(whereSeparator: \.isWhitespace).compactMap { Float($0) }
      guard dimension > 0, values.count == 3 else { return nil }
      rgb.append(contentsOf: values.map { min(max($0, 0), 1) })
    }
    guard dimension > 0, rgb.count == dimension * dimension * dimension * 3 else { return nil }
    return dimension > maxLutDimension ? resample((dimension, rgb), to: resampledDimension) : (dimension, rgb)
  }

  private static func cube(_ cube: (dimension: Int, rgb: [Float])) -> ColorCube {
    let n = cube.dimension
    var rgba = [Float](repeating: 1, count: n * n * n * 4)
    for index in 0..<(n * n * n) {
      for channel in 0..<3 {
        rgba[index * 4 + channel] = cube.rgb[index * 3 + channel]
      }
    }
    return ColorCube(dimension: n, data: rgba.withUnsafeBufferPointer { Data(buffer: $0) })
  }

  private static func resample(_ cube: (dimension: Int, rgb: [Float]), to n: Int) -> (dimension: Int, rgb: [Float]) {
    let size = cube.dimension
    let scale = Float(size - 1) / Float(n - 1)
    var rgb = [Float](repeating: 0, count: n * n * n * 3)
    for index in 0..<(n * n * n) {
      let point = SIMD3(Float(index % n), Float(index / n % n), Float(index / (n * n))) * scale
      let low = SIMD3(
        min(Int(point.x), size - 2),
        min(Int(point.y), size - 2),
        min(Int(point.z), size - 2)
      )
      let t = point - SIMD3(Float(low.x), Float(low.y), Float(low.z))
      func at(_ dr: Int, _ dg: Int, _ db: Int, _ channel: Int) -> Float {
        cube.rgb[((low.x + dr) + size * ((low.y + dg) + size * (low.z + db))) * 3 + channel]
      }
      for channel in 0..<3 {
        let near = lerp(lerp(at(0, 0, 0, channel), at(1, 0, 0, channel), t.x), lerp(at(0, 1, 0, channel), at(1, 1, 0, channel), t.x), t.y)
        let far = lerp(lerp(at(0, 0, 1, channel), at(1, 0, 1, channel), t.x), lerp(at(0, 1, 1, channel), at(1, 1, 1, channel), t.x), t.y)
        rgb[index * 3 + channel] = lerp(near, far, t.z)
      }
    }
    return (n, rgb)
  }

  private static func lerp(_ from: Float, _ to: Float, _ t: Float) -> Float {
    from + (to - from) * t
  }

  // Same keying as the Android look shader, baked into a cube with premultiplied alpha.
  private static func keyCube(_ chroma: TimelineChroma) -> ColorCube? {
    guard let key = rgb(hex: chroma.color) else { return nil }
    let n = chromaDimension
    let keyChroma = cbcr(key)
    var rgba = [Float](repeating: 0, count: n * n * n * 4)
    for index in 0..<(n * n * n) {
      let color = SIMD3<Double>(
        Double(index % n),
        Double(index / n % n),
        Double(index / (n * n))
      ) / Double(n - 1)
      let base = simd_distance(cbcr(color), keyChroma) - chroma.similarity
      let alpha = pow(min(max(base / max(chroma.smoothness, 0.0001), 0), 1), 1.5)
      let spill = pow(min(max(base / max(chroma.spill, 0.0001), 0), 1), 1.5)
      let luma = simd_dot(color, SIMD3(0.2126, 0.7152, 0.0722))
      let despilled = SIMD3(repeating: luma) + (color - SIMD3(repeating: luma)) * spill
      for channel in 0..<3 {
        rgba[index * 4 + channel] = Float(despilled[channel] * alpha)
      }
      rgba[index * 4 + 3] = Float(alpha)
    }
    return ColorCube(dimension: n, data: rgba.withUnsafeBufferPointer { Data(buffer: $0) })
  }

  private static func cbcr(_ color: SIMD3<Double>) -> SIMD2<Double> {
    SIMD2(
      simd_dot(color, SIMD3(-0.100644, -0.338572, 0.439216)) + 0.5,
      simd_dot(color, SIMD3(0.439216, -0.398942, -0.040274)) + 0.5
    )
  }

  private static func rgb(hex: String) -> SIMD3<Double>? {
    guard hex.count == 7, hex.hasPrefix("#"), let value = UInt32(hex.dropFirst(), radix: 16) else { return nil }
    return SIMD3(Double(value >> 16 & 0xFF), Double(value >> 8 & 0xFF), Double(value & 0xFF)) / 255
  }

  private static func maskImage(_ mask: TimelineMask, size: CGSize) -> CIImage? {
    guard size.width > 0, size.height > 0 else { return nil }
    let scale = min(1, maxMaskSide / max(size.width, size.height))
    let width = max(2, Int((size.width * scale).rounded()))
    let height = max(2, Int((size.height * scale).rounded()))
    let side = Double(min(width, height))
    let halfExtent = SIMD2(Double(width), Double(height)) * 0.5 / side
    let edge = max(mask.feather * 0.25, 1 / side)
    var pixels = [UInt8](repeating: 0, count: width * height)
    for row in 0..<height {
      for column in 0..<width {
        let q = SIMD2(
          (Double(column) + 0.5 - Double(width) / 2) / side,
          (Double(height) / 2 - Double(row) - 0.5) / side
        )
        let distance = LookMasks.distance(mask.shape, q, halfExtent: halfExtent)
        let inside = 1 - smoothstep(-edge, edge, distance)
        pixels[row * width + column] = UInt8(((mask.invert ? 1 - inside : inside) * 255).rounded())
      }
    }
    guard
      let space = CGColorSpace(name: CGColorSpace.linearGray),
      let provider = CGDataProvider(data: Data(pixels) as CFData),
      let image = CGImage(
        width: width,
        height: height,
        bitsPerComponent: 8,
        bitsPerPixel: 8,
        bytesPerRow: width,
        space: space,
        bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.none.rawValue),
        provider: provider,
        decode: nil,
        shouldInterpolate: true,
        intent: .defaultIntent
      )
    else { return nil }
    return CIImage(cgImage: image).transformed(by: CGAffineTransform(
      scaleX: size.width / CGFloat(width),
      y: size.height / CGFloat(height)
    ))
  }

  private static func smoothstep(_ low: Double, _ high: Double, _ value: Double) -> Double {
    let t = min(max((value - low) / (high - low), 0), 1)
    return t * t * (3 - 2 * t)
  }
}
