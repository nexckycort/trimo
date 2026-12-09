import type { Project } from '@trimo/core'
import type { EditOp } from './ops/index.ts'
import type { TimelineSpec } from './timeline-spec.ts'

export const compileTimeline = (
  project: Project,
  spec: TimelineSpec
): EditOp[] => {
  const ops: EditOp[] = []
  if (spec.canvas?.ratio)
    ops.push({ op: 'set_canvas', ratio: spec.canvas.ratio })
  if (spec.canvas?.background)
    ops.push({ op: 'set_canvas', background: spec.canvas.background })
  if (spec.mainTrackMuted !== undefined)
    ops.push({
      op: 'set_track_muted',
      track: 'main',
      muted: spec.mainTrackMuted,
    })
  const clipIds = new Set(
    spec.clips.flatMap((clip) => (clip.id ? [clip.id] : []))
  )
  project.clips
    .filter((clip) => !clipIds.has(clip.id))
    .forEach((clip) =>
      ops.push({ op: 'delete_item', kind: 'clip', id: clip.id })
    )
  let nextId = 0
  const availableIds = new Set([
    ...project.clips.map((clip) => clip.id),
    ...project.overlays.map((item) => item.id),
    ...project.texts.map((item) => item.id),
    ...project.audioClips.map((item) => item.id),
  ])
  const ids = spec.clips.map((clip) => {
    if (clip.id && project.clips.some((current) => current.id === clip.id))
      return clip.id
    if (!clip.media) throw new Error('A new clip needs media')
    const generatedId =
      clip.id ?? nextUniqueId(availableIds, () => `timeline-${++nextId}`)
    availableIds.add(generatedId)
    ops.push({
      op: 'add_clip',
      id: generatedId,
      media: clip.media,
      ...(clip.inUs !== undefined && { inUs: clip.inUs }),
      ...(clip.outUs !== undefined && { outUs: clip.outUs }),
    })
    return generatedId
  })
  ids.forEach((id, index) => {
    ops.push({ op: 'move_clip', clipId: id, toIndex: index })
    const clip = spec.clips[index]!
    if (
      clip.inUs !== undefined ||
      clip.outUs !== undefined ||
      clip.speed !== undefined ||
      clip.volume !== undefined ||
      clip.fadeInUs !== undefined ||
      clip.fadeOutUs !== undefined
    )
      ops.push({
        op: 'update_clip',
        clipId: id,
        ...(clip.inUs !== undefined && { inUs: clip.inUs }),
        ...(clip.outUs !== undefined && { outUs: clip.outUs }),
        ...(clip.speed !== undefined && { speed: clip.speed }),
        ...(clip.volume !== undefined && { volume: clip.volume }),
        ...(clip.fadeInUs !== undefined && { fadeInUs: clip.fadeInUs }),
        ...(clip.fadeOutUs !== undefined && { fadeOutUs: clip.fadeOutUs }),
      })
    if (
      clip.filter !== undefined ||
      clip.effect !== undefined ||
      clip.filterIntensity !== undefined
    )
      ops.push({
        op: 'set_clip_look',
        clipId: id,
        ...(clip.filter !== undefined && { filter: clip.filter }),
        ...(clip.effect !== undefined && { effect: clip.effect }),
        ...(clip.filterIntensity !== undefined && {
          filterIntensity: clip.filterIntensity,
        }),
      })
    if (clip.crop || clip.flip || clip.rotate90 || clip.fit || clip.transform)
      ops.push({
        op: 'set_clip_framing',
        clipId: id,
        ...(clip.crop && { crop: clip.crop }),
        ...(clip.flip && { flip: clip.flip }),
        ...(clip.rotate90 && { rotate90: clip.rotate90 }),
        ...(clip.fit && { fit: clip.fit }),
        ...(clip.transform && { transform: clip.transform }),
      })
    if (clip.animIn !== undefined)
      ops.push({
        op: 'set_clip_animation',
        clipId: id,
        phase: 'in',
        animation: clip.animIn,
      })
    if (clip.animOut !== undefined)
      ops.push({
        op: 'set_clip_animation',
        clipId: id,
        phase: 'out',
        animation: clip.animOut,
      })
  })
  ids.forEach((id, index) => {
    const clip = spec.clips[index]!
    if (clip.transition !== undefined)
      ops.push({
        op: 'set_transition',
        clipId: id,
        transition: clip.transition,
      })
  })
  return ops
}

const nextUniqueId = (used: Set<string>, next: () => string): string => {
  const id = next()
  return used.has(id) ? nextUniqueId(used, next) : id
}
