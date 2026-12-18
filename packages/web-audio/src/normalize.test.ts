import { describe, expect, test } from 'bun:test'
import { loudnessPlan } from '@trimo/core'
import {
  applyGain,
  measureLoudness,
  meterMix,
  normalizationGain,
} from './normalize.ts'

const RATE = 48_000

const tone = (amplitude: number, seconds = 6) => {
  const frames = RATE * seconds
  const left = Float32Array.from(
    { length: frames },
    (_, i) => amplitude * Math.sin((2 * Math.PI * 997 * i) / RATE)
  )
  return { left, right: left.slice(), frames }
}

const reader =
  (mix: { left: Float32Array; right: Float32Array }) =>
  async (start: number, left: Float32Array, right: Float32Array) => {
    left.set(mix.left.subarray(start, start + left.length))
    right.set(mix.right.subarray(start, start + right.length))
  }

describe('measureLoudness', () => {
  test('reads the whole mix in blocks and reports loudness and peak', async () => {
    const mix = tone(0.1)
    const measured = await measureLoudness(reader(mix), mix.frames, RATE)
    expect(measured.integratedLufs).toBeCloseTo(-20, 1)
    expect(measured.truePeakDbtp).toBeCloseTo(-20, 1)
  })

  test('stops when the signal is aborted', async () => {
    const mix = tone(0.1)
    const abort = new AbortController()
    abort.abort(new Error('stop'))
    const failure = await measureLoudness(
      reader(mix),
      mix.frames,
      RATE,
      abort.signal
    ).then(
      () => null,
      (error: Error) => error.message
    )
    expect(failure).toBe('stop')
  })
})

const normalize = async (
  amplitude: number,
  target: Parameters<typeof loudnessPlan>[0]
) => {
  const mix = tone(amplitude)
  const plan = loudnessPlan(target)!
  const result = await normalizationGain(reader(mix), mix.frames, RATE, plan)
  applyGain(mix.left, mix.right, result.gain)
  return {
    ...result,
    after: await measureLoudness(reader(mix), mix.frames, RATE),
  }
}

describe('normalizationGain', () => {
  test('a quiet mix lands on the streaming target', async () => {
    const result = await normalize(0.02, 'streaming')
    expect(result.gainDb).toBeGreaterThan(0)
    expect(result.after.integratedLufs).toBeCloseTo(-14, 1)
  })

  test('a loud mix comes down to the podcast target', async () => {
    const result = await normalize(0.7, 'podcast')
    expect(result.gainDb).toBeLessThan(0)
    expect(result.after.integratedLufs).toBeCloseTo(-16, 1)
  })

  test('the broadcast target sits at -23 LUFS', async () => {
    const result = await normalize(0.3, 'broadcast')
    expect(result.after.integratedLufs).toBeCloseTo(-23, 1)
  })

  test('boosting never pushes the true peak past the ceiling', async () => {
    const mix = tone(0.05)
    mix.left[1000] = 0.5
    mix.right[1000] = 0.5
    const plan = loudnessPlan('streaming')!
    const result = await normalizationGain(reader(mix), mix.frames, RATE, plan)
    applyGain(mix.left, mix.right, result.gain)
    const after = await measureLoudness(reader(mix), mix.frames, RATE)
    expect(after.truePeakDbtp).toBeLessThanOrEqual(-0.9)
    expect(after.integratedLufs).toBeLessThan(-14)
  })

  test('silence is left alone', async () => {
    const mix = tone(0)
    const plan = loudnessPlan('streaming')!
    const result = await normalizationGain(reader(mix), mix.frames, RATE, plan)
    expect(result.gainDb).toBe(0)
    expect(result.gain).toBe(1)
  })
})

test('applyGain scales both channels in place and skips unity', () => {
  const left = Float32Array.of(0.5, -0.5)
  const right = Float32Array.of(0.25, 1)
  applyGain(left, right, 1)
  expect([...left]).toEqual([0.5, -0.5])
  applyGain(left, right, 2)
  expect([...left]).toEqual([1, -1])
  expect([...right]).toEqual([0.5, 2])
})

describe('meterMix', () => {
  test('reports each whole percent once and forwards momentary windows', async () => {
    const mix = tone(0.1, 3)
    const progress: number[] = []
    const ends: number[] = []
    const result = await meterMix(reader(mix), mix.frames, RATE, {
      onProgress: (percent) => progress.push(percent),
      onMomentary: (_, end) => ends.push(end),
    })
    expect(progress).toEqual(Array.from({ length: 100 }, (_, i) => i + 1))
    expect(ends).toHaveLength(27)
    expect(ends.at(-1)).toBe(mix.frames)
    expect(result.loudnessRangeLu).toBeCloseTo(0, 1)
  })

  test('cancelling during a read discards even the final block', async () => {
    const controller = new AbortController()
    const progress: number[] = []
    const failure = await meterMix(async () => controller.abort(), 32, RATE, {
      signal: controller.signal,
      onProgress: (percent) => progress.push(percent),
    }).then(
      () => null,
      (error: Error) => error.name
    )
    expect(failure).toBe('AbortError')
    expect(progress).toEqual([])
  })
})
