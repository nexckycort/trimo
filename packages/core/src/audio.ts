import { fitSpeed } from './clip-timing.ts'
import { fitFades } from './fades.ts'
import type { Asset, AudioClip, AudioTrack, Project } from './project.ts'
import {
  audioClipDurationUs,
  audioSourceUs,
  clamp,
  MIN_CLIP_US,
  type TrimEdge,
} from './timeline.ts'

export const MAX_AUDIO_TRACKS = 3

const DEFAULT_AUDIO_TRACK: AudioTrack = { muted: false }

export const audioClipEndUs = (clip: AudioClip) =>
  clip.startUs + audioClipDurationUs(clip)

export const audioTrackCount = (project: Project) =>
  project.audioClips.reduce((count, clip) => Math.max(count, clip.track + 1), 0)

export const audioTrackOf = (project: Project, track: number) =>
  project.audioTracks[track] ?? DEFAULT_AUDIO_TRACK

export const freeAudioTrack = (
  project: Project,
  span: { startUs: number; endUs: number },
  preferred: number,
  ignoreId?: string
) => {
  const last = Math.min(audioTrackCount(project), MAX_AUDIO_TRACKS - 1)
  const wanted = clamp(preferred, 0, last)
  return Array.from({ length: last + 1 }, (_, track) => track)
    .sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted) || a - b)
    .find((track) =>
      project.audioClips.every(
        (clip) =>
          clip.id === ignoreId ||
          clip.track !== track ||
          clip.startUs >= span.endUs ||
          audioClipEndUs(clip) <= span.startUs
      )
    )
}

export const addAudioClip = (
  project: Project,
  asset: Asset,
  clipId: string,
  atUs: number
): Project =>
  asset.kind === 'audio' ? placeSound(project, asset, clipId, atUs) : project

export const addVideoAudio = (
  project: Project,
  asset: Asset,
  clipId: string,
  atUs: number
): Project =>
  asset.kind === 'video' ? placeSound(project, asset, clipId, atUs) : project

export const placementTrack = (
  project: Project,
  span: { startUs: number; endUs: number }
) => freeAudioTrack(project, span, 0) ?? soonestFreeTrack(project)

export const moveAudioClip = (
  project: Project,
  clipId: string,
  startUs: number,
  track?: number
): Project => {
  const clip = project.audioClips.find((candidate) => candidate.id === clipId)
  if (!clip) return project
  const movedStartUs = Math.max(0, Math.round(startUs))
  const placed = freeAudioTrack(
    project,
    { startUs: movedStartUs, endUs: movedStartUs + audioClipDurationUs(clip) },
    track ?? clip.track,
    clipId
  )
  if (placed === undefined) return project
  return compactAudioTracks(
    updateAudioClip(project, clipId, () => ({
      ...clip,
      startUs: movedStartUs,
      track: placed,
    }))
  )
}

export const audioTrimRangeUs = (
  project: Project,
  clip: AudioClip,
  edge: TrimEdge
) => {
  const neighbors = project.audioClips.filter(
    (other) => other.id !== clip.id && other.track === clip.track
  )
  const durationUs = audioClipDurationUs(clip)
  const timelineUs = (sourceUs: number) =>
    audioClipDurationUs({ ...clip, inUs: 0, outUs: sourceUs })
  if (edge === 'start') {
    const previousEndUs = neighbors
      .map(audioClipEndUs)
      .filter((endUs) => endUs <= clip.startUs)
      .reduce((latest, endUs) => Math.max(latest, endUs), 0)
    return {
      minUs: -Math.min(timelineUs(clip.inUs), clip.startUs - previousEndUs),
      maxUs: durationUs - MIN_CLIP_US,
    }
  }
  const endUs = audioClipEndUs(clip)
  const nextStartUs = neighbors
    .map((other) => other.startUs)
    .filter((otherStartUs) => otherStartUs >= endUs)
    .reduce(
      (earliest, otherStartUs) => Math.min(earliest, otherStartUs),
      Infinity
    )
  return {
    minUs: MIN_CLIP_US - durationUs,
    maxUs: Math.min(
      timelineUs(
        (project.assets[clip.assetId]?.durationUs ?? clip.outUs) - clip.outUs
      ),
      nextStartUs - endUs
    ),
  }
}

