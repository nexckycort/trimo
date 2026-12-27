import type { Asset, AudioClip, Clip, MediaKind, Project } from './project.ts'
import {
  audioClipDurationUs,
  clamp,
  clipDurationUs,
  layoutClips,
  pruneAssets,
} from './timeline.ts'

export const TEMPLATE_VERSION = 1

export type Template = {
  version: typeof TEMPLATE_VERSION
  id: string
  name: string
  createdAt: number
  project: Project
}

export type TemplateSlot = Readonly<{
  clipId: string
  index: number
  startUs: number
  durationUs: number
  kind: MediaKind
  assetId: string
}>

export type AudioSlot = {
  audioClipId: string
  startUs: number
  durationUs: number
  assetId: string
}

export type SlotFit = 'fits' | 'tooShort' | 'notVisual'

export const createTemplate = (
  project: Project,
  input: { id: string; name: string; now: number }
): Template => ({
  version: TEMPLATE_VERSION,
  id: input.id,
  name: input.name,
  createdAt: input.now,
  project: pruneAssets(project),
})

export const uniqueName = (base: string, taken: readonly string[]) => {
  const used = new Set(taken)
  if (!used.has(base)) return base
  const free = Array.from(
    { length: used.size + 1 },
    (_, index) => `${base} (${index + 2})`
  ).find((name) => !used.has(name))
  return free ?? base
}

const slotsByProject = new WeakMap<Project, readonly TemplateSlot[]>()

export const templateSlots = (project: Project): readonly TemplateSlot[] => {
  const cached = slotsByProject.get(project)
  if (cached) return cached
  const slots = layoutClips(project.clips).map((clip, index) => ({
    clipId: clip.id,
    index,
    startUs: clip.startUs,
    durationUs: clipDurationUs(clip),
    kind: project.assets[clip.assetId]?.kind ?? 'video',
    assetId: clip.assetId,
  }))
  slotsByProject.set(project, slots)
  return slots
}

export const audioSlots = (project: Project): AudioSlot[] =>
  project.audioClips.map((clip) => ({
    audioClipId: clip.id,
    startUs: clip.startUs,
    durationUs: audioClipDurationUs(clip),
    assetId: clip.assetId,
  }))

export const slotFit = (
  project: Project,
  clipId: string,
  asset: Asset
): SlotFit => {
  return clipFit(
    project.clips.find((candidate) => candidate.id === clipId),
    asset
  )
}

export const clipFit = (clip: Clip | undefined, asset: Asset): SlotFit => {
  if (!clip || asset.kind === 'audio') return 'notVisual'
  if (asset.kind === 'image') return 'fits'
  return asset.durationUs >= slotSourceUs(clip, asset) ? 'fits' : 'tooShort'
}

export const fillSlot = (
  project: Project,
  clipId: string,
  asset: Asset,
  inUs = 0
): Project => {
  const clip = project.clips.find((candidate) => candidate.id === clipId)
  if (!clip || clipFit(clip, asset) !== 'fits') return project
  return {
    ...project,
    assets: { ...project.assets, [asset.id]: asset },
    clips: project.clips.map((candidate) =>
      candidate === clip ? filledClip(clip, asset, inUs) : candidate
    ),
  }
}

const filledClip = (clip: Clip, asset: Asset, inUs: number): Clip => {
  const lengthUs = slotSourceUs(clip, asset)
  const start =
    asset.kind === 'image'
      ? 0
      : clamp(Math.round(inUs), 0, asset.durationUs - lengthUs)
  return {
    ...clip,
    assetId: asset.id,
    inUs: start,
    outUs: start + lengthUs,
    speed: asset.kind === 'image' ? 1 : clip.speed,
    reversed: null,
    stabilize: null,
  }
}

export const slotStartRange = (project: Project, clipId: string) => {
  const clip = project.clips.find((candidate) => candidate.id === clipId)
  const asset = clip ? project.assets[clip.assetId] : undefined
  if (!clip || asset?.kind !== 'video') return null
  return {
    inUs: clip.inUs,
    lengthUs: clip.outUs - clip.inUs,
    maxInUs: Math.max(0, asset.durationUs - (clip.outUs - clip.inUs)),
  }
}

