import { expect, test } from 'bun:test'
import { i420ToRgba } from './rgba.ts'

const planes = (y: number, u: number, v: number) =>
  Uint8Array.from([y, y, y, y, u, v])

test('video-range black, white and mid grey come out as full-range RGB', () => {
  const out = new Uint8ClampedArray(16)
  i420ToRgba(planes(16, 128, 128), 2, 2, out)
  expect([...out.subarray(0, 4)]).toEqual([0, 0, 0, 255])
  i420ToRgba(planes(235, 128, 128), 2, 2, out)
  expect([...out.subarray(0, 3)]).toEqual([255, 255, 255])
  i420ToRgba(planes(126, 128, 128), 2, 2, out)
  expect(out[0]).toBeCloseTo(128, -1)
})

test('red chroma gives a red pixel and blue chroma a blue pixel', () => {
  const out = new Uint8ClampedArray(16)
  i420ToRgba(planes(63, 102, 240), 2, 2, out)
  expect(out[0]).toBeGreaterThan(240)
  expect(out[1]!).toBeLessThan(20)
  expect(out[2]!).toBeLessThan(20)
  i420ToRgba(planes(32, 240, 118), 2, 2, out)
  expect(out[2]).toBeGreaterThan(240)
  expect(out[0]!).toBeLessThan(20)
})
