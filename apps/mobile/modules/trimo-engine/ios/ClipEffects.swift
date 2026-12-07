import CoreImage
import CoreImage.CIFilterBuiltins

struct TimelineEffect: Decodable, Equatable {
  let kind: String
  let intensity: Double
}

// One kernel on the framed clip, only for clips with an effect (ADR 10). The bodies mirror ClipEffects.kt and the web engine's effect.ts.
final class ClipEffect {
  private let kernel: CIKernel
  private let intensity: Double
  private let startUs: Double
  private let toGamma = CIFilter.linearToSRGBToneCurve()
  private let toLinear = CIFilter.sRGBToneCurveToLinear()

  init?(_ source: TimelineEffect?, startUs: Double) {
    guard let source, source.intensity > 0, let kernel = ClipEffects.kernel(source.kind) else { return nil }
    self.kernel = kernel
    intensity = min(source.intensity, 1)
    self.startUs = startUs
  }

  func apply(to image: CIImage, canvas: CGRect, timeUs: Double) -> CIImage {
    let input = image.cropped(to: canvas).filtered(by: toGamma).clampedToExtent()
    let params = CIVector(
      x: canvas.width,
      y: canvas.height,
      z: CGFloat(max(timeUs - startUs, 0) / 1_000_000),
      w: CGFloat(intensity)
    )
    let output = kernel.apply(extent: canvas, roiCallback: { _, _ in canvas }, arguments: [input, params]) ?? image
    return output.filtered(by: toLinear).cropped(to: canvas)
  }
}

enum ClipEffects {
  private static let lock = NSLock()
  private static var compiled: [String: CIKernel] = [:]

  static func kernel(_ kind: String) -> CIKernel? {
    guard let body = bodies[kind] else { return nil }
    return lock.withLock {
      if let kernel = compiled[kind] { return kernel }
      let kernel = CIKernel(source: header + "kernel vec4 effect(sampler src, vec4 params) {\n" + prologue + body + epilogue)
      compiled[kind] = kernel
      return kernel
    }
  }

  // params: canvas width and height in pixels, seconds since the clip starts, intensity. Coordinates point down like the other engines'.
  private static let header = """
    vec3 tap(sampler src, vec2 size, vec2 p) {
      p = clamp(p, 0.0, 1.0);
      vec2 pixel = vec2(p.x * size.x, (1.0 - p.y) * size.y);
      return sample(src, samplerTransform(src, pixel)).rgb;
    }

    float hash(vec2 p) {
      vec3 q = fract(vec3(p.x, p.y, p.x) * 0.1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }

    float luma(vec3 color) {
      return dot(color, vec3(0.2126, 0.7152, 0.0722));
    }

    """

  private static let prologue = """
      vec2 size = params.xy;
      vec2 at = destCoord();
      vec2 uv = vec2(at.x / size.x, 1.0 - at.y / size.y);
      float t = params.z;
      float k = params.w;
      vec3 color;

    """

  private static let epilogue = """
      return vec4(clamp(color, 0.0, 1.0), 1.0);
    }
    """

  private static let bodies: [String: String] = [
    "glitch": """
      float seed = floor(t * 10.0);
      float burst = step(0.45, hash(vec2(seed, 7.0)));
      float band = floor(uv.y * 18.0);
      float shift = (hash(vec2(band, seed + 31.0)) - 0.5) * 0.16 * k * burst * step(0.6, hash(vec2(band, seed)));
      float split = 0.012 * k * (0.35 + burst);
      vec2 p = vec2(uv.x + shift, uv.y);
      color = vec3(tap(src, size, p + vec2(split, 0.0)).r, tap(src, size, p).g, tap(src, size, p - vec2(split, 0.0)).b);

    """,
    "shake": """
      float amount = 0.035 * k;
      vec2 offset = amount * vec2(
        0.6 * sin(t * 41.0) + 0.4 * sin(t * 27.0 + 1.7),
        0.6 * sin(t * 37.0 + 0.5) + 0.4 * sin(t * 23.0 + 2.9));
      color = tap(src, size, (uv - 0.5) * (1.0 - 2.0 * amount) + 0.5 + offset);

    """,
    "flash": """
      float decay = 1.0 - fract(t / 0.8);
      decay *= decay;
      color = mix(tap(src, size, uv), vec3(1.0), k * decay * decay);

    """,
    "zoomPulse": """
      float decay = 1.0 - fract(t / 0.6);
      color = tap(src, size, (uv - 0.5) / (1.0 + 0.18 * k * decay * decay * decay) + 0.5);

    """,
    "vhs": """
      vec2 p = vec2(uv.x + 0.004 * k * sin(uv.y * 24.0 + t * 6.0), uv.y);
      float bleed = 0.006 * k;
      color = vec3(tap(src, size, p + vec2(bleed, 0.0)).r, tap(src, size, p).g, tap(src, size, p - vec2(bleed, 0.0)).b);
      color = mix(color, vec3(luma(color)), 0.25 * k);
      color *= 1.0 - 0.3 * k * (0.5 + 0.5 * cos(uv.y * 1507.9645));
      color += (hash(floor(uv * size * 0.5) + floor(t * 24.0) * vec2(17.0, 59.0)) - 0.5) * 0.18 * k;

    """,
    "motionBlur": """
      float reach = 0.05 * k;
      color = vec3(0.0);
      for (int i = 0; i < 9; i++) {
        color += tap(src, size, vec2(uv.x + (float(i) / 8.0 - 0.5) * reach, uv.y));
      }
      color /= 9.0;

    """,
    "vignette": """
      vec2 aspect = vec2(size.x / size.y, 1.0);
      float reach = length((uv - 0.5) * aspect) / length(0.5 * aspect);
      color = tap(src, size, uv) * (1.0 - 0.85 * k * smoothstep(0.35, 1.0, reach));

    """,
    "sparkle": """
      color = tap(src, size, uv);
      vec2 g = vec2(0.012 * size.y / size.x, 0.012);
      vec3 glow = max(tap(src, size, uv + g) - 0.6, 0.0) + max(tap(src, size, uv - g) - 0.6, 0.0)
        + max(tap(src, size, uv + vec2(g.x, -g.y)) - 0.6, 0.0) + max(tap(src, size, uv + vec2(-g.x, g.y)) - 0.6, 0.0);
      vec2 cells = uv * size / (min(size.x, size.y) / 14.0);
      vec2 cell = floor(cells);
      float h = hash(cell);
      vec2 s = fract(cells) - 0.5 - (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.5;
      float wave = 0.5 + 0.5 * sin(t * 6.0 + h * 40.0);
      wave = wave * wave * wave;
      float star = max(0.0, 1.0 - abs(s.x) * 12.0) * max(0.0, 1.0 - abs(s.y) * 2.5)
        + max(0.0, 1.0 - abs(s.y) * 12.0) * max(0.0, 1.0 - abs(s.x) * 2.5);
      star *= wave * wave * step(0.82, h) * smoothstep(0.35, 0.8, luma(color));
      color += k * (glow * 0.6 + star * 1.2);

    """,
    "mirror": """
      color = mix(tap(src, size, uv), tap(src, size, vec2(0.5 - abs(uv.x - 0.5), uv.y)), k);

    """,
  ]
}
