import {
  clipDurationUs,
  type Crop,
  evaluateTextPlacement,
  fitSize,
  isDecoration,
  isInTextBlock,
  type Keyframe,
  layoutClips,
  overlayEndUs,
  type Project,
  settledTextState,
  textBlockFrame,
  textShape,
  type TextOverlay,
  type TextAnimationState,
  textAnimationState,
  type Transform,
  transformAtOffset,
} from '@trimo/core'
import type { Selection } from '../selection'

type Size = { width: number; height: number }
type Point = { x: number; y: number }
type Box = {
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
}

type TextTarget = {
  text: TextOverlay
  lines: number[]
  measured: Size | null
}
type OverlayTarget = {
  id: string
  startUs: number
  endUs: number
  transform: Transform
  keyframes: readonly Keyframe[]
  aspect: number
}
type ClipTarget = OverlayTarget & { source: Size; crop: Crop }

export type PreviewTargets = {
  project: Project
  texts: TextTarget[]
  overlays: OverlayTarget[]
  clips: ClipTarget[]
}

const HIT_SLOP = 12
const SELECTED_SLOP = 40
const MIN_OPACITY = 0.05
const CHAR_WIDTH = 0.6
const LINE_HEIGHT = 1.2
const WRAP_WIDTH = 0.9
const SETTLED = settledTextState()

export const textTarget = (text: TextOverlay, frame: Size): TextTarget => ({
  text,
  lines: text.text.split('\n').map((line) => line.length),
  measured:
    isInTextBlock(text) || isDecoration(text)
      ? textShape(text, frame.width / frame.height)
      : null,
})

export const previewTargets = (project: Project): PreviewTargets => ({
  project,
  texts: project.texts.map((text) => textTarget(text, project.canvas)),
  overlays: project.overlays.flatMap((overlay) => {
    const asset = project.assets[overlay.assetId]
    if (!asset || asset.width <= 0) return []
    return [
      {
        id: overlay.id,
        startUs: overlay.startUs,
        endUs: overlayEndUs(overlay),
        transform: overlay.transform,
        keyframes: overlay.keyframes,
        aspect: asset.height / asset.width,
      },
    ]
  }),
  clips: layoutClips(project.clips).flatMap((clip) => {
    const asset = project.assets[clip.assetId]
    if (!asset || asset.width <= 0 || asset.height <= 0) return []
    return [
      {
        id: clip.id,
        startUs: clip.startUs,
        endUs: clip.startUs + clipDurationUs(clip),
        transform: clip.transform,
        keyframes: clip.keyframes,
        aspect: asset.height / asset.width,
        source: { width: asset.width, height: asset.height },
        crop: clip.crop,
      },
    ]
  }),
})

const contains = (box: Box, point: Point, slop: number) => {
  const radians = (-box.rotation * Math.PI) / 180
  const dx = point.x - box.x
  const dy = point.y - box.y
  const x = dx * Math.cos(radians) - dy * Math.sin(radians)
  const y = dx * Math.sin(radians) + dy * Math.cos(radians)
  return (
    Math.abs(x) <= box.width / 2 + slop && Math.abs(y) <= box.height / 2 + slop
  )
}

export const textSize = (
  target: Pick<TextTarget, 'lines' | 'measured'>,
  fontSize: number,
  frame: Size
): Size => {
  if (target.measured)
    return {
      width: target.measured.width * fontSize,
      height: target.measured.height * fontSize,
    }
  const wrapWidth = frame.width * WRAP_WIDTH
  const widths = target.lines.map((chars) => chars * CHAR_WIDTH * fontSize)
  const rows = widths.reduce(
    (count, width) => count + Math.max(1, Math.ceil(width / wrapWidth)),
    0
  )
  const content = Math.min(Math.max(0, ...widths), wrapWidth)
  return {
    width: content + fontSize * 0.8,
    height: rows * LINE_HEIGHT * fontSize + fontSize * 0.4,
  }
}

