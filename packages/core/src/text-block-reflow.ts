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

type Words = Pick<TextOverlay, 'text' | 'font' | 'size' | 'background'>

type Item = Words &
  Pick<TextOverlay, 'x' | 'y'> & { rotation?: number | undefined }

export type LineRoom = { before: number; after: number }

export const wrapWidthOf = (aspect: number) => WRAP_WIDTH * aspect

export const roomForLines = (words: Words, wrapWidth: number) =>
  isDecoration(words)
    ? 0
    : (estimateLineCount(words, wrapWidth) - 1) * lineHeightOf(words.font)

export const textShape = (text: TextOverlay, aspect: number) => {
  const flat = estimateTextSize({
    ...text,
    text: isDecoration(text) ? text.text : text.text.replaceAll('\n', ' '),
    size: 1,
  })
  const written = estimateTextSize({ ...text, size: 1 })
  const size = largest(text)
  return {
    width: Math.min(written.width, ((WRAP_WIDTH + size) * aspect) / size),
    height: flat.height + roomForLines({ ...text, size }, wrapWidthOf(aspect)),
  }
}

export const withRoomForLines = <T extends Item>(
  items: readonly T[],
  rooms: readonly LineRoom[]
): readonly T[] => {
  const order = rooms.flatMap((room, index) =>
    room.before === room.after ? [] : [index]
  )
  const grows = order.filter((index) => isGrowing(rooms[index]!))
  const shrinks = order.filter((index) => !isGrowing(rooms[index]!)).reverse()
  return [...shrinks, ...grows].reduce(
    (current, index) => pushedApart(current, index, rooms[index]!),
    items
  )
}

const isGrowing = (room: LineRoom) => room.after > room.before

const pushedApart = <T extends Item>(
  items: readonly T[],
  index: number,
  room: LineRoom
): readonly T[] => {
  const item = items[index]!
  const added = (room.after - room.before) * item.size
  const height = (lineHeightOf(item.font) + room.before) * item.size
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
      : Math.abs(box.y) < CLEAR * (height / 2 + box.halfHeight)
  return items.map((other, at) => {
    const box = boxes[at]!
    if (stays(box)) return other
    const push = (Math.sign(box.y) * added) / 2
    return { ...other, x: other.x + down.x * push, y: other.y + down.y * push }
  })
}

type Box = { x: number; y: number; halfWidth: number; halfHeight: number }

const overlap = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < a.halfWidth + b.halfWidth &&
  Math.abs(a.y - b.y) < a.halfHeight + b.halfHeight

export const withRoomForStyle = (
  before: Project,
  after: Project,
  textId: string
): Project =>
  withBlockRoom(before, after, textId, (was, is) => largest(was) / largest(is))

export const withRoomForSize = (
  before: Project,
  after: Project,
  textId: string
): Project => withBlockRoom(before, after, textId, () => 1)

const withBlockRoom = (
  before: Project,
  after: Project,
  textId: string,
  scaleOf: (was: TextOverlay, is: TextOverlay) => number
): Project => {
  const members = blockMembers(after.texts, textId)
  if (before === after || !members.some(isInTextBlock)) return after
  const aspect = after.canvas.width / after.canvas.height
  const roomOf = (text: TextOverlay) =>
    roomForLines({ ...text, size: largest(text) }, wrapWidthOf(aspect))
  const previous = blockMembers(before.texts, textId)
  const rooms = members.map((member, index) => {
    const was = previous[index] ?? member
    return { before: roomOf(was) * scaleOf(was, member), after: roomOf(member) }
  })
  if (rooms.every((room) => room.before === room.after)) return after
  const roomyAt = (key?: number) =>
    withRoomForLines(
      members.map((member) => {
        const spot = key === undefined ? member : member.keyframes[key]!
        return { ...member, x: spot.x * aspect, y: spot.y, size: spot.size }
      }),
      rooms
    ).map(({ x, y }) => ({ x: x / aspect, y }))
  const base = roomyAt()
  const keyed = members[0]!.keyframes.map((_, key) => roomyAt(key))
  const moved = insideCanvas(
    members.map((member, at) => ({
      ...member,
      ...base[at],
      keyframes: member.keyframes.map((keyframe, key) => ({
        ...keyframe,
        ...keyed[key]?.[at],
      })),
    }))
  )
  return {
    ...after,
    texts: after.texts.map(
      (text) => moved.find((member) => member.id === text.id) ?? text
    ),
  }
}

const largest = (text: TextOverlay) =>
  text.keyframes.length === 0
    ? text.size
    : Math.max(...text.keyframes.map((keyframe) => keyframe.size))