export const trimAudioClip = (
  project: Project,
  clipId: string,
  edge: TrimEdge,
  deltaUs: number
): Project =>
  updateAudioClip(project, clipId, (clip) => {
    const range = audioTrimRangeUs(project, clip, edge)
    const appliedUs = clamp(Math.round(deltaUs), range.minUs, range.maxUs)
    if (edge === 'end')
      return {
        ...clip,
        outUs: clip.outUs + Math.floor(audioSourceUs(clip, appliedUs)),
      }
    return {
      ...clip,
      startUs: clip.startUs + appliedUs,
      inUs: clip.inUs + Math.ceil(audioSourceUs(clip, appliedUs)),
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
  const offsetUs = Math.round(atUs) - clip.startUs
  if (
    offsetUs < MIN_CLIP_US ||
    audioClipDurationUs(clip) - offsetUs < MIN_CLIP_US
  )
    return project
  const inUs = clip.inUs + Math.floor(audioSourceUs(clip, offsetUs))
  const headUs = audioClipDurationUs({ ...clip, outUs: inUs })
  return {
    ...project,
    audioClips: project.audioClips.flatMap((item) =>
      item === clip
        ? [
            {
              ...clip,
              outUs: inUs,
              ...fitFades({ fadeInUs: clip.fadeInUs, fadeOutUs: 0 }, headUs),
            },
            {
              ...clip,
              id: newClipId,
              startUs: clip.startUs + headUs,
              inUs,
              ...fitFades(
                { fadeInUs: 0, fadeOutUs: clip.fadeOutUs },
                audioClipDurationUs({ ...clip, inUs })
              ),
            },
          ]
        : [item]
    ),
  }
}

export const setAudioClipSpeed = (
  project: Project,
  clipId: string,
  speed: number
): Project => {
  const clip = project.audioClips.find((candidate) => candidate.id === clipId)
  if (!clip) return project
  const current = clip.speed ?? 1
  const wanted = fitSpeed(clip, speed)
  if (wanted === current) return project
  const endUs = clip.startUs + audioClipDurationUs({ ...clip, speed: wanted })
  const freeTrack =
    endUs <= audioClipEndUs(clip)
      ? clip.track
      : freeAudioTrack(
          project,
          { startUs: clip.startUs, endUs },
          clip.track,
          clipId
        )
  const applied =
    freeTrack === undefined ? slowestSpeedInPlace(project, clip) : wanted
  if (freeTrack === undefined && applied >= current) return project
  const { speed: _, ...rest } = { ...clip, track: freeTrack ?? clip.track }
  return compactAudioTracks(
    updateAudioClip(project, clipId, () =>
      applied === 1 ? rest : { ...rest, speed: applied }
    )
  )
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

export const duplicateAudioClip = (
  project: Project,
  clipId: string,
  newClipId: string
): Project => {
  const clip = project.audioClips.find((candidate) => candidate.id === clipId)
  if (!clip) return project
  const startUs = audioClipEndUs(clip)
  const endUs = startUs + audioClipDurationUs(clip)
  const span = { startUs, endUs }
  const copy = {
    ...clip,
    id: newClipId,
    startUs,
    track:
      freeAudioTrack(project, span, clip.track) ?? soonestFreeTrack(project),
  }
  return {
    ...project,
    audioClips: project.audioClips.flatMap((item) =>
      item === clip ? [clip, copy] : [item]
    ),
  }
}

export const deleteAudioClip = (project: Project, clipId: string): Project => {
  const audioClips = project.audioClips.filter((clip) => clip.id !== clipId)
  if (audioClips.length === project.audioClips.length) return project
  return compactAudioTracks({ ...project, audioClips })
}

export const setAudioTrackMuted = (
  project: Project,
  track: number,
  muted: boolean
): Project => {
  if (audioTrackOf(project, track).muted === muted) return project
  return {
    ...project,
    audioTracks: Array.from(
      { length: Math.max(project.audioTracks.length, track + 1) },
      (_, index) =>
        index === track
          ? { ...audioTrackOf(project, index), muted }
          : audioTrackOf(project, index)
    ),
  }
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

const placeSound = (
  project: Project,
  asset: Asset,
  clipId: string,
  atUs: number
): Project => {
  if (asset.durationUs < MIN_CLIP_US) return project
  const inUs = Math.min(
    Math.max(0, Math.round(-atUs)),
    asset.durationUs - MIN_CLIP_US
  )
  const startUs = Math.max(0, Math.round(atUs))
  return {
    ...project,
    assets: { ...project.assets, [asset.id]: asset },
    audioClips: [
      ...project.audioClips,
      {
        id: clipId,
        assetId: asset.id,
        startUs,
        inUs,
        outUs: asset.durationUs,
        volume: 1,
        fadeInUs: 0,
        fadeOutUs: 0,
        track: placementTrack(project, {
          startUs,
          endUs: startUs + asset.durationUs - inUs,
        }),
      },
    ],
  }
}

const slowestSpeedInPlace = (project: Project, clip: AudioClip) => {
  const nextStartUs = project.audioClips
    .filter(
      (other) =>
        other.id !== clip.id &&
        other.track === clip.track &&
        other.startUs >= clip.startUs
    )
    .reduce((earliest, other) => Math.min(earliest, other.startUs), Infinity)
  if (nextStartUs === Infinity) return clip.speed ?? 1
  return (
    Math.ceil(((clip.outUs - clip.inUs) * 100) / (nextStartUs - clip.startUs)) /
    100
  )
}

const soonestFreeTrack = (project: Project) => {
  const ends = Array.from({ length: MAX_AUDIO_TRACKS }, (_, track) =>
    project.audioClips
      .filter((clip) => clip.track === track)
      .reduce((latest, clip) => Math.max(latest, audioClipEndUs(clip)), 0)
  )
  return ends.indexOf(Math.min(...ends))
}

const compactAudioTracks = (project: Project): Project => {
  const count = audioTrackCount(project)
  if (project.audioTracks.length <= count) return project
  return { ...project, audioTracks: project.audioTracks.slice(0, count) }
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
    next.volume === target.volume &&
    next.speed === target.speed &&
    next.track === target.track
  )
    return project
  return {
    ...project,
    audioClips: project.audioClips.map((clip) =>
      clip === target ? next : clip
    ),
  }
}
