import { audioClipEndUs, audioClipToAnalyze, type Project } from '@trimo/core'

export type BeatDetectionState = {
  analyzing: boolean
  failed: { projectId: string; clipId: string } | null
}

export const beatStatus = (
  state: BeatDetectionState,
  project: Project,
  timeUs: number | null
) => {
  if (state.analyzing) return 'analyzing'
  return timeUs !== null &&
    state.failed?.projectId === project.id &&
    audioClipToAnalyze(project, timeUs)?.id === state.failed.clipId
    ? 'failed'
    : 'idle'
}

export const beatTargetEdges = (project: Project) =>
  project.audioClips.flatMap((clip) => [clip.startUs, audioClipEndUs(clip)])

export const edgesPassed = (edges: readonly number[], timeUs: number) => {
  'worklet'
  let passed = 0
  for (let index = 0; index < edges.length; index++)
    if (edges[index]! <= timeUs) passed++
  return passed
}
