import { expect, test } from 'bun:test'
import { matteTimeUs } from './time.ts'

test('a trimmed video overlay reads the same matte time after it moves on the timeline', () => {
  const overlay = { startUs: 400_000, inUs: 550_000, outUs: 850_000 }
  const cutout = { kind: 'video', offsetUs: 50_000 } as const
  expect(matteTimeUs(overlay, cutout, 400_000)).toBe(50_000)
  expect(matteTimeUs(overlay, cutout, 505_000)).toBe(155_000)
  expect(matteTimeUs({ ...overlay, startUs: 200_000 }, cutout, 305_000)).toBe(
    155_000
  )
  expect(matteTimeUs(overlay, cutout, 399_999)).toBeUndefined()
  expect(matteTimeUs(overlay, cutout, 700_000)).toBeUndefined()
})

test('an image overlay uses the same matte throughout its visible interval', () => {
  expect(
    matteTimeUs(
      { startUs: 4, inUs: 0, outUs: 8 },
      { kind: 'image', offsetUs: 0 },
      8
    )
  ).toBe(0)
})
