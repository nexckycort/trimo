import { missingVoiceWindows } from './audio-cleanup.ts'
import type { Project } from './project.ts'

type Window = ReturnType<typeof missingVoiceWindows>[number]

export type VoiceFailures = {
  projectId: string | null
  keys: readonly string[]
}

export const NO_VOICE_FAILURES: VoiceFailures = { projectId: null, keys: [] }

export const windowKey = (window: Window) =>
  `${window.assetId}|${window.fromUs}|${window.toUs}`

export const voiceSyncKey = (project: Project) => {
  const windows = missingVoiceWindows(project)
  return windows.length > 0
    ? JSON.stringify([project.id, ...windows.map(windowKey).sort()])
    : ''
}

export const voiceStatus = (
  windows: readonly Window[],
  failed: readonly string[]
) => {
  if (!windows.length) return 'ready'
  const lost = new Set(failed)
  return windows.some((window) => !lost.has(windowKey(window)))
    ? 'listening'
    : 'failed'
}

export const failedVoiceKeys = (failures: VoiceFailures, projectId: string) =>
  failures.projectId === projectId ? failures.keys : NO_VOICE_FAILURES.keys

export const withVoiceFailures = (
  failures: VoiceFailures,
  project: Project,
  failed: readonly Window[]
): VoiceFailures => {
  const missing = new Set(missingVoiceWindows(project).map(windowKey))
  return {
    projectId: project.id,
    keys: [
      ...failedVoiceKeys(failures, project.id),
      ...failed.map(windowKey),
    ].filter((key) => missing.has(key)),
  }
}
