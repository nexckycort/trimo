import {
  isNeutral,
  type EngineOverlay,
  type EngineSegment,
  type MaskShape,
} from '@trimo/core'
import { adjustmentMatrix, composeColor, filterMatrix } from './color.ts'

export type LayerLook =
  | Pick<
      EngineSegment,
      'adjust' | 'filter' | 'lut' | 'mask' | 'width' | 'height'
    >
  | Pick<EngineOverlay, 'adjust' | 'chroma' | 'mask' | 'width' | 'height'>

const SHAPES: Record<MaskShape, number> = {
  circle: 1,
  rect: 2,
  heart: 3,
  star: 4,
  linear: 5,
  mirror: 6,
}
export const LOOK_BYTES = 60 * Float32Array.BYTES_PER_ELEMENT

export const lookParameters = (
  item: LayerLook | undefined,
  lutReady: boolean
) => {
  const values = new Float32Array(LOOK_BYTES / Float32Array.BYTES_PER_ELEMENT)
  const filter = item && 'filter' in item ? item.filter : null
  const mask = item?.mask
  const chroma = item && 'chroma' in item ? item.chroma : null
  const intensity =
    lutReady && item && 'lut' in item ? (item.lut?.intensity ?? 0) : 0
  if (
    !item ||
    (!filter?.intensity &&
      !mask &&
      !chroma &&
      !intensity &&
      isNeutral(item.adjust))
  )
    return values
  const adjust = adjustmentMatrix(item.adjust)
  const preset = filter?.intensity ? filterMatrix(filter) : undefined
  const separatePreset =
    preset !== undefined &&
    (item.adjust.vignette !== 0 || ('lut' in item && item.lut !== null))
  if (preset && !separatePreset) {
    composeColor(values, adjust, preset)
    values[15] = 1
  } else {
    values.set(adjust)
  }
  if (separatePreset) values.set(preset, 28)
  values.set(
    [item.adjust.shadows, item.adjust.highlights, item.adjust.sharpen],
    44
  )
  if (chroma) {
    const rgb = Number.parseInt(chroma.color.slice(1), 16)
    const red = (rgb >> 16) / 255
    const green = ((rgb >> 8) & 255) / 255
    const blue = (rgb & 255) / 255
    values.set(
      [
        -0.100644 * red - 0.338572 * green + 0.439216 * blue + 0.5,
        0.439216 * red - 0.398942 * green - 0.040274 * blue + 0.5,
        chroma.similarity,
        chroma.smoothness,
      ],
      16
    )
  }
  values.set(
    [
      intensity,
      item.adjust.vignette,
      chroma?.spill ?? -1,
      separatePreset ? 2 : 1,
    ],
    20
  )
  values.set(
    [
      Math.max(item.width, 1),
      Math.max(item.height, 1),
      mask ? SHAPES[mask.shape] * (mask.invert ? -1 : 1) : 0,
      0,
    ],
    24
  )
  if (mask) {
    values.set([...mask.toMaskX, mask.inner], 48)
    values.set([...mask.toMaskY, mask.outer], 52)
    values.set([mask.extentX, mask.extentY], 56)
  }
  return values
}
