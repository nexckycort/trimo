import { expect, test } from 'bun:test'
import { AUDIO_BITRATE, type ExportOptions } from '@trimo/core'
import { frameIndexAt, planCuts, sourceTimeAt } from '../scheduling.ts'
import {
  exportProgress,
  frameCount,
  frameTimeUs,
  frameTiming,
  resolveOptions,
  sampleSeconds,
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

const sampledFrames = (fps: number, inUs: number, outUs: number) => {
  const startsUs = Array.from(
    { length: 400 },
    (_, index) => (index * 1_000_000) / fps
  )
  const previewFrames = startsUs.map((startUs) => ({
    timestamp: Math.trunc(startUs),
    duration: null,
  }))
  const [cut] = planCuts([
    { kind: 'video', uri: 'a', startUs: 0, inUs, outUs, speed: 1 },
  ])
  return Array.from({ length: frameCount(outUs - inUs, fps) }, (_, index) => {
    const sourceUs = sourceTimeAt(cut!, frameTimeUs(index, fps))
    return {
      exported: startsUs.findLastIndex(
        (startUs) => startUs / 1_000_000 <= sampleSeconds(sourceUs)
      ),
      previewed: frameIndexAt(previewFrames, sourceUs),
    }
  })
}

test.each([
  24_000 / 1001,
  24,
  25,
  30_000 / 1001,
  30,
  50,
  60_000 / 1001,
  60,
  120,
])('an export at the %d fps of its source shows every frame once', (fps) => {
  for (const first of [0, 1, 2, 7]) {
    const inUs = frameTimeUs(first, fps)
    const outUs = inUs + frameTimeUs(300, fps)
    expect(
      sampledFrames(fps, inUs, outUs).map((frame) => frame.exported)
    ).toEqual(Array.from({ length: 300 }, (_, index) => first + index))
  }
})

test('the export picks the frame the preview shows, wherever the clip is cut', () => {
  for (const inUs of [0, 1, 16_666, 16_667, 33_333, 41_708, 123_457, 999_999])
    for (const fps of [24_000 / 1001, 25, 30_000 / 1001, 30, 60])
      expect(
        sampledFrames(fps, inUs, inUs + 2_000_000).filter(
          (frame) => frame.exported !== frame.previewed
        )
      ).toEqual([])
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
