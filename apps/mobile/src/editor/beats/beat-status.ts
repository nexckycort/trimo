import type { Project } from '@trimo/core'

export type BeatDetectionState = {
  analyzing: boolean
  failed: { projectId: string; clipId: string } | null
}

export const beatStatus = (state: BeatDetectionState, project: Project) => {
  if (state.analyzing) return 'analyzing'
  const failed = state.failed
  return failed?.projectId === project.id &&
    project.audioClips.some((clip) => clip.id === failed.clipId)
    ? 'failed'
    : 'idle'
}
