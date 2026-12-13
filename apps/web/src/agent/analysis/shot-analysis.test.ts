import { expect, test } from 'bun:test'
import { pixelChange } from './shot-analysis'

test('detects a changed pixel even when both frames have the same color histogram', () => {
  const darkThenLight = new Uint8ClampedArray([
    0, 0, 0, 255, 255, 255, 255, 255,
  ])
  const lightThenDark = new Uint8ClampedArray([
    255, 255, 255, 255, 0, 0, 0, 255,
  ])
  expect(pixelChange(darkThenLight, darkThenLight)).toBe(0)
  expect(pixelChange(darkThenLight, lightThenDark)).toBe(1)
})
