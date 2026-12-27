import { expect, test } from 'bun:test'
import { interleavePcm16, WAV_HEADER_BYTES, wavHeader } from './wav.ts'

test('the header describes 16-bit stereo PCM and its data size', () => {
  const header = new DataView(wavHeader(48_000, 48_000, 2).buffer)
  const text = (at: number) =>
    String.fromCharCode(...new Uint8Array(header.buffer, at, 4))
  expect(header.byteLength).toBe(WAV_HEADER_BYTES)
  expect([text(0), text(8), text(12), text(36)]).toEqual([
    'RIFF',
    'WAVE',
    'fmt ',
    'data',
  ])
  expect(header.getUint32(4, true)).toBe(36 + 192_000)
  expect(header.getUint16(20, true)).toBe(1)
  expect(header.getUint16(22, true)).toBe(2)
  expect(header.getUint32(24, true)).toBe(48_000)
  expect(header.getUint32(28, true)).toBe(192_000)
  expect(header.getUint16(32, true)).toBe(4)
  expect(header.getUint16(34, true)).toBe(16)
  expect(header.getUint32(40, true)).toBe(192_000)
})

test('the RIFF size includes the header when checking the 32-bit limit', () => {
  const limit = Math.floor((0xffffffff - 36) / 4)
  expect(wavHeader(limit, 48000, 2)).toHaveLength(44)
  expect(() => wavHeader(limit + 1, 48000, 2)).toThrow(RangeError)
})

test('samples interleave left then right and clip to the 16-bit range', () => {
  const out = new Int16Array(8)
  interleavePcm16(
    Float32Array.of(0, 0.5, -1, 2),
    Float32Array.of(1, -0.5, -2, 0),
    out
  )
  expect([...out]).toEqual([0, 32767, 16384, -16384, -32768, -32768, 32767, 0])
})
