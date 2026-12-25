import {
  evaluateTextPlacement,
  keyframeAt,
  type TextPlacement,
  textWithPlacementAt,
} from './keyframes.ts'
import { finiteOr } from './overlays.ts'
import type { Project, TextOverlay } from './project.ts'
import { withRoomForSize } from './text-block-reflow.ts'
import { blockMembers, isInTextBlock } from './text-block.ts'
import { type SizeRange, textSizeRange } from './text-size.ts'
import { rotateText, textRotationOf, updateText } from './text.ts'
import { clamp } from './timeline.ts'

export const setTextPlacementAt = (
  project: Project,
  textId: string,
  timeUs: number,
  patch: Partial<TextPlacement>
): Project => {
  const text = project.texts.find((candidate) => candidate.id === textId)
  if (!text) return project
  if (isInTextBlock(text)) return placeTextBlock(project, text, timeUs, patch)
  return updateText(project, textId, () =>
    textWithPlacementAt(text, timeUs, patch)
  )
}

type Placed = TextPlacement & Pick<TextOverlay, 'font' | 'block' | 'keyframes'>

const STILL = 1e-9

export type BlockRange = {
  size: SizeRange
  x: { before: number; after: number }
  y: { before: number; after: number }
}

export const blockRange = (
  members: readonly Placed[],
  anchor: TextPlacement
): BlockRange => {
  const reach = (axis: 'x' | 'y') => ({
    before: Math.max(...members.map((member) => anchor[axis] - member[axis])),
    after: Math.max(...members.map((member) => member[axis] - anchor[axis])),
  })
  const x = reach('x')
  const y = reach('y')
  const spread = Math.max(x.before + x.after, y.before + y.after)
  return {
    size: {
      min:
        anchor.size *
        Math.max(
          ...members.map((member) => textSizeRange(member).min / member.size)
        ),
      max:
        anchor.size *
        Math.min(
          ...members.map((member) => textSizeRange(member).max / member.size),
          spread > 0 ? 1 / spread : Infinity
        ),
    },
    x,
    y,
  }
}

export const placeTextBlock = (
  project: Project,
  text: TextOverlay,
  timeUs: number,
  patch: Partial<TextPlacement> & { rotation?: number | undefined }
): Project => {
  const turned = rotateText(
    project,
    text.id,
    patch.rotation ?? textRotationOf(text)
  )
  const members = blockMembers(turned.texts, text.id).map((member) => ({
    ...member,
    ...evaluateTextPlacement(member, timeUs),
  }))
  const anchor = members.find((member) => member.id === text.id)
  if (!anchor) return turned
  const range = blockRange(members, anchor)
  const size = clamp(
    finiteOr(patch.size, anchor.size),
    range.size.min,
    range.size.max
  )
  const scale = size / anchor.size
  const x = within(finiteOr(patch.x, anchor.x), range.x, scale)
  const y = within(finiteOr(patch.y, anchor.y), range.y, scale)
  if (
    Math.abs(size - anchor.size) < STILL &&
    Math.abs(x - anchor.x) < STILL &&
    Math.abs(y - anchor.y) < STILL
  )
    return turned
  const placed = members.reduce(
    (next, member) =>
      updateText(next, member.id, (current) =>
        textWithPlacementAt(current, timeUs, {
          x: x + (member.x - anchor.x) * scale,
          y: y + (member.y - anchor.y) * scale,
          size: member.size * scale,
        })
      ),
    turned
  )
  const roomy = withRoomForSize(turned, placed, text.id)
  const fitted = writtenSize(roomy, text.id, timeUs)
  return fitted < size - STILL && fitted > range.size.min
    ? placeTextBlock(project, text, timeUs, { ...patch, size: fitted })
    : roomy
}

const writtenSize = (project: Project, textId: string, timeUs: number) => {
  const text = project.texts.find((candidate) => candidate.id === textId)!
  const atUs = clamp(timeUs, text.startUs, text.endUs)
  return (keyframeAt(text, atUs) ?? text).size
}

const within = (
  value: number,
  reach: { before: number; after: number },
  scale: number
) => clamp(value, reach.before * scale, Math.max(0, 1 - reach.after * scale))
