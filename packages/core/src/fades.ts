import type { Project } from './project.ts'
import { clamp } from './timeline.ts'

export type Fades = { fadeInUs: number; fadeOutUs: number }

type Faded = Fades & { id: string; inUs: number; outUs: number }

export const MAX_FADE_US = 5_000_000

export const fitFades = (item: Faded): Fades => {
  const lengthUs = item.outUs - item.inUs
  const fadeInUs = clamp(Math.round(item.fadeInUs), 0, lengthUs)
  return {
    fadeInUs,
    fadeOutUs: clamp(Math.round(item.fadeOutUs), 0, lengthUs - fadeInUs),
  }
}

export const setClipFades = (
  project: Project,
  clipId: string,
  fades: Fades
): Project => {
  const clips = withFades(project.clips, clipId, fades)
  return clips === project.clips ? project : { ...project, clips }
}

export const setAudioClipFades = (
  project: Project,
  audioClipId: string,
  fades: Fades
): Project => {
  const audioClips = withFades(project.audioClips, audioClipId, fades)
  return audioClips === project.audioClips
    ? project
    : { ...project, audioClips }
}

const withFades = <T extends Faded>(
  items: readonly T[],
  id: string,
  fades: Fades
): readonly T[] => {
  const target = items.find((item) => item.id === id)
  if (!target) return items
  const next = fitFades({ ...target, ...fades })
  if (next.fadeInUs === target.fadeInUs && next.fadeOutUs === target.fadeOutUs)
    return items
  return items.map((item) => (item === target ? { ...item, ...next } : item))
}
