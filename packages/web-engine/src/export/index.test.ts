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

test('a silent worker startup crash retries once and then returns a useful error', async () => {
  const original = globalThis.Worker
  let stopped = 0
  class FailedWorker extends EventTarget {
    postMessage() {
      queueMicrotask(() => this.dispatchEvent(new Event('error')))
    }
    terminate() {
      stopped++
    }
  }
  try {
    Reflect.set(globalThis, 'Worker', FailedWorker)
    const timeline = toEngineTimeline(project('a'))
    const sources = Object.fromEntries(
      timeline.segments.map(({ uri }) => [uri, new Blob()])
    )
    const failure = await exportVideo(
      timeline,
      sources,
      {
        width: 1920,
        height: 1080,
        fps: 30,
        videoBitrate: 10000000,
        audioBitrate: AUDIO_BITRATE,
        videoCodec: 'h264',
        audioOnly: false,
      },
      { platformCodecsOnly: true }
    ).catch((error: unknown) => error)
    expect(failure).toEqual(new Error('Export worker stopped unexpectedly'))
    expect(stopped).toBe(2)
  } finally {
    Reflect.set(globalThis, 'Worker', original)
  }
})
