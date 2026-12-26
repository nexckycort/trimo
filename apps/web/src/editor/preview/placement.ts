import {
  clipDurationUs,
  evaluateTextPlacement,
  fitSize,
  layoutClips,
  MAX_OVERLAY_SCALE,
  MIN_OVERLAY_SCALE,
  overlayEndUs,
  type Project,
  placeLinkedTexts,
  placeTextBlockFrame,
  setClipTransformAt,
  setTransformAt,
  textBlockFrame,
  type TextOverlay,
  textRotationOf,
  textSizeRange,
  transformAtOffset,
} from '@trimo/core'
import type { Selection } from '../selection'
import { textSize, textTarget } from './preview-hit'
import type { Placement, Size } from './transform-math'

export type PlacementTarget = {
  placement: Placement
  base: Size
  startUs: number
  endUs: number
  animated: boolean
  limits: { minScale: number; maxScale: number }
  member?: PlacementTarget
}

const ITEM_LIMITS = { minScale: MIN_OVERLAY_SCALE, maxScale: MAX_OVERLAY_SCALE }

export const placementTargetAt = (
  project: Project,
  selection: Selection | null,
  timeUs: number,
  frame: Size
): PlacementTarget | null => {
  if (selection?.scope === 'overlay') {
    const overlay = project.overlays.find((item) => item.id === selection.id)
    const asset = overlay && project.assets[overlay.assetId]
    if (!overlay || !asset || asset.width <= 0) return null
    return {
      placement: transformAtOffset(overlay, timeUs - overlay.startUs),
      base: {
        width: frame.width,
        height: (frame.width * asset.height) / asset.width,
      },
      startUs: overlay.startUs,
      endUs: overlayEndUs(overlay),
      animated: overlay.keyframes.length > 1,
      limits: ITEM_LIMITS,
    }
  }
  if (selection?.scope === 'clip') {
    const clip = layoutClips(project.clips).find(
      (item) => item.id === selection.id
    )
    const asset = clip && project.assets[clip.assetId]
    if (!clip || !asset || asset.width <= 0 || asset.height <= 0) return null
    return {
      placement: transformAtOffset(clip, timeUs - clip.startUs),
      base: fitSize(asset, clip.crop, frame),
      startUs: clip.startUs,
      endUs: clip.startUs + clipDurationUs(clip),
      animated: clip.keyframes.length > 1,
      limits: ITEM_LIMITS,
    }
  }
  if (selection?.scope !== 'text') return null
  const text = project.texts.find((item) => item.id === selection.id)
  if (!text) return null
  const own = textTargetAt(text, timeUs, frame)
  const block = textBlockFrame(project, text.id, timeUs)
  if (!block) return own
  return {
    ...own,
    placement: {
      x: block.x,
      y: block.y,
      scale: block.size,
      rotation: block.rotation,
    },
    base: {
      width: (block.width * frame.height) / block.size,
      height: (block.height * frame.height) / block.size,
    },
    limits: { minScale: block.sizes.min, maxScale: block.sizes.max },
    member: own,
  }
}

const textTargetAt = (
  text: TextOverlay,
  timeUs: number,
  frame: Size
): PlacementTarget => {
  const placement = evaluateTextPlacement(text, timeUs)
  const sizes = textSizeRange(text)
  const box = textSize(
    textTarget(text, frame),
    placement.size * frame.height,
    frame
  )
  return {
    placement: {
      x: placement.x,
      y: placement.y,
      scale: placement.size,
      rotation: textRotationOf(text),
    },
    base: {
      width: box.width / placement.size,
      height: box.height / placement.size,
    },
    startUs: text.startUs,
    endUs: text.endUs,
    animated: text.keyframes.length > 1,
    limits: { minScale: sizes.min, maxScale: sizes.max },
  }
}

export const applyPlacement = (
  project: Project,
  selection: Selection,
  timeUs: number,
  placement: Placement
): Project => {
  if (selection.scope === 'overlay')
    return setTransformAt(project, selection.id, timeUs, placement)
  if (selection.scope === 'clip')
    return setClipTransformAt(project, selection.id, timeUs, placement)
  if (selection.scope !== 'text') return project
  if (textBlockFrame(project, selection.id, timeUs))
    return placeTextBlockFrame(project, selection.id, timeUs, {
      x: placement.x,
      y: placement.y,
      size: placement.scale,
      rotation: placement.rotation,
    })
  return placeLinkedTexts(project, selection.id, timeUs, {
    x: placement.x,
    y: placement.y,
    size: placement.scale,
    rotation: placement.rotation,
  })
}
