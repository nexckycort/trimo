import {
  MAX_AUDIO_TRACKS,
  MAX_SPEED,
  MAX_TEXT_SIZE,
  MAX_TRANSITION_US,
  MIN_SPEED,
  MIN_TEXT_SIZE,
} from '@trimo/core'

export const getCapabilities = (
  gpu: boolean,
  fonts: readonly string[],
  stickers: readonly string[]
) => ({
  fonts: [...fonts],
  stickers: [...stickers],
  exportFormats: ['video/mp4'],
  gpu,
  limits: {
    speed: { min: MIN_SPEED, max: MAX_SPEED },
    textSize: { min: MIN_TEXT_SIZE, max: MAX_TEXT_SIZE },
    transitionUs: MAX_TRANSITION_US,
    audioTracks: MAX_AUDIO_TRACKS,
  },
})
