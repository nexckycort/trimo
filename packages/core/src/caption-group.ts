import { isCaption, isLinkedCaption } from './captions.ts'
import {
  evaluateTextPlacement,
  type TextPlacement,
  textWithPlacementAt,
} from './keyframes.ts'
import type { Project, TextOverlay } from './project.ts'
import { withRoomForStyle } from './text-block-reflow.ts'
import { isInTextBlock } from './text-block.ts'
import { placeTextBlock } from './text-placement.ts'
import {
  changedText,
  styleText,
  textLoopOf,
  type TextStyle,
  textRotationOf,
  textWithRotation,
  textWithStyle,
  updateText,
} from './text.ts'

export type CaptionPlacement = TextPlacement & { rotation: number }

export const linkedTextIds = (project: Project, textId: string): string[] => {
  const text = project.texts.find((candidate) => candidate.id === textId)
  if (!text) return []
  if (!isLinkedCaption(text)) return [textId]
  return project.texts.filter(isLinkedCaption).map((caption) => caption.id)
}

export const editLinkedTexts = (
  project: Project,
  textId: string,
  change: (text: TextOverlay) => TextOverlay
): Project => {
  const ids = new Set(linkedTextIds(project, textId))
  const texts = project.texts.map((text) =>
    ids.delete(text.id) ? changedText(text, change) : text
  )
  if (texts.every((text, index) => text === project.texts[index]))
    return project
  return withRoomForStyle(project, { ...project, texts }, textId)
}

export const placeLinkedTexts = (
  project: Project,
  textId: string,
  timeUs: number,
  placement: Partial<CaptionPlacement>
): Project => {
  const selected = project.texts.find((text) => text.id === textId)
  if (!selected) return project
  if (isInTextBlock(selected))
    return placeTextBlock(project, selected, timeUs, placement)
  const linked = isLinkedCaption(selected)
  const texts = project.texts.map((text) => {
    if (linked ? !isLinkedCaption(text) : text !== selected) return text
    const placed = textWithPlacementAt(text, timeUs, placement)
    return placement.rotation === undefined
      ? placed
      : textWithRotation(placed, placement.rotation)
  })
  return texts.every((text, index) => text === project.texts[index])
    ? project
    : { ...project, texts }
}

export const styleLinkedTexts = (
  project: Project,
  textId: string,
  style: TextStyle
): Project => {
  const look = { ...style, text: '' }
  return editLinkedTexts(project, textId, (text) =>
    textWithStyle(text, text.id === textId ? style : look)
  )
}

export const resizeLinkedTexts = (
  project: Project,
  textId: string,
  timeUs: number,
  size: number
): Project => {
  const text = project.texts.find((candidate) => candidate.id === textId)
  if (!text) return project
  if (!isInTextBlock(text))
    return placeLinkedTexts(project, textId, timeUs, { size })
  return styleText(
    project,
    textId,
    { size },
    evaluateTextPlacement(text, timeUs).size
  )
}

export const captionPlacementOf = (
  project: Project
): CaptionPlacement | null => {
  const caption = project.texts.find(isLinkedCaption)
  return caption ? placementOf(caption) : null
}

export const placeCaptions = (
  project: Project,
  placement: CaptionPlacement
): Project => {
  const caption = project.texts.find(isLinkedCaption)
  if (!caption) return project
  return placeLinkedTexts(project, caption.id, caption.startUs, placement)
}

export const setCaptionLinked = (
  project: Project,
  textId: string,
  linked: boolean
): Project => {
  const group = project.texts.find(
    (text) => text.id !== textId && isLinkedCaption(text)
  )
  return updateText(project, textId, (text) => {
    if (!isCaption(text) || isLinkedCaption(text) === linked) return text
    if (!linked) return { ...text, unlinked: true }
    return {
      ...text,
      ...(group && { ...placementOf(group), ...lookOf(group) }),
      keyframes: [],
      unlinked: false,
    }
  })
}

const placementOf = (text: TextOverlay): CaptionPlacement => ({
  x: text.x,
  y: text.y,
  size: text.size,
  rotation: textRotationOf(text),
})

const lookOf = (text: TextOverlay) => ({
  color: text.color,
  background: text.background,
  font: text.font,
  align: text.align,
  stroke: text.stroke,
  shadow: text.shadow,
  animIn: text.animIn,
  animOut: text.animOut,
  animLoop: textLoopOf(text),
})
