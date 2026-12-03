import simd

// Signed distances in units of the layer's short side, the same as the Android look shader.
enum LookMasks {
  static func distance(_ shape: String, _ q: SIMD2<Double>, halfExtent: SIMD2<Double>) -> Double {
    switch shape {
    case "rect":
      let d = simd_abs(q) - halfExtent * 0.8
      return simd_length(simd_max(d, .zero)) + min(max(d.x, d.y), 0)
    case "heart":
      return heart(q)
    case "star":
      return star(q)
    default:
      return simd_length(q) - 0.5
    }
  }

  private static func heart(_ q: SIMD2<Double>) -> Double {
    var p = q * 1.25 + SIMD2(0, 0.6)
    p.x = abs(p.x)
    if p.y + p.x > 1 {
      return (simd_length(p - SIMD2(0.25, 0.75)) - 0.353553) / 1.25
    }
    let toTop = simd_length_squared(p - SIMD2(0, 1))
    let toEdge = simd_length_squared(p - SIMD2(repeating: 0.5 * max(p.x + p.y, 0)))
    return sqrt(min(toTop, toEdge)) * sign(p.x - p.y) / 1.25
  }

  private static func star(_ q: SIMD2<Double>) -> Double {
    let k1 = SIMD2(0.809017, -0.587785)
    let k2 = SIMD2(-0.809017, -0.587785)
    var p = SIMD2(abs(q.x), q.y)
    p -= 2 * max(simd_dot(k1, p), 0) * k1
    p -= 2 * max(simd_dot(k2, p), 0) * k2
    p.x = abs(p.x)
    p.y -= 0.5
    let ba = 0.45 * SIMD2(-k1.y, k1.x) - SIMD2(0, 1)
    let h = min(max(simd_dot(p, ba) / simd_dot(ba, ba), 0), 0.5)
    return simd_length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y)
  }

  private static func sign(_ value: Double) -> Double {
    value > 0 ? 1 : value < 0 ? -1 : 0
  }
}
