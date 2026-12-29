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

test.each(['persistent', 'transient', 'after progress'])(
  'silent worker crash: %s',
  async (scenario) => {
    const original = globalThis.Worker
    let stopped = 0
    class FailedWorker extends EventTarget {
      postMessage() {
        queueMicrotask(() => {
          if (scenario === 'transient' && stopped === 1) {
            this.dispatchEvent(
              new MessageEvent('message', {
                data: { type: 'success', file: 'finished' },
              })
            )
            return
          }
          if (scenario === 'after progress')
            this.dispatchEvent(
              new MessageEvent('message', {
                data: { type: 'progress', value: 0.3 },
              })
            )
          this.dispatchEvent(new Event('error'))
        })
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
      const result = await exportVideo(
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
      if (scenario === 'transient') expect(result).toBe('finished')
      else
        expect(result).toEqual(new Error('Export worker stopped unexpectedly'))
      expect(stopped).toBe(scenario === 'after progress' ? 1 : 2)
    } finally {
      Reflect.set(globalThis, 'Worker', original)
    }
  }
)
