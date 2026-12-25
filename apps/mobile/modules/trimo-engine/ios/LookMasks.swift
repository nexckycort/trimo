import CoreGraphics
import CoreImage

struct TimelineMask: Decodable, Equatable {
  let shape: String
  let invert: Bool
  let toMaskX: [Double]
  let toMaskY: [Double]
  let inner: Double
  let outer: Double
  let extentX: Double
  let extentY: Double

  var isValid: Bool { toMaskX.count == 3 && toMaskY.count == 3 }
}

final class MaskFilter {
  private let mask: TimelineMask
  private let size: CGSize
  private let kernel: CIColorKernel
  private let shape: CIVector
  private var placement: CGAffineTransform?
  private var rows = (x: CIVector(), y: CIVector())

  init?(_ mask: TimelineMask, size: CGSize) {
    guard mask.isValid, size.width > 0, size.height > 0, let kernel = MaskKernels.kernel(for: mask.shape) else { return nil }
    self.mask = mask
    self.size = size
    self.kernel = kernel
    shape = CIVector(x: mask.extentX, y: mask.extentY, z: mask.invert ? 1 : 0, w: 0)
  }

  // `placement` takes the upright source picture to the space the image is already in.
  func apply(to image: CIImage, placement: CGAffineTransform = .identity) -> CIImage {
    if self.placement != placement {
      self.placement = placement
      let inverse = placement.inverted()
      rows = (row(mask.toMaskX, ramp: mask.inner, through: inverse), row(mask.toMaskY, ramp: mask.outer, through: inverse))
    }
    return kernel.apply(extent: image.extent, arguments: [image, rows.x, rows.y, shape]) ?? image
  }

  // The mask reads the picture from its top, and Core Image counts from the bottom.
  private func row(_ values: [Double], ramp: Double, through inverse: CGAffineTransform) -> CIVector {
    let across = values[0] / size.width
    let down = values[1] / size.height
    return CIVector(
      x: across * inverse.a - down * inverse.b,
      y: across * inverse.c - down * inverse.d,
      z: across * inverse.tx - down * inverse.ty + values[1] + values[2],
      w: ramp
    )
  }
}

// The shapes mirror MaskShader.kt and the web engine's look shader so every platform cuts the same outline.
enum MaskKernels {
  static func kernel(for shape: String) -> CIColorKernel? { kernels[shape] }

  private static let kernels: [String: CIColorKernel] = distances.compactMapValues { distance in
    CIColorKernel(source: """
      \(distance)
      kernel vec4 shapeMask(__sample color, vec4 rowX, vec4 rowY, vec4 shape) {
        vec3 at = vec3(destCoord(), 1.0);
        vec2 q = vec2(dot(rowX.xyz, at), dot(rowY.xyz, at));
        float pixel = length(vec2(rowX.x, rowY.x));
        float inside = 1.0 - smoothstep(-max(rowX.w, pixel), max(rowY.w, pixel), shapeDistance(q, shape.xy));
        return color * mix(inside, 1.0 - inside, shape.z);
      }
      """)
  }

  private static let distances = [
    "circle": "float shapeDistance(vec2 q, vec2 extent) { return length(q) - 0.5; }",
    "rect": """
      float shapeDistance(vec2 q, vec2 extent) {
        vec2 d = abs(q) - extent;
        return length(max(d, vec2(0.0))) + min(max(d.x, d.y), 0.0);
      }
      """,
    "heart": """
      float shapeDistance(vec2 q, vec2 extent) {
        vec2 p = vec2(abs(q.x), q.y) * 1.25 + vec2(0.0, 0.6);
        vec2 top = p - vec2(0.0, 1.0);
        vec2 side = p - vec2(0.5 * max(p.x + p.y, 0.0));
        float lobe = length(p - vec2(0.25, 0.75)) - 0.353553;
        float point = sqrt(min(dot(top, top), dot(side, side))) * sign(p.x - p.y);
        return ((p.x + p.y > 1.0) ? lobe : point) / 1.25;
      }
      """,
    "star": """
      float shapeDistance(vec2 q, vec2 extent) {
        vec2 k1 = vec2(0.809017, -0.587785);
        vec2 k2 = vec2(-0.809017, -0.587785);
        vec2 p = vec2(abs(q.x), q.y);
        p = p - 2.0 * max(dot(k1, p), 0.0) * k1;
        p = p - 2.0 * max(dot(k2, p), 0.0) * k2;
        p = vec2(abs(p.x), p.y - 0.5);
        vec2 edge = 0.45 * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
        float h = clamp(dot(p, edge) / dot(edge, edge), 0.0, 0.5);
        return length(p - edge * h) * sign(p.y * edge.x - p.x * edge.y);
      }
      """,
    "linear": "float shapeDistance(vec2 q, vec2 extent) { return -q.y; }",
    "mirror": "float shapeDistance(vec2 q, vec2 extent) { return abs(q.y) - extent.y; }",
  ]
}
