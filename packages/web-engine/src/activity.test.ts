import { expect, test } from 'bun:test'
import { createTransport, PLAYING } from '@trimo/web-audio/transport'
import {
  createSeekClock,
  createDecodePriority,
  previewBusy,
  previewNeedsDecoder,
  proxyDecodeDelayMs,
  setDecoderNeeded,
  setPreviewVisible,
  videoNeedsPriority,
} from './activity.ts'

const idle = () => ({
  transport: createTransport(),
  seekedAt: createSeekClock(),
  decodePriority: createDecodePriority(),
})

test('an idle preview leaves background work at full speed', () => {
  expect(previewBusy([], 10_000)).toBe(false)
  expect(previewBusy([idle()], 10_000)).toBe(false)
})

test('playback makes the preview busy', () => {
  const playing = idle()
  Atomics.store(playing.transport, PLAYING, 3)
  expect(previewBusy([idle(), playing], 10_000)).toBe(true)
})

test('a seek keeps the preview busy until scrubbing settles', () => {
  const scrubbed = idle()
  scrubbed.seekedAt[0] = 10_000
  expect(previewBusy([scrubbed], 10_200)).toBe(true)
  expect(previewBusy([scrubbed], 10_600)).toBe(false)
})

test('only an active preview with decoder priority slows new proxy decodes', () => {
  const paused = idle()
  const playing = idle()
  setDecoderNeeded(paused.decodePriority, true)
  Atomics.store(playing.transport, PLAYING, 3)
  expect(previewNeedsDecoder([paused, playing], 10_000)).toBe(false)
  setDecoderNeeded(playing.decodePriority, true)
  expect(previewNeedsDecoder([paused, playing], 10_000)).toBe(true)
})

test('proxy decoding starts immediately and continues during constant preview demand', () => {
  expect(proxyDecodeDelayMs(Number.NEGATIVE_INFINITY, 10_000)).toBe(0)
  expect(proxyDecodeDelayMs(10_000, 10_050)).toBe(75)
  expect(proxyDecodeDelayMs(10_000, 10_125)).toBe(0)
  expect(proxyDecodeDelayMs(10_125, 10_250)).toBe(0)
})

test('a pending seek takes priority but releases the decoder after settling', () => {
  const scrubbed = idle()
  scrubbed.seekedAt[0] = 10_000
  setDecoderNeeded(scrubbed.decodePriority, true)
  expect(previewNeedsDecoder([scrubbed], 10_499)).toBe(true)
  expect(previewNeedsDecoder([scrubbed], 10_500)).toBe(false)
})

test('a hidden preview releases decoder priority while keeping the usual throttle', () => {
  const playing = idle()
  Atomics.store(playing.transport, PLAYING, 3)
  setDecoderNeeded(playing.decodePriority, true)
  setPreviewVisible(playing.decodePriority, false)
  expect(previewNeedsDecoder([playing], 10_000)).toBe(false)
  expect(previewBusy([playing], 10_000)).toBe(true)
})

test('missing and stale frames create decoding pressure', () => {
  expect(videoNeedsPriority(undefined, 0, 1)).toBe(true)
  expect(
    videoNeedsPriority({ timestamp: 0, duration: 33_333 }, 51_000, 1)
  ).toBe(true)
  expect(videoNeedsPriority({ timestamp: 0, duration: null }, 50_000, 1)).toBe(
    false
  )
  expect(
    videoNeedsPriority({ timestamp: 0, duration: 100_000 }, 90_000, 1)
  ).toBe(false)
})

test('a high-resolution preview keeps decoder priority even when caught up', () => {
  expect(videoNeedsPriority({ timestamp: 0, duration: 33_333 }, 0, 4)).toBe(
    true
  )
})