export const textBoxAt = (
  target: TextTarget,
  timeUs: number,
  frame: Size,
  motion = textAnimationState(target.text, timeUs)
): Box => {
  const placement = evaluateTextPlacement(target.text, timeUs)
  const size = textSize(target, placement.size * frame.height, frame)
  return {
    x: (placement.x + motion.dx) * frame.width,
    y: (placement.y + motion.dy) * frame.height,
    width: size.width * motion.scale,
    height: size.height * motion.scale,
    rotation: (target.text.rotation ?? 0) + motion.rotation,
    opacity: motion.opacity,
  }
}

export const overlayBoxAt = (
  target: OverlayTarget,
  timeUs: number,
  frame: Size
): Box => {
  const placement = transformAtOffset(target, timeUs - target.startUs)
  return {
    x: placement.x * frame.width,
    y: placement.y * frame.height,
    width: frame.width * placement.scale,
    height: frame.width * target.aspect * placement.scale,
    rotation: placement.rotation,
    opacity: placement.opacity,
  }
}

export const clipBoxAt = (
  target: ClipTarget,
  timeUs: number,
  frame: Size
): Box => {
  const placement = transformAtOffset(target, timeUs - target.startUs)
  const base = fitSize(target.source, target.crop, frame)
  return {
    x: placement.x * frame.width,
    y: placement.y * frame.height,
    width: base.width * placement.scale,
    height: base.height * placement.scale,
    rotation: placement.rotation,
    opacity: 1,
  }
}

const during = (item: { startUs: number; endUs: number }, timeUs: number) => {
  return timeUs >= item.startUs && timeUs < item.endUs
}

const hits = (box: Box, point: Point) => {
  return box.opacity >= MIN_OPACITY && contains(box, point, HIT_SLOP)
}

const selectedBox = (
  targets: PreviewTargets,
  selected: Selection | null,
  timeUs: number,
  frame: Size
) => {
  if (!selected) return null
  if (selected.scope === 'text') {
    const block = textBlockFrame(targets.project, selected.id, timeUs)
    if (block)
      return {
        x: block.x * frame.width,
        y: block.y * frame.height,
        width: block.width * frame.height,
        height: block.height * frame.height,
        rotation: block.rotation,
        opacity: 1,
      }
    const text = targets.texts.find((target) => target.text.id === selected.id)
    return text ? textBoxAt(text, timeUs, frame, SETTLED) : null
  }
  if (selected.scope === 'overlay') {
    const overlay = targets.overlays.find((target) => target.id === selected.id)
    return overlay ? overlayBoxAt(overlay, timeUs, frame) : null
  }
  if (selected.scope === 'clip') {
    const clip = targets.clips.find((target) => target.id === selected.id)
    return clip ? clipBoxAt(clip, timeUs, frame) : null
  }
  return null
}

const blockOf = (targets: PreviewTargets, selected: Selection) => {
  if (selected.scope !== 'text') return undefined
  const block = targets.texts.find((target) => target.text.id === selected.id)
    ?.text.block
  return block === undefined
    ? undefined
    : targets.texts.filter((target) => target.text.block === block)
}

export const previewHitAt = (
  targets: PreviewTargets,
  point: Point,
  frame: Size,
  timeUs: number,
  selected: Selection | null
): Selection | null => {
  const textAt = (
    targetTexts: readonly TextTarget[],
    motion?: TextAnimationState
  ) => {
    const under = targetTexts.filter(
      (target) =>
        during(target.text, timeUs) &&
        hits(textBoxAt(target, timeUs, frame, motion), point)
    )
    return (
      under.findLast((target) => !isDecoration(target.text)) ?? under.at(-1)
    )
  }
  const kept = selectedBox(targets, selected, timeUs, frame)
  if (selected && kept && contains(kept, point, SELECTED_SLOP)) {
    const block = blockOf(targets, selected)
    const member = block && textAt(block, SETTLED)
    return member ? { scope: 'text', id: member.text.id } : selected
  }
  const text = textAt(targets.texts)
  if (text) return { scope: 'text', id: text.text.id }
  const overlay = targets.overlays.findLast(
    (target) =>
      during(target, timeUs) && hits(overlayBoxAt(target, timeUs, frame), point)
  )
  if (overlay) return { scope: 'overlay', id: overlay.id }
  const clip = targets.clips.find(
    (target) =>
      during(target, timeUs) && hits(clipBoxAt(target, timeUs, frame), point)
  )
  return clip ? { scope: 'clip', id: clip.id } : null
}
