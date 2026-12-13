import {
  MAX_ANALYSIS_US,
  MAX_CONTACT_FRAMES,
  SOCIAL_PREVIEW_LAYOUTS,
} from '@trimo/agent'
import {
  canExportAudioOnly,
  exportFrameRates,
  exportResolutions,
  MAX_AUDIO_TRACKS,
  MAX_SPEED,
  MAX_TEXT_SIZE,
  MAX_TRANSITION_US,
  MIN_SPEED,
  MIN_TEXT_SIZE,
  type Project,
} from '@trimo/core'
import { CODECS } from '@/export/export-settings'

export const hasGpuAdapter = async (
  gpu: { requestAdapter: () => Promise<unknown> } | undefined
) => {
  if (!gpu) return false
  try {
    return (await gpu.requestAdapter()) !== null
  } catch {
    return false
  }
}

export const getCapabilities = async (
  gpu: boolean,
  fonts: readonly string[],
  stickers: readonly string[],
  project: Project | null,
  sourceFps = 0
) => ({
  dryRun: true,
  mediaAnalysis: {
    maxRangeUs: MAX_ANALYSIS_US,
    features: [
      'silence',
      'beats',
      'audioLevels',
      'loudness',
      'shots',
      'transcription',
    ],
  },
  preview: {
    contactSheetFrames: MAX_CONTACT_FRAMES,
    socialLayouts: SOCIAL_PREVIEW_LAYOUTS,
  },
  fonts: [...fonts],
  stickers: [...stickers],
  export: project
    ? {
        resolutions: exportResolutions(project).map(
          ({ label, shortSide, width, height }) => ({
            label,
            shortSide,
            width,
            height,
          })
        ),
        frameRates: exportFrameRates(project, sourceFps),
        codecs: [...CODECS],
        audioOnly: canExportAudioOnly(project),
      }
    : null,
  gpu,
  limits: {
    speed: { min: MIN_SPEED, max: MAX_SPEED },
    textSize: { min: MIN_TEXT_SIZE, max: MAX_TEXT_SIZE },
    transitionUs: MAX_TRANSITION_US,
    audioTracks: MAX_AUDIO_TRACKS,
  },
})
