import { placementTrack } from './audio.ts'
import type { Project } from './project.ts'
import { layoutClips } from './timeline.ts'

export const canExtractAudio = (project: Project, clipId: string) => {
  const clip = project.clips.find((candidate) => candidate.id === clipId)
  return (
    clip !== undefined &&
    clip.volume > 0 &&
    clip.reversed === null &&
    project.assets[clip.assetId]?.kind === 'video'
  )
}

export const extractClipAudio = (
  project: Project,
  clipId: string,
  audioClipId: string
): Project => {
  if (!canExtractAudio(project, clipId)) return project
  const clip = layoutClips(project.clips).find(
    (candidate) => candidate.id === clipId
  )!
  return {
    ...project,
    clips: project.clips.map((candidate) =>
      candidate.id === clipId ? { ...candidate, volume: 0 } : candidate
    ),
    audioClips: [
      ...project.audioClips,
      {
        id: audioClipId,
        assetId: clip.assetId,
        startUs: clip.startUs,
        inUs: clip.inUs,
        outUs: clip.outUs,
        volume: clip.volume,
        fadeInUs: clip.fadeInUs,
        fadeOutUs: clip.fadeOutUs,
        track: placementTrack(project, clip),
        voice: true,
        ...(clip.noiseReduction !== undefined && {
          noiseReduction: clip.noiseReduction,
        }),
        ...(clip.voiceFilter && { voiceFilter: clip.voiceFilter }),
        ...(clip.enhanceVoice !== undefined && {
          enhanceVoice: clip.enhanceVoice,
        }),
        ...(clip.speed !== 1 && { speed: clip.speed }),
      },
    ],
  }
}
