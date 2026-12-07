import type { ClipEffect, EffectKind, Project } from './project.ts'

export const EFFECT_KINDS: readonly EffectKind[] = [
  'glitch',
  'shake',
  'flash',
  'zoomPulse',
  'vhs',
  'motionBlur',
  'vignette',
  'sparkle',
  'mirror',
]

export const DEFAULT_EFFECT_INTENSITY = 0.7

export const setClipEffect = (
  project: Project,
  clipId: string,
  kind: EffectKind | null
): Project => {
  const target = project.clips.find((clip) => clip.id === clipId)
  if (!target || (target.effect?.kind ?? null) === kind) return project
  const effect = kind && { kind, intensity: DEFAULT_EFFECT_INTENSITY }
  return {
    ...project,
    clips: project.clips.map((clip) =>
      clip === target ? { ...clip, effect } : clip
    ),
  }
}

export const setClipEffectIntensity = (
  project: Project,
  clipId: string,
  intensity: number
): Project => {
  const next = Math.min(1, Math.max(0, intensity))
  const target = project.clips.find((clip) => clip.id === clipId)
  if (!target?.effect || target.effect.intensity === next) return project
  const effect = { ...target.effect, intensity: next }
  return {
    ...project,
    clips: project.clips.map((clip) =>
      clip === target ? { ...clip, effect } : clip
    ),
  }
}

export const setEffectForAllClips = (
  project: Project,
  effect: ClipEffect | null
): Project => {
  const same = (current: ClipEffect | null | undefined) =>
    (current ?? null) === effect ||
    (current?.kind === effect?.kind && current?.intensity === effect?.intensity)
  if (project.clips.every((clip) => same(clip.effect))) return project
  return {
    ...project,
    clips: project.clips.map((clip) =>
      same(clip.effect) ? clip : { ...clip, effect }
    ),
  }
}
