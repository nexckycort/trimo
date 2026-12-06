import { describe, expect, test } from 'bun:test'
import { alignSample, createMonoResampler } from './resample'

describe('createMonoResampler', () => {
  test('averages channels and frames down to the target rate', () => {
    const resampler = createMonoResampler(48_000, 16_000)
    resampler.push(
      [
        new Float32Array([1, 1, 1, 0, 0, 0]),
        new Float32Array([0, 0, 0, 0, 0, 0]),
      ],
      6
    )
    expect([...resampler.finish()]).toEqual([0.5, 0])
  })

  test('keeps the phase across chunks', () => {
    const resampler = createMonoResampler(48_000, 16_000)
    resampler.push([new Float32Array([0.3, 0.3])], 2)
    resampler.push([new Float32Array([0.3, 0.9, 0.9, 0.9])], 4)
    const audio = resampler.finish()
    expect(audio.length).toBe(2)
    expect(audio[0]).toBeCloseTo(0.3)
    expect(audio[1]).toBeCloseTo(0.9)
  })

  test('handles rates that do not divide evenly and inserts silence', () => {
    const resampler = createMonoResampler(44_100, 16_000)
    resampler.push([new Float32Array(44_100).fill(0.5)], 44_100)
    resampler.silence(44_100)
    const audio = resampler.finish()
    expect(audio.length).toBe(32_000)
    expect(audio[100]).toBeCloseTo(0.5)
    expect(audio.at(-1)).toBe(0)
  })

  test('silence completes a partial output sample and carries the phase forward', () => {
    const resampler = createMonoResampler(48_000, 16_000)
    resampler.push([new Float32Array([0.75, 0.75])], 2)
    resampler.silence(2)
    resampler.push([new Float32Array([0.75, 0.75])], 2)
    expect([...resampler.finish()]).toEqual([0.5, 0.5])
  })
})

describe('alignSample', () => {
  test('pads a late sample with silence', () => {
    expect(
      alignSample({ timestampS: 1.5, frames: 100, rate: 100 }, 1, 10)
    ).toEqual({ silence: 50, skip: 0, take: 100, nextCursorS: 2.5 })
  })

  test('skips frames before the cursor and cuts at the end', () => {
    expect(
      alignSample({ timestampS: 0.5, frames: 100, rate: 100 }, 1, 1.2)
    ).toEqual({ silence: 0, skip: 50, take: 20, nextCursorS: 1.2 })
  })

  test('takes nothing past the end', () => {
    expect(
      alignSample({ timestampS: 3, frames: 100, rate: 100 }, 2, 2.5)
    ).toEqual({ silence: 50, skip: 0, take: 0, nextCursorS: 2.5 })
  })
})
