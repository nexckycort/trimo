import CoreImage
import CoreImage.CIFilterBuiltins

struct TextEffects {
  private static let waveHeight = 0.18
  private static let waveLength = 6.0

  let rendered: CIImage
  let fontSize: CGFloat
  let halo: CIImage?
  let reveal: TextReveal?
  let color: CIColor
  let blur = CIFilter.gaussianBlur()
  let light = CIFilter.colorMatrix()
  let screen = CIFilter.screenBlendMode()

  func image(_ state: TextAnimationState) -> CIImage {
    guard let reveal else { return styled(rendered, state) }
    let cut = RevealCut(fraction: state.revealFraction, by: state.revealBy, count: reveal.count, wordEnds: reveal.wordEnds)
    let shown = cut.shown < reveal.count ? reveal.image(of: rendered, cut: cut) : styled(rendered, state)
    guard state.cursor else { return shown }
    return reveal.cursor(after: cut.shown, fontSize: fontSize, color: color).composited(over: shown)
  }

  private func styled(_ image: CIImage, _ state: TextAnimationState) -> CIImage {
    if state.wave > 0 { return waving(image, state) }
    if state.glow > 0, let halo { return glowing(image, halo: halo, amount: state.glow) }
    guard state.blur > 0 else { return image }
    // A Gaussian's sigma is about half the radius the other engines blur by.
    blur.radius = Float(state.blur * Double(fontSize) / 2)
    return image.filtered(by: blur).cropped(to: image.extent)
  }

  private func glowing(_ image: CIImage, halo: CIImage, amount: Double) -> CIImage {
    light.aVector = CIVector(x: 0, y: 0, z: 0, w: CGFloat(amount))
    screen.backgroundImage = image
    screen.inputImage = halo.filtered(by: light)
    return screen.outputImage?.cropped(to: image.extent) ?? image
  }

  private func waving(_ image: CIImage, _ state: TextAnimationState) -> CIImage {
    let height = CGFloat(state.wave * Self.waveHeight) * fontSize
    let turns = 2 * CGFloat.pi / (CGFloat(Self.waveLength) * fontSize)
    let output = Self.waveKernel?.apply(
      extent: image.extent,
      roiCallback: { _, rect in rect.insetBy(dx: -1, dy: -height - 1) },
      arguments: [image, CIVector(x: height, y: CGFloat(state.wavePhase), z: turns)]
    )
    return output ?? image
  }

  private static let waveKernel = CIKernel(source: """
    kernel vec4 wave(sampler src, vec3 params) {
      vec2 at = destCoord();
      float lift = params.x * sin(params.y - params.z * at.x);
      return sample(src, samplerTransform(src, at + vec2(0.0, lift)));
    }
    """)
}
