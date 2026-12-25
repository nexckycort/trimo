import {
  evaluateTextPlacement,
  isInTextBlock,
  type Project,
  textBlockFrame,
  type TextOverlay,
  type TextPlacement,
} from '@trimo/core'
import { textPlacementAt } from '../timeline/keyframes'

export type BlockBox = {
  dx: number
  dy: number
  width: number
  height: number
  sizes: { min: number; max: number }
}

export const blockBoxOf = (
  project: Project,
  text: TextOverlay
): BlockBox | null => {
  if (!isInTextBlock(text)) return null
  const frame = textBlockFrame(project, text.id, text.startUs)
  if (!frame) return null
  const anchor = evaluateTextPlacement(text, text.startUs)
  return {
    dx: (frame.x - anchor.x) / frame.size,
    dy: (frame.y - anchor.y) / frame.size,
    width: frame.width / frame.size,
    height: frame.height / frame.size,
    sizes: frame.sizes,
  }
}

export const boxPlacementAt = (
  text: TextOverlay,
  box: BlockBox | null,
  timeUs: number
): TextPlacement => {
  'worklet'
  const placement = textPlacementAt(text, timeUs)
  if (!box) return placement
  return {
    x: placement.x + box.dx * placement.size,
    y: placement.y + box.dy * placement.size,
    size: placement.size,
  }
}

type Size = { width: number; height: number }

export const carriedPlacement = (
  member: TextPlacement,
  from: TextPlacement,
  to: TextPlacement,
  degrees: number,
  frame: Size
): TextPlacement => {
  'worklet'
  const scale = to.size / from.size
  const angle = (degrees * Math.PI) / 180
  const dx = (member.x - from.x) * scale * frame.width
  const dy = (member.y - from.y) * scale * frame.height
  return {
    x: to.x + (dx * Math.cos(angle) - dy * Math.sin(angle)) / frame.width,
    y: to.y + (dx * Math.sin(angle) + dy * Math.cos(angle)) / frame.height,
    size: member.size * scale,
  }
}
