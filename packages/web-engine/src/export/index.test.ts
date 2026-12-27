import { expect, test } from 'bun:test'
import { AUDIO_BITRATE, toEngineTimeline } from '@trimo/core'
import { project } from '../compose/golden/scenes.ts'
import { exportVideo } from './index.ts'

test('cancelling during codec registration stops export before the worker starts', async () => {
  const controller = new AbortController()
  const result = exportVideo(
    toEngineTimeline(project('a')),
    {},
    {
      width: 1920,
      height: 1080,
      fps: 30,
      videoBitrate: 10_000_000,
      audioBitrate: AUDIO_BITRATE,
      videoCodec: 'h264',
      audioOnly: false,
    },
    { signal: controller.signal }
  )
  controller.abort()
  expect(await result.catch((error: unknown) => error)).toBe(
    controller.signal.reason
  )
})
