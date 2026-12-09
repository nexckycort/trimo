import {
  addOverlay,
  moveOverlay,
  reorderOverlay,
  setOverlayTransform,
  setOverlayVolume,
  splitAudioClip,
  trimOverlay,
  setCanvasRatio,
  setBackground,
  CANVAS_RATIOS,
  Background,
  type Project,
  type Asset,
} from '@trimo/core'
import { Schema } from 'effect'
import { Id, MediaRef, TimeUs, type WireMediaRef } from './parts.ts'

const Transform = Schema.Struct({
  x: Schema.optional(Schema.Number),
  y: Schema.optional(Schema.Number),
  scale: Schema.optional(Schema.Number),
  rotation: Schema.optional(Schema.Number),
  opacity: Schema.optional(Schema.Number),
})
export const SplitAudio = Schema.Struct({
  op: Schema.Literal('split_audio'),
  audioId: Id,
  atUs: TimeUs,
  newAudioId: Schema.optional(Id),
})
export const AddOverlay = Schema.Struct({
  op: Schema.Literal('add_overlay'),
  media: MediaRef,
  startUs: TimeUs,
  id: Schema.optional(Id),
  inUs: Schema.optional(TimeUs),
  outUs: Schema.optional(TimeUs),
  transform: Schema.optional(Transform),
  volume: Schema.optional(Schema.Number),
})
export const UpdateOverlay = Schema.Struct({
  op: Schema.Literal('update_overlay'),
  overlayId: Id,
  startUs: Schema.optional(TimeUs),
  inUs: Schema.optional(TimeUs),
  outUs: Schema.optional(TimeUs),
  atUs: Schema.optional(TimeUs),
  transform: Schema.optional(Transform),
  volume: Schema.optional(Schema.Number),
  order: Schema.optional(Schema.Int),
})
export const SetCanvas = Schema.Struct({
  op: Schema.Literal('set_canvas'),
  ratio: Schema.optional(Schema.Literals(CANVAS_RATIOS)),
  background: Schema.optional(Background),
})
export const laneMediaSchemas = [
  SplitAudio,
  AddOverlay,
  UpdateOverlay,
  SetCanvas,
] as const
export type LaneMediaOp = (typeof laneMediaSchemas)[number]['Type']
export const handleLaneMedia = (
  project: Project,
  op: LaneMediaOp,
  media: (ref: WireMediaRef) => Asset | undefined,
  newId: () => string
): Project => {
  if (op.op === 'split_audio')
    return splitAudioClip(
      project,
      op.audioId,
      op.atUs,
      op.newAudioId ?? newId()
    )
  if (op.op === 'add_overlay') {
    const asset = media(op.media)
    if (!asset) return project
    const id = op.id ?? newId()
    const added = addOverlay(project, asset, id, op.startUs)
    const overlay = added.overlays.find((item) => item.id === id)
    if (!overlay) return added
    const trimmed =
      op.inUs === undefined
        ? added
        : trimOverlay(added, id, 'start', op.inUs - overlay.inUs)
    const ended =
      op.outUs === undefined
        ? trimmed
        : trimOverlay(trimmed, id, 'end', op.outUs - overlay.outUs)
    const moved = moveOverlay(ended, id, op.startUs)
    const transformed = op.transform
      ? setOverlayTransform(moved, id, clean(op.transform))
      : moved
    return op.volume === undefined
      ? transformed
      : setOverlayVolume(transformed, id, op.volume)
  }
  if (op.op === 'update_overlay') {
    const overlay = project.overlays.find((item) => item.id === op.overlayId)
    if (!overlay) return project
    const moved =
      op.startUs === undefined
        ? project
        : moveOverlay(project, op.overlayId, op.startUs)
    const start =
      op.inUs === undefined
        ? moved
        : trimOverlay(moved, op.overlayId, 'start', op.inUs - overlay.inUs)
    const end =
      op.outUs === undefined
        ? start
        : trimOverlay(start, op.overlayId, 'end', op.outUs - overlay.outUs)
    const transformed = op.transform
      ? setOverlayTransform(end, op.overlayId, clean(op.transform))
      : end
    const volume =
      op.volume === undefined
        ? transformed
        : setOverlayVolume(transformed, op.overlayId, op.volume)
    return op.order === undefined
      ? volume
      : reorderOverlay(volume, op.overlayId, op.order)
  }
  const ratio = op.ratio ? setCanvasRatio(project, op.ratio) : project
  return op.background ? setBackground(ratio, op.background) : ratio
}
const clean = (
  transform: NonNullable<
    Extract<LaneMediaOp, { op: 'add_overlay' }>['transform']
  >
) => ({
  ...(transform.x !== undefined && { x: transform.x }),
  ...(transform.y !== undefined && { y: transform.y }),
  ...(transform.scale !== undefined && { scale: transform.scale }),
  ...(transform.rotation !== undefined && { rotation: transform.rotation }),
  ...(transform.opacity !== undefined && { opacity: transform.opacity }),
})
