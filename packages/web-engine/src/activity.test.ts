import { expect, test } from 'bun:test'
import { createTransport, PLAYING } from '@trimo/web-audio/transport'
import { createSeekClock, previewBusy } from './activity.ts'

const idle = () => ({
  transport: createTransport(),
  seekedAt: createSeekClock(),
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
