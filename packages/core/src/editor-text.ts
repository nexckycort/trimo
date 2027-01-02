import type { CaptionSource } from './captions.ts'
import type { Project, TextOverlay } from './project.ts'
import { applyTextBlock } from './text-block-template.ts'
import {
  designLayers,
  TEXT_DESIGNS,
  type TextDesignId,
} from './text-designs/index.ts'
import { spanStyleAt, type WordRange } from './text-spans.ts'

export const FIRST_DESIGN: TextDesignId = 'stackedTags'

export const textDesigns = (
  words: Readonly<Record<TextDesignId, readonly string[]>>,
  placeholder: string
) => {
  const layers = new Map(
    TEXT_DESIGNS.map((design) => [
      design.id,
      designLayers(design, words[design.id]),
    ])
  )
  const layersOfDesign = (id: TextDesignId) => layers.get(id) ?? []
  return {
    layersOfDesign,
    applyDesign: (
      project: Project,
      textId: string,
      id: TextDesignId,
      timeUs: number
    ) =>
      applyTextBlock(project, textId, layersOfDesign(id), {
        timeUs,
        placeholder,
      }),
  }
}

export const sameCaptionSources = (
  before: readonly CaptionSource[],
  after: readonly CaptionSource[]
) =>
  before.length === after.length &&
  after.every((source, index) => {
    const previous = before[index]!
    return (
      source.uri === previous.uri &&
      source.inUs === previous.inUs &&
      source.outUs === previous.outUs &&
      source.offsetUs === previous.offsetUs &&
      source.speed === previous.speed
    )
  })

const SAME_FONT = 'same'

export const sharedWordStyle = (
  text: TextOverlay,
  words: readonly WordRange[]
) => {
  const found = words.map((word) =>
    spanStyleAt(text.spans ?? [], word.start, word.end)
  )
  const first = found[0]
  const font = first?.font ?? SAME_FONT
  const sizeScale = first?.sizeScale ?? 1
  return {
    font: found.every((style) => (style.font ?? SAME_FONT) === font)
      ? font
      : '',
    color: found.every((style) => style.color === first?.color)
      ? first?.color
      : undefined,
    sizeScale: found.every((style) => (style.sizeScale ?? 1) === sizeScale)
      ? sizeScale
      : null,
  }
}
