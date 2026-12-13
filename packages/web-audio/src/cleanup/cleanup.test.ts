import { describe, expect, test } from 'bun:test'
import { tsMixer } from '../mixer.ts'
import { createRing, writeRing } from '../ring.ts'
import type { AudioSpan } from '../schedule.ts'
import { createCleanupChain, type CleanupSettings } from './chain.ts'
import { duckGains, duckPlan } from './duck.ts'

const RATE = 48_000

const noise = (seconds: number, dbfs: number, seed = 7) => {
  let state = seed
  const random = () =>
    ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1
  let smooth = 0
  const amplitude = 10 ** (dbfs / 20) * Math.sqrt(3)
  return Float32Array.from({ length: seconds * RATE }, () => {
    smooth += 0.3 * (random() - smooth)
    return amplitude * (0.6 * random() + 0.8 * smooth)
  })
}

const voiceLike = (seconds: number, peak: number) =>
  Float32Array.from({ length: seconds * RATE }, (_, i) => {
    const t = i / RATE
    const syllable = Math.max(0, Math.sin(2 * Math.PI * 4 * t)) ** 0.5
    let sum = 0
    for (let h = 1; h <= 20; h++) sum += Math.sin(2 * Math.PI * 140 * h * t) / h
    return peak * syllable * sum
  })

const tone = (hz: number, seconds: number, dbfs: number) =>
  Float32Array.from(
    { length: seconds * RATE },
    (_, i) => 10 ** (dbfs / 20) * Math.sin((2 * Math.PI * hz * i) / RATE)
  )

const concat = (...parts: Float32Array[]) => {
  const out = new Float32Array(parts.reduce((n, part) => n + part.length, 0))
  parts.reduce((at, part) => (out.set(part, at), at + part.length), 0)
  return out
}

const add = (a: Float32Array, b: Float32Array) =>
  Float32Array.from(a, (value, i) => value + (b[i] ?? 0))

const dbOf = (signal: Float32Array, fromSeconds: number, toSeconds: number) => {
  let sum = 0
  const from = Math.round(fromSeconds * RATE)
  const to = Math.round(toSeconds * RATE)
  for (let i = from; i < to; i++) sum += signal[i]! ** 2
  return 10 * Math.log10(sum / (to - from))
}

const run = (input: Float32Array, settings: CleanupSettings, block = 128) => {
  const left = input.slice()
  const right = input.slice()
  const chain = createCleanupChain(RATE)
  chain.configure(settings)
  for (let at = 0; at < left.length; at += block) {
    const count = Math.min(block, left.length - at)
    chain.process(
      left.subarray(at, at + count),
      right.subarray(at, at + count),
      count
    )
  }
  return left
}

const db = (gain: number) => 20 * Math.log10(gain)

describe('noise reduction', () => {
  const room = noise(9, -45)
  const speech = concat(
    new Float32Array(3 * RATE),
    voiceLike(3, 0.12),
    new Float32Array(3 * RATE)
  )
  const take = add(room, speech)

  test('lowers the noise floor by the amount asked, up to 24 dB', () => {
    const before = dbOf(take, 7, 9)
    expect(
      before - dbOf(run(take, { noiseReduction: 1, enhance: false }), 7, 9)
    ).toBeGreaterThan(20)
    const half =
      before - dbOf(run(take, { noiseReduction: 0.5, enhance: false }), 7, 9)
    expect(half).toBeGreaterThan(10)
    expect(half).toBeLessThan(14)
  })

  test('learns the floor from the start of the clip', () => {
    const cleaned = run(take, { noiseReduction: 1, enhance: false })
    expect(dbOf(take, 1.5, 3) - dbOf(cleaned, 1.5, 3)).toBeGreaterThan(20)
  })

  test('leaves speech at the same level', () => {
    const cleaned = run(take, { noiseReduction: 1, enhance: false })
    expect(Math.abs(dbOf(cleaned, 3, 6) - dbOf(take, 3, 6))).toBeLessThan(0.5)
  })

  test('passes the signal through untouched while it warms up', () => {
    const cleaned = run(take, { noiseReduction: 1, enhance: false })
    cleaned.slice(0, 2000).forEach((value, i) => {
      expect(Math.abs(value - take[i]!)).toBeLessThan(1e-5)
    })
  })

  test('does not depend on the block size', () => {
    const small = run(take, { noiseReduction: 0.7, enhance: false }, 128)
    const large = run(take, { noiseReduction: 0.7, enhance: false }, 4096)
    expect(Math.abs(dbOf(small, 7, 9) - dbOf(large, 7, 9))).toBeLessThan(0.01)
  })

  test('does nothing at zero', () => {
    const same = run(take, { noiseReduction: 0, enhance: false })
    expect(same).toEqual(take)
  })
})

