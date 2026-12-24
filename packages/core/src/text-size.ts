import { isDecoration } from './decorations.ts'
import type { TextOverlay } from './project.ts'

export const MIN_TEXT_SIZE = 0.02
export const MAX_TEXT_SIZE = 0.2
const MIN_LAYER_SIZE = 0.004
const MAX_BLOCK_TEXT_SIZE = 0.3
const MAX_DECORATION_SIZE = 0.6
const SAME_SIZE = 1e-6

export type SizeRange = { min: number; max: number }

type Sized = Pick<TextOverlay, 'font' | 'block' | 'size' | 'keyframes'>

export const textSizeRange = (text: Sized): SizeRange => {
  const sizes = [text.size, ...text.keyframes.map((keyframe) => keyframe.size)]
  const range = kindRange(text)
  return {
    min: Math.min(range.min, ...sizes),
    max: Math.max(range.max, ...sizes),
  }
}

export const steadyTextSize = (text: Sized): number | undefined =>
  text.keyframes.every(
    (keyframe) => Math.abs(keyframe.size - text.size) < SAME_SIZE
  )
    ? text.size
    : undefined

const kindRange = (text: Sized): SizeRange => {
  if (isDecoration(text))
    return { min: MIN_LAYER_SIZE, max: MAX_DECORATION_SIZE }
  if (text.block !== undefined)
    return { min: MIN_LAYER_SIZE, max: MAX_BLOCK_TEXT_SIZE }
  return { min: MIN_TEXT_SIZE, max: MAX_TEXT_SIZE }
}
