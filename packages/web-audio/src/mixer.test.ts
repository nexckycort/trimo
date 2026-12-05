import { describe, expect, test } from 'bun:test'
import { gainAt, softLimit, tsMixer } from './mixer.ts'
import { createRing, READ, writeRing } from './ring.ts'
import type { AudioSpan } from './schedule.ts'
import { wasmMixer } from './wasm-mixer.ts'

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

test('gain applies both fades and complementary transition ramps', () => {
  const outgoing = { ...span, gain: 0.5, fadeIn: 4, crossOut: 4 }
  const incoming = { ...span, start: 26, end: 36, crossIn: 4, fadeOut: 2 }
  expect(gainAt(outgoing, 22)).toBe(0.25)
  for (let frame = 26; frame < 30; frame++) {
    expect(2 * gainAt(outgoing, frame) + gainAt(incoming, frame)).toBe(1)
  }
  expect(gainAt(incoming, 35)).toBe(0)
})

const wasm = Bun.file(
  new URL(
    '../dist/rust/wasm32-unknown-unknown/release/trimo_audio_mixer.wasm',
    import.meta.url
  )
)

describe.each([
  ['TS', tsMixer(128)],
  [
    'Rust/wasm',
    (await wasm.exists())
      ? wasmMixer(await WebAssembly.compile(await wasm.arrayBuffer()))
      : null,
  ],
] as const)('%s mixer', (_, mixer) => {
  test.skipIf(!mixer)(
    'mixes stereo with an offset, a SIMD tail, and a soft knee',
    () => {
      if (!mixer) throw new Error('Missing mixer')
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
        expect(left[i]).toBeCloseTo(softLimit(1.2), 6)
        expect(right[i]).toBeCloseTo(-0.4, 6)
      }
    }
  )
})
