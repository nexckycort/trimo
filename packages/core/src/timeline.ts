import {
  type Asset,
  CLIP_FRAMING,
  type Clip,
  canvasFor,
  MAX_TRANSITION_US,
  type Project,
} from './project.ts'

export const MIN_CLIP_US = 100_000
export const IMAGE_CLIP_US = 3_000_000

export const MIN_TRANSITION_US = 100_000

export type PlacedClip = Clip & {
  startUs: number
  endUs: number
  transitionUs: number
}

export const clipDurationUs = (clip: Clip) =>
  Math.round((clip.outUs - clip.inUs) / clip.speed)

type AudioSource = { inUs: number; outUs: number; speed?: number }

export const audioClipDurationUs = (clip: AudioSource) =>
  Math.floor(((clip.outUs - clip.inUs) * 100) / speedHundredths(clip))

export const audioSourceUs = (clip: AudioSource, durationUs: number) =>
  (durationUs * speedHundredths(clip)) / 100

const speedHundredths = (clip: AudioSource) =>
  Math.round((clip.speed ?? 1) * 100)

export const sourceTimeUs = (clip: Clip, offsetUs: number) => {
  const sourceOffsetUs = Math.round(offsetUs * clip.speed)
  return clip.reversed
    ? clip.outUs - sourceOffsetUs
    : clip.inUs + sourceOffsetUs
}

export const maxTransitionUs = (clip: Clip, next: Clip | undefined) =>
  next
    ? Math.min(
        MAX_TRANSITION_US,
        Math.floor(Math.min(clipDurationUs(clip), clipDurationUs(next)) / 2)
      )
    : 0

export const transitionDurationUs = (clip: Clip, next: Clip | undefined) => {
  if (!clip.transition || !next) return 0
  const maxUs = maxTransitionUs(clip, next)
  if (maxUs < MIN_TRANSITION_US) return 0
  return clamp(clip.transition.durationUs, MIN_TRANSITION_US, maxUs)
}

export const layoutClips = (clips: readonly Clip[]): PlacedClip[] => {
  const cached = layouts.get(clips)
  if (cached) return cached
  const placed = placeClips(clips)
  layouts.set(clips, placed)
  return placed
}

const layouts = new WeakMap<readonly Clip[], PlacedClip[]>()

const placeClips = (clips: readonly Clip[]): PlacedClip[] => {
  let startUs = 0
  return clips.map((clip, index) => {
    const placed = {
      ...clip,
      startUs,
      endUs: startUs + clipDurationUs(clip),
      transitionUs: transitionDurationUs(clip, clips[index + 1]),
    }
    startUs = placed.endUs - placed.transitionUs
    return placed
  })
}

const durations = new WeakMap<readonly Clip[], number>()

export const projectDurationUs = (project: Pick<Project, 'clips'>) => {
  const clips = project.clips
  const cached = durations.get(clips)
  if (cached !== undefined) return cached
  const duration =
    layouts.get(clips)?.at(-1)?.endUs ??
    clips.reduce(
      (total, clip, index) =>
        total +
        clipDurationUs(clip) -
        transitionDurationUs(clip, clips[index + 1]),
      0
    )
  durations.set(clips, duration)
  return duration
}

type Span = AudioSource & { startUs: number }

export const projectEndUs = (
  project: Pick<Project, 'clips'> & {
    audioClips: readonly Span[]
    overlays: readonly Span[]
    texts: readonly { endUs: number }[]
  }
) => {
  const mainUs = projectDurationUs(project)
  if (mainUs === 0) return 0
  return [...project.audioClips, ...project.overlays].reduce(
    (endUs, item) => Math.max(endUs, item.startUs + audioClipDurationUs(item)),
    project.texts.reduce((endUs, text) => Math.max(endUs, text.endUs), mainUs)
  )
}

export const clipAtTime = (project: Project, timeUs: number) => {
  const placed = layoutClips(project.clips)
  return (
    placed.find((clip) => timeUs >= clip.startUs && timeUs < clip.endUs) ??
    placed.at(-1)
  )
}

export const insertClips = (
  project: Project,
  candidates: readonly { clipId: string; asset: Asset }[],
  atUs: number
): Project => {
  const entries = candidates.filter((entry) => entry.asset.kind !== 'audio')
  const first = entries[0]
  if (!first) return project
  const index = insertionIndex(project, atUs)
  const clips = entries.map((entry) => ({
    id: entry.clipId,
    assetId: entry.asset.id,
    inUs: 0,
    outUs:
      entry.asset.kind === 'image' ? IMAGE_CLIP_US : entry.asset.durationUs,
    volume: 1,
    filter: null,
    fadeInUs: 0,
    fadeOutUs: 0,
    speed: 1,
    reversed: null,
    ...CLIP_FRAMING,
  }))
  return {
    ...project,
    canvas:
      project.clips.length === 0 ? canvasFor(first.asset) : project.canvas,
    assets: {
      ...project.assets,
      ...Object.fromEntries(
        entries.map((entry) => [entry.asset.id, entry.asset])
      ),
    },
    clips: [
      ...project.clips.slice(0, index),
      ...clips,
      ...project.clips.slice(index),
    ],
  }
}

