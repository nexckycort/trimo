import { evaluateTextPlacement } from './keyframes.ts'
import type { Project, TextOverlay } from './project.ts'
import { blockMembers, isInTextBlock, turnAround } from './text-block.ts'
import { estimateTextSize } from './text-metrics.ts'
import { blockRange, placeTextBlock } from './text-placement.ts'
import type { SizeRange } from './text-size.ts'
import { textRotationOf } from './text.ts'
import { clamp } from './timeline.ts'

const WRAP_WIDTH = 0.9

export type TextFramePlacement = {
  x: number
  y: number
  size: number
  rotation: number
}

export type TextBlockFrame = TextFramePlacement & {
  width: number
  height: number
  sizes: SizeRange
}

export const textBlockFrame = (
  project: Project,
  textId: string,
  timeUs: number
): TextBlockFrame | undefined => {
  const text = project.texts.find((candidate) => candidate.id === textId)
  if (!text || !isInTextBlock(text)) return undefined
  const aspect = project.canvas.width / project.canvas.height
  const rotation = textRotationOf(text)
  const members = blockMembers(project.texts, textId).map((member) => ({
    ...member,
    ...evaluateTextPlacement(member, timeUs),
  }))
  const anchor = evaluateTextPlacement(text, timeUs)
  const boxes = members.map((member) => {
    const spot = turnAround(member, anchor, -rotation, aspect)
    const reach = reachOf(member, textRotationOf(member) - rotation, aspect)
    return { x: spot.x * aspect, y: spot.y, ...reach }
  })
  const left = Math.min(...boxes.map((box) => box.x - box.halfWidth))
  const right = Math.max(...boxes.map((box) => box.x + box.halfWidth))
  const top = Math.min(...boxes.map((box) => box.y - box.halfHeight))
  const bottom = Math.max(...boxes.map((box) => box.y + box.halfHeight))
  return {
    ...turnAround(
      { x: (left + right) / 2 / aspect, y: (top + bottom) / 2 },
      anchor,
      rotation,
      aspect
    ),
    size: anchor.size,
    rotation,
    width: right - left,
    height: bottom - top,
    sizes: blockRange(members, anchor).size,
  }
}

const reachOf = (member: TextOverlay, degrees: number, aspect: number) => {
  const size = estimateTextSize(member)
  const width = Math.min(size.width, (WRAP_WIDTH + member.size) * aspect)
  const angle = (degrees * Math.PI) / 180
  const cos = Math.abs(Math.cos(angle))
  const sin = Math.abs(Math.sin(angle))
  return {
    halfWidth: (width * cos + size.height * sin) / 2,
    halfHeight: (size.height * cos + width * sin) / 2,
  }
}

export const placeTextBlockFrame = (
  project: Project,
  textId: string,
  timeUs: number,
  placement: TextFramePlacement
): Project => {
  const text = project.texts.find((candidate) => candidate.id === textId)
  const frame = textBlockFrame(project, textId, timeUs)
  if (!text || !frame) return project
  const anchor = evaluateTextPlacement(text, timeUs)
  const size = clamp(placement.size, frame.sizes.min, frame.sizes.max)
  const scale = size / frame.size
  const spot = turnAround(
    {
      x: placement.x + (anchor.x - frame.x) * scale,
      y: placement.y + (anchor.y - frame.y) * scale,
    },
    placement,
    placement.rotation - frame.rotation,
    project.canvas.width / project.canvas.height
  )
  return placeTextBlock(project, text, timeUs, {
    ...spot,
    size,
    rotation: placement.rotation,
  })
}
