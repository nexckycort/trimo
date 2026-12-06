import { fitFades } from './fades.ts'
import type { Asset, AudioClip, Project } from './project.ts'
import { clamp, MIN_CLIP_US, type TrimEdge } from './timeline.ts'

export const audioClipEndUs = (clip: AudioClip) =>
  clip.startUs + clip.outUs - clip.inUs

export const addAudioClip = (
  project: Project,
  asset: Asset,
  clipId: string,
  atUs: number
): Project => {
  if (asset.kind !== 'audio' || asset.durationUs < MIN_CLIP_US) return project
  const inUs = Math.min(
    Math.max(0, Math.round(-atUs)),
    asset.durationUs - MIN_CLIP_US
  )
  return {
    ...project,
    assets: { ...project.assets, [asset.id]: asset },
    audioClips: [
      ...project.audioClips,
      {
        id: clipId,
        assetId: asset.id,
        startUs: Math.max(0, Math.round(atUs)),
        inUs,
        outUs: asset.durationUs,
        volume: 1,
        fadeInUs: 0,
        fadeOutUs: 0,
      },
    ],
  }
}

export const moveAudioClip = (
  project: Project,
  clipId: string,
  startUs: number
): Project =>
  updateAudioClip(project, clipId, (clip) => ({
    ...clip,
    startUs: Math.max(0, Math.round(startUs)),
  }))

export const audioTrimRangeUs = (
  clip: AudioClip,
  asset: Asset | undefined,
  edge: TrimEdge
) =>
  edge === 'start'
    ? {
        minUs: -Math.min(clip.inUs, clip.startUs),
        maxUs: clip.outUs - clip.inUs - MIN_CLIP_US,
      }
    : {
        minUs: MIN_CLIP_US - (clip.outUs - clip.inUs),
        maxUs: (asset?.durationUs ?? clip.outUs) - clip.outUs,
      }

export const trimAudioClip = (
  project: Project,
  clipId: string,
  edge: TrimEdge,
  deltaUs: number
): Project =>
  updateAudioClip(project, clipId, (clip) => {
    const range = audioTrimRangeUs(clip, project.assets[clip.assetId], edge)
    const appliedUs = clamp(Math.round(deltaUs), range.minUs, range.maxUs)
    if (edge === 'end') return { ...clip, outUs: clip.outUs + appliedUs }
    return {
      ...clip,
      startUs: clip.startUs + appliedUs,
      inUs: clip.inUs + appliedUs,
    }
  })

export const splitAudioClip = (
  project: Project,
  clipId: string,
  atUs: number,
  newClipId: string
): Project => {
  const clip = project.audioClips.find((candidate) => candidate.id === clipId)
  if (!clip) return project
  const startUs = Math.round(atUs)
  const inUs = clip.inUs + startUs - clip.startUs
  if (inUs - clip.inUs < MIN_CLIP_US || clip.outUs - inUs < MIN_CLIP_US)
    return project
  return {
    ...project,
    audioClips: project.audioClips.flatMap((item) =>
      item === clip
        ? [
            {
              ...clip,
              outUs: inUs,
              ...fitFades(
                { fadeInUs: clip.fadeInUs, fadeOutUs: 0 },
                inUs - clip.inUs
              ),
            },
            {
              ...clip,
              id: newClipId,
              startUs,
              inUs,
              ...fitFades(
                { fadeInUs: 0, fadeOutUs: clip.fadeOutUs },
                clip.outUs - inUs
              ),
            },
          ]
        : [item]
    ),
  }
}

export const setAudioClipVolume = (
  project: Project,
  clipId: string,
  volume: number
): Project =>
  updateAudioClip(project, clipId, (clip) => ({
    ...clip,
    volume: clamp(volume, 0, 1),
  }))

export const deleteAudioClip = (project: Project, clipId: string): Project => {
  const audioClips = project.audioClips.filter((clip) => clip.id !== clipId)
  if (audioClips.length === project.audioClips.length) return project
  return { ...project, audioClips }
}

export const setClipVolume = (
  project: Project,
  clipId: string,
  volume: number
): Project => {
  const target = project.clips.find((clip) => clip.id === clipId)
  const next = clamp(volume, 0, 1)
  if (!target || target.volume === next) return project
  return {
    ...project,
    clips: project.clips.map((clip) =>
      clip === target ? { ...clip, volume: next } : clip
    ),
  }
}

export const setMainTrackMuted = (
  project: Project,
  muted: boolean
): Project => {
  if ((project.mainTrackMuted ?? false) === muted) return project
  return { ...project, mainTrackMuted: muted }
}

const updateAudioClip = (
  project: Project,
  clipId: string,
  change: (clip: AudioClip) => AudioClip
): Project => {
  const target = project.audioClips.find((clip) => clip.id === clipId)
  if (!target) return project
  const next = change(target)
  if (
    next.startUs === target.startUs &&
    next.inUs === target.inUs &&
    next.outUs === target.outUs &&
    next.volume === target.volume
  )
    return project
  return {
    ...project,
    audioClips: project.audioClips.map((clip) =>
      clip === target ? next : clip
    ),
  }
}
