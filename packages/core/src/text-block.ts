import { isDecoration } from './decorations.ts'
import type { TextOverlay } from './project.ts'
import { clamp } from './timeline.ts'

type Member = Pick<TextOverlay, 'id' | 'font'> & { block?: string | undefined }

export const blockMembers = <T extends Member>(
  texts: readonly T[],
  textId: string | null
): readonly T[] => {
  const text = texts.find((candidate) => candidate.id === textId)
  if (!text) return []
  if (text.block === undefined) return [text]
  return texts.filter((candidate) => candidate.block === text.block)
}

export const blockLead = <T extends Member>(members: readonly T[]) =>
  members.find((member) => !isDecoration(member)) ?? members[0]

export const isInTextBlock = (text: Member) => text.block !== undefined

export const timelineTexts = <T extends Member>(
  texts: readonly T[]
): readonly T[] =>
  texts.some(isInTextBlock)
    ? texts.filter(
        (text) =>
          !isInTextBlock(text) ||
          blockLead(blockMembers(texts, text.id))?.id === text.id
      )
    : texts

export const timelineTextId = (texts: readonly Member[], textId: string) =>
  blockLead(blockMembers(texts, textId))?.id ?? textId

export const ungrouped = (text: TextOverlay): TextOverlay => {
  const { block, sample, ...plain } = text
  return block === undefined && sample === undefined ? text : plain
}

type Spot = { x: number; y: number }

export const turnAround = (
  spot: Spot,
  pivot: Spot,
  degrees: number,
  aspect: number
): Spot => {
  if (degrees === 0) return { x: spot.x, y: spot.y }
  const angle = (degrees * Math.PI) / 180
  const dx = (spot.x - pivot.x) * aspect
  const dy = spot.y - pivot.y
  return {
    x: pivot.x + (dx * Math.cos(angle) - dy * Math.sin(angle)) / aspect,
    y: pivot.y + dx * Math.sin(angle) + dy * Math.cos(angle),
  }
}

type Placed = Spot & { size: number }

export const insideCanvas = (
  members: readonly TextOverlay[]
): readonly TextOverlay[] => {
  const fit = fitInside(members)
  const fits = Array.from(
    { length: Math.max(...members.map((member) => member.keyframes.length)) },
    (_, index) =>
      fitInside(members.flatMap((member) => member.keyframes[index] ?? []))
  )
  return members.map((member) => ({
    ...member,
    ...fit(member),
    keyframes: member.keyframes.map((keyframe, index) => ({
      ...keyframe,
      ...fits[index]?.(keyframe),
    })),
  }))
}

const fitInside = (spots: readonly Placed[]) => {
  const x = extent(spots.map((spot) => spot.x))
  const y = extent(spots.map((spot) => spot.y))
  const scale = Math.min(
    1,
    1 / Math.max(x.length, y.length, ...spots.map((spot) => spot.size))
  )
  const along = (value: number, { middle, length }: typeof x) => {
    const reach = (length * scale) / 2
    const center = clamp(middle, reach, 1 - reach)
    return scale === 1 && center === middle
      ? clamp(value, 0, 1)
      : clamp(center + (value - middle) * scale, 0, 1)
  }
  return (spot: Placed): Placed => ({
    x: along(spot.x, x),
    y: along(spot.y, y),
    size: spot.size * scale,
  })
}

const extent = (values: readonly number[]) => {
  const min = Math.min(...values)
  const max = Math.max(...values)
  return { middle: (min + max) / 2, length: max - min }
}
