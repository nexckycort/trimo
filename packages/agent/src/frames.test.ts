import { describe, expect, test } from 'bun:test'
import { decodeFrame, encodeFrame } from './frames.ts'

describe('frames', () => {
  test('encodes and decodes a stream frame', () => {
    const payload = new Uint8Array([1, 2, 3])
    expect(decodeFrame(encodeFrame(42, payload))).toEqual({
      stream: 42,
      payload,
    })
  })

  test('rejects frames shorter than four bytes', () => {
    expect(() => decodeFrame(new Uint8Array(3))).toThrow()
  })
})
