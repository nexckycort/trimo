import {
  addOverlay,
  addKeyframe,
  moveOverlay,
  reorderOverlay,
  setOverlayTransform,
  setOverlayVolume,
  setOverlayBlend,
  setOverlayChroma,
  setMask,
  setAdjustments,
  resetAdjustments,
  setTransformAt,
  Adjustments,
  BlendMode,
  Chroma,
  Mask,
  splitAudioClip,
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
  x: Schema.optionalKey(Schema.Number),
  y: Schema.optionalKey(Schema.Number),
  scale: Schema.optionalKey(Schema.Number),
  rotation: Schema.optionalKey(Schema.Number),
  opacity: Schema.optionalKey(Schema.Number),
})
export const SplitAudio = Schema.Struct({
  op: Schema.Literal('split_audio'),
  audioId: Id,
  atUs: TimeUs,
  newAudioId: Schema.optionalKey(Id),
})
export const AddOverlay = Schema.Struct({
  op: Schema.Literal('add_overlay'),
  media: MediaRef,
  startUs: TimeUs,
  id: Schema.optionalKey(Id),
  inUs: Schema.optionalKey(TimeUs),
  outUs: Schema.optionalKey(TimeUs),
  transform: Schema.optionalKey(Transform),
  volume: Schema.optionalKey(Schema.Number),
  blend: Schema.optionalKey(BlendMode),
  chroma: Schema.optionalKey(Schema.NullOr(Chroma)),
  mask: Schema.optionalKey(Schema.NullOr(Mask)),
  adjust: Schema.optionalKey(Adjustments),
  resetAdjust: Schema.optionalKey(Schema.Boolean),
  atUs: Schema.optionalKey(TimeUs),
})
export const UpdateOverlay = Schema.Struct({
  op: Schema.Literal('update_overlay'),
  overlayId: Id,
  startUs: Schema.optionalKey(TimeUs),
  inUs: Schema.optionalKey(TimeUs),
  outUs: Schema.optionalKey(TimeUs),
  atUs: Schema.optionalKey(TimeUs),
  transform: Schema.optionalKey(Transform),
  volume: Schema.optionalKey(Schema.Number),
  order: Schema.optionalKey(Schema.Int),
  blend: Schema.optionalKey(BlendMode),
  chroma: Schema.optionalKey(Schema.NullOr(Chroma)),
  mask: Schema.optionalKey(Schema.NullOr(Mask)),
  adjust: Schema.optionalKey(Adjustments),
  resetAdjust: Schema.optionalKey(Schema.Boolean),
})
export const SetCanvas = Schema.Struct({
  op: Schema.Literal('set_canvas'),
  ratio: Schema.optionalKey(Schema.Literals(CANVAS_RATIOS)),
  background: Schema.optionalKey(Background),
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
    const inUs = op.inUs ?? overlay.inUs
    const outUs = op.outUs ?? overlay.outUs
    const ranged =
      inUs === overlay.inUs && outUs === overlay.outUs
        ? added
        : {
            ...added,
            overlays: added.overlays.map((item) =>
              item === overlay ? { ...item, inUs, outUs } : item
            ),
          }
    const moved = moveOverlay(ranged, id, op.startUs)
    const transformed = op.transform
      ? op.atUs === undefined
        ? setOverlayTransform(moved, id, clean(op.transform))
        : setTransformAt(
            addKeyframe(moved, { kind: 'overlay', id }, op.atUs),
            id,
            op.atUs,
            clean(op.transform)
          )
      : moved
    const looked = overlayLook(transformed, id, op)
    return op.volume === undefined
      ? looked
      : setOverlayVolume(looked, id, op.volume)
  }
  if (op.op === 'update_overlay') {
    const overlay = project.overlays.find((item) => item.id === op.overlayId)
    if (!overlay) return project
    const inUs = op.inUs ?? overlay.inUs
    const outUs = op.outUs ?? overlay.outUs
    const ranged =
      inUs === overlay.inUs && outUs === overlay.outUs
        ? project
        : {
            ...project,
            overlays: project.overlays.map((item) =>
              item === overlay
                ? {
                    ...item,
                    inUs,
                    outUs,
                    keyframes:
                      inUs === item.inUs
                        ? item.keyframes
                        : item.keyframes.map((frame) => ({
                            ...frame,
                            offsetUs: frame.offsetUs - (inUs - item.inUs),
                          })),
                  }
                : item
            ),
          }
    const moved =
      op.startUs === undefined
        ? ranged
        : moveOverlay(ranged, op.overlayId, op.startUs)
    const transformed = op.transform
      ? op.atUs === undefined
        ? setOverlayTransform(moved, op.overlayId, clean(op.transform))
        : setTransformAt(
            addKeyframe(moved, { kind: 'overlay', id: op.overlayId }, op.atUs),
            op.overlayId,
            op.atUs,
            clean(op.transform)
          )
      : moved
    const looked = overlayLook(transformed, op.overlayId, op)
    const volume =
      op.volume === undefined
        ? looked
        : setOverlayVolume(looked, op.overlayId, op.volume)
    return op.order === undefined
      ? volume
      : reorderOverlay(volume, op.overlayId, op.order)
  }
  const ratio = op.ratio ? setCanvasRatio(project, op.ratio) : project
  return op.background ? setBackground(ratio, op.background) : ratio
}
const overlayLook = (
  project: Project,
  id: string,
  op: Extract<LaneMediaOp, { op: 'add_overlay' | 'update_overlay' }>
) => {
  const reset = op.resetAdjust
    ? resetAdjustments(project, { kind: 'overlay', id })
    : project
  const adjusted = op.adjust
    ? setAdjustments(reset, { kind: 'overlay', id }, op.adjust)
    : reset
  const chroma =
    op.chroma === undefined
      ? adjusted
      : setOverlayChroma(adjusted, id, op.chroma)
  const mask =
    op.mask === undefined
      ? chroma
      : setMask(chroma, { kind: 'overlay', id }, op.mask)
  return op.blend === undefined ? mask : setOverlayBlend(mask, id, op.blend)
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
