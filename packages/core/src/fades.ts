import type { Project } from './project.ts'
import { audioClipDurationUs, clamp, clipDurationUs } from './timeline.ts'

export type Fades = { fadeInUs: number; fadeOutUs: number }

type Faded = Fades & { id: string }

export const MAX_FADE_US = 5_000_000

export const fitFades = (
  fades: Fades,
  lengthUs: number,
  crossfades = { inUs: 0, outUs: 0 }
): Fades => {
  const fadeInUs = clamp(
    Math.round(fades.fadeInUs),
    0,
    Math.max(0, lengthUs - crossfades.outUs)
  )
  return {
    fadeInUs,
    fadeOutUs: clamp(
      Math.round(fades.fadeOutUs),
      0,
      Math.max(0, lengthUs - Math.max(fadeInUs, crossfades.inUs))
    ),
  }
}

export const setClipFades = (
  project: Project,
  clipId: string,
  fades: Fades
): Project => {
  const clips = withFades(project.clips, clipId, fades, clipDurationUs)
  return clips === project.clips ? project : { ...project, clips }
}

export const setAudioClipFades = (
  project: Project,
  audioClipId: string,
  fades: Fades
): Project => {
  const audioClips = withFades(
    project.audioClips,
    audioClipId,
    fades,
    audioClipDurationUs
  )
  return audioClips === project.audioClips
    ? project
    : { ...project, audioClips }
}

const withFades = <T extends Faded>(
  items: readonly T[],
  id: string,
  fades: Fades,
  lengthUs: (item: T) => number
): readonly T[] => {
  const target = items.find((item) => item.id === id)
  if (!target) return items
  const next = fitFades(fades, lengthUs(target))
  if (next.fadeInUs === target.fadeInUs && next.fadeOutUs === target.fadeOutUs)
    return items
  return items.map((item) => (item === target ? { ...item, ...next } : item))
}
