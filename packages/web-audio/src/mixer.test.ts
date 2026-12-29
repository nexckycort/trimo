import { describe, expect, test } from 'bun:test'
import { gainAt, tsMixer } from './mixer.ts'
import { createRing, READ, writeRing } from './ring.ts'
import type { AudioSpan } from './schedule.ts'

const span: AudioSpan = {
  uri: 'audio',
  inUs: 0,
  outUs: 1_000_000,
  speed: 1,
  start: 20,
  end: 30,
  gain: 1,
  fadeIn: 0,
  fadeOut: 0,
  crossIn: 0,
  crossOut: 0,
}

test('absolute frame positions wrap without overwriting unread stereo PCM', () => {
  const ring = createRing(4, 20)
  const left = Float32Array.of(1, 2, 3, 4, 5)
  const right = Float32Array.of(-1, -2, -3, -4, -5)
  expect(writeRing(ring, 20, left, right)).toBe(24)
  Atomics.store(ring.state, READ, 22)
  expect(writeRing(ring, 24, left.subarray(4), right.subarray(4))).toBe(25)
  expect([...ring.left]).toEqual([5, 2, 3, 4])
  expect([...ring.right]).toEqual([-5, -2, -3, -4])
})

test('late PCM skips frames the consumer already missed', () => {
  const ring = createRing(4, 20)
  Atomics.store(ring.state, READ, 22)
  const samples = Float32Array.of(1, 2, 3)
  expect(writeRing(ring, 20, samples, samples)).toBe(23)
  expect([...ring.left]).toEqual([0, 0, 3, 0])
})

test('PCM writes cannot skip or republish unread frames', () => {
  const ring = createRing(4, 0)
  const samples = Float32Array.of(1, 2)
  expect(() => writeRing(ring, 1, samples, samples)).toThrow(RangeError)
  expect(writeRing(ring, 0, samples, samples)).toBe(2)
  writeRing(ring, 0, Float32Array.of(3), Float32Array.of(3))
  expect([...ring.left]).toEqual([1, 2, 0, 0])
  expect(() => createRing(4, 2 ** 31)).toThrow(RangeError)
})

test('an overlapping clip fade shares the longer transition ramp', () => {
  const outgoing = { ...span, end: 30, fadeOut: 2, crossOut: 4 }
  const incoming = { ...span, start: 26, end: 36, fadeIn: 2, crossIn: 4 }
  for (let frame = 26; frame < 30; frame++)
    expect(gainAt(outgoing, frame) + gainAt(incoming, frame)).toBe(1)

  expect(gainAt({ ...incoming, fadeIn: 8 }, 28)).toBe(0.25)
  expect(gainAt({ ...outgoing, fadeOut: 8 }, 27)).toBe(0.25)
})

test('gain applies both fades and complementary transition ramps', () => {
  const outgoing = { ...span, gain: 0.5, fadeIn: 4, crossOut: 4 }
  const incoming = { ...span, start: 26, end: 36, crossIn: 4, fadeOut: 2 }
  expect(gainAt(outgoing, 22)).toBe(0.25)
  for (let frame = 26; frame < 30; frame++) {
    expect(2 * gainAt(outgoing, frame) + gainAt(incoming, frame)).toBe(1)
  }
  expect(gainAt(incoming, 35)).toBe(0)
})

describe('TS mixer', () => {
  test('mixes stereo with an offset, a SIMD tail, and a soft knee', () => {
    const mixer = tsMixer(128)
    const ring = createRing(8, 20)
    writeRing(
      ring,
      20,
      new Float32Array(7).fill(0.6),
      new Float32Array(7).fill(-0.2)
    )
    const left = new Float32Array(8)
    const right = new Float32Array(8)
    mixer.reset(8)
    mixer.add(ring, span, 20, 27, 19)
    mixer.add(ring, span, 20, 27, 19)
    mixer.output(left, right)
    expect(left[0]).toBe(0)
    for (let i = 1; i < 8; i++) {
      expect(left[i]).toBeCloseTo(0.9333333, 6)
      expect(right[i]).toBeCloseTo(-0.4, 6)
    }
  })
})
