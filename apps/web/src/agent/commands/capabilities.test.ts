import { expect, test } from 'bun:test'
import {
  MAX_AUDIO_TRACKS,
  MAX_SPEED,
  MAX_TEXT_SIZE,
  MAX_TRANSITION_US,
  MIN_SPEED,
  MIN_TEXT_SIZE,
} from '@trimo/core'
import { getCapabilities } from './capabilities'

test('reports actual fonts, stickers and editing limits', () =>
  expect(
    getCapabilities(true, ['System', 'Poppins-Bold'], ['heart', 'star'])
  ).toEqual({
    fonts: ['System', 'Poppins-Bold'],
    stickers: ['heart', 'star'],
    exportFormats: ['video/mp4'],
    gpu: true,
    limits: {
      speed: { min: MIN_SPEED, max: MAX_SPEED },
      textSize: { min: MIN_TEXT_SIZE, max: MAX_TEXT_SIZE },
      transitionUs: MAX_TRANSITION_US,
      audioTracks: MAX_AUDIO_TRACKS,
    },
  }))
