import { blockLead, blockMembers, type Project } from '@trimo/core'
import { Struct } from 'effect'
import { AgentError } from './errors.ts'
import type { EditOp } from './ops/index.ts'
import type { TimelineSpec } from './timeline-spec.ts'

export const compileTimeline = (
  project: Project,
  spec: TimelineSpec
): EditOp[] => {
  const reserved = new Set<string>()
  const collectIds = (items: readonly { id?: string }[] = []) => {
    const ids = new Set<string>()
    for (const { id } of items) {
      if (!id) continue
      if (reserved.has(id))
        throw new AgentError('duplicate_id', `Id ${id} appears more than once`)
      reserved.add(id)
      ids.add(id)
    }
    return ids
  }
  const clipIds = collectIds(spec.clips)
  const overlayIds = collectIds(spec.overlays)
  const textIds = collectIds(spec.texts)
  const audioIds = collectIds(spec.audio)
  const filterIds = collectIds(spec.filters)
  for (const lane of [
    project.clips,
    project.overlays,
    project.texts,
    project.audioClips,
    project.filters ?? [],
  ])
    for (const item of lane) reserved.add(item.id)
  let nextId = 1
  const generateId = () => {
    while (reserved.has(`timeline-${nextId}`)) nextId++
    return `timeline-${nextId++}`
  }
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
  project.clips
    .filter((clip) => !clipIds.has(clip.id))
    .forEach((clip) =>
      ops.push({ op: 'delete_item', kind: 'clip', id: clip.id })
    )
  const ids = spec.clips.map((clip) => {
    if (clip.id && project.clips.some((current) => current.id === clip.id))
      return clip.id
    if (!clip.media) throw new AgentError('invalid', 'A new clip needs media')
    const generatedId = clip.id ?? generateId()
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
    const currentClip = project.clips.find((item) => item.id === id)
    const hasKeyframes = !!currentClip?.keyframes.length
    if (
      hasKeyframes &&
      clip.transform &&
      currentClip &&
      ((clip.transform.x !== undefined &&
        clip.transform.x !== currentClip.transform.x) ||
        (clip.transform.y !== undefined &&
          clip.transform.y !== currentClip.transform.y) ||
        (clip.transform.scale !== undefined &&
          clip.transform.scale !== currentClip.transform.scale) ||
        (clip.transform.rotation !== undefined &&
          clip.transform.rotation !== currentClip.transform.rotation) ||
        (clip.transform.opacity !== undefined &&
          clip.transform.opacity !== currentClip.transform.opacity))
    )
      throw new AgentError(
        'invalid',
        `Clip ${id} has keyframes; update its transform with set_keyframe`
      )
    if (
      clip.inUs !== undefined ||
      clip.outUs !== undefined ||
      clip.speed !== undefined ||
      clip.volume !== undefined ||
      clip.fadeInUs !== undefined ||
      clip.fadeOutUs !== undefined ||
      clip.noiseReduction !== undefined ||
      clip.enhanceVoice !== undefined
    )
      ops.push({
        op: 'update_clip',
        clipId: id,
        ...Struct.pick(clip, [
          'noiseReduction',
          'enhanceVoice',
          'inUs',
          'outUs',
          'speed',
          'volume',
          'fadeInUs',
          'fadeOutUs',
        ]),
      })
    if (
      clip.filter !== undefined ||
      clip.effect !== undefined ||
      clip.filterIntensity !== undefined ||
      clip.effectIntensity !== undefined ||
      clip.adjust !== undefined
    )
      ops.push({
        op: 'set_clip_look',
        clipId: id,
        ...(clip.filter !== undefined && { filter: clip.filter }),
        ...(clip.effect !== undefined && { effect: clip.effect }),
        ...(clip.effectIntensity !== undefined && {
          effectIntensity: clip.effectIntensity,
        }),
        ...(clip.filterIntensity !== undefined && {
          filterIntensity: clip.filterIntensity,
        }),
        ...(clip.adjust !== undefined && { adjust: clip.adjust }),
      })
    if (
      clip.crop ||
      clip.flip ||
      clip.rotate90 ||
      clip.fit ||
      (clip.transform && !hasKeyframes)
    )
      ops.push({
        op: 'set_clip_framing',
        clipId: id,
        ...(clip.crop && { crop: clip.crop }),
        ...(clip.flip && { flip: clip.flip }),
        ...(clip.rotate90 && { rotate90: clip.rotate90 }),
        ...(clip.fit && { fit: clip.fit }),
        ...(clip.transform && !hasKeyframes && { transform: clip.transform }),
      })
    if (clip.mask !== undefined)
      ops.push({ op: 'set_clip_look', clipId: id, mask: clip.mask })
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
  if (spec.overlays) {
    project.overlays
      .filter((item) => !overlayIds.has(item.id))
      .forEach((item) =>
        ops.push({ op: 'delete_item', kind: 'overlay', id: item.id })
      )
    spec.overlays.forEach((item) => {
      const existing =
        item.id && project.overlays.some((current) => current.id === item.id)
      const id = item.id ?? generateId()
      if (!existing) {
        if (!item.media)
          throw new AgentError('invalid', 'A new overlay needs media')
        ops.push({
          op: 'add_overlay',
          id,
          media: item.media,
          startUs: item.startUs ?? 0,
        })
      }
      if (
        item.startUs !== undefined ||
        item.inUs !== undefined ||
        item.outUs !== undefined ||
        item.transform !== undefined ||
        item.volume !== undefined ||
        item.order !== undefined ||
        item.blend !== undefined ||
        item.chroma !== undefined ||
        item.mask !== undefined ||
        item.adjust !== undefined
      )
        ops.push({
          op: 'update_overlay',
          overlayId: id,
          ...Struct.pick(item, [
            'startUs',
            'inUs',
            'outUs',
            'transform',
            'volume',
            'order',
            'blend',
            'chroma',
            'mask',
            'adjust',
          ]),
        })
    })
  }
  if (spec.texts) {
    project.texts
      .filter((item) => {
        const members = blockMembers(project.texts, item.id)
        return (
          members[0] === item && !members.some((text) => textIds.has(text.id))
        )
      })
      .forEach((item) =>
        ops.push({ op: 'delete_item', kind: 'text', id: item.id })
      )
    const followsItsBlock = (id: string | undefined) =>
      id !== undefined &&
      (blockLead(
        blockMembers(project.texts, id).filter((text) => textIds.has(text.id))
      )?.id ?? id) !== id
    spec.texts.forEach((listed) => {
      const item = followsItsBlock(listed.id) ? contentOf(listed) : listed
      const id = item.id ?? generateId()
      const currentText = project.texts.find(
        (current) => current.id === item.id
      )
      const hasKeyframes = !!currentText?.keyframes.length
      if (
        hasKeyframes &&
        currentText &&
        ((item.x !== undefined && item.x !== currentText.x) ||
          (item.y !== undefined && item.y !== currentText.y) ||
          (item.size !== undefined && item.size !== currentText.size))
      )
        throw new AgentError(
          'invalid',
          `Text ${id} has keyframes; update its placement with set_keyframe`
        )
      if (!currentText)
        ops.push({
          op: 'add_text',
          id,
          text: item.text,
          startUs: listed.startUs,
          ...(item.endUs !== undefined && { endUs: item.endUs }),
          ...(item.background !== undefined && {
            background: item.background,
          }),
          ...(item.template && { template: item.template }),
          ...(item.x !== undefined && !hasKeyframes && { x: item.x }),
          ...(item.y !== undefined && !hasKeyframes && { y: item.y }),
          ...(item.size !== undefined && !hasKeyframes && { size: item.size }),
          ...(item.color && { color: item.color }),
          ...(item.font && { font: item.font }),
          ...(item.align && { align: item.align }),
          ...(item.rotation !== undefined && { rotation: item.rotation }),
          ...(item.box !== undefined && { box: item.box }),
          ...(item.stroke !== undefined && { stroke: item.stroke }),
          ...(item.shadow !== undefined && { shadow: item.shadow }),
          ...(item.animIn !== undefined && { animIn: item.animIn }),
          ...(item.animOut !== undefined && { animOut: item.animOut }),
          ...(item.animLoop !== undefined && { animLoop: item.animLoop }),
        })
      else
        ops.push({
          op: 'update_text',
          textId: id,
          text: item.text,
          ...(item.template && { template: item.template }),
          ...((item.color ||
            item.font ||
            item.align ||
            item.background !== undefined ||
            item.box !== undefined ||
            item.stroke !== undefined ||
            item.shadow !== undefined) && {
            style: {
              ...(item.color && { color: item.color }),
              ...(item.font && { font: item.font }),
              ...(item.align && { align: item.align }),
              ...(item.background !== undefined && {
                background: item.background,
              }),
              ...(item.box !== undefined && { box: item.box }),
              ...(item.stroke !== undefined && { stroke: item.stroke }),
              ...(item.shadow !== undefined && { shadow: item.shadow }),
            },
          }),
          ...(item.startUs !== undefined && { startUs: item.startUs }),
          ...(item.endUs !== undefined && { endUs: item.endUs }),
          ...(item.x !== undefined && !hasKeyframes && { x: item.x }),
          ...(item.y !== undefined && !hasKeyframes && { y: item.y }),
          ...(item.size !== undefined && !hasKeyframes && { size: item.size }),
          ...(item.rotation !== undefined && { rotation: item.rotation }),
          ...(item.animIn !== undefined && { animIn: item.animIn }),
          ...(item.animOut !== undefined && { animOut: item.animOut }),
          ...(item.animLoop !== undefined && { animLoop: item.animLoop }),
        })
    })
  }
  if (spec.audio) {
    project.audioClips
      .filter((item) => !audioIds.has(item.id))
      .forEach((item) =>
        ops.push({ op: 'delete_item', kind: 'audio', id: item.id })
      )
    spec.audio.forEach((item) => {
      const existing =
        item.id && project.audioClips.some((current) => current.id === item.id)
      const id = item.id ?? generateId()
      const fields = Struct.pick(item, [
        'track',
        'inUs',
        'outUs',
        'volume',
        'fadeInUs',
        'fadeOutUs',
        'noiseReduction',
        'enhanceVoice',
        'voice',
        'duck',
      ])
      if (!existing) {
        if (!item.media)
          throw new AgentError('invalid', 'A new audio item needs media')
        ops.push({
          op: 'add_audio',
          id,
          media: item.media,
          startUs: item.startUs ?? 0,
          ...fields,
        })
      } else
        ops.push({
          op: 'update_audio',
          audioId: id,
          ...(item.startUs !== undefined && { startUs: item.startUs }),
          ...fields,
        })
    })
  }
  if (spec.filters) {
    ;(project.filters ?? [])
      .filter((item) => !filterIds.has(item.id))
      .forEach((item) =>
        ops.push({ op: 'delete_item', kind: 'filter', id: item.id })
      )
    spec.filters.forEach((item) => {
      const existing =
        item.id && project.filters?.some((current) => current.id === item.id)
      const id = item.id ?? generateId()
      if (!existing)
        ops.push({
          op: 'add_filter_segment',
          id,
          kind: item.kind,
          startUs: item.startUs,
          ...(item.endUs !== undefined && { endUs: item.endUs }),
          ...(item.intensity !== undefined && { intensity: item.intensity }),
        })
      else
        ops.push({
          op: 'update_filter_segment',
          filterId: id,
          kind: item.kind,
          ...(item.intensity !== undefined && { intensity: item.intensity }),
          startUs: item.startUs,
          ...(item.endUs !== undefined && { endUs: item.endUs }),
        })
    })
  }
  return ops
}

type TextSpec = NonNullable<TimelineSpec['texts']>[number]

const PLACED_BY_THE_LEAD = [
  'startUs',
  'endUs',
  'x',
  'y',
  'size',
  'rotation',
] as const

const contentOf = (
  text: TextSpec
): Omit<TextSpec, 'startUs'> & Partial<TextSpec> =>
  Struct.omit(text, PLACED_BY_THE_LEAD)
