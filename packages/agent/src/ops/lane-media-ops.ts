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
import {
  Id,
  MediaRef,
  TimeUs,
  TransformPatch,
  type WireMediaRef,
} from './parts.ts'

export const SplitAudio = Schema.Struct({
  op: Schema.Literal('split_audio'),
  audioId: Id,
  atUs: TimeUs,
  newAudioId: Schema.optionalKey(Id),
})
const overlayFields = {
  inUs: Schema.optionalKey(TimeUs),
  outUs: Schema.optionalKey(TimeUs),
  transform: Schema.optionalKey(TransformPatch),
  volume: Schema.optionalKey(Schema.Number),
  blend: Schema.optionalKey(BlendMode),
  chroma: Schema.optionalKey(Schema.NullOr(Chroma)),
  mask: Schema.optionalKey(Schema.NullOr(Mask)),
  adjust: Schema.optionalKey(Adjustments),
  resetAdjust: Schema.optionalKey(Schema.Boolean),
  atUs: Schema.optionalKey(TimeUs),
}
export const AddOverlay = Schema.Struct({
  op: Schema.Literal('add_overlay'),
  media: MediaRef,
  startUs: TimeUs,
  id: Schema.optionalKey(Id),
  ...overlayFields,
})
export const UpdateOverlay = Schema.Struct({
  op: Schema.Literal('update_overlay'),
  overlayId: Id,
  startUs: Schema.optionalKey(TimeUs),
  ...overlayFields,
  order: Schema.optionalKey(Schema.Int),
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
    return applyOverlayFields(moved, id, op)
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
    const updated = applyOverlayFields(moved, op.overlayId, op)
    return op.order === undefined
      ? updated
      : reorderOverlay(updated, op.overlayId, op.order)
  }
  const ratio = op.ratio ? setCanvasRatio(project, op.ratio) : project
  return op.background ? setBackground(ratio, op.background) : ratio
}
const applyOverlayFields = (
  project: Project,
  id: string,
  op: Extract<LaneMediaOp, { op: 'add_overlay' | 'update_overlay' }>
) => {
  const transformed = op.transform
    ? op.atUs === undefined
      ? setOverlayTransform(project, id, op.transform)
      : setTransformAt(
          addKeyframe(project, { kind: 'overlay', id }, op.atUs),
          id,
          op.atUs,
          op.transform
        )
    : project
  const reset = op.resetAdjust
    ? resetAdjustments(transformed, { kind: 'overlay', id })
    : transformed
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
  const blended =
    op.blend === undefined ? mask : setOverlayBlend(mask, id, op.blend)
  return op.volume === undefined
    ? blended
    : setOverlayVolume(blended, id, op.volume)
}
