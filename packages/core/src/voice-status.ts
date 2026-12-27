import type { missingVoiceWindows } from './audio-cleanup.ts'

type Window = ReturnType<typeof missingVoiceWindows>[number]

export const windowKey = (window: Window) =>
  `${window.assetId}|${window.fromUs}|${window.toUs}`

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
