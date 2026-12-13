const clamp = (value: number) => (value < 0 ? 0 : value > 255 ? 255 : value)

export function i420ToRgba(
  planes: Uint8Array,
  width: number,
  height: number,
  out: Uint8ClampedArray
) {
  const chromaWidth = width >> 1
  const uOffset = width * height
  const vOffset = uOffset + chromaWidth * (height >> 1)
  for (let y = 0; y < height; y++) {
    const chromaRow = (y >> 1) * chromaWidth
    for (let x = 0; x < width; x++) {
      const luma = (planes[y * width + x]! - 16) / 219
      const cb =
        ((planes[uOffset + chromaRow + (x >> 1)]! - 128) / 224) * 1.8556
      const cr =
        ((planes[vOffset + chromaRow + (x >> 1)]! - 128) / 224) * 1.5748
      const r = luma + cr
      const b = luma + cb
      const g = (luma - 0.2126 * r - 0.0722 * b) / 0.7152
      const at = (y * width + x) * 4
      out[at] = clamp(Math.round(r * 255))
      out[at + 1] = clamp(Math.round(g * 255))
      out[at + 2] = clamp(Math.round(b * 255))
      out[at + 3] = 255
    }
  }
}