export const setSlotStart = (
  project: Project,
  clipId: string,
  inUs: number
): Project => {
  const clip = project.clips.find((candidate) => candidate.id === clipId)
  const asset = clip ? project.assets[clip.assetId] : undefined
  if (!clip || asset?.kind !== 'video' || clipFit(clip, asset) !== 'fits')
    return project
  const next = filledClip(clip, asset, inUs)
  if (next.inUs === clip.inUs) return project
  return {
    ...project,
    clips: project.clips.map((candidate) =>
      candidate === clip ? next : candidate
    ),
  }
}

export const swapSlots = (
  project: Project,
  clipId: string,
  otherId: string
): Project => {
  const clip = project.clips.find((candidate) => candidate.id === clipId)
  const other = project.clips.find((candidate) => candidate.id === otherId)
  const asset = clip && project.assets[clip.assetId]
  const otherAsset = other && project.assets[other.assetId]
  if (!asset || !otherAsset || clip === other) return project
  const fit =
    slotFit(project, clip.id, otherAsset) === 'fits' &&
    slotFit(project, other.id, asset) === 'fits'
  if (!fit) return project
  return fillSlot(
    fillSlot(project, clip.id, otherAsset, other.inUs),
    other.id,
    asset,
    clip.inUs
  )
}

export const fillSlots = (
  project: Project,
  picks: readonly (Asset | undefined)[]
): Project => {
  const replacements = new Map<string, Asset>()
  const clips = project.clips.map((clip, index) => {
    const asset = picks[index]
    if (!asset || clipFit(clip, asset) !== 'fits') return clip
    replacements.set(asset.id, asset)
    return filledClip(clip, asset, 0)
  })
  if (!replacements.size) return project
  return {
    ...project,
    clips,
    assets: { ...project.assets, ...Object.fromEntries(replacements) },
  }
}

export const projectFromTemplate = (
  template: Template,
  picks: readonly (Asset | undefined)[],
  input: { id: string; name: string; now: number }
): Project | null => {
  const source = template.project
  const fitting = source.clips.every(
    (clip, index) => !picks[index] || clipFit(clip, picks[index]) === 'fits'
  )
  if (!fitting) return null
  return pruneAssets({
    ...fillSlots(source, picks),
    id: input.id,
    name: input.name,
    createdAt: input.now,
    updatedAt: input.now,
  })
}

export const audioFits = (
  project: Project,
  audioClipId: string,
  asset: Asset
) => {
  const clip = project.audioClips.find(
    (candidate) => candidate.id === audioClipId
  )
  return (
    clip !== undefined &&
    asset.kind !== 'image' &&
    asset.durationUs >= clip.outUs - clip.inUs
  )
}

export const fillAudioSlot = (
  project: Project,
  audioClipId: string,
  asset: Asset
): Project => {
  if (!audioFits(project, audioClipId, asset)) return project
  return replaceAudioClip(
    project,
    audioClipId,
    (clip) => ({
      ...clip,
      assetId: asset.id,
      inUs: 0,
      outUs: clip.outUs - clip.inUs,
    }),
    { [asset.id]: asset }
  )
}

export const restoreAudioSlot = (
  project: Project,
  template: Template,
  audioClipId: string
): Project => {
  const original = template.project.audioClips.find(
    (clip) => clip.id === audioClipId
  )
  const asset = original ? template.project.assets[original.assetId] : undefined
  const current = project.audioClips.find((clip) => clip.id === audioClipId)
  if (!original || !asset || !current) return project
  if (current.assetId === original.assetId && current.inUs === original.inUs)
    return project
  return replaceAudioClip(project, audioClipId, () => original, {
    [asset.id]: asset,
  })
}

export const isOriginalAudio = (
  project: Project,
  template: Template,
  audioClipId: string
) => {
  const current = project.audioClips.find((clip) => clip.id === audioClipId)
  const original = template.project.audioClips.find(
    (clip) => clip.id === audioClipId
  )
  return current?.assetId === original?.assetId
}

const slotSourceUs = (clip: Clip, asset: Asset) =>
  asset.kind === 'image' ? clipDurationUs(clip) : clip.outUs - clip.inUs

const replaceAudioClip = (
  project: Project,
  audioClipId: string,
  change: (clip: AudioClip) => AudioClip,
  assets: Record<string, Asset>
): Project => ({
  ...project,
  assets: { ...project.assets, ...assets },
  audioClips: project.audioClips.map((clip) =>
    clip.id === audioClipId ? change(clip) : clip
  ),
})