export const splitClip = (
  project: Project,
  atUs: number,
  newClipId: string
): Project => {
  const target = clipAtTime(project, atUs)
  if (!target) return project
  if (atUs - target.startUs < MIN_CLIP_US) return project
  if (target.endUs - atUs < MIN_CLIP_US) return project
  const index = project.clips.findIndex((clip) => clip.id === target.id)
  const clip = project.clips[index]!
  const previous = project.clips[index - 1]
  const cutUs = sourceTimeUs(clip, atUs - target.startUs)
  const [headRange, tailRange] = clip.reversed
    ? [{ inUs: cutUs }, { outUs: cutUs }]
    : [{ outUs: cutUs }, { inUs: cutUs }]
  const head = {
    ...clip,
    ...headRange,
    fadeOutUs: 0,
    ...withoutTransition(clip),
    ...(clip.animOut ? { animOut: null } : {}),
  }
  const tail = {
    ...clip,
    id: newClipId,
    ...tailRange,
    fadeInUs: 0,
    keyframes: shiftKeyframes(clip.keyframes, atUs - target.startUs),
    ...(clip.animIn ? { animIn: null } : {}),
  }
  const keepsTransitions =
    (!previous ||
      transitionDurationUs(previous, head) ===
        transitionDurationUs(previous, clip)) &&
    transitionDurationUs(tail, project.clips[index + 1]) === target.transitionUs
  if (!keepsTransitions) return project
  return {
    ...project,
    clips: project.clips.flatMap((candidate) =>
      candidate === clip ? [head, tail] : [candidate]
    ),
  }
}

export const deleteClip = (project: Project, clipId: string): Project => {
  const index = project.clips.findIndex((clip) => clip.id === clipId)
  if (index === -1) return project
  return {
    ...project,
    clips: project.clips.flatMap((clip, at) => {
      if (at === index) return []
      if (at === index - 1) return [{ ...clip, ...withoutTransition(clip) }]
      return [clip]
    }),
  }
}

export const withoutTransition = (clip: Clip) =>
  clip.transition ? { transition: null } : {}

export type TrimEdge = 'start' | 'end'

export const trimRangeUs = (
  clip: Clip,
  asset: Asset | undefined,
  edge: TrimEdge
) => {
  const spareUs = Math.max(
    0,
    (clip.outUs - clip.inUs) / clip.speed - MIN_CLIP_US
  )
  const lowestInUs = clip.reversed?.inUs ?? 0
  const highestOutUs = clip.reversed?.outUs ?? maxOutUs(asset)
  const growUs =
    (edge === 'start') === !clip.reversed
      ? (clip.inUs - lowestInUs) / clip.speed
      : (highestOutUs - clip.outUs) / clip.speed
  return edge === 'start'
    ? { minUs: -Math.floor(growUs), maxUs: Math.floor(spareUs) }
    : { minUs: -Math.floor(spareUs), maxUs: Math.floor(growUs) }
}

export const trimClip = (
  project: Project,
  clipId: string,
  edge: TrimEdge,
  deltaUs: number
): Project => {
  const target = project.clips.find((clip) => clip.id === clipId)
  if (!target) return project
  const range = trimRangeUs(target, project.assets[target.assetId], edge)
  const appliedUs = Math.round(
    clamp(deltaUs, range.minUs, range.maxUs) * target.speed
  )
  if (appliedUs === 0) return project
  const trimmed =
    (edge === 'start') === !target.reversed
      ? { inUs: target.inUs + (edge === 'start' ? appliedUs : -appliedUs) }
      : { outUs: target.outUs + (edge === 'end' ? appliedUs : -appliedUs) }
  const keyframes =
    edge === 'start'
      ? shiftKeyframes(target.keyframes, appliedUs / target.speed)
      : target.keyframes
  return {
    ...project,
    clips: project.clips.map((clip) =>
      clip.id === clipId ? { ...clip, ...trimmed, keyframes } : clip
    ),
  }
}

export const shiftKeyframes = (keyframes: Clip['keyframes'], byUs: number) =>
  keyframes.length === 0
    ? keyframes
    : keyframes.map((keyframe) => ({
        ...keyframe,
        offsetUs: Math.round(keyframe.offsetUs - byUs),
      }))

export const moveClip = (
  project: Project,
  clipId: string,
  toIndex: number
): Project => {
  const from = project.clips.findIndex((candidate) => candidate.id === clipId)
  const clip = project.clips[from]
  if (!clip) return project
  const rest = project.clips.filter((candidate) => candidate.id !== clipId)
  const index = clamp(toIndex, 0, rest.length)
  if (index === from) return project
  return {
    ...project,
    clips: [...rest.slice(0, index), clip, ...rest.slice(index)],
  }
}

export const usedAssetIds = (project: Project) =>
  new Set([
    ...project.clips.map((clip) => clip.assetId),
    ...project.clips.flatMap((clip) =>
      clip.reversed ? [clip.reversed.assetId] : []
    ),
    ...project.audioClips.map((clip) => clip.assetId),
    ...project.overlays.flatMap((overlay) =>
      overlay.cutout
        ? [overlay.assetId, overlay.cutout.matteAssetId]
        : [overlay.assetId]
    ),
  ])

export const soundOnlyAssetIds = (project: Project) => {
  const pictured = usedAssetIds({ ...project, audioClips: [] })
  return new Set(
    project.audioClips
      .map((clip) => clip.assetId)
      .filter((assetId) => !pictured.has(assetId))
  )
}

export const pruneAssets = (project: Project): Project => {
  const used = usedAssetIds(project)
  const kept = Object.entries(project.assets).filter(([id]) => used.has(id))
  if (kept.length === Object.keys(project.assets).length) return project
  return { ...project, assets: Object.fromEntries(kept) }
}

const insertionIndex = (project: Project, atUs: number) => {
  const placed = layoutClips(project.clips)
  const hit = placed.findIndex(
    (clip) => atUs >= clip.startUs && atUs < clip.endUs
  )
  if (hit === -1) return placed.length
  const clip = placed[hit]!
  return atUs - clip.startUs < (clip.endUs - clip.startUs) / 2 ? hit : hit + 1
}

const maxOutUs = (asset: Asset | undefined) =>
  !asset || asset.kind === 'image' ? Number.POSITIVE_INFINITY : asset.durationUs

export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max)
