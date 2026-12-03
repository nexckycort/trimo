import type { Clip, Project, Transition, TransitionKind } from './project.ts'
import {
  clamp,
  clipDurationUs,
  MIN_TRANSITION_US,
  transitionDurationUs,
} from './timeline.ts'

export const TRANSITION_KINDS: readonly TransitionKind[] = [
  'fade',
  'dissolve',
  'slideLeft',
  'slideRight',
  'slideUp',
  'zoomIn',
  'zoomOut',
  'wipe',
  'blur',
]

export const DEFAULT_TRANSITION_US = 500_000
export const MAX_TRANSITION_US = 2_000_000

export const maxTransitionUs = (clip: Clip, next: Clip | undefined) =>
  next
    ? Math.min(
        MAX_TRANSITION_US,
        Math.floor(Math.min(clipDurationUs(clip), clipDurationUs(next)) / 2)
      )
    : 0

export const canTransition = (project: Project, clipId: string) => {
  const index = project.clips.findIndex((clip) => clip.id === clipId)
  return (
    index !== -1 &&
    maxTransitionUs(project.clips[index]!, project.clips[index + 1]) >=
      MIN_TRANSITION_US
  )
}

export const effectiveTransitionUs = (project: Project, clipId: string) => {
  const index = project.clips.findIndex((clip) => clip.id === clipId)
  const clip = project.clips[index]
  return clip ? transitionDurationUs(clip, project.clips[index + 1]) : 0
}

export const setTransition = (
  project: Project,
  clipId: string,
  transition: Transition | null
): Project => {
  const index = project.clips.findIndex((clip) => clip.id === clipId)
  const clip = project.clips[index]
  if (!clip) return project
  const next = fitTransition(clip, project.clips[index + 1], transition)
  if (next === undefined || sameTransition(clip.transition ?? null, next))
    return project
  return {
    ...project,
    clips: project.clips.map((candidate) =>
      candidate === clip ? { ...clip, transition: next } : candidate
    ),
  }
}

export const setTransitionForAll = (
  project: Project,
  transition: Transition | null
): Project => {
  const clips = project.clips.map((clip, index) => {
    const next = fitTransition(clip, project.clips[index + 1], transition)
    if (next === undefined || sameTransition(clip.transition ?? null, next))
      return clip
    return { ...clip, transition: next }
  })
  return clips.every((clip, index) => clip === project.clips[index])
    ? project
    : { ...project, clips }
}

const fitTransition = (
  clip: Clip,
  next: Clip | undefined,
  transition: Transition | null
) => {
  if (!transition) return null
  const maxUs = maxTransitionUs(clip, next)
  if (maxUs < MIN_TRANSITION_US) return undefined
  return {
    kind: transition.kind,
    durationUs: Math.round(
      clamp(transition.durationUs, MIN_TRANSITION_US, maxUs)
    ),
  }
}

const sameTransition = (a: Transition | null, b: Transition | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.kind === b.kind &&
    a.durationUs === b.durationUs)
