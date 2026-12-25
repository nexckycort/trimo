import { isDecoration } from './decorations.ts'
import type { Project, TextOverlay } from './project.ts'
import { blockMembers, insideCanvas, isInTextBlock } from './text-block.ts'
import {
  estimateLineCount,
  estimateTextSize,
  lineHeightOf,
} from './text-metrics.ts'

const WRAP_WIDTH = 0.9
const CLEAR = 0.5

type Item = Pick<
  TextOverlay,
  'x' | 'y' | 'size' | 'font' | 'text' | 'background'
> & { rotation?: number | undefined }

type Shift = { x: number; y: number }

export const wrapWidthOf = (aspect: number) => WRAP_WIDTH * aspect

export const shiftsForWords = (
  items: readonly Item[],
  index: number,
  words: string,
  wrapWidth: number
): readonly Shift[] | undefined => {
  const item = items[index]
  if (!item) return undefined
  const lines = estimateLineCount(item, wrapWidth)
  const added = estimateLineCount({ ...item, text: words }, wrapWidth) - lines
  if (added === 0) return undefined
  const line = lineHeightOf(item.font) * item.size
  const angle = ((item.rotation ?? 0) * Math.PI) / 180
  const across = { x: Math.cos(angle), y: Math.sin(angle) }
  const down = { x: -across.y, y: across.x }
  const boxes = items.map((other) => {
    const size = estimateTextSize(other)
    const away = { x: other.x - item.x, y: other.y - item.y }
    return {
      isDecoration: isDecoration(other),
      x: away.x * across.x + away.y * across.y,
      y: away.x * down.x + away.y * down.y,
      halfWidth: size.width / 2,
      halfHeight: size.height / 2,
    }
  })
  const backdrops = boxes.filter(
    (box) => box.isDecoration && Math.abs(box.y) < box.halfHeight
  )
  const stays = (box: (typeof boxes)[number]) =>
    box.isDecoration
      ? backdrops.some((backdrop) => overlap(box, backdrop))
      : Math.abs(box.y) < CLEAR * ((lines * line) / 2 + box.halfHeight)
  return boxes.map((box) => {
    const push = stays(box) ? 0 : (Math.sign(box.y) * added * line) / 2
    return { x: down.x * push, y: down.y * push }
  })
}

type Box = { x: number; y: number; halfWidth: number; halfHeight: number }

const overlap = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < a.halfWidth + b.halfWidth &&
  Math.abs(a.y - b.y) < a.halfHeight + b.halfHeight

export const withRoomForWords = (
  before: Project,
  after: Project,
  textId: string
): Project => {
  const members = blockMembers(before.texts, textId)
  const index = members.findIndex((member) => member.id === textId)
  const member = members[index]
  const words = after.texts.find((text) => text.id === textId)?.text
  if (!member || !isInTextBlock(member) || words === undefined) return after
  if (words === member.text) return after
  const aspect = before.canvas.width / before.canvas.height
  const largest =
    member.keyframes.length === 0
      ? member.size
      : Math.max(...member.keyframes.map((keyframe) => keyframe.size))
  const shiftsAt = (spots: readonly (Placed | undefined)[]) =>
    shiftsForWords(
      members.map((other, at) => {
        const spot = spots[at] ?? other
        return { ...other, x: spot.x * aspect, y: spot.y, size: spot.size }
      }),
      index,
      words,
      (wrapWidthOf(aspect) * (spots[index] ?? member).size) / largest
    )
  const base = shiftsAt(members)
  if (!base) return after
  const keyed = member.keyframes.map((_, at) =>
    shiftsAt(members.map((other) => other.keyframes[at]))
  )
  const moved = insideCanvas(
    blockMembers(after.texts, textId).map((other, at) => ({
      ...other,
      ...shifted(other, base[at], aspect),
      keyframes: other.keyframes.map((keyframe, key) => ({
        ...keyframe,
        ...shifted(keyframe, keyed[key]?.[at], aspect),
      })),
    }))
  )
  return {
    ...after,
    texts: after.texts.map(
      (text) => moved.find((other) => other.id === text.id) ?? text
    ),
  }
}

type Placed = Shift & { size: number }

const shifted = (spot: Shift, shift: Shift | undefined, aspect: number) => ({
  x: spot.x + (shift?.x ?? 0) / aspect,
  y: spot.y + (shift?.y ?? 0),
})
