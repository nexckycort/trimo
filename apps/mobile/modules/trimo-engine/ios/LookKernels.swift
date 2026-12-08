import CoreImage

// Sharpen, shadows and highlights mirror LookEffects.kt and the web engine's look shader.
enum LookKernels {
  struct Sharpen {
    private let reach: CGFloat
    private let amount: CGFloat

    init?(amount: Double, in extent: CGRect) {
      guard amount > 0, LookKernels.sharpenKernel != nil else { return nil }
      reach = max(1, min(extent.width, extent.height) / 720)
      self.amount = CGFloat(min(amount, 1))
    }

    func apply(to image: CIImage) -> CIImage {
      guard let kernel = LookKernels.sharpenKernel else { return image }
      let reach = reach
      let output = kernel.apply(
        extent: image.extent,
        roiCallback: { _, rect in rect.insetBy(dx: -reach, dy: -reach) },
        arguments: [image.clampedToExtent(), CIVector(x: reach, y: amount)]
      )
      return output?.cropped(to: image.extent) ?? image
    }
  }

  static func tone(_ image: CIImage, amounts: CIVector) -> CIImage? {
    toneKernel?.apply(extent: image.extent, arguments: [image, amounts])
  }

  private static let sharpenKernel = CIKernel(source: """
    kernel vec4 sharpen(sampler src, vec2 params) {
      vec2 at = destCoord();
      vec4 center = unpremultiply(sample(src, samplerTransform(src, at)));
      vec3 around = (
        unpremultiply(sample(src, samplerTransform(src, at + vec2(params.x, 0.0)))).rgb +
        unpremultiply(sample(src, samplerTransform(src, at - vec2(params.x, 0.0)))).rgb +
        unpremultiply(sample(src, samplerTransform(src, at + vec2(0.0, params.x)))).rgb +
        unpremultiply(sample(src, samplerTransform(src, at - vec2(0.0, params.x)))).rgb) * 0.25;
      vec3 rgb = clamp(center.rgb + (center.rgb - around) * params.y * 1.5, 0.0, 1.0);
      return premultiply(vec4(rgb, center.a));
    }
    """)

  private static let toneKernel = CIColorKernel(source: """
    kernel vec4 tone(__sample color, vec2 amounts) {
      vec4 straight = unpremultiply(color);
      vec3 rgb = clamp(straight.rgb, 0.0, 1.0);
      float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
      float lift = amounts.x * (1.0 - smoothstep(0.0, 0.55, luma)) + amounts.y * smoothstep(0.45, 1.0, luma);
      return premultiply(vec4(clamp(rgb + lift * 0.25, 0.0, 1.0), straight.a));
    }
    """)
}
