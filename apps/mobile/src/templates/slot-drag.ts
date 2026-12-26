import { Spacing } from '@trimo/theme'

export const CHIP_WIDTH = 60
export const CHIP_HEIGHT = 76
const EDGE_PX = 48
const MAX_SCROLL_PX_PER_FRAME = 10
const PITCH = CHIP_WIDTH + Spacing.sm

export const slotLeft = (index: number) => {
  'worklet'
  return Spacing.lg + index * PITCH
}

export const slotAt = (x: number, count: number) => {
  'worklet'
  const index = Math.floor((x - Spacing.lg + Spacing.sm / 2) / PITCH)
  return Math.min(Math.max(index, 0), count - 1)
}

export const slotIndexAt = (starts: readonly number[], timeUs: number) => {
  'worklet'
  return Math.max(
    starts.findLastIndex((startUs) => startUs <= timeUs),
    0
  )
}

export const centerScroll = (index: number, width: number, count: number) => {
  'worklet'
  const end = Math.max(0, slotLeft(count) - Spacing.sm + Spacing.lg - width)
  return Math.min(
    Math.max(slotLeft(index) + CHIP_WIDTH / 2 - width / 2, 0),
    end
  )
}

export const edgeScroll = (
  x: number,
  width: number,
  scrollX: number,
  count: number
) => {
  'worklet'
  const end = Math.max(0, slotLeft(count) - Spacing.sm + Spacing.lg - width)
  const push =
    x < EDGE_PX
      ? (x - EDGE_PX) / EDGE_PX
      : Math.max(0, x - width + EDGE_PX) / EDGE_PX
  const step = Math.min(Math.max(push, -1), 1) * MAX_SCROLL_PX_PER_FRAME
  return Math.min(Math.max(scrollX + step, 0), end)
}
