import { expect, test } from 'bun:test'
import { AUDIO_BITRATE, type ExportOptions } from '@trimo/core'
import {
  exportProgress,
  frameCount,
  frameTiming,
  resolveOptions,
} from './timing.ts'

const options: ExportOptions = {
  width: 1920,
  height: 1080,
  fps: 30,
  videoBitrate: 10_000_000,
  audioBitrate: AUDIO_BITRATE,
  videoCodec: 'h264',
  audioOnly: false,
}

test('frame boundaries round independently and stop at the final microsecond', () => {
  expect(frameCount(40_000_000, 30)).toBe(1200)
  expect(frameTiming(1199, 30, 40_000_000)).toEqual({
    timestamp: 39_966_667,
    duration: 33_333,
  })
  expect(frameCount(33_333, 30)).toBe(1)
  expect(frameCount(33_334, 30)).toBe(2)
  expect(frameTiming(1, 30, 33_334).duration).toBe(1)
  expect(frameCount(0, 30)).toBe(0)
})

test('progress is the completed fraction of composition time', () => {
  expect(exportProgress(-1, 40)).toBe(0)
  expect(exportProgress(10, 40)).toBe(0.25)
  expect(exportProgress(41, 40)).toBe(1)
})

test('video settings pass through the requested size, cadence, and bitrate', () => {
  expect(resolveOptions(options)).toMatchObject({
    codec: 'avc',
    video: {
      width: 1920,
      height: 1080,
      framerate: 30,
      bitrate: 10_000_000,
    },
  })
  expect(resolveOptions({ ...options, videoCodec: 'hevc' })).toMatchObject({
    codec: 'hevc',
  })
})

test('audio-only settings bypass video validation', () => {
  expect(resolveOptions({ ...options, audioOnly: true, width: 0 })).toEqual({
    audioOnly: true,
    audioBitrate: AUDIO_BITRATE,
    container: 'm4a',
  })
  expect(
    resolveOptions({ ...options, audioOnly: true, audioContainer: 'wav' })
  ).toMatchObject({ container: 'wav' })
  expect(() => resolveOptions({ ...options, width: 1919 })).toThrow(RangeError)
})

test('a GIF request is flagged and still validates its picture size', () => {
  expect(resolveOptions({ ...options, gif: true })).toMatchObject({
    gif: true,
  })
  expect(() => resolveOptions({ ...options, gif: true, fps: 0 })).toThrow(
    RangeError
  )
})