describe('enhance voice', () => {
  const settings = { noiseReduction: 0, enhance: true }
  const level = (hz: number, dbfs: number) =>
    dbOf(run(tone(hz, 2, dbfs), settings), 1, 2) - dbOf(tone(hz, 2, dbfs), 1, 2)

  test('cuts rumble below 80 Hz', () => {
    expect(level(30, -40)).toBeLessThan(-10)
  })

  test('lifts the presence band', () => {
    expect(level(3200, -40) - level(1000, -40)).toBeGreaterThan(2)
  })

  test('compresses loud passages gently and lifts quiet ones', () => {
    const loud = level(1000, -6)
    const quiet = level(1000, -40)
    expect(quiet).toBeGreaterThan(1)
    expect(loud).toBeLessThan(-2)
    expect(quiet - loud).toBeLessThan(10)
  })
})

describe('ducking', () => {
  const plan = duckPlan(
    {
      amountDb: 12,
      attackUs: 100_000,
      releaseUs: 200_000,
      ranges: [{ startUs: 1_000_000, endUs: 2_000_000 }],
    },
    RATE
  )
  const gains = (from: number, to: number) => {
    const out = new Float32Array(to - from)
    duckGains(plan, from, to, out)
    return out
  }
  const at = (seconds: number) =>
    gains(Math.round(seconds * RATE), Math.round(seconds * RATE) + 1)[0]!

  test('sits at the full amount while the voice speaks', () => {
    expect(db(at(1.5))).toBeCloseTo(-12, 1)
    expect(db(at(1))).toBeCloseTo(-12, 1)
  })

  test('is back at unity before the attack and after the release', () => {
    expect(at(0.5)).toBe(1)
    expect(at(0.9)).toBe(1)
    expect(at(2.3)).toBeCloseTo(1, 6)
    expect(at(5)).toBe(1)
  })

  test('has already dipped half way into the lead-in and release ramps', () => {
    expect(at(0.95)).toBeCloseTo(1 - (1 - 10 ** (-12 / 20)) * 0.5, 2)
    expect(at(2.1)).toBeCloseTo(1 - (1 - 10 ** (-12 / 20)) * 0.5, 2)
  })

  test('gives the same gains whichever block it is asked in', () => {
    const whole = gains(0, 4 * RATE)
    const parts = Float32Array.from(
      Array.from({ length: (4 * RATE) / 128 }, (_, block) => [
        ...gains(block * 128, block * 128 + 128),
      ]).flat()
    )
    expect(parts).toEqual(whole)
  })

  test('mixes music down by the amount while a voice speaks', () => {
    const music = Float32Array.from(
      { length: 3 * RATE },
      (_, i) => 0.4 * Math.sin((2 * Math.PI * 440 * i) / RATE)
    )
    const ring = createRing(1 << 19, 0)
    writeRing(ring, 0, music, music)
    const span: AudioSpan = {
      uri: 'music',
      inUs: 0,
      outUs: 3_000_000,
      speed: 1,
      start: 0,
      end: 3 * RATE,
      gain: 1,
      fadeIn: 0,
      fadeOut: 0,
      crossIn: 0,
      crossOut: 0,
      cleanup: { noiseReduction: 0, enhance: false, duck: plan },
    }
    const mixer = tsMixer(128)
    const out = new Float32Array(3 * RATE)
    const right = new Float32Array(128)
    const left = new Float32Array(128)
    for (let frame = 0; frame < out.length; frame += 128) {
      mixer.reset(128)
      mixer.add(ring, span, frame, frame + 128, frame)
      mixer.output(left, right)
      out.set(left, frame)
    }
    expect(dbOf(out, 1.2, 1.8) - dbOf(music, 1.2, 1.8)).toBeCloseTo(-12, 0)
    expect(dbOf(out, 0, 0.8) - dbOf(music, 0, 0.8)).toBeCloseTo(0, 1)
    expect(dbOf(out, 2.6, 3) - dbOf(music, 2.6, 3)).toBeCloseTo(0, 1)
  })
})
