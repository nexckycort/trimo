import { expect, test } from 'bun:test'
import { MissingPickerSource } from './picker-access'
import {
  buildInForeground,
  decoderRevoked,
  invalidProxySamples,
  warmupFailures,
} from './proxy-recovery'

const lifecycle = () => {
  const listeners = new Set<(state: string) => void>()
  return {
    currentState: 'active',
    listeners,
    change(state: string) {
      this.currentState = state
      listeners.forEach((listener) => listener(state))
    },
    addEventListener(_: 'change', listener: (state: string) => void) {
      listeners.add(listener)
      return { remove: () => listeners.delete(listener) }
    },
  }
}

test('an interrupted proxy resumes once on return to the foreground', async () => {
  const app = lifecycle()
  let attempts = 0
  const result = buildInForeground(app, async () => {
    if (++attempts === 1) {
      app.change('background')
      throw new Error('interrupted')
    }
    return app.currentState
  })
  await Bun.sleep(1)
  expect(attempts).toBe(1)
  app.change('active')
  expect(await result).toBe('active')
  expect(attempts).toBe(2)
  expect(app.listeners.size).toBe(0)
})

test('a foreground failure is returned without retry', async () => {
  const app = lifecycle()
  let attempts = 0
  await expect(
    buildInForeground(app, async () => {
      attempts++
      throw new Error('bad source')
    })
  ).rejects.toThrow('bad source')
  expect(attempts).toBe(1)
  expect(app.listeners.size).toBe(0)
})

test('persistent native interruptions stop after two retries', async () => {
  const app = lifecycle()
  let attempts = 0
  await expect(
    buildInForeground(app, async () => {
      attempts++
      throw new Error('createProxy failed → Caused by: Operación interrumpida')
    })
  ).rejects.toThrow('Operación interrumpida')
  expect(attempts).toBe(3)
  expect(app.listeners.size).toBe(0)
})

test('an inactive app does not start the encoder before activation', async () => {
  const app = lifecycle()
  app.change('inactive')
  const result = buildInForeground(app, async () => app.currentState)
  await Promise.resolve()
  app.change('active')
  expect(await result).toBe('active')
  expect(app.listeners.size).toBe(0)
})

test('only stable sample errors stop rebuilding the same source', () => {
  expect(
    invalidProxySamples(
      new Error(
        'Unexpected runtime error → Caused by: Invalid Nal units → Thrown at: decoder'
      )
    )
  ).toBe(true)
  expect(
    invalidProxySamples(
      new Error('createProxy failed\n→ Caused by: Invalid sample cursor')
    )
  ).toBe(true)
  expect(
    invalidProxySamples(
      new Error('Muxer error → Caused by: Abort: no output sample written')
    )
  ).toBe(false)
})

test('an invalid warmup only suppresses the same source until discarded', () => {
  const failures = warmupFailures()
  failures.remember(
    'a',
    'first',
    new Error('createProxy failed → Caused by: Invalid sample cursor')
  )
  expect(failures.matches('a', 'first')).toBe(true)
  expect(failures.matches('a', 'replacement')).toBe(false)
  expect(failures.matches('b', 'first')).toBe(false)
  failures.forget('a')
  expect(failures.matches('a', 'first')).toBe(false)
  failures.remember(
    'a',
    'first',
    new Error('createProxy failed → Caused by: Operation Interrupted')
  )
  expect(failures.matches('a', 'first')).toBe(false)
})

test('a second suspension also waits for the foreground before restarting', async () => {
  const app = lifecycle()
  let calls = 0
  const result = buildInForeground(app, async () => {
    if (++calls < 3) {
      app.change('background')
      throw new Error('createProxy failed → Caused by: Operation Interrupted')
    }
    return app.currentState
  })
  const resume = async (count: number) => {
    await Bun.sleep(5)
    expect(calls).toBe(count)
    app.change('active')
  }
  await resume(1)
  await resume(2)
  expect(await result).toBe('active')
  expect(app.listeners.size).toBe(0)
})

test.each(['ph://video', 'file:///bad'])(
  'retry unsupported URL only for Photos: %s',
  async (uri) => {
    const app = lifecycle()
    let calls = 0
    const job = buildInForeground(
      app,
      async () => {
        if (++calls === 1)
          throw new Error('createProxy failed → Caused by: unsupported URL')
        return 'ready'
      },
      uri
    )
    if (uri.startsWith('ph:')) expect(await job).toBe('ready')
    else await expect(job).rejects.toThrow('unsupported URL')
    expect(app.listeners.size).toBe(0)
  }
)

test('retry decoder resource loss and failed starts, excluding encoder and sample failures', () => {
  const decoder =
    'Codec exception: CodecInfo{type=VideoDecoder, mime=video/hevc} '
  expect(decoderRevoked(decoder + 'Released by resource manager')).toBe(true)
  expect(
    decoderRevoked(decoder + 'android.media.MediaCodec.native_start')
  ).toBe(true)
  expect(decoderRevoked(decoder + 'Invalid Nal units')).toBe(false)
  expect(decoderRevoked('type=VideoEncoder Released by resource manager')).toBe(
    false
  )
})

test('persistent Photos URL failure offers media recovery after one retry', async () => {
  let calls = 0
  await expect(
    buildInForeground(
      lifecycle(),
      async () => {
        calls++
        throw new Error('createProxy failed → Caused by: unsupported URL')
      },
      'ph://source'
    )
  ).rejects.toBeInstanceOf(MissingPickerSource)
  expect(calls).toBe(2)
})
